import fs from 'node:fs';
import path from 'node:path';

const iosRoot = path.resolve(process.argv[2] || 'ios');
const appDelegate = path.join(iosRoot, 'Runner', 'AppDelegate.swift');
const podfile = path.join(iosRoot, 'Podfile');
const infoPlist = path.join(iosRoot, 'Runner', 'Info.plist');

for (const file of [appDelegate, podfile, infoPlist]) {
  if (!fs.existsSync(file)) throw new Error('Generated iOS provider file is missing: ' + file);
}

let pods = fs.readFileSync(podfile, 'utf8');
const podDeclaration = "  pod 'GoogleSignIn', '~> 9.2'";
if (!pods.includes("pod 'GoogleSignIn'")) {
  const installLine = pods.match(/^([ \t]*)flutter_install_all_ios_pods\b[^\r\n]*$/m);
  if (!installLine) throw new Error('Runner Podfile has no Flutter pod installation line');
  const insertAt = installLine.index + installLine[0].length;
  pods = pods.slice(0, insertAt) + '\n' + podDeclaration + pods.slice(insertAt);
}
if (!pods.includes("pod 'GoogleSignIn'")) {
  throw new Error('GoogleSignIn native dependency was not added to Podfile');
}
fs.writeFileSync(podfile, pods);

const swift = `import Flutter
import GoogleSignIn
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate {
  private let providerChannelName = "com.inone.app/provider_auth"

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    GeneratedPluginRegistrant.register(with: self)

    if let controller = window?.rootViewController as? FlutterViewController {
      let channel = FlutterMethodChannel(
        name: providerChannelName,
        binaryMessenger: controller.binaryMessenger
      )
      channel.setMethodCallHandler { [weak self] call, result in
        guard call.method == "googleSignIn" else {
          result(FlutterMethodNotImplemented)
          return
        }
        self?.beginGoogleSignIn(call.arguments, result: result)
      }
    }

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  override func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    if GIDSignIn.sharedInstance.handle(url) {
      return true
    }
    return super.application(app, open: url, options: options)
  }

  private func beginGoogleSignIn(_ arguments: Any?, result: @escaping FlutterResult) {
    guard
      let values = arguments as? [String: Any],
      let nonce = values["nonce"] as? String,
      let clientId = values["clientId"] as? String,
      let serverClientId = values["serverClientId"] as? String,
      !nonce.isEmpty,
      nonce.utf8.count <= 256,
      !clientId.isEmpty,
      clientId.utf8.count <= 512,
      !serverClientId.isEmpty,
      serverClientId.utf8.count <= 512
    else {
      result(FlutterError(
        code: "invalid_provider_request",
        message: "A valid nonce and Google client IDs are required.",
        details: nil
      ))
      return
    }

    // Accept only the public IDs injected from the protected native build environment.
    guard
      Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String == clientId,
      Bundle.main.object(forInfoDictionaryKey: "GIDServerClientID") as? String == serverClientId
    else {
      result(FlutterError(
        code: "provider_configuration_mismatch",
        message: "Google iOS client IDs do not match the installed app configuration.",
        details: nil
      ))
      return
    }

    guard let presenter = window?.rootViewController else {
      result(FlutterError(
        code: "provider_ui_unavailable",
        message: "Google sign-in cannot present a user interface.",
        details: nil
      ))
      return
    }

    GIDSignIn.sharedInstance.configuration = GIDConfiguration(
      clientID: clientId,
      serverClientID: serverClientId
    )
    GIDSignIn.sharedInstance.signIn(
      withPresenting: presenter,
      hint: nil,
      additionalScopes: [],
      nonce: nonce
    ) { signInResult, error in
      guard error == nil, let idToken = signInResult?.user.idToken?.tokenString,
            !idToken.isEmpty, idToken.utf8.count <= 16 * 1024 else {
        // Do not forward provider SDK errors or token material into application logs.
        result(FlutterError(
          code: "google_sign_in_failed",
          message: "Google sign-in did not return a valid ID token.",
          details: nil
        ))
        return
      }
      result(idToken)
    }
  }
}
`;

fs.writeFileSync(appDelegate, swift);
const verifiedSwift = fs.readFileSync(appDelegate, 'utf8');
const verifiedPods = fs.readFileSync(podfile, 'utf8');
if (!verifiedSwift.includes('additionalScopes: [],\n      nonce: nonce') ||
    !verifiedSwift.includes('GIDSignIn.sharedInstance.handle(url)') ||
    !verifiedSwift.includes('GIDServerClientID') ||
    !verifiedPods.includes(podDeclaration)) {
  throw new Error('Generated Google iOS callback failed verification');
}
console.log('Configured nonce-bound Google Sign-In iOS callback (GoogleSignIn 9.2.x).');

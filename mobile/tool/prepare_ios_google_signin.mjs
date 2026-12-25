import fs from 'node:fs';
import path from 'node:path';

const iosRoot = path.resolve(process.argv[2] || 'ios');
const appDelegate = path.join(iosRoot, 'Runner', 'AppDelegate.swift');
const projectFile = path.join(iosRoot, 'Runner.xcodeproj', 'project.pbxproj');
const infoPlist = path.join(iosRoot, 'Runner', 'Info.plist');
const entitlementsFile = path.join(iosRoot, 'Runner', 'Runner.entitlements');

for (const file of [appDelegate, projectFile, infoPlist, entitlementsFile]) {
  if (!fs.existsSync(file)) throw new Error('Generated iOS provider file is missing: ' + file);
}

let project = fs.readFileSync(projectFile, 'utf8');
const packageUrl = 'https://github.com/google/GoogleSignIn-iOS.git';
const packageVersion = '10.1.0';
const buildFileId = 'A11CE0000000000000000001';
const productId = 'A11CE0000000000000000002';
const packageId = 'A11CE0000000000000000003';

function objectBlock(id) {
  const marker = new RegExp('^\\s*' + id + '\\s+[^\n]*= \\{', 'm');
  const match = marker.exec(project);
  if (!match) throw new Error('Required Xcode project object not found: ' + id);
  const open = project.indexOf('{', match.index);
  let depth = 0;
  for (let index = open; index < project.length; index++) {
    if (project[index] === '{') depth++;
    if (project[index] === '}') {
      depth--;
      if (depth === 0) return { start: match.index, end: index + 1, text: project.slice(match.index, index + 1) };
    }
  }
  throw new Error('Malformed Xcode project object: ' + id);
}

function insertIntoArray(block, property, value) {
  const expression = new RegExp('(' + property + '\\s*=\\s*\\()(\\s*[\\s\\S]*?)(\\s*\\);)');
  const match = expression.exec(block);
  if (!match) throw new Error('Xcode project array is missing: ' + property);
  if (match[2].includes(value)) return block;
  return block.replace(expression, match[1] + match[2] + '\n\t\t\t\t' + value + ',' + match[3]);
}

if (!project.includes(packageUrl)) {
  const runnerTarget = objectBlock('97C146ED1CF9000F007C117D');
  let runner = runnerTarget.text;
  runner = insertIntoArray(runner, 'packageProductDependencies', productId + ' /* GoogleSignIn */');
  project = project.slice(0, runnerTarget.start) + runner + project.slice(runnerTarget.end);

  const projectObject = objectBlock('97C146E61CF9000F007C117D');
  let projectBlock = projectObject.text;
  projectBlock = insertIntoArray(projectBlock, 'packageReferences', packageId + ' /* XCRemoteSwiftPackageReference "GoogleSignIn-iOS" */');
  project = project.slice(0, projectObject.start) + projectBlock + project.slice(projectObject.end);

  const frameworks = objectBlock('97C146EB1CF9000F007C117D');
  let frameworkBlock = frameworks.text;
  frameworkBlock = insertIntoArray(frameworkBlock, 'files', buildFileId + ' /* GoogleSignIn in Frameworks */');
  project = project.slice(0, frameworks.start) + frameworkBlock + project.slice(frameworks.end);

  const buildSectionEnd = '/* End PBXBuildFile section */';
  const buildSectionIndex = project.indexOf(buildSectionEnd);
  if (buildSectionIndex < 0) throw new Error('Xcode PBXBuildFile section is missing');
  const buildFile = '\t\t' + buildFileId + ' /* GoogleSignIn in Frameworks */ = {isa = PBXBuildFile; productRef = ' + productId + ' /* GoogleSignIn */; };\n';
  project = project.slice(0, buildSectionIndex) + buildFile + project.slice(buildSectionIndex);

  const objectListEnd = project.lastIndexOf('\n\t};\n\trootObject =');
  if (objectListEnd < 0) throw new Error('Xcode project object list terminator is missing');
  const packageSections = `
/* Begin XCRemoteSwiftPackageReference section */
\t\t${packageId} /* XCRemoteSwiftPackageReference "GoogleSignIn-iOS" */ = {
\t\t\tisa = XCRemoteSwiftPackageReference;
\t\t\trepositoryURL = "${packageUrl}";
\t\t\trequirement = {
\t\t\t\tkind = exactVersion;
\t\t\t\tversion = ${packageVersion};
\t\t\t};
\t\t};
/* End XCRemoteSwiftPackageReference section */

/* Begin XCSwiftPackageProductDependency section */
\t\t${productId} /* GoogleSignIn */ = {
\t\t\tisa = XCSwiftPackageProductDependency;
\t\t\tpackage = ${packageId} /* XCRemoteSwiftPackageReference "GoogleSignIn-iOS" */;
\t\t\tproductName = GoogleSignIn;
\t\t};
/* End XCSwiftPackageProductDependency section */
`;;
  project = project.slice(0, objectListEnd) + '\n' + packageSections + project.slice(objectListEnd);
}
// Firebase iOS SDK 13.1.1 and GoogleSignIn 10.1.0 require iOS 15+.
// Normalize all Xcode build configurations to the same deployment target.
project = project.replace(/^[\t ]*IPHONEOS_DEPLOYMENT_TARGET = [^;]+;\r?\n/gm, '');
project = project.replace(/buildSettings = \{/g, 'buildSettings = {\n\t\t\t\tIPHONEOS_DEPLOYMENT_TARGET = 15.0;');
fs.writeFileSync(projectFile, project);

const swift = `import Flutter
import AuthenticationServices
import CryptoKit
import GoogleSignIn
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
  private var pendingAppleResult: FlutterResult?
  private var pendingAppleController: ASAuthorizationController?
  private let providerChannelName = "com.inone.app/provider_auth"

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    GeneratedPluginRegistrant.register(with: self)
    guard let registrar = self.registrar(forPlugin: "InOneProviderAuth") else {
      // Keep the app launchable, but fail closed: without the native registrar
      // the provider-auth channel must not pretend that native sign-in is ready.
      return super.application(application, didFinishLaunchingWithOptions: launchOptions)
    }
    let channel = FlutterMethodChannel(
      name: providerChannelName,
      binaryMessenger: registrar.messenger()
    )
    channel.setMethodCallHandler { [weak self] (call: FlutterMethodCall, result: @escaping FlutterResult) in
      switch call.method {
      case "googleSignIn":
        self?.beginGoogleSignIn(call.arguments, result: result)
      case "appleSignIn":
        self?.beginAppleSignIn(call.arguments, result: result)
      default:
        result(FlutterMethodNotImplemented)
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

  private func topMostViewController() -> UIViewController? {
    let root = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }?.rootViewController ?? window?.rootViewController
    var current = root
    while let presented = current?.presentedViewController {
      current = presented
    }
    return current
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    return UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow } ?? window ?? UIWindow()
  }

  func authorizationController(
    controller: ASAuthorizationController,
    didCompleteWithAuthorization authorization: ASAuthorization
  ) {
    guard
      let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
      let identityToken = credential.identityToken,
      let token = String(data: identityToken, encoding: .utf8),
      !token.isEmpty,
      token.utf8.count <= 16 * 1024
    else {
      let callback = pendingAppleResult
      pendingAppleResult = nil
      pendingAppleController = nil
      callback?(FlutterError(
        code: "invalid_apple_identity_token",
        message: "Apple did not return a valid identity token.",
        details: nil
      ))
      return
    }
    let callback = pendingAppleResult
    pendingAppleResult = nil
    pendingAppleController = nil
    callback?(token)
  }

  func authorizationController(
    controller: ASAuthorizationController,
    didCompleteWithError error: Error
  ) {
    let callback = pendingAppleResult
    pendingAppleResult = nil
    pendingAppleController = nil
    let cancelled = (error as? ASAuthorizationError)?.code == .canceled
    callback?(FlutterError(
      code: cancelled ? "provider_cancelled" : "apple_sign_in_failed",
      message: cancelled ? "Apple sign-in was cancelled." : "Apple sign-in did not complete.",
      details: nil
    ))
  }

  private func sha256Hex(_ value: String) -> String {
    return SHA256.hash(data: Data(value.utf8))
      .map { String(format: "%02x", $0) }
      .joined()
  }

  private func beginAppleSignIn(_ arguments: Any?, result: @escaping FlutterResult) {
    guard
      let values = arguments as? [String: Any],
      let nonce = values["nonce"] as? String,
      let clientIds = values["clientIds"] as? [String],
      !nonce.isEmpty,
      nonce.utf8.count <= 256,
      !clientIds.isEmpty,
      clientIds.count <= 5,
      clientIds.allSatisfy({ !$0.isEmpty && $0.utf8.count <= 255 })
    else {
      result(FlutterError(
        code: "invalid_provider_request",
        message: "A valid nonce and Apple iOS client ID allowlist are required.",
        details: nil
      ))
      return
    }
    guard clientIds.contains(Bundle.main.bundleIdentifier ?? "") else {
      result(FlutterError(
        code: "provider_configuration_mismatch",
        message: "Apple iOS client ID does not match the installed app bundle ID.",
        details: nil
      ))
      return
    }
    guard pendingAppleResult == nil else {
      result(FlutterError(
        code: "provider_auth_in_progress",
        message: "Another Apple sign-in request is already active.",
        details: nil
      ))
      return
    }

    let request = ASAuthorizationAppleIDProvider().createRequest()
    request.requestedScopes = [.email, .fullName]
    // Apple expects the SHA-256 digest of the raw, one-use server nonce.
    request.nonce = sha256Hex(nonce)
    let controller = ASAuthorizationController(authorizationRequests: [request])
    controller.delegate = self
    controller.presentationContextProvider = self
    pendingAppleResult = result
    pendingAppleController = controller
    controller.performRequests()
  }

  private func beginGoogleSignIn(_ arguments: Any?, result: @escaping FlutterResult) {
    guard
      let values = arguments as? [String: Any],
      let nonce = values["nonce"] as? String,
      let clientIds = values["clientIds"] as? [String],
      let serverClientId = values["serverClientId"] as? String,
      !nonce.isEmpty,
      nonce.utf8.count <= 256,
      !clientIds.isEmpty,
      clientIds.count <= 5,
      clientIds.allSatisfy({ !$0.isEmpty && $0.utf8.count <= 512 }),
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

    // Accept only public IDs injected from protected native build variables.
    guard
      let clientId = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
      clientIds.contains(clientId),
      Bundle.main.object(forInfoDictionaryKey: "GIDServerClientID") as? String == serverClientId
    else {
      result(FlutterError(
        code: "provider_configuration_mismatch",
        message: "Google iOS client IDs do not match the installed app configuration.",
        details: nil
      ))
      return
    }

    guard let presenter = topMostViewController() else {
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
let entitlements = fs.readFileSync(entitlementsFile, 'utf8');
if (!entitlements.includes('com.apple.developer.applesignin')) {
  const close = entitlements.lastIndexOf('</dict>');
  if (close < 0) throw new Error('Generated iOS entitlements dictionary is malformed');
  entitlements = entitlements.slice(0, close) +
    '  <key>com.apple.developer.applesignin</key>\n  <array>\n    <string>Default</string>\n  </array>\n' +
    entitlements.slice(close);
}
fs.writeFileSync(entitlementsFile, entitlements);
const verifiedProject = fs.readFileSync(projectFile, 'utf8');
const verifiedSwift = fs.readFileSync(appDelegate, 'utf8');
if (!verifiedProject.includes(packageUrl) ||
    !verifiedProject.includes('productName = GoogleSignIn;') ||
    !verifiedProject.includes('IPHONEOS_DEPLOYMENT_TARGET = 15.0;') ||
    !verifiedProject.includes(packageId + ' /* XCRemoteSwiftPackageReference "GoogleSignIn-iOS" */') ||
    !verifiedProject.includes(productId + ' /* GoogleSignIn */') ||
    !verifiedProject.includes(buildFileId + ' /* GoogleSignIn in Frameworks */') ||
    !verifiedSwift.includes('guard let registrar = self.registrar(forPlugin: "InOneProviderAuth") else {') ||
    !verifiedSwift.includes('(call: FlutterMethodCall, result: @escaping FlutterResult)') ||
    !verifiedSwift.includes('additionalScopes: [],\n      nonce: nonce') ||
    !verifiedSwift.includes('GIDSignIn.sharedInstance.handle(url)') ||
    !verifiedSwift.includes('GIDServerClientID') ||
    !verifiedSwift.includes('ASAuthorizationAppleIDProvider') ||
    !verifiedSwift.includes('request.nonce = sha256Hex(nonce)') ||
    !fs.readFileSync(entitlementsFile, 'utf8').includes('com.apple.developer.applesignin')) {
  throw new Error('Generated Google iOS callback or SwiftPM dependency failed verification');
}
console.log('Configured nonce-bound Google Sign-In 10.1.x and Sign in with Apple iOS callbacks through SwiftPM (iOS 15 minimum).');

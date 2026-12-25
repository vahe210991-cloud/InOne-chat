import fs from 'node:fs';
import path from 'node:path';

const mainActivity = path.join(
  process.cwd(),
  'android',
  'app',
  'src',
  'main',
  'kotlin',
  'com',
  'inone',
  'app',
  'MainActivity.kt',
);

if (!fs.existsSync(mainActivity)) {
  throw new Error(`Flutter Android MainActivity was not generated: ${mainActivity}`);
}

const source = `package com.inone.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.concurrent.Executor

class MainActivity : FlutterActivity() {
    companion object {
        init {
            System.loadLibrary("inone_mls_frb")
        }

        @JvmStatic
        external fun init_android(context: Context)

        private const val PROVIDER_CHANNEL = "com.inone.app/provider_auth"
    }

    private var pendingAppleResult: MethodChannel.Result? = null
    private var pendingAppleCodeVerifier: String? = null
    private var pendingAppleRedirect: Uri? = null
    private var appleBrowserWasPaused = false

    override fun onCreate(savedInstanceState: Bundle?) {
        captureAppleRedirect(intent)
        init_android(applicationContext)
        super.onCreate(savedInstanceState)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            PROVIDER_CHANNEL
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "googleSignIn" -> beginGoogleSignIn(call.argument<String>("nonce"), call.argument<String>("serverClientId"), result)
                "appleSignIn" -> beginAppleSignIn(call.argument<String>("authorizationUrl"), call.argument<String>("codeVerifier"), result)
                else -> result.notImplemented()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureAppleRedirect(intent)
        completeAppleRedirectIfReady()
    }

    override fun onPause() {
        if (pendingAppleResult != null) appleBrowserWasPaused = true
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        // Android may deliver the new deep-link intent immediately before onResume.
        if (pendingAppleResult != null) {
            captureAppleRedirect(intent)
            completeAppleRedirectIfReady()
        }
        if (appleBrowserWasPaused && pendingAppleResult != null && pendingAppleRedirect == null) {
            val callback = pendingAppleResult
            pendingAppleResult = null
            pendingAppleCodeVerifier = null
            appleBrowserWasPaused = false
            callback?.error("provider_cancelled", "Apple sign-in was cancelled.", null)
        }
    }

    private fun captureAppleRedirect(intent: Intent?) {
        val uri = intent?.data ?: return
        if (uri.scheme == "inone" && uri.host == "auth" && uri.path == "/apple") {
            pendingAppleRedirect = uri
        }
    }

    private fun beginAppleSignIn(
        authorizationUrl: String?,
        codeVerifier: String?,
        result: MethodChannel.Result
    ) {
        if (pendingAppleResult != null) {
            result.error("provider_auth_in_progress", "Another Apple sign-in request is already active.", null)
            return
        }
        if (authorizationUrl.isNullOrBlank() || authorizationUrl.length > 4096 ||
            codeVerifier.isNullOrBlank() || !codeVerifier.matches(Regex("^[A-Za-z0-9_-]{43,128}$"))
        ) {
            result.error("invalid_provider_request", "A valid Apple authorization URL and PKCE verifier are required.", null)
            return
        }
        val uri = try { Uri.parse(authorizationUrl) } catch (_: Exception) { null }
        if (uri == null || uri.scheme != "https" || uri.host != "appleid.apple.com" ||
            uri.path != "/auth/authorize"
        ) {
            result.error("invalid_provider_request", "Apple authorization URL is not trusted.", null)
            return
        }
        pendingAppleResult = result
        pendingAppleCodeVerifier = codeVerifier
        appleBrowserWasPaused = false
        if (pendingAppleRedirect != null) {
            completeAppleRedirectIfReady()
            return
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            pendingAppleResult = null
            pendingAppleCodeVerifier = null
            result.error("apple_browser_unavailable", "Apple sign-in could not open the system browser.", null)
        }
    }

    private fun completeAppleRedirectIfReady() {
        val callback = pendingAppleResult ?: return
        val uri = pendingAppleRedirect ?: return
        val verifier = pendingAppleCodeVerifier ?: return
        pendingAppleRedirect = null
        pendingAppleResult = null
        pendingAppleCodeVerifier = null
        appleBrowserWasPaused = false
        setIntent(Intent(intent).setData(null))
        val error = uri.getQueryParameter("error")
        if (error != null) {
            callback.error("apple_authorization_failed", "Apple sign-in was not completed.", null)
            return
        }
        val ticket = uri.getQueryParameter("ticket")
        if (ticket.isNullOrBlank() || ticket.length > 256) {
            callback.error("invalid_apple_redirect", "Apple sign-in returned an invalid callback.", null)
            return
        }
        callback.success(mapOf("ticket" to ticket, "codeVerifier" to verifier))
    }

    private fun beginGoogleSignIn(
        nonce: String?,
        serverClientId: String?,
        result: MethodChannel.Result
    ) {
        if (nonce.isNullOrBlank() || nonce.length > 256 ||
            serverClientId.isNullOrBlank() || serverClientId.length > 512
        ) {
            result.error("invalid_provider_request", "A valid server nonce and Web client ID are required.", null)
            return
        }

        val googleOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(serverClientId)
            .setNonce(nonce)
            .build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleOption)
            .build()
        val callbackExecutor = Executor { command -> runOnUiThread(command) }

        CredentialManager.create(this).getCredentialAsync(
            this,
            request,
            null,
            callbackExecutor,
            object : androidx.credentials.CredentialManagerCallback<androidx.credentials.GetCredentialResponse, GetCredentialException> {
                override fun onResult(response: androidx.credentials.GetCredentialResponse) {
                    val credential = response.credential
                    if (credential !is CustomCredential ||
                        credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                    ) {
                        result.error("unexpected_google_credential", "Google did not return an ID token credential.", null)
                        return
                    }
                    try {
                        val googleCredential = GoogleIdTokenCredential.createFrom(credential.data)
                        val token = googleCredential.idToken
                        if (token.isBlank() || token.length > 16384) {
                            result.error("invalid_google_id_token", "Google returned an invalid ID token.", null)
                        } else {
                            // Return only the transient ID token to Flutter. Never log or persist it.
                            result.success(token)
                        }
                    } catch (_: Exception) {
                        result.error("google_token_parse_failed", "Google ID token could not be parsed.", null)
                    }
                }

                override fun onError(error: GetCredentialException) {
                    if (error is GetCredentialCancellationException) {
                        result.error("provider_cancelled", "Google sign-in was cancelled.", null)
                    } else {
                        result.error("google_credential_failed", "Google Credential Manager sign-in failed.", null)
                    }
                }
            }
        )
    }
}
`;

fs.writeFileSync(mainActivity, source, 'utf8');
console.log('Configured Android OpenMLS initialization and nonce-bound Google Credential Manager callback.');

const gradleFile = path.join(process.cwd(), 'android', 'app', 'build.gradle.kts');
if (!fs.existsSync(gradleFile)) {
  throw new Error(`Generated Android app Gradle file is missing: ${gradleFile}`);
}
let gradle = fs.readFileSync(gradleFile, 'utf8');
const credentialDependencies = [
  '    implementation("androidx.credentials:credentials:1.5.0")',
  '    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")',
  '    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")',
];
const missingCredentialDependencies = credentialDependencies.filter(
  (dependency) => !gradle.includes(dependency),
);
if (missingCredentialDependencies.length > 0) {
  const dependencyBlock = gradle.match(/dependencies\s*\{[\s\S]*?\n\}/);
  if (dependencyBlock) {
    const updatedBlock = dependencyBlock[0].replace(
      /\n\}/,
      '\n' + missingCredentialDependencies.join('\n') + '\n}',
    );
    gradle = gradle.replace(dependencyBlock[0], updatedBlock);
  } else {
    // Flutter 3.47's Kotlin DSL app template omits a dependencies block.
    // Add the verified native-auth dependencies instead of failing on a valid scaffold.
    gradle += '\n\ndependencies {\n' +
      missingCredentialDependencies.join('\n') + '\n}\n';
  }
  fs.writeFileSync(gradleFile, gradle, 'utf8');
}
const verifiedGradle = fs.readFileSync(gradleFile, 'utf8');
if (credentialDependencies.some((dependency) => !verifiedGradle.includes(dependency))) {
  throw new Error('Android Credential Manager dependencies were not installed completely');
}
console.log('Configured AndroidX Credential Manager and Google Identity dependencies.');
const manifestPath = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  throw new Error(`Flutter Android manifest was not generated: ${manifestPath}`);
}
let manifest = fs.readFileSync(manifestPath, 'utf8');
const activityMatch = manifest.match(/<activity\b[^>]*android:name="(?:\.MainActivity|com\.inone\.inone_mobile\.MainActivity)"[\s\S]*?<\/activity>/);
if (!activityMatch) {
  throw new Error('Flutter MainActivity declaration was not found in AndroidManifest.xml');
}
if (!activityMatch[0].includes('android:scheme="inone"')) {
  const recoveryIntent = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="inone" android:host="recovery" android:path="/confirm" />
            </intent-filter>`;
  const appleIntent = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="inone" android:host="auth" android:path="/apple" />
            </intent-filter>`;
  const updatedActivity = activityMatch[0].replace('</activity>', recoveryIntent + appleIntent + '\n        </activity>');
  manifest = manifest.replace(activityMatch[0], updatedActivity);
  fs.writeFileSync(manifestPath, manifest, 'utf8');
} else if (!activityMatch[0].includes('android:host="auth"')) {
  const appleIntent = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="inone" android:host="auth" android:path="/apple" />
            </intent-filter>`;
  const updatedActivity = activityMatch[0].replace('</activity>', appleIntent + '\n        </activity>');
  manifest = manifest.replace(activityMatch[0], updatedActivity);
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}
console.log('Configured the InOne recovery and Apple OAuth deep-link intent filters.');

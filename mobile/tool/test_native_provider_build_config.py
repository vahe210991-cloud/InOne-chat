#!/usr/bin/env python3
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from configure_native_provider_build_config import apply_google_ios_configuration

IOS_ID = "1234567890-example.apps.googleusercontent.com"
SERVER_ID = "1234567890-server.apps.googleusercontent.com"
REVERSED = "com.googleusercontent.apps.1234567890-example"


class NativeProviderBuildConfigTests(unittest.TestCase):
    def test_no_provider_values_keeps_generated_plist_unchanged(self):
        document = {"CFBundleURLTypes": [{"CFBundleURLSchemes": ["inone"]}]}
        self.assertFalse(apply_google_ios_configuration(document, {}))
        self.assertNotIn("GIDClientID", document)
        self.assertEqual(document["CFBundleURLTypes"][0]["CFBundleURLSchemes"], ["inone"])

    def test_complete_google_values_add_public_ids_and_preserve_recovery_scheme(self):
        document = {"CFBundleURLTypes": [{"CFBundleURLSchemes": ["inone"]}]}
        configured = apply_google_ios_configuration(document, {
            "INONE_GOOGLE_IOS_CLIENT_ID": IOS_ID,
            "INONE_GOOGLE_SERVER_CLIENT_ID": SERVER_ID,
            "INONE_GOOGLE_REVERSED_CLIENT_ID": REVERSED,
        })
        self.assertTrue(configured)
        self.assertEqual(document["GIDClientID"], IOS_ID)
        self.assertEqual(document["GIDServerClientID"], SERVER_ID)
        schemes = [scheme for item in document["CFBundleURLTypes"] for scheme in item.get("CFBundleURLSchemes", [])]
        self.assertIn("inone", schemes)
        self.assertIn(REVERSED, schemes)

    def test_partial_configuration_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "Incomplete Google iOS build configuration"):
            apply_google_ios_configuration({}, {"INONE_GOOGLE_IOS_CLIENT_ID": IOS_ID})

    def test_reversed_client_id_must_match_ios_client_id(self):
        with self.assertRaisesRegex(ValueError, "does not match"):
            apply_google_ios_configuration({}, {
                "INONE_GOOGLE_IOS_CLIENT_ID": IOS_ID,
                "INONE_GOOGLE_SERVER_CLIENT_ID": SERVER_ID,
                "INONE_GOOGLE_REVERSED_CLIENT_ID": "com.googleusercontent.apps.wrong",
            })

    def test_existing_reversed_scheme_is_not_duplicated(self):
        document = {"CFBundleURLTypes": [{"CFBundleURLSchemes": [REVERSED]}]}
        apply_google_ios_configuration(document, {
            "INONE_GOOGLE_IOS_CLIENT_ID": IOS_ID,
            "INONE_GOOGLE_SERVER_CLIENT_ID": SERVER_ID,
            "INONE_GOOGLE_REVERSED_CLIENT_ID": REVERSED,
        })
        schemes = [scheme for item in document["CFBundleURLTypes"] for scheme in item.get("CFBundleURLSchemes", [])]
        self.assertEqual(schemes.count(REVERSED), 1)


if __name__ == "__main__":
    unittest.main()

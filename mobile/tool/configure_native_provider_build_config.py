#!/usr/bin/env python3
"""Inject public Google iOS OAuth identifiers into a generated Info.plist.

Values are supplied by the protected native build environment, never committed
to the repository. OAuth client IDs are public identifiers, not client secrets.
"""
from __future__ import annotations

import os
import plistlib
import re
import sys
from pathlib import Path
from typing import Mapping

GOOGLE_IOS_CLIENT_ID = "INONE_GOOGLE_IOS_CLIENT_ID"
GOOGLE_SERVER_CLIENT_ID = "INONE_GOOGLE_SERVER_CLIENT_ID"
GOOGLE_REVERSED_CLIENT_ID = "INONE_GOOGLE_REVERSED_CLIENT_ID"
GOOGLE_CLIENT_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]+\\.apps\\.googleusercontent\\.com$")


def apply_google_ios_configuration(document: dict, environment: Mapping[str, str]) -> bool:
    names = (GOOGLE_IOS_CLIENT_ID, GOOGLE_SERVER_CLIENT_ID, GOOGLE_REVERSED_CLIENT_ID)
    supplied = [bool(environment.get(name, "").strip()) for name in names]
    if not any(supplied):
        return False
    if not all(supplied):
        missing = [name for name, present in zip(names, supplied) if not present]
        raise ValueError("Incomplete Google iOS build configuration; missing: " + ", ".join(missing))

    client_id, server_client_id, reversed_client_id = (
        environment[name].strip() for name in names
    )
    for label, value in (("iOS client ID", client_id), ("server client ID", server_client_id)):
        if not GOOGLE_CLIENT_ID_PATTERN.fullmatch(value):
            raise ValueError(f"Invalid Google {label} format")

    expected_reversed = "com.googleusercontent.apps." + client_id.removesuffix(".apps.googleusercontent.com")
    if reversed_client_id != expected_reversed:
        raise ValueError("Google reversed client ID does not match the iOS client ID")

    document["GIDClientID"] = client_id
    document["GIDServerClientID"] = server_client_id
    url_types = document.setdefault("CFBundleURLTypes", [])
    if not isinstance(url_types, list):
        raise ValueError("Info.plist CFBundleURLTypes must be an array")

    for entry in url_types:
        if not isinstance(entry, dict):
            continue
        schemes = entry.get("CFBundleURLSchemes", [])
        if isinstance(schemes, list) and reversed_client_id in schemes:
            return True

    url_types.append({
        "CFBundleTypeRole": "Editor",
        "CFBundleURLSchemes": [reversed_client_id],
    })
    return True


def configure_file(plist_path: Path, environment: Mapping[str, str]) -> bool:
    if not plist_path.is_file():
        raise FileNotFoundError(f"Generated iOS Info.plist is missing: {plist_path}")
    with plist_path.open("rb") as source:
        document = plistlib.load(source)
    configured = apply_google_ios_configuration(document, environment)
    if configured:
        with plist_path.open("wb") as target:
            plistlib.dump(document, target, fmt=plistlib.FMT_XML, sort_keys=False)
    return configured


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: configure_native_provider_build_config.py <generated-Info.plist>", file=sys.stderr)
        return 2
    try:
        configured = configure_file(Path(sys.argv[1]), os.environ)
    except (OSError, ValueError, plistlib.InvalidFileException) as error:
        print(f"Native provider build configuration rejected: {error}", file=sys.stderr)
        return 1
    if configured:
        print("Configured Google iOS client IDs and reversed URL scheme from protected build variables.")
    else:
        print("Google iOS provider IDs are not supplied; native Google sign-in remains unconfigured.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

# InOne Contact Card package

Version: 0.2.0. Imported from the owner-provided package archive for integration into InOne.

## Scope

- One card presentation for personal, business and organization profiles.
- Typed domain models, strict JSON decoding, remote repository and API transport interface.
- Safe HTTPS link parsing and share-token validation.
- Local vCard import/export.
- Presentation state and reusable Flutter card widgets.

## App integration

The mobile app depends on this package through a local path dependency. The host app supplies:
- `AppContactCardTransport`, backed by the existing `ApiClient` (no second session or HTTP stack).
- Light/dark `InOneContactCardStyle` generated from the approved InOne color tokens.
- Existing app icon and avatar builders.
- Localized `InOneContactCardStrings`.

## Security boundaries

- Share tokens are carried in request bodies, not URLs; only the hash is persisted by the backend.
- Public resolve is unauthenticated and rate-limited server-side. It does not accept caller-provided IP identity.
- A card imported from vCard has no InOne subject. It may be saved to the device address book but must never be added as an InOne contact or sent to the InOne contacts API.
- Viewing a card, adding an InOne contact, saving a phone contact and permission to message are separate capabilities.
- Adding a contact does not alter the existing first-message behavior for unknown senders.
- Card export contains only visible card data, never internal IDs or share tokens.

## Not implemented by this package

QR rendering/scanning, NFC read/write, Bluetooth exchange, deep-link routing, native address-book integration, system share sheet and Apple/Google Wallet integration require separate platform adapters. The package's exchange selector is presentation only; it does not claim those transports are operational.

## Validation

Run from this directory:

```sh
flutter pub get
flutter analyze
flutter test
```

The app-level adapter tests run from `mobile/`.

## Provenance

The supplied archive did not contain a LICENSE file. Keep this package within the project until distribution and third-party licensing rights are confirmed.

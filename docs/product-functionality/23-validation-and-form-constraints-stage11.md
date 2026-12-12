# InOne API validation and form-constraint inventory — stage 11

**Status:** IN PROGRESS — source-level validation rules  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Canonical backend:** `engine/src/server.js` and imported rule modules

This document turns server-side validation constants into candidate UX/UI form rules. Client-side validation must match server rules but never replace them.

## 1. Identity and account forms

| Field / flow | Server rule | UX/UI requirement | Source |
|---|---|---|---|
| Email | Trim and lowercase; valid basic email pattern; maximum 254 characters | Normalize on blur/submit; show format/length error; do not reveal whether an account exists | `identity-rules.js:8-14` |
| Nickname | 3–20 chars; starts with Latin letter; only Latin letters, digits, dot and underscore; no double dots; cannot end with dot/underscore; reserved values blocked | Show live character counter and availability state; explicitly communicate Latin-only rule and reserved-name rejection | `identity-rules.js:6,16-26` |
| Password | Minimum 8 characters; scrypt hash with per-password random salt | Minimum-length feedback; no max defined in `account-rules.js`; confirm HTTP body-size policy before specifying any UI maximum | `account-rules.js:5-18` |
| Registration email code | 10-minute TTL; max 5 incorrect attempts; resulting verification token lasts 30 minutes | Countdown/resend state, attempt limit and expired-code restart | `email-code-rules.js:6-9,17-41` |
| Login | First 2 failures for the same address/login pair have no delay; from third failure delay starts at 1 minute and doubles up to 15 minutes | Show safe throttling state and retry time; do not expose account-specific failure details | `login-throttle.js:7-16` |
| Login source throttling | 30 failures per source address in 10 minutes; source blocked for 10 minutes | Rate-limit error with retry time; do not imply the account itself is disabled | `login-throttle.js:11-13` |
| Login owner notification | Notify after 5 failures for a login within 15 minutes; notification counter is not itself a block | Security notice should be distinct from sign-in lockout | `login-throttle.js:14-15` |
| New-device approval | Approval TTL 10 minutes; max 3 code attempts; max 3 pending approvals | Waiting screen needs expiry, wrong-code, locked and pending-limit states | `server.js:46-48` |
| PIN | 5 free attempts before protection/lock path | Never log or display PIN; provide safe recovery path after lock | `server.js:49` |

## 2. Recovery, backup email and phone

| Flow | Server rule | UX/UI requirement | Source |
|---|---|---|---|
| Account recovery code/link | 1-hour TTL; max 5 incorrect attempts; 1-hour lock after five; max 3 starts/hour | Show expiry and attempts; distinguish expired, wrong, locked and rate-limited states | `recovery-rules.js:7-14` |
| Recovery device reset | 48-hour wait before old-device access policy changes | Explain activation time, cancellation options and security implications | `recovery-rules.js:9`, `server.js:43` |
| Recovery identity check | Max 5 incorrect identity attempts after recovery | Provide non-enumerating retry/lock copy; do not disclose hidden identity values | `recovery-rules.js:13` |
| Backup email / step-up | Account-level limits: 5 challenges/hour; email codes use 10-minute TTL and 5 attempts | Show pending verification, resend limit and verified/removed states | `rate-limit.js:20-21`, `email-code-rules.js` |
| Phone format | E.164, `+` plus 8–15 digits, first digit nonzero; input normalized with libphonenumber; only SMS-capable MOBILE or FIXED_LINE_OR_MOBILE | Country picker, international prefix, normalization preview and unsupported-country state | `phone-rules.js:17-20`, `phone-international.js:22-37` |
| Phone country policy | Default allowlist: CIS, EU, EEA extra, other Europe, US and Canada; China is explicitly gated | Country availability must come from a single shared policy source; never let UI imply all technically valid numbers are accepted | `phone-international.js:7-20` |
| Phone code | 10-minute TTL; 5 incorrect attempts; max 3 sends/hour; separate per-phone registration limit 3/day | Resend countdown and attempt state must account for both limits | `phone-rules.js:5-9`, `rate-limit.js:26` |
| SMS delivery | Current `sms.js` is an in-memory outbox stub; no production SMS provider is established in this source pass | Do not design SMS delivery as production-ready until provider, delivery receipts, retry and failure states are implemented | `sms.js`, integration inventory |

## 3. Room, channel, invite and permissions forms

<badge color="warning">Validation discrepancy</badge> **Room name limit differs by operation.**

| Operation | Rule | Source |
|---|---|---|
| Create room / rename room | `normalizeRoomName`: trims and collapses whitespace; 1–64 characters | `room-names.js:3-10`; `server.js:2525,2570` |
| Update room settings name | `validateRoomSettings`: trims; 1–100 characters | `room-rules.js:14,29-48`; `server.js:2725` |

This permits a 65–100 character room name through `POST /rooms/:id/settings` while create/rename reject it. Whitespace normalization also differs. Record as **GAP-028** and resolve with the product owner/engineer before UI field limits are finalized.

Other rules:

- Visibility: `private` or `public`.
- Join policy: `approval` or `open`.
- Empty settings patch is rejected as “nothing to change”.
- Invite expiry: integer 1–720 hours; default 168 hours (7 days).
- Invite max uses: null or integer 1–10,000.
- Invite `requiresApproval`: boolean.
- Invite token is 32 random bytes, base64url; only token hash is stored.
- Group member capabilities are from a fixed 11-value allowlist:
  `invite_members`, `remove_members`, `send_messages`, `send_stickers_gifs`, `forward_messages`, `edit_own_messages`, `delete_own_messages`, `delete_any_messages`, `edit_group_name`, `edit_group_appearance`, `edit_group_settings`.
- Default member capabilities: send messages, stickers/GIFs, forward, edit own and delete own.
- Admin receives invite/remove capabilities in addition to assigned member permissions; owner has all capabilities.
- Message kinds declared by client: `text`, `sticker`, `gif`.
- Message edit window: 24 hours. Delete window: 24 hours and only before another participant has read the message.

Sources: `room-rules.js:6-14,29-68`, `room-permissions.js:6-52`, `server.js:2521-2533,2725-2736`.

## 4. Group appearance, asset and document upload

| Input | Server rule | UX/UI requirement |
|---|---|---|
| Description | String, trimmed, max 500 characters | Counter and trim behavior |
| Background color | `#RRGGBB` or null | Color picker with exact six-digit hex; null clears |
| Asset IDs | String or null for avatar/cover/background | Select only assets belonging to the current group and matching kind |
| Asset kinds | avatar, cover, background, sticker | Restrict choices by supported kind |
| Avatar | Max 512 KiB | Show exact size limit |
| Cover/background | Max 2 MiB each | Show exact size limit |
| Sticker | Max 256 KiB; max 50 stickers per group | Count quota and duplicate shortcode state |
| Image MIME | PNG, JPEG, WebP, GIF; detected from file signature, not trusted from client header | Validate actual file content; show unsupported/corrupt format state |
| Sticker shortcode | 2–32 chars, lowercase a–z, digits and underscore | Live format validation and uniqueness state |
| Privacy rule | Private-group assets must be encrypted octet-stream; public-group assets must be plain detected images | Explain why a selected file is incompatible with the group visibility |
| Organization document filename | NFC basename only; strips control characters; max 180 UTF-8 bytes; rejects empty, dot and dot-dot | Show safe filename and byte limit |
| Organization document MIME | PDF/JPEG/PNG signatures checked; octet-stream accepted for encrypted content | Do not trust extension/MIME alone; show preview/download support by type |

Sources: `group-appearance.js:5-15,23-29,36-91`; `server.js:88-100` and `normalizeDocumentMetadata`.

## 5. MLS and encrypted message payload limits

| Payload | Server limit / rule | UX/UI/system behavior |
|---|---|---|
| KeyPackage upload | 1–50 packages/request; each package 1–4,096 bytes | Native bridge handles encoding; surface invalid/oversized package as recoverable device-key state |
| Unused KeyPackages | Max 100 per device | System replenishment/cleanup, not a user-entered field |
| Regular KeyPackage age | Max 30 days | Background refresh before expiry |
| Last-resort KeyPackage age | Max 180 days | Separate fallback status |
| MLS Commit | Max 262,144 bytes | Do not expose binary payload details |
| Welcome | Max 524,288 bytes | Background retry/failure state |
| Welcomes per Commit | Max 50 | Group operation must be split or rejected safely |
| Changes per Commit | Max 50 | Same |
| Application message | Max 65,536 bytes | UI character/attachment limits must account for encoded/encrypted overhead |
| User/device IDs in change lists | String length 1–200 | Not user-editable; server validates native protocol DTO |
| To-device recipients | Max 100 | Batch large recipient sets |
| To-device messages | Max 200/request | Batch large sync operations |
| To-device item | Max 256 KiB | Reject before upload/queue |
| To-device total | Max 1 MiB/request | Aggregate payload meter |
| To-device queue | Max 500 pending items | Durable pending/queue-full state |
| To-device retention | 30 days | Expired pending messages are not indefinitely retryable |
| Send deduplication | 7 days by client message number | Duplicate send should resolve to existing operation, not create a second message |

Sources: `mls-rules.js:2-105`, `server.js:43-57` and `MAX_TO_DEVICE_*`.

## 6. Rate-limit catalog

The current `DEFAULT_RATE_LIMITS` defines the following server-side windows:

| Operation | Window / limit |
|---|---|
| Registration per address | 10/hour; 50/day |
| Recovery per address | 10/hour |
| SMS per phone | 5/day |
| Email code per email | 3/hour; 10/day |
| Email code per address | 10/hour |
| User search per account | 30/hour |
| User search per address | 60/hour |
| Auth nonce per address | 60/hour |
| Provider auth per address | 30/hour |
| Step-up per account | 5/hour |
| Backup email per account | 5/hour |
| Device-wait cancellation per email | 10/hour |
| Recovery cancellation per email | 10/hour |
| Biometric challenge per account | 30/hour |
| MLS KeyPackage claim per account | 60/hour |
| To-device per account | 120/minute; 1,000/hour |
| Phone registration per phone | 3/day |

Source: `rate-limit.js:9-27`.

## 7. Provider verification and localization constraints

- Provider JWKS fetch timeout: 5 seconds.
- Maximum JWKS response: 256 KiB.
- Maximum provider keys: 100.
- `kid` maximum 256 chars; provider subject maximum 255 chars.
- ID token must have 3 JWT parts, a valid signature/issuer/audience/time, matching one-time nonce or its SHA-256, non-empty subject and verified email.
- Supported email template locales: Armenian (`hy`), Russian (`ru`), English (`en`); default is Armenian when locale is omitted.
- Invalid email locale is rejected by `resolveEmailLocale`.
- Email template variables must be an object; text variables max 2,048 chars and control characters are rejected.
- Recovery links must be safe HTTPS URLs; app URL locale must match the email locale.

Sources: `provider-auth.js:19-56,110-149`, `server.js:58-59`, `email-templates.js:1-2,124-210`.

## 8. UX/UI decisions required before final handoff

1. Resolve the 64 vs 100 room-name limit and whitespace-normalization discrepancy (GAP-028).
2. Confirm whether password maximum length should be explicit and documented.
3. Confirm phone-country policy source and production SMS provider availability.
4. Decide whether users see raw server error text or only localized error-code copy; recommended: localized code mapping.
5. Decide how rate limits are communicated without exposing account-enumeration signals.
6. Specify upload progress, size meters, unsupported file and visibility-mismatch states.
7. Specify MLS background failure/pending states without surfacing cryptographic internals.
8. Ensure the same validation is reflected in iOS, Android and Web clients, with server validation authoritative.

## 9. Next pass

- [ ] Map each rule to exact API route and request field.
- [ ] Map each rule to current Flutter model/form control and missing UI.
- [ ] Add exact tests for boundaries: min/max, just-under/over, malformed Unicode, country gates, rate-limit retryAt and expiry.
- [ ] Verify all limits are reflected in server responses with stable error codes.
- [ ] Confirm no duplicate or conflicting validators exist across route and helper layers.
- [ ] Produce localized field-level helper/error copy in Russian, English and Armenian after owner approval.

**Conclusion:** the major server validation constants and form constraints are now inventoried. One concrete room-name length/normalization discrepancy is confirmed. Full route-to-field/test/UI trace remains IN PROGRESS.

## Stage 12 test cross-reference

Exact source test cases and validation boundary gaps are mapped in [24-validation-test-crosswalk-stage12.md](24-validation-test-crosswalk-stage12.md). The room-name 64/100 discrepancy has no explicit boundary test in the inspected room-rules suite.

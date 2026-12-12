# InOne validation-rule to test crosswalk — stage 12

**Status:** IN PROGRESS — test-source mapping only; no execution  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Rules:** [23-validation-and-form-constraints-stage11.md](23-validation-and-form-constraints-stage11.md)

## 1. Exact test evidence by validation domain

| Validation domain | Source tests and exact cases | Evidence / remaining gap |
|---|---|---|
| Email registration/code | `identity.test.js:47` I1 registration, wrong code and login; `:70` I2 10-minute code and 30-minute token expiry; `:92` I3 duplicate email privacy; `:142` I6 3/hour rate limit; `:167` I8 one-time code/token | Strong flow coverage. Explicit 254-character boundary and normalization cases not found in these test titles. |
| Nickname | `identity.test.js:106` I4 format, reserved values and case-insensitive uniqueness; tests reject 2 chars, 21 chars, digit-first, double dots, trailing underscore, reserved `admin` and Cyrillic | Main invalid classes covered. Exact accepted lower/upper boundaries (3 and 20) should be asserted. |
| User search privacy/rate | `identity.test.js:124` I5 exact match, case-insensitive, no email disclosure, partial match 404 and 429 rate limit | Strong API behavior evidence; active Flutter people-search UI remains missing. |
| Phone format/country | `phone-international.test.js:37` multi-country normalization; `:53` invalid/non-mobile; `:62` blocked country; `:121` allowlist policy | Country policy tested. Phone verification remains unavailable while production SMS is not connected. |
| Phone rate and uniqueness | `phone-international.test.js:87` duplicate number; `:98` fourth registration attempt rejected; `:110` SMS change/verification unavailable | Test explicitly confirms SMS provider is not connected. |
| Recovery code/window | `recovery.test.js:84` recovery/new-device flow; `:112` 48-hour cutoff; `:188` five wrong codes lock for an hour; `:206` three codes/hour; `:285` second recovery does not shift window | Strong recovery policy coverage. |
| Recovery two-channel requirement | `recovery.test.js:322` phone code; `:335` email link confirmation required; `:351` no SMS to account without verified phone; `:401` opening link alone does not confirm; `:419` confirmation button submits form | UI must include explicit email-link confirmation step and separate SMS code step. |
| Login throttle | `bruteforce.test.js:31` delay after failed password attempts; `:44` unknown and known login same response; `:57` increasing delay | Covers privacy and throttle progression; exact maximum 15-minute cap and address-wide 30/10m limit need direct boundary assertions. |
| Step-up | `stepup.test.js:90` password vs email code; `:103` action-bound code; `:119` one-time use; `:143` 10-minute expiry/five wrong attempts; `:164` 5/hour rate; `:179` no unlink without proof | Good security-flow coverage. |
| Backup email | `backup-email.test.js:108` verify code, one-time token and notification; `:132` cannot equal primary email; `:160` one backup per account; `:175` removal requires proof; `:193` 5/hour limit | UI must distinguish pending, verified, changed and removed states. |
| Room settings/edit/delete | `room-rules.test.js:66` 24-hour edit; `:80` delete before read; `:94` author read does not block delete; `:106` after 24h no role can delete; `:151` private default and capability; `:169` invalid settings | **No test found for 64 vs 100 room-name length or whitespace normalization mismatch (GAP-028).** |
| Room capabilities | `room-permissions.test.js:47` member defaults; `:60` invite capability; `:74` only owner grants rights; `:85` unknown capability rejected; `:97` send_messages; `:109` sticker/GIF; `:125` forward; `:150` admin promotion/demotion | Good capability tests; map every capability to UI enable/disable and denied state. |
| Invites | `invites.test.js:78` invite permission/QR; `:131` max uses; `:143` default 7-day expiry; `:157` revoke/token privacy; `:223` invalid parameters; `:236` concurrent max-use limit | Good flow coverage; explicit 720-hour and 10,000-use upper-bound tests should be checked. |
| Group appearance/assets | `appearance.test.js:73` description 500 and color; `:87` actual image signature/size; `:102` private encrypted/public plain; `:115` visibility transition; `:182` kind mismatch; `:196` sticker uniqueness/quota | Strong main coverage; verify exact per-kind byte boundaries and all MIME signatures. |
| MLS KeyPackages | `mls-keys.test.js:114` empty, invalid base64, oversized, >50 upload, >100 unused; `:131` concurrent quota; `:81` one-time parallel claim | Strong KeyPackage boundary and concurrency coverage. |
| MLS Commit/Welcome sizes | `mls-sizes.test.js:24` ~120 KiB Welcome accepted; `:42` >512 KiB Welcome and >256 KiB Commit rejected | Application payload 65,536-byte boundary and exactly-at-limit tests require separate confirmation. |
| File/object transfer | `files.test.js:108` signed upload/complete/download; `:129` size/checksum tamper; `:146` 15-minute signed URL expiry; `:193` oversize; `:218` membership; `:251` pending quota; `:318` concurrent owner quota; `:440` one PUT per reservation | Strong transfer lifecycle coverage; map every failure to UI upload/download progress and retry states. |
| Provider verification | `providers.test.js:130` signature/issuer/audience/time/algorithm/nonce/email; `:168` Apple verified-email and nonce; `:321` JWKS unavailable → generic 503; `provider-auth-hardening.test.js` | Backend provider verification is tested, but active app shell still blocks provider login due missing native callback. |

## 2. Confirmed validation-test gaps

1. **GAP-028 room-name mismatch:** no boundary test demonstrates create/rename 64-character max versus settings 100-character max, nor whitespace normalization parity.
2. **Password minimum:** `MIN_PASSWORD_LENGTH = 8` is defined and used, but no dedicated test boundary at 7/8/9 characters was found in the inspected identity tests.
3. **Email maximum:** 254-character maximum is defined, but a dedicated boundary test was not found in the inspected identity test cases.
4. **Nickname accepted boundaries:** invalid 2/21 and malformed cases are tested; explicit accepted 3/20 boundary assertions should be added.
5. **Login throttle ceiling:** increasing delay is tested; explicit max 15-minute cap and address-wide source block boundary should be asserted.
6. **Invite maxima:** invalid parameters are tested, but explicit 720-hour and 10,000-use upper boundary should be confirmed.
7. **Appearance per-kind size limits:** large-file rejection is tested, but exact avatar/cover/background/sticker limit boundaries and all signature types should be enumerated.
8. **MLS application payload:** 65,536-byte application max needs explicit at-limit and over-limit tests.
9. **Error-code stability:** many tests assert HTTP status and/or message; each important validation branch should also assert stable `code` where UI localization depends on it.
10. **SMS production path:** tests explicitly assert that SMS is unavailable until connected. Do not mark phone verification/recovery as production-ready.

These are test-source findings, not proof that a behavior is untested anywhere else in the entire repository. The exact test suite search and test-run result still need to be reconciled.

## 3. UX/UI implications

- Build field-level constraints from document 23, but do not finalize conflicting limits until GAP-028 is resolved.
- Show separate UI states for code expired, code wrong, attempts locked, resend limited, provider unavailable, unsupported phone country and SMS unavailable.
- Preserve 48-hour recovery wait and cancellation affordances.
- Use localized error codes; avoid raw backend English error strings.
- For file/MLS payloads, surface safe size/format limits and progress without exposing cryptographic internals.
- For role/capability failures, disable controls when known and still handle server-side 403 if permissions change mid-session.

## 4. Next pass

- [ ] Add/confirm missing boundary tests listed above.
- [ ] Verify exact test commands and CI jobs for backend PostgreSQL and Memory variants.
- [ ] Map each test assertion to route ID, validation rule, status/code and client UI state.
- [ ] Ensure tests with `DATABASE_URL` are not silently skipped in the required CI gate.
- [ ] Reconcile API contract docs and Flutter validation models against these server rules.

**Conclusion:** validation behavior is now cross-referenced to exact source test cases in the main identity, phone, recovery, room, invite, appearance, MLS and file domains. Boundary gaps remain; no tests were executed in this audit.

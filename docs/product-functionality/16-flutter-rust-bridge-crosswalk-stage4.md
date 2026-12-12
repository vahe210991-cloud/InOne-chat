# InOne Flutter ↔ Rust MLS bridge crosswalk — stage 4

**Status:** IN PROGRESS — source-level bridge/export/test mapping  
**Baseline:** `main` / `424a27479b575b9bd266c0a61fb1d151ea2f5f23`  
**Bridge interface:** `mobile/lib/core/mls/mls_session_bridge.dart`  
**Adapter:** `mobile/lib/core/mls/rust_mls_session_bridge.dart`  
**Rust API:** `mobile/rust/src/api/session.rs`

## 1. Verified bridge contract

The Dart `MlsSessionBridge` interface declares **40 Future methods**. The production `RustMlsSessionBridge` adapter implements the interface and delegates to Flutter Rust Bridge (FRB) generated API. The source-level method map is:

| Dart interface method | Rust API function | Interface line | Adapter line | Rust line |
|---|---|---:|---:|---:|
| `open` | `open_session` | 134 | 67 | 2472 |
| `resume` | `resume_session` | 143 | 89 | 2570 |
| `accessTokenSnapshot` | `access_token_snapshot` | 148 | 107 | 1460 |
| `cleanupSigningPublicKeyJson` | `cleanup_signing_public_key_json` | 150 | 111 | 1392 |
| `signCleanupChallenge` | `sign_cleanup_challenge` | 151 | 115 | 1409 |
| `refreshSession` | `refresh_session` | 152 | 119 | 1465 |
| `ensureKeyPackages` | `ensure_key_packages` | 153 | 123 | 1468 |
| `createRoom` | `create_room` | 155 | 127 | 1476 |
| `invite` | `invite` | 156 | 131 | 1479 |
| `approveJoinRequest` | `approve_join_request` | 157 | 135 | 1485 |
| `cancelInvite` | `cancel_invite` | 158 | 139 | 1492 |
| `roomRecoveryStatus` | `room_recovery_status` | 159 | 143 | 1497 |
| `undecryptable` | `undecryptable_json` | 160 | 147 | 1502 |
| `quarantinedCommitReason` | `quarantined_commit_reason` | 161 | 166 | 1545 |
| `sendText` | `send_text` | 162 | 173 | 1554 |
| `sendTextWithId` | `send_text_with_id` | 163 | 177 | 1563 |
| `pendingOutbox` | `pending_outbox_for_room_json` | 164 | 189 | 1576 |
| `sendAttachment` | `send_attachment` | 165 | 204 | 1581 |
| `sendAttachmentWithId` | `send_attachment_with_id` | 171 | 218 | 1594 |
| `downloadAttachment` | `download_attachment` | 178 | 234 | 1614 |
| `enqueueText` | `enqueue_text` | 179 | 238 | 1644 |
| `sync` | `sync_json` | 180 | 242 | 1672 |
| `pendingIncoming` | `pending_incoming_json` | 181 | 246 | 1696 |
| `messagesForRoom` | `messages_for_room_json` | 182 | 250 | 1703 |
| `localRoomIds` | `local_room_ids` | 183 | 254 | 1711 |
| `acknowledgeIncoming` | `acknowledge_incoming` | 184 | 257 | 1731 |
| `flushOutbox` | `flush_outbox` | 185 | 322 | 1766 |
| `outboxLength` | `outbox_len` | 186 | 326 | 1747 |
| `localEpoch` | `local_epoch` | 187 | 330 | 1785 |
| `membersOf` | `members_of` | 188 | 336 | 1789 |
| `removeMember` | `remove_member` | 189 | 340 | 1795 |
| `revokeDevice` | `revoke_device` | 190 | 344 | 2192 |
| `stagePendingOrganizationPurges` | `stage_pending_organization_purges` | 193 | 348 | 1806 |
| `acknowledgeOrganizationPurges` | `acknowledge_organization_purges` | 194 | 352 | 1991 |
| `stageRevokedDeviceOrganizationPurges` | `stage_revoked_device_organization_purges` | 195 | 356 | 1863 |
| `acknowledgeRevokedDeviceOrganizationPurges` | `acknowledge_revoked_device_organization_purges` | 196 | 360 | 1997 |
| `removeRevokedDevices` | `remove_revoked_devices` | 200 | 370 | 2196 |
| `purgeLocalSession` | `purge_local_session` | 203 | 376 | 2636 |
| `logout` | `logout` | 209 | 389 | 2257 |
| `close` | `close` | 212 | 401 | 2329 |

The method mapping includes six naming/serialization aliases plus three top-level session lifecycle exports:
- `open` → top-level `open_session` / generated `openSession`.
- `resume` → top-level `resume_session` / generated `resumeSession`.
- `purgeLocalSession` → top-level `purge_local_session` / generated `purgeLocalSession`.
- `undecryptable` → `undecryptable_json`.
- `pendingOutbox` → `pending_outbox_for_room_json`.
- `sync` → `sync_json`.
- `pendingIncoming` → `pending_incoming_json`.
- `messagesForRoom` → `messages_for_room_json`.
- `outboxLength` → `outbox_len`.

Other bridge methods map by Dart camelCase → Rust snake_case. JSON serialization wrappers preserve the Dart DTO boundary for incoming messages, unreadable events and pending outbox items.

## 2. FRB generation and contract enforcement

- `mobile/lib/core/mls/rust_mls_session_bridge.dart` imports generated Dart modules from `package:inone_mobile/src/rust/...`.
- `mobile/lib/src/rust/` generated Dart outputs are not committed in the current source tree.
- `mobile/rust/src/frb_generated.rs` is a deliberate build-time placeholder, not the production generated binding.
- `.github/workflows/openmls-frb-codegen.yml` installs the pinned FRB code generator, runs deterministic generation, verifies repeatability, compiles/tests Rust, analyzes/tests Flutter and builds the Android app.
- `mobile/tool/frb_ci.mjs` verifies that the Dart interface method set equals adapter overrides; verifies the generated FRB top-level and session method sets against explicit aliases; verifies adapter calls; and requires Rust-only helper methods to carry `#[frb(ignore)]`.
- The FRB generation workflow explicitly limits generated input to `crate::api::session`. `api::control` is an internal control-store module used by the session implementation, not a separate Dart-facing bridge API.

**Important:** the generated FRB files are produced in the CI workspace and uploaded as an artifact for downstream iOS validation. Their absence from Git is intentional in this workflow. The exact-SHA generation/build workflow is therefore a required verification surface.

## 3. Internal organization control-store API

`mobile/rust/src/api/control.rs` contains **27 public functions** for durable organization storage catalog, purge tombstones, migration journaling, provisioning, source purge and acknowledgement. The `session.rs` implementation imports `ControlStore` and `open_control_store_with_key_store` from this module and orchestrates it behind the 40-method Flutter session bridge.

These 27 methods must be inventoried as internal system capabilities and mapped to their callers/state transitions, but they should not be mistaken for 27 additional end-user buttons or 27 separate Dart bridge methods.

## 4. Rust test source inventory

The bridge crate contains **64 inline Rust test functions** in the inspected source files:

| Rust source | Test functions | Primary coverage themes |
|---|---:|---|
| `api/session.rs` | 30 | Session ownership/locking, SQLCipher lifecycle, logout, organization migration/purge, crash recovery, storage cleanup |
| `api/control.rs` | 26 | Control-store tombstones, organization catalog, purge barriers, migration journal, replay/conflict handling, process-kill recovery |
| `secure_store.rs` | 6 | Opaque key aliases, account/device scoping, key absence/deletion, organization-key isolation |
| `lib.rs` | 2 | JNI panic containment and Android application-context fail-closed gate |

Representative exact test names:
- `session.rs:2782` — `revoked_device_cleanup_deletes_only_the_current_identity_organization_stores`
- `session.rs:2861` — `migration_checkpoint_phase_must_match_durable_journal_state`
- `session.rs:2917` — `migration_checkpoint_rejects_ambiguous_room_ownership`
- `session.rs:2940` — `migration_ownership_preflight_rejects_unclassified_legacy_records`
- `session.rs:2958` — `migration_ownership_preflight_accepts_room_and_reviewed_account_global_inventory`
- `session.rs:3014` — `staging_preflight_allows_only_unassigned_openmls_encryption_keys`
- `session.rs:3067` — `migration_ownership_preflight_rejects_inconsistent_or_unknown_ownership`
- `session.rs:3161` — `migration_ownership_preflight_rejects_legacy_v1_even_if_marked_safe`
- `control.rs:2167` — `revoked_cleanup_does_not_create_a_control_store_for_an_uninitialized_identity`
- `control.rs:2195` — `control_store_persists_tombstones_without_creating_content_tables`
- `control.rs:2226` — `organization_storage_catalog_uses_opaque_ids_and_fail_closed_states`
- `control.rs:2283` — `revoked_device_cleanup_marks_and_enumerates_every_catalogued_organization`
- `control.rs:2323` — `pending_purge_deny_marker_blocks_existing_and_new_organization_storage_opens`
- `control.rs:2360` — `control_store_accepts_the_authenticated_pending_endpoint_envelope`
- `control.rs:2375` — `control_store_clears_scope_denial_only_after_completed_server_ack`
- `control.rs:2408` — `control_store_rejects_conflicting_replay_and_keeps_existing_deny_marker`
- `secure_store.rs:686` — `organization_key_alias_requires_random_opaque_storage_id`
- `secure_store.rs:696` — `device_signing_identity_alias_is_opaque_and_account_device_scoped`
- `secure_store.rs:715` — `control_storage_keyring_alias_does_not_expose_account_or_device_ids`
- `secure_store.rs:729` — `missing_organization_key_is_never_regenerated_for_an_existing_database`
- `secure_store.rs:735` — `organization_key_deletion_requires_all_database_artifacts_to_be_absent`
- `secure_store.rs:757` — `organization_scope_is_stable_private_and_separates_tuple_components`
- `lib.rs:98` — `jni_ffi_boundary_contains_unwinding_panics`
- `lib.rs:106` — `native_key_store_context_gate_fails_closed_before_initialization`

The source tree also contains one Flutter integration test:
`mobile/integration_test/mls_secure_store_test.dart` — native platform-store persistence across close/resume and key/database purge on logout, including failure behavior when the server is intentionally unreachable.

**No Rust or Flutter test was executed as part of this documentation pass.** Test presence is not a passing result.

## 5. Bridge operation → product/system capability

| Bridge capability family | Dart methods | User-facing or system role | Active UI trigger |
|---|---|---|---|
| Native session lifecycle and credentials | `open`, `resume`, `accessTokenSnapshot`, `refreshSession`, `logout`, `close`, `purgeLocalSession` | SYSTEM / SECURITY | Login adoption, startup restore, logout, revoked-device cleanup |
| Device cleanup signing | `cleanupSigningPublicKeyJson`, `signCleanupChallenge` | SYSTEM / SECURITY | Session initialization and organization/device purge |
| MLS group lifecycle | `ensureKeyPackages`, `createRoom`, `invite`, `approveJoinRequest`, `cancelInvite`, `removeMember`, `revokeDevice` | USER ACTION + SYSTEM | Messages Add, room details/moderation, device revocation |
| MLS recovery/diagnostics | `roomRecoveryStatus`, `undecryptable`, `quarantinedCommitReason`, `localEpoch`, `membersOf` | SYSTEM + SUPPORTING UI | Room restore and thread/room details; some diagnostics are not user-facing |
| Encrypted message send/receive | `sendText`, `sendTextWithId`, `enqueueText`, `sync`, `pendingIncoming`, `messagesForRoom`, `localRoomIds`, `acknowledgeIncoming` | USER ACTION + BACKGROUND SYNC | Messages list, chat thread, lifecycle sync |
| Encrypted attachments | `sendAttachment`, `sendAttachmentWithId`, `downloadAttachment` | USER ACTION | Thread attach/download controls |
| Durable outbox | `pendingOutbox`, `flushOutbox`, `outboxLength` | SYSTEM / RELIABILITY | Background flush and retry; no standalone screen |
| Organization purge orchestration | `stagePendingOrganizationPurges`, `acknowledgeOrganizationPurges`, `stageRevokedDeviceOrganizationPurges`, `acknowledgeRevokedDeviceOrganizationPurges`, `removeRevokedDevices` | SYSTEM / SECURITY / DATA ERASURE | Startup/resume, leave organization, device revocation and cleanup barriers |

## 6. Cross-platform and implementation risks still open

1. **Generated bridge reproducibility:** verify the latest exact-SHA FRB generation workflow and artifact provenance; a placeholder in the repository is expected, but a failed generator or stale artifact would block Flutter native builds.
2. **Platform key stores:** validate Android Keystore and iOS Keychain behavior separately. The source uses platform-specific secure-store crates; Linux unit tests alone do not prove either platform's secure hardware/keychain semantics.
3. **Web:** the bridge is native Rust/FRB and current FRB generation uses `--no-web`. A complete Web feature equivalent is not established by this bridge and needs a product/platform architecture decision.
4. **Runtime integration:** prove Flutter → generated Dart binding → Rust FFI → SQLCipher/platform key store → Engine B transport with exact CI results and physical-device acceptance.
5. **User-visible state:** every bridge operation that backs a visible control needs loading, retry, offline, permission-denied and durable-pending states in the UX/UI spec.
6. **Headless operations:** purge, refresh, outbox, ACK, local erasure and key lifecycle are system functions. Their user-visible confirmation/status/failed-retry surfaces must be specified without exposing secrets or cryptographic internals.
7. **Test traceability:** link each of the 40 bridge methods to the exact Rust test(s), Flutter test(s), API route(s) and UI callback(s). The inline test count above is not a method coverage count.

## 7. Next pass

- [ ] Verify all 40 Dart interface methods against generated FRB exports from the exact SHA artifact.
- [ ] Map each method to Rust implementation body, Engine B API calls, SQLCipher tables and lifecycle barriers.
- [ ] Map the 27 internal control-store functions to exact session callsites and journal transitions.
- [ ] Map each bridge method to one or more Rust test names and Flutter tests; identify untested methods.
- [ ] Verify Android and iOS build/runtime jobs and the native integration test on the current exact SHA.
- [ ] Decide/document Web equivalents for native-only capabilities.
- [ ] Map active user-visible bridge calls to the UX/UI state requirements; mark headless operations as SYSTEM.

**Conclusion:** all 40 declared Dart bridge methods have a source-level Rust API target and adapter mapping. FRB generation has a dedicated exact-set contract checker. This is not proof that generated bindings, builds, tests or platform runtime passed on the current head.

## Stage 13 platform scope update

The platform audit in [25-platform-support-runtime-matrix-stage13.md](25-platform-support-runtime-matrix-stage13.md) confirms FRB is generated for native Android/iOS with `--no-web`. No browser bridge or Web key-storage architecture is present. GAP-030 requires an explicit Web architecture decision; do not imply the native MLS bridge supports Flutter Web.

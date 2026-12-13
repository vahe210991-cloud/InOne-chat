# InOne integrations, events and background operations

**Status:** IN PROGRESS

## Implemented source families discovered

| ID | Capability | Evidence | Status |
|---|---|---|---|
| INT-EMAIL | SMTP email transport | `engine/src/mail-smtp.js` | IMPLEMENTED source; live provider acceptance separate |
| INT-EMAIL-QUEUE | Encrypted email outbox/worker/templates | `email-delivery.js`, `email-templates.js` | IMPLEMENTED source |
| INT-FCM | Firebase Admin push sender | `firebase-admin-push.js`, `fcm-push-sender.js` | IMPLEMENTED source |
| INT-PUSH-QUEUE | Encrypted push outbox/worker | `push-delivery.js`, schema | IMPLEMENTED source |
| INT-OBJECT | Memory/filesystem object store | `object-store.js` | IMPLEMENTED source; production storage choice to verify |
| INT-PHONE | Phone parsing/validation and SMS dispatch | `phone-international.js`, `phone-rules.js`, `sms.js` | PARTIAL / provider config |
| INT-PROVIDER | Google/Apple provider authentication | `provider-auth.js`, provider routes | PARTIAL; mobile callback wiring incomplete per contract |
| INT-PROPO | Propo identity integration | integration brief only | DEFINED / UNVERIFIED |
| INT-CALLS | WebRTC signaling and PushKit VoIP | Calls ADR/draft contracts | PLANNED, not current server API |

## Background and lifecycle behavior

- Server startup loads config, optionally runs migrations, creates PostgreSQL store, configures SMTP and Firebase sender adapters, backfills legacy push registrations, and starts delivery workers when configured.
- Server periodically sweeps expired state.
- Email and push workers have retry/lease/expiry behavior and encrypted payload storage.
- Mobile app observes lifecycle resume, refreshes push registration and resumes native MLS after purge barrier.
- Push receive path validates a minimal generic payload and routes opened notifications to an authorized room/event path.
- Organization/device purge is a coordinated backend/native/Flutter lifecycle; latest 2026-12-11 audit records outstanding erasure and physical-device proof gaps.

## Event families requiring full event catalog

- Auth and device security: login, new-device approval, recovery started/cancelled/completed/locked, device revocation.
- Organization: request submitted/decision, member/role/link/settings changes, leave/purge.
- Room/group: membership changes, invite, join request, settings, appearance, event/message, read marker.
- MLS: KeyPackage claim, Commit, Welcome, device removal, encrypted application message, attachment manifest/payload.
- Push/email: delivery enqueue, attempt, retry, dead/expired state, provider invalid-token response.
- Synchronization: to-device events, signals, bounded ACK cursors, room event sequence.

No WebSocket signaling API for Calls is confirmed in current server source. Calls WebSocket descriptions are draft-only.

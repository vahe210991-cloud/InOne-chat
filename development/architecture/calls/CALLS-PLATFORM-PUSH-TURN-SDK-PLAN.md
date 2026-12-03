# InOne Calls — platform push, TURN and WebRTC compatibility plan

- **Дата:** 2026-12-03
- **Статус:** architecture plan; no device/runtime verification
- **Scope:** Beta 1.0 personal 1:1 calls

## 1. iOS PushKit / APNs / CallKit

- Create a separate PushKit VoIP token lifecycle and device-bound registration. Never reuse FCM Installation ID as a VoIP token.
- Backend sender uses APNs VoIP topic and required VoIP push headers; credentials remain in secret management, not repository/mobile bundle.
- Push payload allowlist only: opaque call reference, random nonce, event type, protocol/payload version and expiry. No caller name/ID, SDP, ICE, TURN credentials, keys, audio/video or message content.
- PushKit callback reports a new incoming call to CallKit promptly as required by current Apple policy. Use neutral fallback display until authenticated API returns verified caller/call metadata.
- Answer/end/missed/timeout/cancel events reconcile CallKit and server state idempotently.
- Handle token rotation, invalidation, app reinstall, account logout, device revoke and duplicate pushes.
- Verify VoIP entitlement, bundle/topic, APNs environment, provisioning and delivery on physical devices. No simulator result substitutes for provider delivery evidence.

## 2. Android FCM / Telecom

- Use FCM high-priority data-only wake-up for actual incoming call events, separate from ordinary message notification payloads.
- App validates opaque call reference through authenticated Call Control; push itself never authorizes answer.
- Integrate native Telecom/ConnectionService lifecycle and platform call UI; define managed/self-managed mode after compatibility review.
- Full-screen intent is conditional on OS version, app category, user permission and current Google Play policy. Never assume entitlement or bypass restrictions.
- Handle notification permission, lock-screen privacy, Doze, OEM background limits, process death, force-stop and token refresh. Force-stop may prevent delivery/launch until user reopens app; document as OS limitation.
- Use device-bound registration and revoke/cleanup on logout/revoke.

## 3. Shared push security

- APNs/FCM are wake-up only, at-least-once and best-effort.
- Payload contains no credentials or personal/call content. Opaque identifier is not a bearer authorization.
- Every wake-up triggers authenticated GET of canonical call state.
- Deduplicate by nonce/call reference; expired/terminal call dismisses native UI.
- Existing FCM/FID message registration/sender/payload stays untouched. Add a separate call-wakeup adapter and endpoint.
- Protect sender secrets, validate token ownership and rate-limit fan-out.

## 4. Self-hosted coturn design

### Topology
- InOne-operated coturn nodes in selected regions; clients use STUN discovery and attempt direct P2P first, TURN relay when required.
- TURN relays encrypted DTLS-SRTP (and any approved frame-encrypted payload) without terminating peer DTLS or decrypting media.
- Separate management/control network from public relay interfaces. No admin API exposed to public clients.
- Provide UDP relay plus TCP/TLS fallback according to measured firewall reachability; port and certificate policy are deployment-specific.

### Credentials
- Use coturn TURN REST shared-secret authentication. Backend mints username with expiry + random call/device scope and password as HMAC per coturn's supported scheme.
- Shared secret exists only in backend secret manager and coturn secret configuration; never in app, Git, logs or push.
- Credentials are short-lived (initial proposal 5–10 minutes) and bound in backend metadata to call ID, device ID and expiry. Refresh requires active authenticated call endpoint and current device status.
- Never use static/permanent credentials in mobile app.
- Expiry, quota and allocation limits constrain leaked credentials; device revoke blocks refresh and active call signaling. Existing allocations age out at bounded allocation lifetime.

### Abuse / resource controls
- Per-call and per-device allocation caps; per-account/IP rate limits; bandwidth and concurrent allocation quotas.
- Validate realm and credential expiry; rotate shared secret using overlap window and staged node rollout.
- Firewall only required listener/relay ranges; protect against open-relay, amplification, UDP flood and credential guessing.
- Monitor allocation count, relay bytes, auth failures, allocation duration, CPU/memory, packet loss and node saturation.
- Logs contain opaque call/device references, outcome and counters only; no SDP, keys, media or raw credentials.

### Reliability / scaling
- Multi-node regional pool with health-aware DNS/config delivery and failover; clients retry another node on allocation failure.
- Capacity planning uses measured concurrent relayed calls × bitrate × direction overhead, not assumed P2P success.
- Resource limits, alerts, rolling upgrades, config validation, secret rotation, incident playbook and backup of non-secret config.
- TURN is not SFU; do not add SFU to Beta 1.0.

## 5. flutter_webrtc 1.7.0 compatibility spike

Candidate only. Do not add to production pubspec/lockfile until owner-approved WBS and all spike criteria pass.

Required physical-device checks on iOS and Android:
1. PeerConnection create/close, audio/video tracks, permission lifecycle.
2. Opus negotiation and audio continuity; H.264 Constrained Baseline and VP8 negotiation/actual selected codec.
3. Native FrameCryptor API, key provider, key rotation, invalid-key rejection and fail-closed behavior.
4. getStats fields and sampling overhead.
5. restartIce, ICE generation handling, network handover and bounded reconnect.
6. sender setParameters: max bitrate, max FPS, resolution/downscale and degradation preference.
7. Camera switch, audio output/input route, earpiece/speaker/wired/Bluetooth and OS interruptions.
8. Background/foreground/locked/terminated incoming and active call behavior with native call integration.
9. TURN relay-only path and short-lived credential refresh.
10. Packet impairment: loss, jitter, RTT and bandwidth collapse; verify video degrades before audio.

Record exact package version/commit, Flutter/Dart versions, Xcode/Gradle, device model, OS build, negotiated codecs, FrameCryptor API behavior, logs with secrets redacted and reproducible steps.

No physical iOS/Android devices or runtime runner were exercised in this documentation stage. Compatibility result: **NOT RUN**. No production dependency added.

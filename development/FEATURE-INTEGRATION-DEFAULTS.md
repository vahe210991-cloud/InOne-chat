# Feature integration and always-visible testability

**Owner decision: 2026-12-18.** This decision supersedes any earlier rule that permits intentionally hiding an in-scope screen or function during development or physical testing. It applies to all approved InOne screens, user-facing functions, navigation entries, workflows and platform variants.

## Mandatory default: visible, reachable, wired, testable

1. Every approved screen must be registered in the active application navigation and reachable in development, CI, QA and physical-device builds. Do not leave approved screens as unreferenced files, hidden routes, disabled menu entries or inaccessible feature-flag branches.
2. Every approved user-facing function must have its real interaction path wired to the canonical typed repository, native bridge, backend contract or platform API. Do not hide a function because its implementation is incomplete or currently fails.
3. If the required API, native implementation, permission, dependency or contract is missing, keep the screen and control visible and testable. Show a precise, user-visible unavailable/error state and record the missing dependency. Do not substitute fake success, mock production behavior, fabricated data or a parallel store.
4. A tester must be able to navigate to the screen, invoke the relevant interaction and observe the actual outcome: success, validation error, authorization denial, unsupported-platform result, network failure, or an explicit not-yet-implemented contract error. A failure is test evidence, not a reason to hide the feature.
5. Do not add default-off flags, conditional route omission, hidden buttons, disabled navigation or silent early returns to conceal incomplete in-scope functionality. Feature flags must not be used to reduce test coverage by hiding a screen or interaction.
6. Keep future-scope or not-yet-authorized screens visible in the approved test catalogue/navigation with a clear scope/status label. Their unavailable functions must report the exact scope/contract boundary; do not imply they are accepted Beta 1.0 functionality.
7. Every screen and action must be represented in the screen/action inventory and automated coverage. Track each as wired/pass, wired/failing, wired/blocked by a named contract/security gate, or not yet wired. Never remove a failing item from coverage to improve the reported percentage.
8. CI and physical-device test plans must exercise the visible route and interaction path, including negative/error cases. A test that cannot reach a screen because it is hidden or a feature flag is off is an incomplete test, not a pass.
9. Before completing any task, inspect feature flags, route registration, conditional rendering, navigation callbacks and action handlers. Add regression checks that prevent accidental hiding or omission.

## Security, privacy and data-integrity invariants remain fail-closed

Always-visible and testable does not mean bypassing authorization or performing unsafe operations.

- Keep controls and screens discoverable. When an operation is protected by an unfulfilled security/privacy/data-integrity gate, let the real operation reach its canonical fail-closed guard and display the exact denial/blocker. Do not fake success or bypass the guard.
- Destructive actions, identity/provider verification, MLS membership changes, organization leave/purge, key management and other security-sensitive flows must preserve their server/native authorization and transaction barriers. A visible control must never grant authority.
- If a real execution would risk data loss, unauthorized access, plaintext fallback, key exposure or irreversible external side effects, the operation must be rejected by its authoritative guard. Keep the UI path visible and make the rejection observable. Do not weaken the guard to make the button appear to work.
- Emergency containment may stop a genuinely dangerous operation, but must not silently remove its screen or test path. Record the reason, scope, owner and re-enable criteria, and expose a clear blocked state.

## Integration requirements

1. Connect canonical backend, persistence, authorization, transport, native bridge, navigation and observable UI states end-to-end.
2. Missing API contracts are recorded as explicit blockers; do not invent routes or payloads.
3. Add CI coverage for both successful behavior and meaningful failure/denial paths.
4. Maintain a complete inventory of all approved screens and actions. Report coverage against the full inventory, including failing and blocked entries.
5. An implementation is not accepted merely because its screen is visible. Acceptance still requires the relevant exact-SHA CI checks, functional behavior, security tests and physical-device evidence.

## Contact Card application

- Contact Card server runtime is enabled automatically when the canonical PostgreSQL pool and canonical store are supplied.
- Production startup enables it by default. An operator may disable the backend runtime only with the explicit environment override INONE_CONTACT_CARD_ENABLED=false and a documented operational reason.
- Mobile Contact Card navigation must remain visible and reachable. If its canonical service is unavailable, show the real unavailable state rather than hiding the screen.
- Test-only in-memory server fixtures without PostgreSQL cannot construct the production Contact Card runtime. Tests must use the PostgreSQL integration harness or explicitly report that dependency limitation; do not treat it as production feature disablement.
- Add-to-contacts remains visible and its action must expose the canonical contacts-service dependency/error. Do not invent a parallel contacts store or fake a successful action.

## Required handoff

Every substantial implementation report lists:
- all approved screens and actions and whether each is reachable;
- enabled/visible defaults and every conditional route/control;
- wired, failing, blocked and not-yet-wired paths, without excluding any from coverage;
- exact security/contract blockers and the fail-closed behavior observed;
- exact CI checks and physical-device scenarios that exercised each path;
- remaining dependencies and acceptance evidence.

This rule is repository policy for every human developer, AI agent and automation. It supersedes prior hide/disable-by-default instructions for screens and user-facing test paths.

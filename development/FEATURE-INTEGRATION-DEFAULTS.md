# Feature integration defaults

**Owner decision: 2026-12-09.** This rule applies to every functional block, service, API, mobile screen, background worker, integration, and future feature in InOne.

## Default: integrated and exercised

1. A feature in approved project scope must be connected end-to-end during development, not merely implemented in an isolated package.
2. Development and CI configurations enable every in-scope feature by default so missing routes, dependencies, screens, migrations, permissions, and lifecycle wiring are discovered early.
3. Do not introduce a feature flag whose default silently hides an in-scope feature. An intentional opt-out must be explicit (false), documented with its reason, owner/approval, affected environments, and re-enable/acceptance condition.
4. A feature is not integrated merely because a module or screen exists. Connect its real canonical backend, persistence, authorization, transport, navigation, and observable UI states. Do not replace missing production dependencies with fake behavior.
5. Add CI coverage for the enabled path and, where a deliberate opt-out exists, verify the disabled path fails safely and remains visible.
6. Maintain a repository feature inventory/checklist. Every planned feature is integrated, intentionally gated with an owner-approved reason, or blocked with an exact dependency. Never leave it silently omitted.
7. Before completing a task, inspect all feature flags and conditional navigation/route registrations touched by the change. Defaults must not accidentally suppress the work.

## Explicit safety and release-gate exceptions

A feature with a documented security, privacy, legal, data-integrity, or release-acceptance gate must still be fully wired and continuously tested in development/CI. It may remain unavailable in a production/release configuration only when the exact gate and owner decision are recorded in the canonical architecture policy. This is not permission to forget or omit the feature.

Examples include cryptographic protocol adoption requiring fail-closed persistence/recovery checks, handling private keys, or external services that could send real customer communications or incur costs. Do not weaken such safeguards merely to make a feature appear enabled.

## Contact Card application

- Contact Card server runtime is enabled automatically when the canonical PostgreSQL pool and canonical store are supplied.
- Production startup enables it by default. An operator may disable it only with the explicit environment override INONE_CONTACT_CARD_ENABLED=false and a documented operational reason.
- Mobile Contact Card navigation is enabled by default. An explicit build-time INONE_CONTACT_CARD_ENABLED=false is an intentional opt-out, not the normal build.
- Test-only in-memory server fixtures without PostgreSQL cannot construct the production Contact Card runtime. Tests must use the PostgreSQL integration harness or explicitly declare that the production runtime is unavailable in that fixture; do not treat that as production feature disablement.
- Add-to-contacts remains visibly unavailable until connected to the canonical contacts service. Do not invent a parallel contacts store or fake a successful action.

## Required handoff

Every substantial implementation report lists:
- in-scope features connected end-to-end;
- enabled-by-default values and all explicit opt-outs;
- safety/release gates and evidence still required;
- exact CI checks that exercised enabled paths;
- blocked capabilities and their canonical dependency/contract.

This rule is repository policy, not chat-only guidance. All contributors and AI agents must read and follow it.

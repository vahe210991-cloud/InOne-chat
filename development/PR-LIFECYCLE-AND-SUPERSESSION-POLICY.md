# Pull request lifecycle and supersession policy

**Owner instruction — effective 2026-12-10.** Mandatory for every AI agent, AI developer, automation, reviewer, and human contributor working in InOne.

## 1. One active PR per continuing workstream

When work from an existing PR is continued in a new PR, the contributor who opens the continuation PR owns the lifecycle cleanup of the PR it replaces. Do not leave the replaced PR open merely because the new PR exists.

A continuation/replacement PR is one that carries forward, ports, rebases, repairs, splits out, or supersedes the same task or workstream. Before opening it, inspect all related open PRs, their base/head SHAs, ancestry, changed paths, complete patches, comments, review state, and CI evidence.

## 2. Required closeout sequence

Before closing a superseded PR:

1. Identify the exact predecessor PR(s) and explain the relationship to the continuation PR.
2. Compare complete patches and changed paths against the current live `main` and the continuation PR. Check ancestry, not just titles or PR descriptions.
3. Classify every meaningful predecessor change as:
   - already present in `main`;
   - included in the continuation PR;
   - intentionally dropped, with a technical reason;
   - still outstanding and therefore requiring the predecessor PR to remain open or a separate tracked continuation.
4. Preserve unique source, tests, migrations, assets, documentation, owner instructions, reports, and binary artifacts before closure. If a unique artifact cannot be migrated safely, retain its branch/ref and record its exact path, SHA/checksum and retrieval link. Never claim it was preserved without verification.
5. Ensure the continuation PR description links to its predecessor(s), states what was carried forward, and lists any intentionally omitted work.
6. Add a factual closeout comment to each predecessor PR with the replacement PR link, evidence of coverage/supersession, retained artifact locations, and any remaining limitations.
7. Close only the PRs that are demonstrably fully superseded. Do not merge a predecessor just to clear the queue. Do not delete its branch, tag, commit, or artifact unless the owner separately authorizes that exact deletion.
8. Verify each predecessor's final state through GitHub and record the resulting PR number/state and timestamp in the session report.

## 3. Cases where an older PR must stay open

Keep the predecessor open when it contains unique work not yet included or deliberately dispositioned, when the continuation PR covers only part of its scope, when review/acceptance is still required on that PR, or when the relationship is uncertain. Instead, split the work into explicit tracked follow-ups and link them from both PRs. Never close an unrelated PR just because a newer PR was opened by another contributor.

If the continuation PR is abandoned or fails, reassess the predecessor immediately. Reopen it when still needed and possible; otherwise create a replacement plan and preserve all unique work.

## 4. Ownership and accountability

- The person/agent opening the continuation PR is responsible for predecessor discovery, preservation, comments, closure, and verification.
- A reviewer/maintainer must challenge unexplained duplicate open PRs and verify the closeout evidence.
- Automation may identify likely superseded PRs, but must not close them based on title similarity or age alone.
- Never close another contributor's PR without repository authority and a documented, evidence-based supersession decision. Follow repository permissions and owner instructions.
- If GitHub permissions or tools do not support safe closure, leave the PR open, record the exact blocker, and notify the owner. Do not claim cleanup succeeded.

## 5. Required reporting

Every substantial task report and handoff must include:
- predecessor PR number(s), continuation PR number, and their links;
- exact base/head/merge SHAs used for the comparison;
- disposition of every predecessor change and unique artifact;
- closeout comment link and verified final PR state;
- any PR intentionally left open and the exact outstanding work.

A task is not lifecycle-complete until this record is published in GitHub. PR closure is administrative cleanup, not proof that the code is correct, accepted, tested, or merged.

## 6. Safety invariants

This policy does not authorize merging, branch deletion, force-push, history rewriting, release-gate changes, or product-scope changes. Exact-SHA CI, security checks, and explicit owner merge approval remain mandatory. Independent review is recommended but may be explicitly waived by the project owner for a named PR or scope; when waived, a documented audit by the implementing executor is acceptable and the owner waiver must be recorded in the PR. A waiver never substitutes for required tests, security checks, or owner merge approval.


## 7. Owner-directed predecessor closeout — 2026-12-13

For integrations governed by the owner's 201–700-commit rule, once the successor PR has merged successfully, close every related predecessor PR that has been verified as fully superseded. Before closure, preserve unique artifacts, classify every meaningful change as included/already present/intentionally dropped, and post a factual closeout comment linking the merged successor. Keep unrelated PRs and any predecessor with outstanding unique work open. This owner instruction authorizes closing fully superseded predecessor PRs; it does **not** authorize deleting their branches, tags, commits, or artifacts. Those deletions require a separate explicit instruction.

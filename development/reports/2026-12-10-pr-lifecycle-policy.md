# Mandatory PR lifecycle policy publication

**Date:** 2026-12-10  
**Owner instruction:** Require every contributor who opens a continuation/replacement PR to clean up predecessor PRs that are fully superseded.

## Published policy

- Authoritative procedure: [PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md](../PR-LIFECYCLE-AND-SUPERSESSION-POLICY.md)
- Root instructions: [AGENTS.md](../../AGENTS.md)
- Developer rules: [WORKING-RULES.md](../WORKING-RULES.md)
- Agent mandate: [AI-AGENT-MANDATE.md](../AI-AGENT-MANDATE.md)

## Required behavior

The successor PR author must inspect complete predecessor diffs/ancestry against live main and successor, disposition every change, preserve unique artifacts, comment with evidence and successor links, close only fully superseded predecessors, and verify/report final GitHub states. Partially outstanding and unrelated PRs remain open. PR closure does not merge code or delete branches.

## Repository publication

- Policy document commit: `e36c9bfb67f703b62f6596351178f7b2f97c37f6`
- `AGENTS.md` commit: `e587ca4018bcfa77e816b8916410dbc87e9505f9`
- `development/AI-AGENT-MANDATE.md` commit: `09b438f916c6b02730c91cb3e684eef3b0669b01`
- `development/WORKING-RULES.md` commit: `55c3ab6fb3affe2ddd177efcbfd90236b176688f`

Documentation-only changes. No product source, workflows, release gates, branches, or PR states were changed by this policy publication. No tests/builds were required or run. All four files were fetched from GitHub before editing; final remote verification follows in the session record.

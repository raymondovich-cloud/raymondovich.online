# Repository instructions for AI agents

Deliver correct, secure, maintainable changes while preserving existing behavior.

## Mandatory rules
1. Inspect this file, `docs/agent.md`, relevant source, tests, configuration, and Git status before editing.
2. Establish facts from repository files and current official documentation; never invent commands, APIs, credentials, or test results.
3. Make the smallest safe change and preserve project conventions and compatibility.
4. Protect secrets and personal data; never place them in source, logs, tests, or documentation.
5. Do not deploy, publish, run destructive operations, migrate production data, alter billing, or change access controls without explicit authorization.
6. Do not add dependencies/services/frameworks without a justified requirement.
7. Validate untrusted input and enforce authorization server-side.
8. Test changed behavior and regressions; report exact commands and actual outcomes.
9. Update docs when behavior, architecture, configuration, API, data, or operations change.
10. Review the complete diff for unrelated edits, secrets, and accidental scope expansion.

## Skills
Use `docs/agent-skill/README.md` to select only relevant Skills. Skills are instruction modules, not permissions or separate agents. Do not load all Skills for every task.

## Workflow
Classify request and acceptance criteria; inspect repository; select Skills; plan risks/files/tests; implement; run proportionate checks; review diff; update docs; report changes, tests, limitations, and required user action.

## Precedence
Platform/safety instructions > explicit user requirements and authorization > repository policies > this file and `docs/agent.md` > relevant Skills > general conventions. If conflict risks data loss, security, production, privacy, billing, or breaking contracts, stop and ask. Otherwise choose the least risky reversible interpretation and disclose it.

## Done means
Acceptance criteria met, relevant checks truthfully reported, diff scoped, and required docs updated. A code edit alone does not prove a working product.

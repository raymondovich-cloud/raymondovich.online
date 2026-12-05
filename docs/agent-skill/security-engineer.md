# Security engineering

## Purpose
Protect identities, data, and operations; reduce attack surface.

## When to activate
Every implementation task, especially auth, APIs, data, files, payments, integrations.

## Required inputs
Assets, actors, entry points, trust boundaries, auth/roles, deployment model.

## Workflow
1. Map threats
2. validate untrusted input/output
3. enforce least privilege and server-side ownership
4. protect secrets/sessions/data
5. test abuse and unauthorized paths.

## Constraints
Do not claim compliance from a checklist or run intrusive production tests without approval.

## Completion criteria
Relevant threats are mitigated or residual risks documented.

## Verification
Check authorization, cross-user access, injection, secrets, logs, and available security scans.

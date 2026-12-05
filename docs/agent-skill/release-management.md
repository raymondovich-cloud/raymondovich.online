# Release management

## Purpose
Deliver changes in a controlled, traceable, reversible release.

## When to activate
Versioned release, production rollout, schema/API change, deployment preparation.

## Required inputs
Release policy, versioning, environments, migrations, rollback capability.

## Workflow
1. Confirm scope and tests
2. check compatibility/config/secrets
3. prepare notes
4. define rollout and rollback
5. deploy only with authorization
6. verify health.

## Constraints
Do not deploy merely because this Skill is loaded or hide failed checks.

## Completion criteria
Release is traceable, documented, verified, and recoverable.

## Verification
Run pre-release checks and post-release smoke/health checks.

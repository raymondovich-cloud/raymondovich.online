# DevOps and CI/CD

## Purpose
Make build, test, deploy, and runtime operations reproducible.

## When to activate
Pipeline, environment, infrastructure, deployment, or observability changes.

## Required inputs
Actual host/runtime, pipeline, secrets model, environments, rollback process.

## Workflow
1. Inspect current pipeline
2. separate environments/secrets
3. make builds reproducible
4. use least-privilege CI
5. add health/observability
6. define rollback and smoke checks.

## Constraints
Do not assume a cloud vendor or deploy/change production without explicit approval.

## Completion criteria
Pipeline and operational procedure are reproducible and rollback understood.

## Verification
Run pipeline-equivalent checks; validate config and secret handling.

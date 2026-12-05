# Backend engineering

## Purpose
Implement server-side business rules and reliable service behavior.

## When to activate
Endpoints, workers, scheduled jobs, webhooks, serverless functions.

## Required inputs
Runtime, service boundaries, data contracts, auth model, operational constraints.

## Workflow
1. Trace request lifecycle
2. validate input
3. enforce server-side authorization
4. make side effects idempotent and bounded
5. test success and failure paths.

## Constraints
Never trust client-supplied identity, role, ownership, or price; do not log secrets.

## Completion criteria
Business invariants and protected operations are enforced server-side.

## Verification
Test invalid, unauthorized, duplicate, timeout, and partial-failure cases.

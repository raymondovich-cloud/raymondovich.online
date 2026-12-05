# API engineering

## Purpose
Design stable and secure service contracts.

## When to activate
REST, GraphQL, RPC, webhooks, or third-party integrations.

## Required inputs
Existing consumers, schema, auth, versioning, errors, limits.

## Workflow
1. Inspect consumers
2. specify inputs/outputs/errors/auth
3. validate and limit requests
4. define pagination/idempotency/retries
5. test contract and compatibility.

## Constraints
Do not expose internal data or make breaking changes without approval.

## Completion criteria
Contract is explicit, validated, secure, and compatible.

## Verification
Test malformed and unauthorized requests, errors, pagination, and compatibility.

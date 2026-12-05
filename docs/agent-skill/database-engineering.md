# Database engineering

## Purpose
Design correct, efficient, evolvable persistence.

## When to activate
Schema, query, index, migration, or data-access changes.

## Required inputs
Actual database/version, schema, data volume, access patterns, consistency and permission model.

## Workflow
1. Inspect schema and policies
2. define entities/invariants
3. add constraints/indexes based on usage
4. plan compatible migrations
5. test queries and rollback.

## Constraints
Do not assume a database engine or modify production data without authorization and recovery plan.

## Completion criteria
Invariants, permissions, and migration behavior are explicit and safe.

## Verification
Test migration on disposable data; verify constraints, access policies, and query plans.

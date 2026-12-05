# Backup and recovery

## Purpose
Protect recoverability of important data and configuration.

## When to activate
Data/schema changes, destructive or production operations, recovery planning.

## Required inputs
Data stores, backup mechanism, RPO/RTO if known, encryption/access policy.

## Workflow
1. Identify critical data
2. inspect coverage/retention/access
3. back up before risky changes
4. define restore sequence and integrity checks
5. test restore in isolation.

## Constraints
A backup is not proven until restore is tested; production operations require approval.

## Completion criteria
Critical data has a documented, access-controlled recovery path and known gaps.

## Verification
Verify backup metadata and perform authorized isolated restore test.

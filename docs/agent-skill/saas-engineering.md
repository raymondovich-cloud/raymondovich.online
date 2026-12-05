# SaaS engineering

## Purpose
Build multi-tenant workspaces, roles, plans, and service operations.

## When to activate
Multi-tenant SaaS, workspace/organization, entitlements, tenant administration.

## Required inputs
Tenant model, isolation, roles, plan rules, data lifecycle, operational targets.

## Workflow
1. Define tenant boundary
2. model memberships/roles/lifecycle
3. enforce isolation server-side and in queries
4. separate billing from authorization
5. plan export/deletion
6. test tenant boundaries.

## Constraints
UI filtering is not tenant isolation; subscription status is not ownership.

## Completion criteria
Tenant isolation and entitlements are enforced across all access paths.

## Verification
Run cross-tenant negative tests, role matrix, lifecycle, export/deletion checks.

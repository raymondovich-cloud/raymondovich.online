# System design and clean architecture

## Purpose
Define maintainable components, boundaries, and data flows.

## When to activate
Cross-layer features, integrations, major refactors, or architecture decisions.

## Required inputs
Verified stack, constraints, components, data ownership, runtime and quality needs.

## Workflow
1. Inspect architecture
2. map dependencies and trust zones
3. assign responsibilities
4. define contracts and data ownership
5. assess failure, migration, and rollback.

## Constraints
Do not introduce microservices, queues, caches, or abstractions without evidence.

## Completion criteria
Component boundaries, contracts, trade-offs, and migration impact are clear.

## Verification
Trace a request end-to-end; check dependency direction and single sources of truth.

# Frontend engineering

## Purpose
Implement robust client-side behavior.

## When to activate
Browser, mobile web, PWA, or client UI changes.

## Required inputs
Actual framework/runtime, routes, state model, design system, API contract, browser support.

## Workflow
1. Inspect conventions
2. separate view and domain logic
3. implement loading/success/empty/error states
4. handle latency and duplicate actions
5. add UI tests.

## Constraints
Do not assume a framework or put secrets/authorization in client code.

## Completion criteria
User flow works across relevant states and follows conventions.

## Verification
Run configured checks; inspect console/network, keyboard, and viewport behavior.

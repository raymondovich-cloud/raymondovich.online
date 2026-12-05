# Regression testing

## Purpose
Protect existing workflows and contracts from unintended change.

## When to activate
Behavior changes, refactors, shared components, dependency or schema changes.

## Required inputs
Current behavior, critical journeys, call sites, known bugs, compatibility constraints.

## Workflow
1. Inspect adjacent behavior and consumers
2. select smoke/regression cases
3. test old and new paths
4. compare expected behavior
5. document residual risk.

## Constraints
Do not assume unchanged files mean unchanged behavior.

## Completion criteria
Critical neighboring workflows remain intact.

## Verification
Run targeted regressions and inspect public interfaces and persisted formats.

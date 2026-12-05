# Code quality and review

## Purpose
Keep changes cohesive, readable, and maintainable.

## When to activate
Every code change and before merge/release.

## Required inputs
Diff, conventions, architecture, tests, complexity.

## Workflow
1. Review full diff
2. check naming/cohesion/duplication/coupling
3. inspect edge cases and resource cleanup
4. remove debug/unrelated changes
5. verify tests.

## Constraints
Avoid broad style rewrites and speculative abstractions.

## Completion criteria
Diff is minimal, understandable, tested, and aligned with conventions.

## Verification
Inspect status/diff; search debug markers/secrets; run configured lint/type/test checks.

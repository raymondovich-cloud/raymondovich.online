# Git and repository management

## Purpose
Keep version history and repository state safe and reviewable.

## When to activate
Every repository task, especially branch/commit/merge/delete operations.

## Required inputs
Current branch/status, remote policy, contribution rules, authorization.

## Workflow
1. Inspect status/branch/remotes
2. preserve user changes
3. scope edits
4. review staged/unstaged diff
5. check secrets/artifacts
6. commit/push only when authorized.

## Constraints
Never force-push, reset, rewrite shared history, or discard work without approval.

## Completion criteria
All changes are attributable and reviewable; existing work is preserved.

## Verification
Inspect status/diff, target branch, and staged content.

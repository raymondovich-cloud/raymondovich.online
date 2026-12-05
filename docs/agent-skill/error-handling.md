# Error handling and resilience

## Purpose
Make failures bounded, observable, and safe to recover from.

## When to activate
Network, I/O, persistence, user input, jobs, or external integrations.

## Required inputs
Failure modes, retry semantics, UX, observability, transaction boundaries.

## Workflow
1. Classify transient/permanent failures
2. return safe messages
3. log redacted diagnostics
4. use timeouts and bounded retries
5. make retries idempotent
6. define recovery.

## Constraints
Never retry indefinitely or swallow errors silently.

## Completion criteria
Failures have defined user/system outcomes and recovery paths.

## Verification
Test timeout, unavailable dependency, malformed response, duplicate delivery, and partial failure.

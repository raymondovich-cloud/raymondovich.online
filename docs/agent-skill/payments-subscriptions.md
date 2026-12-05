# Payments and subscriptions

## Purpose
Handle checkout, billing, invoices, recurring plans, entitlements, and refunds.

## When to activate
Payment or subscription feature.

## Required inputs
Provider docs, region/currency, price rules, entitlement lifecycle, tax/legal requirements from owner.

## Workflow
1. Map payment states
2. keep price/entitlements server-side
3. verify webhook signatures/replay
4. use idempotency
5. avoid card storage
6. test renewals/refunds/failures.

## Constraints
Do not invent provider coverage/tax/legal compliance or charge real users without approval.

## Completion criteria
Billing and access state remain consistent under retries and duplicate events.

## Verification
Test webhook authenticity, idempotency, reconciliation, and entitlement transitions.

# E-commerce engineering

## Purpose
Build catalogs, inventory, carts, checkout, orders, and returns.

## When to activate
Store, marketplace checkout, inventory, catalog, or order management.

## Required inputs
Catalog, inventory source, order lifecycle, payment/shipping providers, tax/region rules.

## Workflow
1. Define product/variant and stock semantics
2. calculate price/discount/tax server-side
3. handle inventory concurrency
4. make checkout idempotent
5. model cancellation/refund/fulfillment
6. test races.

## Constraints
Do not invent tax, shipping, legal, or provider behavior; verify authoritative stock and price.

## Completion criteria
Orders, payments, inventory, and fulfillment remain consistent through failures.

## Verification
Test concurrent purchases, stale cart, duplicate events, refund/return, and reconciliation.

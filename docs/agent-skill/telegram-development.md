# Telegram development

## Purpose
Build bots, Mini Apps, login, and Bot API integrations safely.

## When to activate
Telegram bot, webhook, Mini App, auth, or platform integration.

## Required inputs
Current official docs, bot capabilities, webhook, app origin, auth/session model.

## Workflow
1. Verify current Telegram docs
2. validate webhook and init data server-side
3. bind identity to verified Telegram identity
4. add rate/replay protection
5. secure bot token
6. test mobile and duplicate updates.

## Constraints
Never expose bot token or trust browser-supplied Telegram identity fields.

## Completion criteria
Identity, webhook, permissions, and Mini App journeys are verified.

## Verification
Test signatures, stale/replayed auth, unauthorized commands, duplicate updates, mobile webview.

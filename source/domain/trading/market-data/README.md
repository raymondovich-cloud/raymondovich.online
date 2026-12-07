# Market data

Market-data domain contracts, normalization rules and quality metadata.

## Shared market-data catalog

`catalog.js` is the domain source of truth for supported symbols, normalized candle intervals, data families, exchange-specific endpoint identifiers, native interval availability, event/snapshot modes, and known retention limits. It contains no network calls or UI logic.

## Extracted pure contracts

- `decimal.mjs`: exact decimal parsing, comparison, equality and summation using BigInt coefficients and decimal scales. Financial inputs must arrive as strings or BigInt; JavaScript Number is rejected because precision may already have been lost.
- `quality.mjs`: Bybit candle normalization, OHLC validation and fixed UTC-grid audit. The audit reports missing/duplicate/out-of-range timestamps and never fills or synthesizes records.
- `manifest.mjs`: validated per-dataset and bundle manifest builders. It enforces UTC ISO timestamps, non-negative safe row counts and SHA-256 syntax. Hashes must describe exact exported bytes.

The existing Bundle now delegates decimal arithmetic, Bybit candle normalization, candle-grid auditing and manifest validation to these pure modules. Thin decimal wrappers remain temporarily to preserve legacy function boundaries and regression harnesses. Funding/event quality remains event-specific and is not forced onto a candle grid.

The modules have no DOM, network, or provider credentials. Binance adapters, multi-symbol orchestration and the new UI are not implemented.

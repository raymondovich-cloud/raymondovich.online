# Market data

Market-data domain contracts, normalization rules and quality metadata.

## Shared market-data catalog

`catalog.js` is the domain source of truth for supported symbols, normalized
candle intervals, data families, exchange-specific endpoint identifiers,
native interval availability, event/snapshot modes, and known retention limits.
It contains no network calls or UI logic. Use `getDatasetCapability` before
creating a download task; unsupported exchange/type/interval combinations must
fail closed. Do not treat documented API capability as proof that a symbol or
date range is actually available at runtime.

## Extracted pure contracts

- `decimal.mjs`: exact decimal parsing, comparison, equality and summation using
  BigInt coefficients and decimal scales. Financial values remain strings.
- `quality.mjs`: Bybit candle normalization, OHLC validation and fixed UTC-grid
  audit. The audit reports missing/duplicate/out-of-range timestamps and never
  fills or synthesizes records.
- `manifest.mjs`: validated per-dataset and bundle manifest builders. CSV
  SHA-256 is supplied by the caller and must describe the exact exported bytes.

These modules are pure domain utilities with no DOM, network, or provider
credentials. The existing historical Bundle still contains its legacy
orchestration and has not yet been fully migrated to call these contracts.
Migration and contract-level integration tests are the next step.

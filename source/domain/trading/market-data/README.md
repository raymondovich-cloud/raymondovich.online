# Market data

Market-data domain contracts, normalization rules and quality metadata.


Mark Price is a separate market-data type from Last Price. Bybit V5 Mark Price Kline rows contain timestamp and OHLC only; no volume fields are available. Mark Price datasets must retain source, interval, UTC range, completeness/duplicate/boundary checks and a CSV SHA-256 manifest. Do not mix Mark Price and Last Price series in one dataset.


## Shared market-data catalog

`catalog.js` is the domain source of truth for supported symbols, normalized
candle intervals, data families, exchange-specific endpoint identifiers,
native interval availability, event/snapshot modes, and known retention limits.
It contains no network calls or UI logic. Use `getDatasetCapability` before
creating a download task; unsupported exchange/type/interval combinations must
fail closed. Do not treat documented API capability as proof that a symbol or
date range is actually available at runtime.

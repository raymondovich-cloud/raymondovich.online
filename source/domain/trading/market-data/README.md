# Market data

Market-data domain contracts, normalization rules and quality metadata.


Mark Price is a separate market-data type from Last Price. Bybit V5 Mark Price Kline rows contain timestamp and OHLC only; no volume fields are available. Mark Price datasets must retain source, interval, UTC range, completeness/duplicate/boundary checks and a CSV SHA-256 manifest. Do not mix Mark Price and Last Price series in one dataset.

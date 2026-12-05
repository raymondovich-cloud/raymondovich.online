# Bybit Mark Price Downloader

## Scope

Protected administrator tool at `/#mark-price-downloader`. It downloads public BTCUSDT linear Mark Price Kline data from Bybit V5 directly in the browser. It is separate from the legacy Last Price downloader.

## Data contract

- Endpoint: `GET https://api.bybit.com/v5/market/mark-price-kline`
- Parameters: `category=linear`, `symbol=BTCUSDT`, `interval=15|60`, millisecond `start` and `end`, `limit=1000`.
- API rows contain timestamp and OHLC only. Do not add volume columns.
- API pages are traversed newest-to-oldest; output CSV rows are sorted oldest-to-newest.
- Requested range is half-open `[start, end)`; end is floored to the latest closed candle boundary.
- Supported periods: 7, 30 and 90 days; supported intervals: 15m and 1h.
- Missing bars are reported, never interpolated. Invalid rows are retained in a quarantine CSV.
- Each dataset has a JSON manifest with API/source metadata, UTC range, retrieval time, quality counts and SHA-256 of the CSV.

## Quality semantics

A dataset is complete only when received count equals expected count and missing, duplicate and invalid counts are all zero. Incomplete datasets remain inspectable/downloadable but are not labelled backtest-ready. The browser does not attempt to infer intrabar price paths.

## Sharing

The browser posts exactly two Mark Price datasets to the separate `/api/share/mark-price` route on the deployed `ai-sistem-treader-share` Worker. The existing `/api/share` six-dataset Last Price contract remains unchanged. Shared packages expire after 30 days. See [Market Data Share Worker operations](../../services/market-data-share/README.md) for production resources and deployment checks.

## Security and operations

No API keys are used. The browser makes public GET requests directly to Bybit; CORS, regional HTTP 403, rate-limit and network errors are surfaced without proxying or bypassing restrictions. The share endpoint stores public market data and generated manifests; anyone with the share URL may read the package until expiry.

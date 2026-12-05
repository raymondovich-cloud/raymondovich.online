# Bybit Historical Data Bundle

## Purpose and access
Protected administrator tool at `/#historical-data-bundle`, inside AI System Trader. It loads BTCUSDT USDT linear public market history directly from the user's browser. No API key, private endpoint, proxy, or GitHub Actions runner is involved.

## Data matrix
Five CSV datasets: Last Price 15m and 1h from `/v5/market/kline`; Mark Price 15m and 1h from `/v5/market/mark-price-kline`; Funding Rate events from `/v5/market/funding/history`. Requested candle range is UTC half-open `[start,end)`; candle end is floored to a closed 15m boundary. Funding events are retained at their actual settlement timestamps.

The 1h API series is independently downloaded and checked against aggregation of four 15m candles. Last and Mark 15m timestamp arrays are compared. Missing bars, duplicate timestamps, invalid OHLC/volume, out-of-range rows, 1h aggregation mismatches, and Last/Mark timestamp mismatches are reported. Funding cadence is observed, not inferred from a fixed historical interval.

## Output and sharing
Each dataset has an individual CSV and JSON manifest with endpoint, API version, UTC range, retrieval time, quality metrics, and CSV SHA-256. After all five datasets have loaded, the browser creates a single ZIP archive containing the five CSV files, five dataset manifests, and the bundle manifest. This download is local and does not depend on the share Worker.

The same package can also be stored by the Market Data Share Worker through `POST /api/share/history-bundle`. The Worker validates the exact five-dataset matrix and verifies each CSV hash. Shared links expire after 30 days and are public to anyone holding the link. If link creation fails because the Worker is unavailable or its deployed version lacks the route, the ZIP download remains available. Existing `/api/share` and `/api/share/mark-price` contracts remain unchanged.

## Network behavior
Bybit requests are direct browser GETs. CORS, HTTP 403, rate-limit, malformed responses, and network failures are surfaced. No proxy is used to bypass regional restrictions. The GitHub Actions historical loader remains a separate validation path; a successful browser download is still required before Stage 8 point 4 can be closed.


## Точность агрегации 1h

Проверка 1h против четырёх 15m свечей выполняется точной десятичной арифметикой над строковыми значениями Bybit. Для суммирования Base/Quote Volume и сравнения OHLC нельзя использовать JavaScript `Number`: двоичная погрешность на больших Quote Volume могла превышать допуск и ошибочно помечать корректные часовые свечи как invalid. В регрессионном тесте зафиксирован реальный вектор из пользовательского Bundle за 2026-11-29 13:00 UTC; прежний расчёт через `Number` давал `608236520.5593001` вместо `608236520.5593`.

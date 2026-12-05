# Bybit Historical Data Bundle

## Purpose and access
Protected administrator tool at `/#historical-data-bundle`, inside AI System Trader. It loads BTCUSDT USDT linear public market history directly from the user's browser. No API key, private endpoint, proxy, or GitHub Actions runner is involved.

## Data matrix
Five CSV datasets: Last Price 15m and 1h from `/v5/market/kline`; Mark Price 15m and 1h from `/v5/market/mark-price-kline`; Funding Rate events from `/v5/market/funding/history`. Requested candle range is UTC half-open `[start,end)`; candle end is floored to a closed 15m boundary. Funding events are retained at their actual settlement timestamps.

The 1h API series is independently downloaded and checked against aggregation of four 15m candles. Last and Mark 15m timestamp arrays are compared. Missing bars, duplicate timestamps, invalid OHLC/volume, out-of-range rows, 1h aggregation mismatches, and Last/Mark timestamp mismatches are reported. Funding cadence is observed, not inferred from a fixed historical interval.

## Output
Each dataset has an individual CSV and JSON manifest with endpoint, API version, UTC range, retrieval time, quality metrics, and CSV SHA-256. After all five datasets have loaded, the browser creates a single ZIP archive containing the five CSV files, five dataset manifests, and the bundle manifest. The user downloads the complete package as one ZIP file; each of the five datasets remains separately available as CSV and Manifest in the results list. Bundle link sharing is not part of the current UI.

## Network behavior
Bybit requests are direct browser GETs. CORS, HTTP 403, rate-limit, malformed responses, and network failures are surfaced. No proxy is used to bypass regional restrictions. The GitHub Actions historical loader remains a separate validation path; a successful browser download is still required before Stage 8 point 4 can be closed.

## Shared status-line styling
The dynamic status text in Market Data, Mark Price, and Historical Data Bundle uses the same muted gray `#aeb4bf` in its normal state. When a status message changes to an error, the existing `.bad` state may override that color to communicate the error. Each HTML tool entry point pins its stylesheet with a `?v=` cache key; when a stylesheet changes, update both its CSS header version and the matching HTML cache key. Frontend regression tests verify the three status color rules and the corresponding cache keys.

## Точность агрегации 1h

Проверка 1h против четырёх 15m свечей выполняется точной десятичной арифметикой над строковыми значениями Bybit. Для суммирования Base/Quote Volume и сравнения OHLC нельзя использовать JavaScript `Number`: двоичная погрешность на больших Quote Volume могла превышать допуск и ошибочно помечать корректные часовые свечи как invalid. В регрессионном тесте зафиксирован реальный вектор из пользовательского Bundle за 2026-11-29 13:00 UTC; прежний расчёт через `Number` давал `608236520.5593001` вместо `608236520.5593`.


## Выбор периода выгрузки

Пользователь выбирает один из периодов: 7, 30, 90 или 365 дней (12 месяцев). Значение проверяется в браузере как целое число в диапазоне 1–365; все пять наборов получают единый период `[start,end)` и продолжают загружаться постранично с учётом лимитов соответствующих Bybit V5 endpoints. Период 24 месяца намеренно не включён в интерфейс до успешной проверки 12-месячной базы по Stage 9.0. Это не утверждение о доступности всей истории на стороне Bybit: фактическое покрытие определяется только ответами API и проверкой выгруженного пакета.

## Встраивание в рабочую область

Bundle открывается внутри той же SPA-оболочки, что и Market Data и Mark Price: общий заголовок, iframe на всю доступную ширину и высоту, нижняя навигация. CSS-правила `.historical-bundle-shell` и `.historical-bundle-frame` находятся в `historical-data-bundle.css`. Версия `?v=` для этого файла в корневом `index.html` должна совпадать с версией в заголовке CSS: иначе браузер может использовать закэшированный файл без правил растягивания iframe, и инструмент выглядит как маленькая рамка в углу. Регрессионный тест проверяет совпадение cache key и наличие правил полноразмерной оболочки.

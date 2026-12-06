# Bybit Historical Data Bundle

## Purpose and access
Protected administrator tool at `/#historical-data-bundle`, inside AI System Trader. It loads BTCUSDT USDT linear public market history directly from the user's browser. No API key, private endpoint, proxy, or GitHub Actions runner is involved.

## Data matrix
Five required datasets: Last Price 15m and 1h from `/v5/market/kline`; Mark Price 15m and 1h from `/v5/market/mark-price-kline`; Funding Rate events from `/v5/market/funding/history`. Funding is an event stream, so the Bundle does not assign it an expected candle grid or claim historical event completeness; its manifest reports observed intervals and an `integrity_valid` flag for parse/duplicate/range checks. Up to eight optional datasets are added when available: Index Price and Premium Index Price 15m/1h, Open Interest 15m/1h, and Long/Short Account Ratio 15m/1h. Requested candle range is UTC half-open `[start,end)`; candle end is floored to a closed 15m boundary. Funding events are retained at their actual settlement timestamps.

The 1h API series for Last, Mark, Index and Premium Index is independently downloaded and checked against aggregation of four 15m candles. Last/Mark 15m timestamp arrays are compared; Last/Index and Last/Premium alignment is also recorded when optional data is available. Missing bars, duplicate timestamps, invalid OHLC/volume, out-of-range rows, 1h aggregation mismatches, and Last/Mark timestamp mismatches are reported. Funding cadence is observed, not inferred from a fixed historical interval.

## Output
Each dataset has an individual CSV and JSON manifest with endpoint, API version, UTC range, retrieval time, quality metrics, and CSV SHA-256. After the five required datasets and both required current snapshots have loaded, the browser creates a ZIP archive with one CSV and one individual manifest per included dataset, two snapshot JSON files, and the bundle manifest. With all 13 datasets available the archive contains 29 files; if optional endpoints fail, the archive is smaller and those failures are listed in `optional_failures`. The user downloads the complete package as one ZIP file; each included dataset remains separately available as CSV and Manifest in the results list. Bundle link sharing is not part of the current UI.

## Network behavior
Bybit requests are direct browser GETs. CORS, HTTP 403, rate-limit, malformed responses, and network failures are surfaced. No proxy is used to bypass regional restrictions. The GitHub Actions historical loader remains a separate validation path. For Stage 9.0, the browser Bundle is the acquisition path for the five required market-data datasets and the two explicitly current metadata snapshots; optional extras do not replace or gate the five required datasets. Completeness and authenticity must still be audited from the downloaded archive and its manifests.

## iOS date-field sizing

The date-range controls use a single-column grid on narrow screens. Each field is width-constrained, and native date-input appearance is normalized with `appearance: none` plus a 16px font size to prevent iOS Safari intrinsic control sizing from extending beyond the card. The stylesheet cache key in both the root SPA and iframe entry point must match the CSS version.

## Shared status-line styling
The dynamic status text in Market Data, Mark Price, and Historical Data Bundle uses the same muted gray `#aeb4bf` in its normal state. When a status message changes to an error, the existing `.bad` state may override that color to communicate the error. Each HTML tool entry point pins its stylesheet with a `?v=` cache key; when a stylesheet changes, update both its CSS header version and the matching HTML cache key. Frontend regression tests verify the three status color rules and the corresponding cache keys.

## Точность агрегации 1h

Проверка 1h против четырёх 15m свечей выполняется точной десятичной арифметикой над строковыми значениями Bybit. Для суммирования Base/Quote Volume и сравнения OHLC нельзя использовать JavaScript `Number`: двоичная погрешность на больших Quote Volume могла превышать допуск и ошибочно помечать корректные часовые свечи как invalid. В регрессионном тесте зафиксирован реальный вектор из пользовательского Bundle за 2026-11-29 13:00 UTC; прежний расчёт через `Number` давал `608236520.5593001` вместо `608236520.5593`.


## Выбор произвольного диапазона

Интерфейс принимает дату начала и дату окончания как календарные даты UTC. Дата окончания включительна для пользователя; в запросах и manifest она преобразуется в полуоткрытый интервал `[start,end)`, где `start` — 00:00:00 UTC выбранной даты начала, а `end` — 00:00:00 UTC следующего дня после выбранной даты окончания. Таким образом, все включённые наборы получают одинаковые границы. Выгружаются только полностью завершённые календарные дни UTC: текущий день выбрать как дату окончания нельзя.

Период не ограничен пресетами 7/30/90/365 дней или жёстким лимитом в 365 дней. Это не гарантирует, что Bybit хранит весь запрошенный диапазон. Фактическое покрытие определяется ответами API, количеством ожидаемых свечей, пропусками, дублями и проверками качества. История Funding Rate возвращается как реальные события начисления; отсутствие события не интерпретируется как пропуск свечи. Данные не синтезируются и не дополняются. Для диапазонов до запуска BTCUSDT или за пределами доступной истории API ожидаемые свечи будут отсутствовать и набор не будет отмечен как полный.

## Instrument Metadata и Risk Limit snapshots

При каждом успешном построении Bundle браузер дополнительно запрашивает:

- `GET /v5/market/instruments-info?category=linear&symbol=BTCUSDT&limit=1000`;
- `GET /v5/market/risk-limit?category=linear&symbol=BTCUSDT` с обработкой `nextPageCursor`, если API вернёт следующую страницу.

Официальная документация: [Get Instruments Info](https://bybit-exchange.github.io/docs/v5/market/instrument) и [Get Risk Limit](https://bybit-exchange.github.io/docs/v5/market/risk-limit). Оба endpoint являются текущими справочными API. Они не принимают исторический `startTime`/`endTime` для получения состояния на выбранные даты. Поэтому файлы `instrument-metadata.json` и `risk-limit.json` — **снимки на момент выгрузки**, а не исторические значения за весь выбранный диапазон. Они не доказывают, какие tickSize, qtyStep, leverage filters или Risk Limit tiers действовали в прошлом. В каждом файле фиксируются endpoint, категория, символ, API V5, время получения, исходные ответы Bybit и явное поле `historical_values_for_requested_range: false`.

Для каждого снимка в Bundle manifest фиксируется SHA-256. Невозможность получить или проверить любой из двух снимков прерывает построение полного ZIP, чтобы пакет не выглядел полным при отсутствии обязательных метаданных. Для исторической реконструкции параметров нужны архивные датированные снимки, сохранённые в соответствующие даты; текущие endpoints не заменяют такой архив.

## Состав ZIP и контроль целостности

ZIP содержит пять обязательных наборов и до восьми дополнительных: для каждого включённого набора создаются CSV и индивидуальный JSON manifest. Также включаются `instrument-metadata.json`, `risk-limit.json` и `BTCUSDT_historical_bundle_manifest.json`. При доступности всех 13 наборов ZIP содержит 29 файлов; при ошибках optional endpoints архив содержит только доступные наборы, а причины отказа фиксируются в `optional_failures`.

Bundle manifest хранит выбранный UTC-интервал, метрики качества каждого включённого набора, Last/Mark timestamp alignment, дополнительное выравнивание Last с Index/Premium Index, сведения о текущих snapshots и SHA-256 всех CSV, индивидуальных manifests и snapshot JSON. Сам Bundle manifest не включает собственный хэш, чтобы избежать циклической зависимости. Каждый включённый CSV можно скачать отдельно из списка результатов. Общий ZIP остаётся единым способом получить весь доступный комплект вместе со снимками.


## Встраивание в рабочую область

Bundle открывается внутри той же SPA-оболочки, что и Market Data и Mark Price: общий заголовок, iframe на всю доступную ширину и высоту, нижняя навигация. CSS-правила `.historical-bundle-shell` и `.historical-bundle-frame` находятся в `historical-data-bundle.css`. Версия `?v=` для этого файла в корневом `index.html` должна совпадать с версией в заголовке CSS: иначе браузер может использовать закэшированный файл без правил растягивания iframe, и инструмент выглядит как маленькая рамка в углу. Регрессионный тест проверяет совпадение cache key и наличие правил полноразмерной оболочки.


## Расширение Bundle: Index, Premium Index, Open Interest и Long/Short Ratio

Версия Bundle 1.3.0 сохраняет прежние пять обязательных исторических наборов и добавляет до восьми дополнительных (до 13 всего), не создавая нового инструмента и не меняя торговое ядро.

### Исторические наборы

- Last Price: 15m и 1h — `/v5/market/kline`;
- Mark Price: 15m и 1h — `/v5/market/mark-price-kline`;
- Index Price: 15m и 1h — `/v5/market/index-price-kline`;
- Premium Index Price: 15m и 1h — `/v5/market/premium-index-price-kline`;
- Funding Rate — `/v5/market/funding/history`, реальные события;
- Open Interest: 15m и 1h — `/v5/market/open-interest`;
- Long/Short Account Ratio: 15m и 1h — `/v5/market/account-ratio`.

Open Interest и Account Ratio загружаются независимо для каждого интервала с использованием `startTime`, `endTime`, лимита страницы и `nextPageCursor`. Дубли, невалидные значения, записи вне диапазона и отсутствующие временные точки отражаются в индивидуальном manifest. Для Open Interest проверяются неотрицательные `openInterest` и `singleOpenInterest`; для Account Ratio — значения `buyRatio` и `sellRatio` в диапазоне [0,1]. Эти показатели не объединяются с OHLC-свечами и не используются как замена цене.

Для Index и Premium Index используется тот же OHLC-контракт, что для Mark Price: проверка OHLC, временной сетки и независимой 1h серии против агрегации четырёх 15m свечей. Last/Mark timestamp alignment остаётся отдельной обязательной проверкой; дополнительно manifest содержит временное выравнивание Last с Index и Premium Index. Несовпадение не исправляется и не маскируется.

### Архив

ZIP содержит до 13 CSV и до 13 индивидуальных JSON manifests, два текущих snapshot JSON и общий Bundle manifest — 29 файлов, если доступны все источники. Ошибки дополнительных endpoints перечисляются в `optional_failures`; они не отменяют выгрузку пяти обязательных наборов. Manifest Bundle schema version 3 сохраняет сведения о каждом включённом наборе и проверках timestamp alignment. SHA-256 рассчитывается для CSV, индивидуальных manifests и обоих snapshots; общий manifest не хэширует сам себя.

### Ограничения интерпретации

Open Interest и Long/Short Ratio — отдельные агрегированные рыночные наблюдения Bybit, а не данные конкретного аккаунта и не поток сделок/стакана. Значения не интерполируются. Проверка полноты использует ожидаемую сетку выбранного интервала; если доступная история начинается позже запрошенного диапазона, набор будет помечен неполным. Отсутствие исторических точек не доказывает нулевой Open Interest или нулевой перекос Long/Short.

Официальные контракты: [Index Price Kline](https://bybit-exchange.github.io/docs/v5/market/index-price-kline), [Premium Index Kline](https://bybit-exchange.github.io/docs/v5/market/premium-index-price-kline), [Open Interest](https://bybit-exchange.github.io/docs/v5/market/open-interest), [Long Short Ratio](https://bybit-exchange.github.io/docs/v5/market/long-short-ratio). Документация Bybit указывает максимум 1 000 строк для Kline, 200 для Open Interest и 500 для Account Ratio; Open Interest и Account Ratio используют cursor pagination. История Long/Short Ratio начинается не ранее 2020-07-20 согласно документации Bybit. Фактическое покрытие всё равно проверяется на каждом выгруженном диапазоне.


### Обязательные и дополнительные источники

Пять исходных наборов Stage 9.0 остаются обязательными: Last 15m/1h, Mark 15m/1h и Funding. Index, Premium Index, Open Interest и Long/Short Ratio — дополнительные источники. Ошибка HTTP/CORS/формата у дополнительного endpoint фиксируется в `optional_failures` общего manifest и не должна прерывать сбор пяти обязательных наборов. Доступные дополнительные наборы включаются в ZIP; если endpoint ответил корректно, но вернул неполную историю, такой набор включается с `quality.complete: false`. Отсутствие источника не заполняется синтетическими данными. Для каждого включённого набора создаётся собственная CSV и manifest.


Premium Index — знаковая величина и может быть отрицательной. Поэтому для Premium Index проверяется корректность десятичных значений и порядок OHLC, но не применяется условие `open > 0`, которое действует для Last/Mark/Index price. Отрицательные значения не должны автоматически маркироваться как invalid.


Premium Index — знаковая величина и может быть отрицательной. Поэтому для Premium Index проверяется корректность десятичных значений и порядок OHLC, но не применяется условие `open > 0`, которое действует для Last/Mark/Index price. Отрицательные значения не должны автоматически маркироваться как invalid.

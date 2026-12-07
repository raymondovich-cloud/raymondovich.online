# Historical Data Bundle v2 — техническая спецификация

**Статус:** спецификация утверждена; доменный каталог, чистые контракты decimal/quality/manifest/export/aggregation/sha256/consistency/panel, deterministic artifact builder, venue-isolated planner и bounded orchestrator реализованы; legacy Bybit BTCUSDT loader использует общие quality/manifest/export/panel contracts; browser smoke подтверждает mock integration и ZIP/SHA; Binance adapters, wiring planner/orchestrator в browser loader и multi-symbol UI ещё не реализованы  
**Версия спецификации:** 0.1.0  
**Дата сверки API-контрактов:** 2026-12-07  
**Целевой экран:** `/#historical-data-bundle`  
**Область:** публичные исторические и текущие рыночные данные Bybit V5 Linear и Binance USDⓈ-M Futures.

## 1. Цель и продуктовая граница

Свести сбор рыночных данных в один инструмент **Bundle** внутри AI System Trader. Bundle должен уметь:

1. выбрать одну или несколько торговых пар;
2. выбрать одну или обе биржи;
3. выбрать отдельные категории данных и доступные для них интервалы;
4. задать единый UTC-период;
5. скачать отдельный набор (CSV + manifest) либо сформировать общий ZIP;
6. показать прогресс и отдельный результат контроля качества для каждого набора.

Bundle — инструмент получения и проверки данных, не торговый интерфейс. Он не размещает ордера, не использует приватные торговые API и не хранит ключи бирж.

GitHub Actions остаётся средством CI/автоматизированных проверок, но не основным каналом доставки исторических данных на устройство пользователя. Получение публичных данных в пользовательском сценарии выполняется браузером напрямую с официального API биржи. Ошибки CORS, HTTP 403/451, rate limit и сетевые ограничения отображаются как ограничения источника/среды. Прокси, VPN-маршрутизация и обход географических ограничений не добавляются.

## 2. Зафиксированный scope

### 2.1 Биржи

- **Bybit V5, category=linear** — основной источник.
- **Binance USDⓈ-M Futures** — независимый дополнительный источник.

У каждой записи данных обязательны `exchange`, `market_type`, `symbol`, `data_type`, `interval` (если применимо) и исходный endpoint. Данные разных бирж никогда не сливаются, не заменяют друг друга и не используются для заполнения пропусков.

### 2.2 Торговые пары

Первоначальный watchlist:

- BTCUSDT
- ETHUSDT
- SOLUSDT
- XRPUSDT
- DOGEUSDT

Наличие инструмента подтверждается через актуальные публичные instrument/exchange-info endpoints при построении списка доступности. Нельзя считать пару доступной только потому, что она записана в локальном списке. Статус контракта, дата запуска и доступность каждого endpoint фиксируются отдельно.

### 2.3 Интервалы свечей

Фиксированный пользовательский список:

- 5m
- 15m
- 30m
- 1h
- 2h

Для Last, Mark, Index и Premium Index эти интервалы документированы у обеих бирж. API-кодеки преобразуют их в формат конкретного провайдера; доменная модель хранит только нормализованное имя интервала.

### 2.4 Каталог данных

| Тип | Содержимое | Интервалы / временная модель | Статус в Bundle |
|---|---|---|---|
| Last Price | OHLCV, base и quote volume | 5m, 15m, 30m, 1h, 2h | Основной исторический набор |
| Mark Price | OHLC без объёма | 5m, 15m, 30m, 1h, 2h | Основной исторический набор |
| Index Price | OHLC без объёма | 5m, 15m, 30m, 1h, 2h | Основной исторический набор |
| Premium Index | OHLC без объёма; значение может быть отрицательным | 5m, 15m, 30m, 1h, 2h | Основной исторический набор |
| Funding Rate | Реальные события ставки и времени начисления | Event stream, без искусственного интервала | Основной исторический набор |
| Open Interest | Значения OI и единицы измерения провайдера | Нативные интервалы API | Дополнительный исторический набор |
| Long/Short Account Ratio | Доли long/short аккаунтов и исходный ratio | Нативные интервалы API | Дополнительный исторический набор |
| Basis | Базис/ставка базиса; Bybit ticker — snapshot, Binance имеет историческую серию | Binance: 5m, 15m, 30m, 1h, 2h и более; последние 30 дней | Дополнительный исторический набор Binance; Bybit — snapshot |
| Taker Buy/Sell Volume | Агрегированные buyVol, sellVol и buySellRatio | Binance: 5m, 15m, 30m, 1h, 2h и более; последние 30 дней | Дополнительный исторический набор Binance; Bybit эквивалент требует отдельной проверки |
| Trades / AggTrades | Отдельные публичные сделки или агрегированные сделки | Event stream | Не включать в первый релиз без отдельного аудита глубины и объёма |
| Order Book | Снимки стакана | Snapshot, не свечной ряд | Только текущий снимок; историческая глубина требует отдельного непрерывного сборщика |
| Liquidations | События ликвидаций | Историческая глубина зависит от доступного API/архива | Не обещать полную историю; сначала проверить официальные источники |
| Ticker | Текущие цены, 24h статистика и доступные поля | Snapshot | Диагностический снимок, не исторический ряд |
| Instrument Metadata | Статус, launch time, tickSize, qtyStep, фильтры | Snapshot на время получения | Обязательный снимок по каждому выбранному символу |
| Risk / Leverage Limits | Доступные публичные risk tiers / leverage brackets | Snapshot, если endpoint публичный | Только при подтверждённом публичном доступе; иначе явно unavailable |

Последние категории не должны автоматически попадать в обязательную историческую матрицу. Сначала подтверждаются endpoint, глубина истории, семантика и возможность воспроизводимого аудита. Наличие текущего snapshot не доказывает историческое состояние.

## 3. Матрица фактической поддержки интервалов

Интервалы в таблице отражают документированные контракты API, а не уже проведённый эмпирический аудит каждого символа. Перед загрузкой интерфейс всё равно должен получить и проверить фактическую доступность.

| Тип данных | Bybit V5 Linear | Binance USDⓈ-M | Ограничение |
|---|---|---|---|
| Last / Mark / Index / Premium OHLC | 5m, 15m, 30m, 1h, 2h | 5m, 15m, 30m, 1h, 2h | Запрашиваются напрямую у соответствующих endpoints |
| Funding Rate | События | События | Сохранять реальные timestamps; интервал может меняться по символу и во времени |
| Open Interest | 5m, 15m, 30m, 1h, 4h, 1d | 5m, 15m, 30m, 1h, 2h, 4h, 6h, 12h, 1d | Binance REST history доступна только за последний месяц |
| Long/Short Account Ratio | 5m, 15m, 30m, 1h, 4h, 1d | 5m, 15m, 30m, 1h, 2h, 4h, 6h, 12h, 1d | Binance Global Account Ratio доступна за последние 30 дней |

Важные следствия:

- Bybit Open Interest и Account Ratio не имеют нативного интервала 2h. Bundle не должен показывать для них 2h как прямой API-набор и не должен синтезировать 2h из соседних значений.
- Binance Open Interest Statistics и Global Long/Short Account Ratio ограничены последним месяцем/30 днями. Они не могут считаться 12- или 24-месячной историей.
- Bybit Long/Short Account Ratio описывает доли держателей позиций. Binance Global Long/Short Account Ratio имеет собственное определение провайдера. Сохранять исходные поля и семантику раздельно; не выдавать показатели за идентичные.
- Funding — последовательность реальных событий, а не равномерная временная сетка. Не интерполировать ставки и не выводить исторический funding interval из текущего snapshot.

## 4. Правила выбора и пользовательский сценарий

### 4.1 Форма выбора

Единая страница Bundle содержит следующие независимые блоки:

1. **Биржа:** Bybit, Binance, обе.
2. **Пары:** пять независимых переключателей и действия «Выбрать все» / «Снять выбор».
3. **Категории данных:** независимые переключатели типов данных.
4. **Интервалы:** для каждой категории отображать только интервалы, которые поддерживает выбранная биржа. Для выбора обеих бирж показывать разницу доступности, а не скрывать её.
5. **Период:** начало и конец в UTC; диапазон передаётся как полуоткрытый `[start, end)`. Для свечей выбираются только полностью закрытые интервалы.
6. **Оценка задания:** число наборов, ожидаемое количество точек/строк, число страниц API и ориентировочный размер архива, если его можно рассчитать без ложной точности.
7. **Действия:** «Скачать выбранный набор» для единичного задания и «Собрать Bundle» для пакетного задания.

Выбор всех пяти пар не должен принудительно выбирать все типы данных. Выбор всех типов данных не должен заставлять пользователя загружать обе биржи.

### 4.2 Единица задания

Каждый набор — независимая задача с ключом:

`exchange / market_type / symbol / data_type / interval / start / end`

Состояния задачи:

- `queued`
- `downloading`
- `validating`
- `ready`
- `partial`
- `failed`
- `cancelled`

Ошибка одного optional набора не должна стирать уже успешно загруженные наборы. Пакетный manifest обязан перечислить успехи, неполные наборы и ошибки отдельно.

### 4.3 Экспорт

**Отдельный набор:** CSV и индивидуальный JSON manifest.

**Общий Bundle:** ZIP с отдельными CSV и manifest для каждого набора, snapshots и общим manifest.

Рекомендуемая структура архива:

```
<EXCHANGE>/
  <SYMBOL>/
    <DATA_TYPE>/
      <INTERVAL>/
        data.csv
        manifest.json
    snapshots/
      instrument-metadata.json
      risk-limit.json
bundle-manifest.json
```

Имя архива должно включать выбранные биржи и диапазон. Не включать пользовательские секреты, токены или персональные данные.

## 5. Нормализованный контракт данных

Общие поля каждой строки:

- `timestamp` — ISO-8601 UTC;
- `timestamp_ms` — исходная временная метка в миллисекундах;
- `exchange`;
- `market_type` (например, `linear` / `usdm`);
- `symbol`;
- `data_type`;
- `interval` — null для event streams;
- исходные значения в десятичной строковой форме.

Специфические поля не теряются при нормализации:

- Last OHLCV: `open, high, low, close, base_volume, quote_volume`;
- Mark/Index/Premium: `open, high, low, close`, без выдуманных объёмов;
- Funding: `funding_rate`, `funding_time`, исходные дополнительные поля провайдера, если есть;
- Open Interest: `open_interest`, `open_interest_value` и единица измерения, если источник предоставляет;
- Long/Short: исходные `long/buy`, `short/sell`, `ratio` и семантическая подпись источника.

Числа цены, объёма, funding и ratio сохраняются строками и проверяются точной десятичной арифметикой. JavaScript `Number` не применяется для финансовых сравнений и суммирования.

## 6. Получение данных и устойчивость

### 6.1 Прямые адаптеры

Разделить транспорт и нормализацию:

- `BybitV5PublicAdapter` — только публичные GET endpoints Bybit V5;
- `BinanceUsdmPublicAdapter` — только публичные GET endpoints Binance USDⓈ-M;
- `DatasetPlanner` — строит список независимых задач по выбору пользователя;
- `DownloadOrchestrator` — очередь, ограниченная параллельность, прогресс, отмена;
- `DatasetValidator` — единые проверки качества;
- `ManifestBuilder` — индивидуальные manifests и общий manifest;
- `BundleExporter` — CSV и ZIP.

Адаптер отвечает за особенности пагинации, лимитов, endpoint и raw response. Общие правила качества не должны дублироваться в каждом адаптере.

### 6.2 Пагинация и rate limits

- Использовать documented page limits и pagination semantics каждого endpoint.
- Проверять движение курсора/временной границы; повтор одного cursor или отсутствие продвижения — ошибка.
- Ограничивать параллелизм; начальная консервативная настройка — максимум два активных запроса на одну биржу, с централизованным pacing.
- Для timeout, 429 и временных 5xx использовать ограниченные повторы с exponential backoff и учитывать `Retry-After` / заголовки лимитов, если присутствуют.
- Не повторять бесконечно 4xx. 403/451 показывать как блокировку/ограничение среды.
- Не запускать одновременно неограниченное число запросов по всем парам и всем категориям.
- Прогресс рассчитывать по завершённым страницам/задачам и показывать отдельно по каждому набору; не маскировать неизвестный объём как точный процент.

### 6.3 Отмена и восстановление

Отмена прекращает новые запросы и оставляет уже полученные результаты доступными. Неполный набор получает `partial`/ `cancelled` и не помечается как complete. Автоматическое возобновление возможно только при сохранённом cursor/checkpoint с проверкой исходного диапазона и без повторного смешивания результатов.

### 6.4 Ограничение браузерной памяти

Текущий ZIP builder собирает весь архив в памяти в виде единого `Uint8Array`, использует ZIP32 и не сжимает файлы. Это не подходит без измерений для одновременной выгрузки всех пяти пар, нескольких лет 5m и всех типов данных, особенно на iPhone.

Поэтому до реализации полного multi-select ZIP требуется отдельный spike:

1. измерить фактический размер CSV и пиковое потребление памяти на типовых и максимальных диапазонах;
2. проверить ограничения iOS Safari и desktop browsers;
3. проверить ZIP32 лимиты на размер файла/архива и число записей;
4. определить безопасный предел пакетного экспорта.

Не заявлять поддержку неограниченного «всё сразу». До подтверждения потокового экспорта пакет должен либо укладываться в проверенный лимит, либо предлагать экспорт отдельных наборов/небольших пакетов. Не добавлять стороннюю ZIP-библиотеку без обоснования и отдельного решения.

## 7. Проверки качества

### 7.1 Свечные ряды

Для каждого набора:

- timestamps уникальны, строго возрастают и принадлежат `[start, end)`;
- timestamps выровнены по выбранной временной сетке;
- подсчитаны ожидаемые точки, полученные строки, пропуски, дубли, invalid и out-of-range;
- OHLC invariant: `high >= max(open, close)`, `low <= min(open, close)`, `high >= low`;
- Last volume неотрицателен;
- Premium Index может быть отрицательным;
- Mark/Index/Premium не получают полей объёма, которых нет в ответе API.

Для более крупных интервалов, если загружены исходные младшие интервалы, выполняется независимая проверка агрегации. Агрегация служит контрольной проверкой и не заменяет/не дополняет исходный прямой набор. Суммы объёмов Last Price выполняются точно.

### 7.2 Event и sampled series

- Funding проверяется по корректности десятичной ставки, уникальности событий, сортировке и границам диапазона. Пропуски не рассчитываются по свечной сетке.
- Open Interest проверяется на корректность числовых значений, единиц и уникальность timestamp.
- Long/Short проверяется по диапазонам и согласованности исходных полей; провайдерские определения остаются раздельными.
- Нативные интервалы sampled series не интерполируются и не ресемплируются без отдельного протокола.

### 7.3 Сопоставление пяти пар

Для выбранного сравнительного panel внутри каждой биржи:

- все пять символов должны иметь одинаковые выбранные обязательные семейства данных и одинаковый заявленный UTC-диапазон;
- фактический общий диапазон определяется пересечением подтверждённого покрытия;
- общий период сокращается для всех символов/серий до общего непрерывного пересечения;
- внутренние разрывы не заполняются; если непрерывный общий сегмент нельзя доказать, panel помечается непригодным;
- отдельные календари сегментов для каждого символа не выдаются за общий panel.

Одиночная выгрузка одного символа остаётся самостоятельным артефактом и не обязана притворяться пятисимвольной панелью. Покрытие Bybit и Binance определяется независимо; одна биржа не обрезается по истории другой без отдельной задачи cross-venue comparison.

## 8. Manifest и воспроизводимость

Индивидуальный manifest должен включать:

- schema version;
- exchange, market type, symbol, data type, interval;
- endpoint и параметры запроса без секретов;
- requested `[start, end)` и фактические min/max timestamps;
- retrieval timestamp;
- page count, row count, expected count (если определим), missing, duplicate, invalid, out-of-range;
- completeness/status;
- CSV SHA-256;
- ограничения глубины истории и провайдерские особенности.

Bundle manifest должен включать выбранные параметры, версии схемы/адаптеров, все индивидуальные manifests, результаты общей проверки покрытия, optional failures, snapshots и SHA-256 каждого файла. Сам общий manifest не включает собственный хэш; его хэш фиксируется отдельно после сборки архива или в сопровождающем отчёте.

Хэши доказывают неизменность конкретных байтов после получения, но сами по себе не доказывают полноту или безошибочность источника.

## 9. Snapshots и ограничения исторической реконструкции

Для каждого выбранного символа сохранять отдельные текущие снимки Instrument Metadata и доступных публичных Risk/Leverage Limits:

- Bybit: `instruments-info` и публичный `risk-limit` endpoint;
- Binance: публичный `exchangeInfo` для фильтров инструмента. Приватные USER_DATA endpoints, требующие API key/signature, не вызываются из браузера.

Снимок всегда маркируется `snapshot_type=current_at_retrieval` и содержит `historical_values_for_requested_range=false`. Он не доказывает исторические tickSize, qtyStep, funding interval или risk tiers. Если нужный снимок недоступен, это отдельный статус; нельзя подменять его текущими значениями другого источника.

## 10. Архитектурная карта существующего кода

### Переиспользовать после выделения и тестирования

| Текущий файл | Существующая ответственность | План |
|---|---|---|
| `source/modules/historical-data-bundle/historical-data-bundle.js` | Bybit direct requests, пагинация, Decimal helpers, CSV, SHA-256, 1h aggregation, manifests, ZIP и UI orchestration | Источник алгоритмов для рефакторинга. Разделить на domain, adapters, orchestrator и UI; не расширять дальше как один монолит |
| `source/modules/historical-data-bundle/historical-data-bundle.test.mjs` | Тесты пагинации, ZIP, manifests, Decimal aggregation, Bybit auxiliary endpoints | Сохранить регрессии; расширить матрицами всех symbols/exchanges/intervals |
| `source/modules/historical-data-bundle/index.js` | SPA/iframe shell Bundle | Оставить как единственную оболочку инструмента |
| `tools/historical-data-bundle/index.html` | Форма дат, статусы, результаты и экспорт | Перестроить на динамическую матрицу выбора |
| `source/design-sistem/historical-data-bundle.css` | Стили Bundle | Расширять в рамках существующей дизайн-системы и mobile layout |
| `source/domain/trading/market-data/README.md` | Доменные правила типов данных и качества | Превратить в краткую ссылку на нормализованные контракты/quality rules |

### Использовать как источник совместимости, не копировать вслепую

| Текущий файл | Ограничение / назначение |
|---|---|
| `source/modules/mark-price-downloader/mark-price-downloader.js` | Отдельный Bybit Mark downloader. Нормализует OHLC через JavaScript Number; для финансовых значений его арифметику не переносить. Bundle уже содержит более точные Decimal helpers |
| `source/modules/market-data-downloader/market-data-downloader.js` | Старый Last Price loader на шесть комбинаций BTC/ETH/SOL × 15m/1h и отдельный share workflow. Использовать для сверки схемы/UX; не создавать параллельный pipeline |
| `services/trading-engine/src/market_data/models.py` | Python dataclass Candle с Decimal |
| `services/trading-engine/src/market_data/timeframes.py` | Нормализация интервалов и поиск пропусков |
| `services/trading-engine/src/market_data/data_quality.py` | OHLC, missing и cross-source quality semantics |
| `services/trading-engine/src/market_data/history_storage.py` | CSV schema / quality split |
| `services/trading-engine/src/exchange/bybit_reference_client.py`, `binance_reference_client.py` | Референсные public candle clients для движка; не считать готовыми адаптерами всех типов данных |
| `services/trading-engine/src/market_data/audit_cli.py` | Политика независимого сравнения бирж, не смешивать ряды |

### Интерфейс и маршрутизация

- `source/modules/bottom-navigation.js`: заменить три пункта на один пункт Bundle.
- `source/app/router.js`: оставить один canonical route `historical-data-bundle`; старые `market-data-downloader` и `mark-price-downloader` направлять на Bundle как compatibility aliases после миграции.
- `source/modules/ai-traders/ai-traders.js`: нижняя навигация рабочей области остаётся единой и содержит Bundle.
- `source/modules/market-data-downloader/`, `source/modules/mark-price-downloader/`, `tools/market-data-downloader/`, `tools/mark-price-downloader/` и их CSS удалять только после проверки всех импортов, маршрутов, ссылок, тестов и cache keys. Не удалять в рамках проектирования.
- `index.html`: удалить загрузку старых CSS только после удаления старых экранов и подтверждения регрессий.

### Уже выделенные модули

- `source/domain/trading/market-data/catalog.js` — capability metadata и native intervals.
- `decimal.mjs`, `quality.mjs`, `manifest.mjs`, `export.mjs`, `aggregation.mjs`, `sha256.mjs`, `consistency.mjs`, `panel.mjs` — чистые domain contracts без DOM и network.
- `source/modules/historical-data-bundle/panel-adapter.mjs` — адаптация legacy item contract к candle panel audit.
- `source/modules/historical-data-bundle/bundle-artifact.mjs` — manifest, quality diagnostics, exact SHA-256 index и ZIP32 assembly без DOM/network.
- `historical-data-bundle.js` — текущий Bybit BTCUSDT transport/pagination и UI composition; он ещё не является тонкой UI-only оболочкой.

### Следующие границы после bounded adapter validation

- `source/infrastructure/exchanges/bybit-v5-public.mjs` — Bybit-specific transport, endpoint codec и pagination.
- `source/infrastructure/exchanges/binance-usdm-public.mjs` — отдельный Binance-specific adapter.
- `source/modules/historical-data-bundle/download-planner.mjs` — чистое построение стабильного списка задач из выбора пользователя и подтверждённой symbol availability.
- `source/modules/historical-data-bundle/download-orchestrator.mjs` — очередь, pacing, bounded retries, cancellation, progress и per-dataset result state.
- `historical-data-bundle.js` — после миграции останется DOM/UI composition.

Это целевая карта, не перечень уже реализованных адаптеров/planner/orchestrator. Сначала проверяются отдельные provider contracts и короткие реальные выборки. Не создавать общий универсальный HTTP-клиент, пока реальные контракты двух адаптеров не показывают повторяемую потребность.
## 11. План реализации после утверждения спецификации

1. **Inventory / contract freeze:** проверить текущие импорты, маршруты, cache keys, CSS, Worker/share contracts и текущие тесты. Зафиксировать API capability matrix по каждому endpoint.
2. **Pure domain extraction:** вынести catalog, Decimal-safe normalization, quality checks и manifest schema; сохранить существующие тестовые векторы.
3. **Bybit adapter expansion:** все пять символов, четыре OHLC family, пять интервалов, funding, OI и account ratio с их нативными интервалами; snapshots по каждому символу.
4. **Binance USDⓈ-M adapter:** те же типы, где есть эквивалентный endpoint; OI/L-S ограничить реальной доступностью последних 30 дней; различия семантики не скрывать.
5. **Planner / orchestration:** выбор отдельных/множественных пар, категорий и бирж; pacing, retries, cancel, progress и per-dataset result state.
6. **Export:** отдельные CSV/manifest и проверенный пакетный ZIP с лимитами памяти/размера.
7. **Single-tool UI:** один пункт Bundle, compatibility redirects для старых маршрутов, удаление дублирующих инструментов только после тестов.
8. **Empirical validation:** реальные запросы по каждой комбинации на коротком диапазоне; затем глубина истории и полнота; не обозначать исторический набор complete до проверки.

Переход между пунктами — по результатам тестов и аудита. Сначала не выполнять массовую многолетнюю выгрузку всех символов: сначала bounded probe и малый реальный набор.

## 12. Критерии приёмки

- Все пять пар доступны для выбора, но фактический статус подтверждается биржевыми метаданными.
- Bybit и Binance имеют независимые адаптеры и изолированные результаты.
- Пользователь может скачать один dataset или пакет выбранных dataset.
- Интервалы отображаются по capability конкретной биржи/категории.
- Нативно отсутствующий интервал (например Bybit OI 2h) не подделывается.
- Funding хранится как event stream.
- Все данные сохраняются без float-искажений; Decimal-safe проверки имеют эталонные тесты.
- Пропуски, дубли, invalid rows и ошибки источника видны в UI и manifest; нет synthetic fill.
- Все CSV и manifests имеют SHA-256; архив проверяется тестом чтения и контрольных сумм.
- Большие ZIP не запускаются без проверенного ограничения памяти и размера.
- Старые два инструмента больше не показываются в нижней навигации; их маршруты не дают 404.
- Supabase Auth, RLS, Edge Functions, Worker contracts и Python trading engine не меняются без отдельного согласования.
- Ни один пользовательский ключ Bybit/Binance не нужен для публичной выгрузки; приватные endpoints не вызываются.
- CI, frontend tests и Python regression tests проходят.

## 13. Официальные API-ссылки для контрактов

### Bybit V5

- [Get Kline](https://bybit-exchange.github.io/docs/v5/market/kline)
- [Get Mark Price Kline](https://bybit-exchange.github.io/docs/v5/market/mark-kline)
- [Get Index Price Kline](https://bybit-exchange.github.io/docs/v5/market/index-kline)
- [Get Premium Index Kline](https://bybit-exchange.github.io/docs/v5/market/premium-index-kline)
- [Get Funding Rate History](https://bybit-exchange.github.io/docs/v5/market/history-fund-rate)
- [Get Open Interest](https://bybit-exchange.github.io/docs/v5/market/open-interest)
- [Get Long Short Ratio](https://bybit-exchange.github.io/docs/v5/market/long-short-ratio)
- [Get Instruments Info](https://bybit-exchange.github.io/docs/v5/market/instrument)
- [Get Risk Limit](https://bybit-exchange.github.io/docs/v5/market/risk-limit)

### Binance USDⓈ-M Futures

- [Market Data REST API](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api)
- [Kline/Candlestick Data](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data)
- [Mark Price Kline](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Mark-Price-Kline-Candlestick-Data)
- [Index Price Kline](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Index-Price-Kline-Candlestick-Data)
- [Premium Index Kline](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Premium-Index-Kline-Data)
- [Funding Rate History](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Get-Funding-Rate-History)
- [Open Interest Statistics](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Open-Interest-Statistics)
- [Long/Short Ratio](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Long-Short-Ratio)

API contracts and availability must be rechecked before implementation because exchanges can change endpoint limits, data retention and symbol status.


## 14. Bounded capability probe (implemented, execution pending)

Первый эмпирический этап вынесен в read-only скрипт
`tools/research_results/probe_bundle_api_capabilities.py` и workflow
`.github/workflows/bundle-api-capability-probe.yml`.

Объём проверки:

- 2 независимых источника: Bybit V5 Linear и Binance USDⓈ-M;
- 5 символов: BTCUSDT, ETHUSDT, SOLUSDT, XRPUSDT, DOGEUSDT;
- 4 свечных семейства: Last, Mark, Index, Premium Index;
- 5 интервалов: 5m, 15m, 30m, 1h, 2h;
- 2 временные точки на комбинацию: недавняя (примерно 6 часов до запуска) и историческая (примерно 90 дней до запуска);
- актуальные Instrument Metadata по каждому символу;
- последние 2 доступных Funding events по каждому символу.

Плановый объём — 412 HTTP GET-запросов: 400 свечных выборок, 2 metadata-запроса и 10 Funding-запросов. Запросы последовательные, с паузой 200 мс, тайм-аутом 15 секунд и без автоматических повторов. Используются только публичные endpoints: без ключей, прокси и попыток обхода региональных ограничений.

Артефакт workflow: `bundle-api-capability-report.json`. Для каждой выборки сохраняются HTTP/provider status, задержка, количество строк, границы timestamps и текст ошибки. Статусы `empty`, `provider_error`, `http_error`, `transport_error` и `unexpected_shape` не трактуются как подтверждённая поддержка.

**Ограничение доказательности:** успешный ответ на двух временных точках подтверждает только доступность endpoint для конкретного символа/интервала из конкретной среды в момент запроса. Он не подтверждает полноту, непрерывность, глубину хранения, отсутствие пропусков или качество исторического ряда. Эти проверки выполняются отдельным этапом на реальной выгрузке.

**Фактический результат первого запуска (2026-12-07):** workflow [run 47777669859](https://github.com/raymondovich-cloud/raymondovich.online/actions/runs/47777197725) завершился успешно как программная задача и загрузил artifact `bundle-api-capability-report` (ID `16041790876`). При этом все запросы к биржевым API были отклонены:

| Источник | Проверки в отчёте | Ответы | Тело ответа |
|---|---:|---:|---|
| Bybit V5 | 210 | HTTP 403 | CloudFront сообщает, что доступ заблокирован для страны runner |
| Binance USDⓈ-M | 210 | HTTP 451 | API сообщает об ограничении доступа из текущей локации |

Итого: 420 записей проверок, соответствующих 412 HTTP GET-запросам. Пять offline unit tests для классификации ответов прошли; workflow завершился `success`. Ни одна пара, свечная комбинация или Funding endpoint эмпирически не подтверждены этим запуском. Это **не означает, что биржи не располагают данными**: runner не получил доступ из-за географических ограничений. Обходить эти ограничения нельзя. Повторять тот же запуск из той же среды без изменения разрешённой среды бессмысленно.

SHA-256 ZIP artifact: `a67071147377931d8411e3986dcbcdc8d1ee1630b297b6d996dbe64fa749afbc`.  
SHA-256 JSON report: `9180396cf0f462f26e2c565d53011e826b47d1fed5a88a33c92ea912de7babef`.

Capability matrix остаётся **не подтверждённой**. Реализация чистых доменных контрактов и адаптеров может продолжаться без массовых запросов. До эмпирической проверки из разрешённой пользователем и биржами среды нельзя утверждать фактическую доступность источников или запускать массовую выгрузку Binance/Bybit. Прокси и обход географических ограничений не используются.


## 15. Фактический прогресс реализации

**Срез на 2026-12-07.** Создан первый чистый доменный модуль
`source/domain/trading/market-data/catalog.js`:

- единый список пяти целевых символов;
- нормализованный список интервалов 5m/15m/30m/1h/2h и API-коды двух бирж;
- capability-описания четырёх основных candle families;
- funding как event stream;
- нативные интервалы Bybit Open Interest и Long/Short без искусственного 2h;
- ограничение 30 дней для Binance Open Interest, Global Long/Short, Basis и Taker Buy/Sell;
- различение Bybit Basis snapshot и Binance Basis historical series;
- функция `getDatasetCapability`, которая закрывает неподдерживаемые комбинации.

Существующий Bybit BTCUSDT Bundle подключён к каталогу только для своего текущего
набора 15m/1h и вспомогательных endpoints. Его пользовательское поведение не
расширено. Это промежуточный шаг консолидации, а не готовая multi-exchange
реализация.

Добавлены unit tests каталога и их запуск в CI. Следующая реализационная задача —
вынести нормализацию/проверки/manifest в чистые доменные функции, затем строить
отдельные публичные API adapters Bybit и Binance с contract tests. Полноценный
браузерный capability probe и реальные короткие выборки должны выполняться
непосредственно из разрешённой среды пользователя; GitHub runner не используется
как транспорт к биржам.


## 16. Извлечение чистых доменных контрактов (2026-12-07)

Добавлены независимые от DOM и сети модули:

- `source/domain/trading/market-data/decimal.mjs` — точная десятичная арифметика на BigInt.
- `source/domain/trading/market-data/quality.mjs` — нормализация Bybit candle row, OHLC-инварианты и аудит фиксированной UTC-сетки без заполнения пропусков.
- `source/domain/trading/market-data/manifest.mjs` — валидируемые builders dataset/bundle manifest; SHA-256 передаётся только после вычисления над точными экспортируемыми байтами.

Для них добавлен `core.test.mjs` с проверками точности, отрицательного Premium Index, OHLC, пропусков/дублей/out-of-range и manifest. CI включает syntax checks и этот тестовый набор.

**Ограничение текущего шага:** существующий монолитный `historical-data-bundle.js` ещё не переведён на новые функции. Это намеренно отделено от извлечения чистых контрактов: следующий шаг — поочерёдно заменить в legacy loader дублирующие реализации и подключить builders, сохранив текущие CSV/Manifest контракты. До этой миграции новые модули не считаются источником истины для фактической выгрузки.


## 17. Подключение чистых контрактов к legacy Bundle (2026-12-07)

Текущий Bybit BTCUSDT loader переведён на общие доменные функции:

- Decimal parsing/comparison/sum/equality теперь делегируются `decimal.mjs`; вход типа JavaScript `Number` отклоняется, так как исходная точность могла быть потеряна до проверки.
- Candle OHLC и Last Price volume quality нормализуются через `normalizeBybitCandle` из `quality.mjs`.
- Проверка ожидаемой UTC-сетки свечей выполняется через `auditTimestampGrid`; пропуски не заполняются.
- Каждый legacy dataset manifest проходит `buildDatasetManifest`, включая UTC range, row count и SHA-256. Старые поля сохранены для совместимости, новые нормализованные поля добавлены.
- Bundle index дополнительно проходит `buildBundleManifest`; прежняя структура bundle manifest сохранена, добавлены dataset_count и failures.

Legacy CSV columns, filenames, ZIP entry layout, download workflow, Bybit-only BTCUSDT scope and existing snapshots remain unchanged.

**Ограничение:** интеграция покрывает текущие candle/funding/OI/L-S выгрузки, но не означает готовность Bundle v2. Нет Binance adapters, пятисимвольного UI, пяти интервалов и multi-exchange planner. Полный regression CI должен пройти на актуальном commit перед следующим шагом.


### Дополнение к Manifest для Funding events

Funding — event stream без фиксированной candle grid. Отсутствие дублей и некорректных ставок подтверждает только integrity полученных событий, но не полноту исторического покрытия. Поэтому общий `quality.complete` для Funding остаётся `false`, пока полнота не подтверждена отдельным проверяемым расписанием/источником; `quality.integrity_valid` сохраняет результат проверки самих полученных записей. Нельзя подменять отсутствие ошибки доказательством полноты.


### Дополнительное извлечение Decimal-safe quality validators

В `quality.mjs` добавлены и подключены к legacy Bundle чистые функции:

- `areNonNegativeDecimals` — проверка Open Interest без преобразования в Number;
- `isDecimalInRange` — точная проверка Long/Short ratios в диапазоне [0, 1];
- `isValidFundingRate` — синтаксическая проверка Funding Rate, допускающая положительные, нулевые и отрицательные значения.

Проверки используются в соответствующих Bybit auxiliary/Funding paths. Для Funding валидность значения не трактуется как доказательство полноты исторических событий. Добавлены unit и regression assertions. Эти изменения не расширяют наборы данных или UI.


### Дополнительные граничные проверки доменного слоя

- Нормализатор Bybit отклоняет timestamp, выходящий за диапазон дат JavaScript ISO-8601, до вызова `toISOString()`.
- Regression fixtures для Open Interest и Long/Short Ratio используют общие точные Decimal validators, а не тестовые сравнения через `Number`.
- Добавлены отрицательные fixtures для Open Interest и ratio за пределами [0, 1], а также проверки невалидной календарной даты, timezone offset вместо UTC и отрицательного row count в Manifest.
- Эти проверки не доказывают работу браузерного сетевого пути и не заменяют запуск CI на актуальном commit.


## 18. Извлечение CSV и ZIP32 экспорта (2026-12-07)

Экспортная логика legacy Bundle вынесена из DOM-модуля в
`source/domain/trading/market-data/export.mjs`:

- `serializeCsv` сохраняет старый контракт: те же имена колонок и порядок, экранирование кавычек, CRLF, пустые значения для null/undefined. UTF-8 BOM по-прежнему добавляет вызывающий код там же, где добавлял раньше.
- `buildLegacyBundleFiles` сохраняет текущий набор обязательных CSV, отдельные JSON manifest, два snapshot-файла и имя общего manifest.
- `createZip32` сохраняет ZIP32 без сжатия и UTF-8 entry names. Добавлены проверки дублирующихся/небезопасных путей, некорректного содержимого, временной метки и ограничений ZIP32. Переполнение теперь завершается явной ошибкой вместо потенциального усечения полей заголовка.
- SHA-256 по-прежнему считается в браузерном loader над сериализованным содержимым CSV; в manifest передаются хэши фактического экспортируемого содержимого.

Добавлен `export.test.mjs` с проверками CSV, ZIP local/central directory, UTF-8 имён, обязательных файлов Bundle и отказа на unsafe/duplicate ZIP entries. CI дополнен syntax check и запуском этого теста.

**Ограничения:** ZIP остаётся без сжатия и без ZIP64; лимиты размера и памяти браузера остаются существенными. Этот шаг не делает пакетный multi-symbol export готовым и не меняет формат CSV/папок текущего Bundle. Полный CI run `47813987727` завершился `success` на commit `9afda28628586e8741cc58b2554469dad7960eb4`: Python unit tests, frontend syntax/security checks, catalog/core/export/legacy Bundle regression suites и navigation tests прошли. CI не проверяет фактические сетевые запросы к биржам и поведение на реальных объёмах памяти браузера.


## 19. Извлечение агрегации 15m → 1h (2026-12-07)

Legacy aggregation перенесена в `source/domain/trading/market-data/aggregation.mjs`.
Функция `aggregate15mTo1h` использует общие Decimal-примитивы для high/low и
суммирования Last Price volume. Legacy loader вызывает её через тонкую функцию-
адаптер, сохраняя прежний формат строк и семантику поля `aggregation_valid`.

Неполная группа, дублирующий timestamp или исходная строка с `_valid=false`
не превращаются в валидный час: группа остаётся в результате с
`aggregation_valid=false`. Пропущенные свечи не создаются. Mark Price не получает
искусственные volume-поля.

Добавлены тесты точного реального regression-вектора BTCUSDT, проверки неполных,
дублирующихся и невалидных групп, а также проверки некорректного входа. Новый
тестовый модуль включён в CI. Полный CI run `47814438154` завершился `success` на commit `93179a9c833f0d425728fdae4f688c89a9ce9d2b`: 70 Python tests и все 50 frontend Node tests прошли, включая четыре aggregation tests. Binance и multi-symbol работа пока не начинается.


## 20. Browser smoke-test legacy Bundle

Добавлен headless Chrome smoke-test
`tests/browser/historical-data-bundle.smoke.mjs`, запускаемый отдельной CI job
`browser-smoke` из `.github/workflows/ci.yml`.

Тест открывает реальную страницу `tools/historical-data-bundle/` в Chrome,
запускает существующий browser module и подменяет только `window.fetch`
детерминированными Bybit V5 fixtures. Он не отправляет сетевые запросы к бирже.

Проверяется полный браузерный путь:

- загрузка всех 13 legacy datasets (Last/Mark/Index/Premium 15m/1h, Funding,
  Open Interest и Long/Short 15m/1h);
- прохождение двух обязательных Last/Mark candle panels;
- сохранение Funding как event stream со статусом `NOT VERIFIED`, даже при
  корректных полученных событиях;
- получение current Instrument Metadata и Risk Limit snapshots;
- генерация и скачивание ZIP непосредственно браузером;
- наличие CSV, индивидуальных manifests, snapshots и общего Bundle manifest;
- соответствие SHA-256 каждого ZIP entry значению общего manifest и SHA-256
  CSV — значению индивидуального dataset manifest.

**Граница доказательства:** успешный browser smoke подтверждает DOM/module runtime,
оркестрацию на детерминированных ответах, экспорт и целостность ZIP. Он не
подтверждает реальную доступность Bybit из браузера пользователя, CORS, региональные
ограничения, rate limits или фактическую полноту исторических данных. Для этого
нужен отдельный короткий read-only запуск из разрешённой пользовательской среды.



### 20.1 UTC range serialization compatibility

Panel audit compares `requested_start` and `requested_end` by exact UTC
millisecond instant. Both canonical ISO forms `YYYY-MM-DDTHH:mm:ssZ` and
`YYYY-MM-DDTHH:mm:ss.000Z` are accepted as the same instant; timezone-offset
representations are rejected. This avoids false incomplete-panel results when
the legacy loader serializes whole-second UTC timestamps without `.000`.

## 21. Выделение сборки Bundle artifact (2026-12-07)

Финальная сборка Bundle вынесена из DOM-модуля в
`source/modules/historical-data-bundle/bundle-artifact.mjs`.

Функция `buildLegacyBundleArtifact()` принимает уже нормализованные datasets и
current snapshots, после чего детерминированно формирует:

- аудит обязательных Last/Mark панелей 15m и 1h;
- независимое сравнение timestamp grid Last/Mark и optional Index/Premium;
- явный Funding integrity/coverage summary и warning;
- общий Bundle manifest с количеством наборов, failure records и SHA-256 каждого
  экспортируемого файла;
- неизменённый legacy набор ZIP entries и ZIP32 архив.

В браузерном загрузчике сохранены сетевой сбор данных, построение CSV и получение
current Instrument Metadata/Risk Limit snapshots. Сборка manifest/ZIP делегируется
новому чистому модулю. Это позволяет отдельно тестировать точное содержимое архива
без DOM и сетевых запросов.

`bundle-artifact.test.mjs` строит пакет из пяти fixture datasets, извлекает все
ZIP entries, разбирает вложенный общий manifest и повторно считает SHA-256 по
точным байтам каждого файла. Отдельный негативный тест подтверждает, что неполная
Last/Mark панель не получает статус complete, даже если ZIP продолжает содержать
пять обязательных legacy datasets.

**Граница проверки:** headless Chrome smoke с mocked Bybit responses проверяет
браузерный runtime и загрузку ZIP; pure integration test проверяет manifest,
entry layout и hashes. Ни один из них не подтверждает реальную доступность Bybit,
CORS или полноту исторических данных.


## 22. Multi-symbol orchestration contract — подготовка до реализации

**Статус:** контракт проектирования. Pure planner и queue/cancellation orchestrator уже выделены и покрыты unit tests; exchange adapters и подключение к legacy Bundle/UI ещё не реализованы. Этот раздел не означает подтверждённую доступность API.

### 22.1 Единица задания и идентичность

Одна задача загрузки соответствует ровно одной комбинации:

`exchange / market_type / symbol / data_type / interval / requested_start / requested_end`

Для свечных и регулярных series `interval` обязателен. Для Funding и других event streams он равен `null`. Snapshot jobs имеют отдельную временную семантику и не включаются в историческую candle panel.

Ключ задачи детерминирован и не содержит фактического URL, cursor или времени повторной попытки. Venue и symbol обязательны в ключе: одинаковые BTCUSDT от Bybit и Binance — разные датасеты, никогда не взаимозаменяемые.

### 22.2 Вход planner

Planner получает уже валидированные выборы:

- список бирж из `MARKET_DATA_CATALOG.exchanges`;
- список символов из пользовательского выбора;
- типы данных и интервалы по каждому типу;
- UTC диапазон `[startMs, endMs)`;
- время построения плана (`asOfMs`) для применения ограничений retention.

Текущая реализация planner проверяет только локальный watchlist и catalog capabilities. Она выставляет `requires_instrument_verification=true` на уровне плана и каждой job. До отправки исторических запросов orchestrator/adapter обязан получить актуальный публичный metadata snapshot и подтвердить symbol availability для соответствующей биржи. Планировщик пока не принимает metadata snapshot и не доказывает фактическую доступность инструмента.

### 22.3 Правила построения задач

1. Проверить непустой полуоткрытый UTC диапазон. Для свечного интервала диапазон должен делиться на duration точно; planner не округляет границы автоматически.
2. Для каждой пары `exchange × symbol × data_type × interval` вызвать `getDatasetCapability()`.
3. Unsupported exchange/type/interval не превращать в запрос. Текущая функция отклоняет некорректный выбор исключением `TypeError`; UI orchestration позднее сможет агрегировать такие причины в `rejections[]`.
4. Event family создаёт одну задачу на символ и биржу без candle interval. Funding timestamps сохраняются как события.
5. Catalog snapshot families создают отдельные snapshot jobs без искусственного исторического диапазона. Instrument Metadata и Risk Limit preflight snapshots остаются отдельным обязательным шагом adapter/orchestrator и пока не представлены как planner data types.
6. Учитывать `retentionDays` относительно времени планирования `asOfMs`, а не относительно конца пользовательского диапазона. Текущий planner возвращает `earliest_possible_start_ms`, `requested_start_within_window`, `requested_range_overlaps_window` и warning; requested range не обрезается. Orchestrator обязан пометить полученный результат partial/empty, если provider retention не позволяет закрыть весь запрошенный диапазон. Manifest сохраняет исходный диапазон и фактически полученное покрытие.
7. Выходной порядок стабилен: exchange → symbol → data type → interval. Повторный запуск с теми же входами даёт те же task keys.
8. Planner не выполняет сеть, не делает retries, не создаёт DOM и не вычисляет финансовые значения.

### 22.4 Результат planner

Текущая реализация `buildDownloadPlan()` возвращает:

- `schema_version`, `exchange`, `market_type`, `symbols`, `data_types`;
- `requested_range` и единый `as_of_ms`;
- `jobs[]` со стабильным `job_id`, включающим venue, market type, symbol, data type, interval и точные границы requested range; каждая job содержит boolean `required`;
- `panels[]` с требуемыми candle families, symbols и interval;
- `requires_instrument_verification=true` на уровне плана и каждой job.

`buildDownloadPlans()` возвращает отдельный план на каждую биржу и использует единый `as_of_ms` для всех планов. Сейчас unsupported combinations отклоняются исключением; `plan_id`/SHA-256 registry, `rejections[]` и отдельные Instrument Metadata/Risk Limit snapshot jobs относятся к следующей orchestration итерации.

Planner не объявляет датасет complete. Это может сделать только quality audit по фактическим ответам адаптера.

### 22.5 Orchestrator и адаптеры

`download-planner.mjs`: чистая функция выбора и построения jobs на основе catalog и локального allowlist; маркирует обязательную проверку инструмента. Metadata preflight выполняется adapter/orchestrator до исторических запросов.
- `infrastructure/exchanges/bybit-v5-public.mjs`: Bybit-specific transport, endpoint codec, pagination, bounded retries и cancellation.
- `infrastructure/exchanges/binance-usdm-public.mjs`: отдельный Binance-specific adapter; собственные endpoint params, pagination, rate limits и retention.
`download-orchestrator.mjs`: уже реализованная чистая очередь одного venue plan, progress snapshots, shared AbortSignal cancellation и независимые job outcomes. Текущие состояния: `queued/running/succeeded/failed/cancelled`; required failures блокируют `complete`, optional failures возвращаются отдельно. Default concurrency = 1; допустимое значение конфигурации 1–16, но увеличивать его можно только после проверки provider rate limits. Adapter callback отвечает за transport, pagination, pacing, retries и нормализацию.
- `bundle-artifact.mjs`: уже выделенная сборка manifest/ZIP после нормализации; её контракт сохраняется, но вход будет расширен до нескольких symbols/venues после отдельных тестов.
- UI только отображает plan и job results. Клиент не подменяет capability/quality проверки.

До эмпирической сверки лимитов адаптеры выполняют по одному активному запросу на venue. Параллелизм нельзя увеличивать по предположению; он должен опираться на официальные лимиты, retry telemetry и bounded probes. HTTP 403/451, CORS и geo restrictions — постоянные ограничения среды для текущего запуска, не повод менять источник или обходить географию.

### 22.6 Equal-coverage panel

Панели формируются независимо для каждой пары `exchange × market_type × interval`. Для каждой выбранной группы символов:

- обязательные семейства одинаковы для всех символов;
- requested `[start,end)` идентичен;
- каждый required candle dataset проходит собственную сетку без gap/duplicate/invalid/out-of-range;
- timestamp grids всех symbols и required families совпадают;
- вычисляется точное пересечение timestamps и contiguous segments;
- пропуски не заполняются, источники не смешиваются.

Funding/event coverage проверяется отдельным механизмом и не сравнивается с candle grid. Current metadata/risk snapshots не считаются историческими значениями. Optional families могут иметь собственный partial/failure статус, но не меняют статус обязательной Last/Mark панели.

### 22.7 Обязательные planner/orchestrator tests до интеграции с UI

- deterministic task keys and order;
- all five symbols × one/two venues;
- unknown symbol outside watchlist; metadata preflight rejection is tested with the exchange adapter/orchestrator;
- unsupported Bybit OI/Long-Short 2h;
- Binance 30-day retention measured from `asOfMs`, including fully outside/partially overlapping windows, without requested-range mutation;
- event family has `interval=null`;
- snapshot jobs remain separate from historical datasets;
- duplicate input selections do not duplicate jobs;
- malformed/unaligned UTC ranges rejected without rounding;
- cancellation stops queued jobs and forwards AbortSignal to in-flight adapter work;
- one job failure does not erase ready results for other symbols/venues;
- per-venue pacing and bounded retry policy in each adapter;
- equal-range panel is computed independently per venue and interval.

**Порядок реализации:** сначала Bybit adapter contract tests и bounded short samples по пяти symbols; затем pure planner; затем queue/orchestrator; только после этого Binance adapter и динамический UI. Не запускать многолетнюю массовую выгрузку до проверки коротких реальных выборок и полного quality audit.


## 23. Первый контракт multi-symbol download planning (2026-12-07)

Добавлен чистый модуль
`source/modules/historical-data-bundle/download-planner.mjs` с функциями
`buildDownloadPlan()` и `buildDownloadPlans()`.

Контракт:
- один `buildDownloadPlan` всегда относится ровно к одной бирже;
- multi-exchange выбор возвращает отдельные планы, не общий смешанный список;
- один точный UTC диапазон `[start,end)` переносится без изменений в каждую задачу;
- для каждой пары symbol × data family × допустимый interval создаётся отдельный
  job с endpoint, market type, mode и retention metadata;
- event/snapshot families не получают искусственный candle interval;
- интервалы проверяются по capability конкретной биржи и семейства;
- свечные UTC-границы обязаны совпадать с границами выбранного интервала;
- retention (например, Binance OI history 30 дней) измеряется от `asOfMs`,
  отражается как warning/overlap metadata и не приводит к незаметному обрезанию диапазона;
- watchlist подтверждает только локальный allowlist. Каждый adapter обязан
  отдельно проверить наличие символа через текущий публичный metadata endpoint.

Добавлен `download-planner.test.mjs` с проверками multi-symbol job expansion,
разделения venue plans, нативных Bybit auxiliary intervals, Binance retention,
неподдерживаемых комбинаций и границ UTC.

**Ограничение:** это только детерминированный планировщик. Он не выполняет запросы,
не создаёт очередь, не отменяет задачи и не подключён к UI. Реальный загрузчик
по-прежнему Bybit BTCUSDT-only; Binance adapters и multi-symbol orchestration
пока не реализованы.


## 23. Базовый bounded download orchestrator (2026-12-07)

Добавлен `source/modules/historical-data-bundle/download-orchestrator.mjs`.
`executeDownloadPlan()` принимает один venue-isolated plan и injected
`executeJob(job, { signal })` adapter.

Ответственность orchestrator:
- ограниченная параллельность (по умолчанию 1 worker, настраиваемо до 16);
- сохранение исходного порядка результатов независимо от порядка завершения;
- изоляция ошибок отдельных jobs без автоматической подмены источника;
- отдельный учёт required и optional jobs;
- прогресс: total/queued/running/succeeded/failed/cancelled;
- передача AbortSignal активным jobs и запрет запуска очередных jobs после
  отмены;
- сводка required/optional failures и общего статуса.

Transport, rate-limit/backoff, pagination, response validation, normalization,
manifest creation and export remain outside orchestrator and belong to
exchange adapters / artifact builder. The module does not retry, mutate data,
merge venues or start network requests itself.

`download-orchestrator.test.mjs` covers concurrency bound, stable ordering,
required/optional failure semantics, pre-abort, in-flight cancellation,
progress monotonicity and rejection of mixed-venue/duplicate-ID plans.

**Ограничение:** planner и orchestrator пока существуют как независимые pure
contracts. Browser loader по-прежнему использует старый последовательный
Bybit BTCUSDT flow. Реальные Bybit/Binance adapters, orchestrator wiring,
multi-symbol UI and live multi-symbol requests are not implemented.


## 24. Первый pure download orchestrator (2026-12-07)

Добавлен `source/modules/historical-data-bundle/download-orchestrator.mjs`.
`executeDownloadPlan()` принимает один exchange-isolated plan и injected
`executeJob(job, { signal })` callback. Orchestrator не знает URL/API payloads,
не выполняет retries и не нормализует биржевые ответы.

Реализованы:
- проверка целостности plan/job IDs и принадлежности всех jobs одному venue;
- bounded concurrency с default 1 и допустимым конфигурируемым пределом 16;
- отдельный результат каждой job без потери успешных datasets при соседнем failure;
- разделение required и optional failures;
- общий AbortSignal, отмена queued jobs и передача signal активным adapter jobs;
- progress snapshots с total/completed/queued/running/succeeded/failed/cancelled.

Planner выставляет `required=true` для всех выбранных jobs, входящих в
`requiredDataTypes` (по умолчанию — все выбранные семейства). Вызывающая сторона
может исключить семейство из этого списка, чтобы считать его optional.
`requiredPanelDataTypes` — отдельный список обязательных candle families для
равнопериодных панелей; event/series/snapshot jobs не включаются в candle grid.
Planner и orchestrator связаны отдельным integration test.

**Ограничения:** orchestrator пока не подключён к реальным Bybit/Binance adapters,
не управляет provider-specific request pacing самостоятельно и не запускается из
UI. `concurrency=1` — безопасный default, но даже при нём adapter обязан
соблюдать интервалы запросов на страницах и внутри одной job.

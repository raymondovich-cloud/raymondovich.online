# Market data

Market-data domain contracts, normalization rules and quality metadata.

## Shared market-data catalog

`catalog.js` is the domain source of truth for supported symbols, normalized candle intervals, data families, exchange-specific endpoint identifiers, native interval availability, event/snapshot modes, and known retention limits. It contains no network calls or UI logic.

## Extracted pure contracts

- `decimal.mjs`: exact decimal parsing, comparison, equality and summation using BigInt coefficients and decimal scales. Financial inputs must arrive as strings or BigInt; JavaScript Number is rejected because precision may already have been lost.
- `quality.mjs`: Bybit candle normalization, OHLC validation, fixed UTC-grid audit, exact decimal range checks, non-negative value checks and Funding Rate syntax validation. It never fills or synthesizes missing records.
- `manifest.mjs`: validated per-dataset and bundle manifest builders. It enforces UTC timestamps, non-negative safe row counts and SHA-256 syntax. Hashes must describe exact exported bytes.

The legacy Bybit BTCUSDT Bundle delegates Decimal arithmetic, candle normalization, candle-grid auditing, Funding Rate validation, Open Interest non-negativity, Long/Short ratio bounds and manifest validation to these pure modules. Funding integrity remains distinct from coverage completeness: a valid event stream is not proof that all expected historical events were returned.

The modules have no DOM, network, or provider credentials. Binance adapters, multi-symbol orchestration and the new UI are not implemented.

- `export.mjs`: shared CSV serialization and legacy ZIP32 archive assembly. CSV retains the existing CRLF/quoting contract. ZIP entry names are validated; duplicate, unsafe, invalid, and ZIP32-overflow inputs fail explicitly. ZIP64 and compression are not supported.
- `export.test.mjs`: regression coverage for CSV byte layout, UTF-8 ZIP entries, ZIP32 directory records, unsafe paths, duplicates, and the legacy Bundle file list.
- `aggregation.mjs`: exact 15m → 1h OHLCV aggregation using shared Decimal primitives. Incomplete, duplicate, or invalid groups are retained with `aggregation_valid=false`; missing rows are never synthesized.
- `aggregation.test.mjs`: exact OHLCV regression vector plus missing/duplicate/invalid group and input-boundary tests.
- `sha256.mjs`: Web Crypto SHA-256 over exact UTF-8 strings or exact `Uint8Array` bytes; BOM and CRLF are preserved as supplied. The caller must hash the final exported representation.
- `sha256.test.mjs`: standard known-answer vector, BOM/CRLF byte sensitivity, input and Web Crypto failure checks.
- `consistency.mjs`: compares strictly increasing candle timestamp grids and multi-family alignment against a reference series. Event streams such as Funding are explicitly excluded from candle-grid comparisons.
- `consistency.test.mjs`: matching/mismatching grids, non-monotonic timestamps, missing/duplicate reference families, Funding exclusion, and zero-sized diagnostic sample boundary.

The legacy loader now delegates SHA-256 hashing and Last/Mark/Index/Premium 15m timestamp comparisons to these shared contracts. Alignment diagnostics are stored in the bundle manifest; Funding remains outside fixed-grid comparisons.

- `panel.mjs`: single-exchange, equal-range dataset panel audit. Checks required symbol/family combinations, common requested UTC bounds, candle grid completeness, duplicates, invalid/out-of-range timestamps, manifest row/quality counters and cross-symbol timestamp alignment. It computes the exact intersection of required candle timestamps as contiguous segments, not merely an envelope. Optional failures are reported separately.
- Funding/event families are never compared to a candle grid. Internal integrity alone is insufficient: a required event dataset passes only with explicit historical schedule and full-range coverage evidence, plus a non-empty event stream. Optional event families do not set `event_coverage_verified` to false; that field is `null` when no event family is required. The helper validates the supplied evidence object but does not authenticate its source; the caller must verify that evidence. No expected Funding cadence is inferred from current metadata.
- `panel.test.mjs`: full/partial panels, missing required datasets, unequal range, gaps, duplicates, invalid exchange identity, cross-symbol grid mismatch, optional failure isolation and Funding coverage evidence.
- The legacy Bybit BTCUSDT Bundle now runs the panel audit separately for 15m and 1h. Last/Mark are required candle families; Index, Premium Index, OI and Long/Short remain optional candle families and are reported separately. Funding is excluded from candle-grid auditing. The legacy Bundle writes an explicit `funding_coverage` summary and `quality_warnings` entry into the bundle manifest; it reports `NOT VERIFIED` unless separate historical coverage evidence exists. A valid event stream is not proof of complete historical Funding coverage. This does not implement multi-symbol or multi-exchange orchestration.


## Browser integration verification

`tests/browser/historical-data-bundle.smoke.mjs` opens the actual legacy Bundle page
in headless Chrome with deterministic mocked Bybit V5 responses. It exercises the
module, 13-dataset workflow, panel audit, Funding warning, browser ZIP download,
and SHA-256 checks over exact ZIP entry bytes. The smoke is wired to the
`browser-smoke` job in `.github/workflows/ci.yml`.

This is a deterministic integration test, not a live Bybit capability check.


## Deterministic Bundle artifact assembly

`source/modules/historical-data-bundle/bundle-artifact.mjs` now owns the final legacy
Bundle assembly after data acquisition. It builds the per-file SHA-256 index,
equal-range Last/Mark panel audit, optional-family diagnostics, explicit Funding
coverage warning, bundle manifest, unchanged legacy file layout and ZIP32 bytes.
The function has no DOM or network dependency.

`bundle-artifact.test.mjs` verifies the generated ZIP entry set, parses the
embedded bundle manifest, and recomputes SHA-256 over every exact ZIP entry.
It also verifies that an incomplete required panel remains incomplete while
the five required legacy datasets are still represented in the archive.

The headless Chrome smoke test covers the actual page/module path with mocked
Bybit responses. Neither deterministic test proves live Bybit reachability or
historical source completeness.


Panel range identity is compared by exact UTC instant, not by string formatting.
Canonical ISO timestamps with or without the optional zero-millisecond suffix
(e.g. `...T00:00:00Z` and `...T00:00:00.000Z`) are equivalent; timezone
offset strings are rejected. This matches the manifest builder and legacy
loader's existing UTC serialization.


## Multi-symbol download planning (pre-orchestration)

`source/modules/historical-data-bundle/download-planner.mjs` builds deterministic
per-venue job plans for multiple watchlist symbols. It validates data-family
capabilities and provider-native intervals, preserves one exact UTC
`[start,end)` range on every job, emits separate candle panels per interval,
and records provider retention limits relative to one shared planning-time
`asOfMs` without silently trimming the requested range. Job identity includes
the exact requested range. Multi-exchange selection returns separate venue plans; it never merges
or substitutes datasets.

The planner marks every symbol as requiring current instrument verification.
The local watchlist is only an allowlist, not proof that the contract currently
exists or that every endpoint supports it.

`download-planner.test.mjs` covers multi-symbol expansion, venue isolation,
Bybit native auxiliary intervals, Binance 30-day retention warnings, invalid
intervals, range alignment and invalid selection combinations.

This is a pure planning contract only. The current browser loader remains
Bybit BTCUSDT-only; adapters, bounded queue/cancellation, progress aggregation,
and UI integration are not implemented.


## Bounded download orchestration contract

`source/modules/historical-data-bundle/download-orchestrator.mjs` executes one
venue-isolated plan through an injected job adapter. It provides bounded
concurrency (one active job by default, configurable up to 16), stable result
ordering, per-job success/failure/cancellation,
required-versus-optional failure summaries and progress snapshots. It passes
an `AbortSignal` to active adapters and does not launch queued jobs after
cancellation. Transport, retries, pagination and normalization remain adapter
responsibilities.

`download-orchestrator.test.mjs` verifies concurrency limits, stable ordering,
required/optional failure semantics, pre-abort and in-flight cancellation,
progress monotonicity and plan identity validation.

The planner and orchestrator are not connected to the legacy BTCUSDT page yet.
No exchange adapter, UI queue controls or real multi-symbol downloads have been
introduced.

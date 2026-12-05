# Market Data Share Worker

Production Worker used by the Last Price and Mark Price browser downloaders.

## Production resources

- Worker name: `ai-sistem-treader-share`
- Public endpoint: `https://ai-sistem-treader-share.shkeltinsh-b-r.workers.dev`
- KV binding: `SHARES`
- Existing KV namespace: `92f41b5817124f40a1df8a79e4bb3398` (`Ai-Sistem-Treader Market Data Shares`)
- Compatibility date: `2026-12-05`
- Usage model: `standard`
- Retention: 30 days per shared package.
- Allowed browser origins: `https://raymondovich.online`, `https://www.raymondovich.online`, `https://raymondovich-cloud.github.io`.

Do not create a replacement KV namespace during routine deployments. Existing shared links depend on records in the current `SHARES` namespace.

## API contracts

- `GET /health` — service health.
- `POST /api/share` — legacy Last Price package; exactly six datasets (BTCUSDT, ETHUSDT, SOLUSDT × 15m/1h). This contract must remain backward compatible.
- `POST /api/share/history-bundle` — five BTCUSDT datasets (Last Price 15m/1h, Mark Price 15m/1h, Funding events), SHA-256 verified, schema version 3.\n- `POST /api/share/mark-price` — Mark Price package; exactly BTCUSDT 15m and 1h. Each dataset must include a manifest whose `csv_sha256` matches the CSV bytes.
- `GET /share/{uuid}` — retrieves schema version 1 (Last Price), 2 (Mark Price), or 3 (Historical Data Bundle).

## Deployment

The production Worker is managed through the Cloudflare account API. This repository intentionally has no Wrangler config or local Wrangler dependency. Before deploying:

1. Read the current Worker script settings and deployment.
2. Preserve the existing `SHARES` KV binding, compatibility date, and usage model.
3. Upload `worker.js` as an ES module with `main_module: "worker.js"`.
4. Run `node --test services/market-data-share/test-worker.mjs` and the remote `market-data-share-smoke.yml` workflow.
5. Verify `GET /health`, the Mark Price share round-trip, and the legacy six-dataset share round-trip.

Never delete or recreate the KV namespace as part of a code deployment. Existing share links are data and are not restored by rolling back Worker code.

## Rollback

Use Cloudflare Workers Deployments to restore the previous 100% deployment for `ai-sistem-treader-share`. Rollback changes Worker code only; it does not revert KV records. Verify `/health` and the legacy share route after rollback.

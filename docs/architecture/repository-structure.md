# Структура репозитория

Структура отражает текущую оболочку Raymondovich.online и проект AI System Trader. Новые проекты добавляются в каталог проектов только по отдельному продуктовому решению.

```
raymondovich.online/
├── index.html
├── login.html
├── ai-traders.html
├── access-denied.html
├── CNAME
├── .github/workflows/
│   ├── ci.yml
│   ├── tests.yml
│   ├── backtest-six-datasets.yml
│   ├── market-data-audit.yml
│   ├── market-data-share-smoke.yml
│   └── mark-price-share-worker-tests.yml
├── AGENTS.md
├── README.md
├── manifest.json
├── docs/
│   ├── agent.md
│   ├── agent-skill/
│   ├── architecture/
│   └── trading/
├── source/
│   ├── app/
│   │   ├── router.js
│   │   └── access/
│   ├── modules/
│   │   ├── projects/
│   │   ├── ai-traders/
│   │   ├── market-data-downloader/
│   │   ├── mark-price-downloader/
│   │   ├── historical-data-bundle/        # legacy Bundle + planner, orchestrator, panel adapter/artifact + tests
│   │   ├── bottom-navigation.js
│   │   └── workspace-header.js
│   ├── domain/
│   │   └── trading/
│   │       └── market-data/
│   │           ├── catalog.js
│   │           ├── panel.mjs               # equal-range panel quality contract
│   │           └── README.md
│   ├── infrastructure/
│   │   ├── auth/
│   │   └── api/
│   └── design-sistem/
│       └── base/
├── services/
│   ├── trading-engine/
│   └── market-data-share/
└── tools/
    ├── market-data-downloader/
    └── mark-price-downloader/
```

## Ответственность каталогов

- `source/app`: маршрутизация, lifecycle приложения, защита маршрутов и композиция экранов.
- `source/modules/projects`: каталог доступных проектов; не содержит бизнес-логику торговой системы.
- `source/modules/ai-traders`: интерфейс рабочей области AI System Trader.
- `source/modules/market-data-downloader`, `source/modules/mark-price-downloader` и `source/modules/historical-data-bundle`: интерфейсные оболочки инструментов проекта. В Historical Bundle `download-planner.mjs` строит venue-isolated job plans, `download-orchestrator.mjs` управляет bounded queue/cancellation через injected adapter, `panel-adapter.mjs` переводит legacy `items[]` в общий свечной panel audit, а `bundle-artifact.mjs` собирает manifest и ZIP32 без DOM/сети; модули имеют отдельные тесты.
- `source/modules/bottom-navigation.js`: навигация внутри AI System Trader; не подключать её к каталогу проектов или публичным страницам.
- `source/design-sistem`: стили и визуальные компоненты.
- `source/domain/trading`: торговая предметная область; `market-data/catalog.js` — общий каталог возможностей и ограничений источников данных, `panel.mjs` — независимый аудит полноты и согласованности исторической панели.
- `source/infrastructure`: Auth и API-клиенты.
- `tests/browser/historical-data-bundle.smoke.mjs`: headless Chrome integration smoke для legacy Bundle с мокированными Bybit V5 ответами; не является проверкой live API-доступности.
- `services/trading-engine`: Python-движок и его тесты.
- `services/market-data-share`: Cloudflare Worker для временного обмена датасетами.

# Структура репозитория

Структура отражает текущий продукт AI Traders и сохраняет точки расширения экосистемы. Новые разделы экосистемы заранее не создаём.

```
raymondovich.online/
├── index.html
├── login.html
├── ai-traders.html
├── access-denied.html
├── CNAME
├── .gitignore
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
│   │   ├── README.md
│   │   └── access/
│   ├── modules/
│   │   ├── ai-traders/
│   │   ├── market-data-downloader/
│   │   ├── mark-price-downloader/
│   │   ├── bottom-navigation.js
│   │   └── workspace-header.js
│   ├── domain/
│   │   └── trading/
│   │       ├── experiments/
│   │       ├── strategies/
│   │       ├── market-data/
│   │       ├── backtesting/
│   │       ├── validation/
│   │       └── risk/
│   ├── infrastructure/
│   │   ├── auth/
│   │   └── api/
│   └── design-sistem/
│       └── base/
├── services/
│   ├── trading-engine/
│   │   ├── .env.example
│   │   ├── main.py
│   │   ├── requirements.txt
│   │   ├── src/
│   │   │   ├── backtesting/
│   │   │   ├── config/
│   │   │   ├── exchange/
│   │   │   └── market_data/
│   │   └── tests/
│   └── market-data-share/
│       ├── worker.js
│       └── test-worker.mjs
├── tools/
│   ├── market-data-downloader/
│   └── mark-price-downloader/
└── supabase/
    └── migrations/ (создавать только после аудита и отдельного согласования)
```

## Ответственность каталогов

- `source/app`: отдельные контроллеры входа, проверки административного доступа и рабочей области; не содержит торговых алгоритмов.
- `source/modules`: UI AI Traders, роутируемые оболочки Last Price и Mark Price Downloader, общая шапка и нижняя навигация. Полные интерфейсы инструментов находятся в `tools/`.
- `source/domain/trading`: frontend-safe модели и логика представления домена. Авторитетные торговые расчёты выполняются на backend.
- `source/infrastructure/auth`: адаптер к существующему Supabase Auth.
- `source/infrastructure/api`: HTTP-клиент торгового backend.
- `source/design-sistem`: CSS и визуальные токены; сохраняем принятое в экосистеме написание каталога.
- `services/trading-engine`: Python-движок получения/проверки данных и baseline backtesting.
- `services/market-data-share`: исходный Cloudflare Worker для временного обмена публичными рыночными наборами; legacy Last Price контракт `/api/share` сохранён, Mark Price использует `/api/share/mark-price`.
- `tools`: автономные браузерные интерфейсы Last Price и Mark Price Downloader.
- `.github/workflows`: тестирование, аудит рыночных данных, пакетный backtest, legacy share smoke test и тесты Mark Price Worker.
- `docs`: архитектура, инструкции, исследовательские ограничения и стратегия разработки.

## Промежуточное состояние миграции Python

Исходный проект использовал пакет `src` с импортами `src.market_data`, `src.exchange` и `src.backtesting`. При переносе он сохранён внутри `services/trading-engine/src/`, а не переименован массово в `src/trading_engine/`. Это предотвращает ненужный риск регрессии в загрузчиках, CLI и тестах.

Целевая внутренняя архитектура сервиса остаётся слоистой: API/application, domain, exchange adapters, persistence и workers. Разделение будет выполняться поэтапно после подтверждения полного набора тестов. До этого не создавать параллельные реализации тех же функций.

## Правила зависимостей

- UI → application/API client; UI не вызывает Bybit API напрямую для приватных операций.
- Стратегия не импортирует SDK биржи и не зависит от HTTP.
- Исторический backtest и paper trading должны использовать одинаковые интерфейсы стратегии и разные адаптеры исполнения.
- Bybit market data и execution — отдельные адаптеры.
- Telegram — отдельный интеграционный компонент, не часть auth-модуля.
- Данные market history и отчёты генерируются локально/в CI и не коммитятся в Git.
- Общие сущности не создаются заранее «на будущее».

## Файловые соглашения

- lowercase и kebab-case для новых файлов/каталогов; существующий Python-код сохраняет совместимые имена модулей;
- Vanilla JS ES modules для клиента;
- Python backend с отдельным окружением и зафиксированными диапазонами зависимостей;
- CSS только в `source/design-sistem/`, без inline styles;
- секреты, реальные API-ключи и скачанные наборы данных не коммитить;
- тесты стратегии должны быть детерминированными и воспроизводимыми.

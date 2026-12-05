# Структура репозитория

Структура рассчитана на текущий продукт AI Traders, но оставляет понятные точки расширения экосистемы. Не создавать заранее пустые модули для будущих продуктов.

```
raymondovich.online/
├── index.html
├── CNAME
├── README.md
├── AGENTS.md
├── manifest.json
├── docs/
│   ├── agent.md
│   ├── agent-skill/
│   ├── architecture/
│   │   ├── overview.md
│   │   ├── authentication.md
│   │   └── repository-structure.md
│   ├── trading/
│   │   ├── strategy-development.md
│   │   └── roadmap.md
│   └── decisions/
│       └── (architecture decision records, when needed)
├── source/
│   ├── app/
│   │   ├── app.js
│   │   ├── router.js
│   │   └── access/
│   ├── modules/
│   │   └── ai-traders/
│   │       ├── ai-traders.js
│   │       ├── views/
│   │       └── components/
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
│       ├── tokens/
│       ├── base/
│       └── components/
├── services/
│   └── trading-engine/
│       ├── pyproject.toml
│       ├── src/
│       │   └── trading_engine/
│       │       ├── api/
│       │       ├── application/
│       │       ├── domain/
│       │       ├── adapters/
│       │       │   ├── exchanges/
│       │       │   │   └── bybit/
│       │       │   ├── persistence/
│       │       │   └── identity/
│       │       └── workers/
│       └── tests/
├── supabase/
│   └── migrations/
└── tests/
    ├── frontend/
    ├── contracts/
    └── fixtures/
```

## Ответственность каталогов

- `source/app`: запуск приложения, маршрутизация и контроль состояния входа; не содержит торговых алгоритмов.
- `source/modules/ai-traders`: интерфейс AI Traders и композиция UI.
- `source/domain/trading`: frontend-safe типы/модели и клиентская логика представления домена. Авторитетные торговые расчёты выполняются backend, не дублируются в браузере.
- `source/infrastructure/auth`: адаптер к существующему Supabase Auth.
- `source/infrastructure/api`: HTTP-клиент backend API и обработка ошибок.
- `source/design-sistem`: все CSS и визуальные токены; сохраняем принятое в экосистеме написание каталога.
- `services/trading-engine`: Python API, вычислительное ядро, фоновые задачи и биржевые адаптеры.
- `supabase/migrations`: только миграции, которые прошли аудит и отдельно согласованы; никаких автоматических изменений production schema.
- `docs`: решения, контракты и инструкции.

## Правила зависимостей

- UI → application/API client; UI не вызывает Bybit API напрямую.
- Application → domain ports; реализации внешних интеграций находятся в infrastructure/adapters.
- Стратегия не импортирует SDK Bybit и не знает о HTTP.
- Backtest и paper trading используют одинаковые интерфейсы стратегии и модели исполнения, но разные execution adapters.
- Bybit market data и execution — отдельные адаптеры.
- Telegram — отдельный адаптер/сервис, не часть auth-модуля.
- Общие сущности не создаются заранее «на будущее»: каталог появляется вместе с первой реальной реализацией.

## Файловые соглашения

- lowercase и kebab-case для файлов и каталогов;
- Vanilla JS ES modules для клиента;
- Python backend с изолированным окружением и зафиксированными зависимостями;
- CSS только в `source/design-sistem/`, без inline styles;
- секреты и реальные API-ключи не коммитить;
- тесты стратегии должны быть детерминированными и воспроизводимыми.

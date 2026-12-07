# Raymondovich.online

**Version:** 1.4.5  
**Updated:** 2026-12-07

Закрытая рабочая часть экосистемы Raymondovich. После авторизации администратора открывается каталог проектов. Сейчас в нём доступен **AI System Trader** с инструментами Bybit Market Data Downloader, Bybit Mark Price Downloader и Historical Data Bundle.

## Продуктовая граница

- Публичная страница: «Сайт в разработке», кнопка входа расположена в правой части верхней шапки.
- Вход и восстановление доступа доступны через hash-маршруты `/#login` и `/#login/forgot-password`.
- После успешного входа администратора открывается `/#projects` — каталог доступных проектов.
- Рабочая область AI System Trader открывается через `/#ai-system-trader`; административный доступ серверно подтверждается Edge Function `admin-access` и разрешён только существующему аккаунту Raymondovich.
- Внутри AI System Trader доступны `/#market-data-downloader`, `/#mark-price-downloader` и `/#historical-data-bundle`. Нижняя навигация с тремя инструментами отображается только внутри проекта.
- Старый маршрут `/#ai-traders` перенаправляется на `/#ai-system-trader`; старые `.html` адреса сохранены как совместимые перенаправления на hash-маршруты.
- Кнопка «Включить бота» пока является отключённой заглушкой. Telegram-сигналы не отправляются, состояние бота не меняется.
- Python trading engine и исследовательские инструменты находятся в `services/trading-engine/`.
- Первая целевая биржа — Bybit USDT Perpetual.
- Telegram — отдельный бот и интеграция, не способ авторизации веб-приложения.
- Реальное исполнение ордеров отсутствует и не должно включаться без отдельной разработки и проверки.

## Архитектура

- [Обзор архитектуры](docs/architecture/overview.md)
- [Единая авторизация](docs/architecture/authentication.md)
- [Структура репозитория](docs/architecture/repository-structure.md)
- [Разработка стратегии](docs/trading/strategy-development.md)
- [План реализации](docs/trading/roadmap.md)
- [Состояние перенесённого торгового движка](docs/trading/engine-current-state.md)
- [Bybit Mark Price Downloader](docs/trading/mark-price-downloader.md)
- [Bybit Historical Data Bundle](docs/trading/historical-data-bundle.md)
- [Historical Data Bundle v2 — проектирование](docs/trading/historical-data-bundle-v2-spec.md)

## Перенесённый функционал

Из `raymondovich-cloud/Ai-Sistem-Treader` в этот репозиторий перенесены загрузчики исторических данных, проверки качества, адаптеры публичных рыночных API, baseline backtesting engine, тесты, GitHub Actions, браузерный Bybit Market Data Downloader для шести Last Price наборов, отдельный Mark Price Downloader для BTCUSDT 15m/1h и Historical Data Bundle до 13 наборов Last, Mark, Index, Premium Index, Funding, Open Interest и Long/Short Ratio с общим ZIP-экспортом. Доступные периоды: 7, 30, 90 и 365 дней; расширение до 24 месяцев — после подтверждения полноты 12-месячной базы.

Исходный Python пакет пока сохранён в совместимом виде под `services/trading-engine/src/`. Это осознанный промежуточный шаг: не переписываем проверенный код одновременно с переносом. Модульную внутреннюю структуру `trading_engine/` будем вводить отдельно, с тестами и контролируемым изменением импортов.

## Запуск Python-движка

Из корня репозитория:

```bash
cd services/trading-engine
python -m pip install -r requirements.txt
python -m pytest -q
```

Команды загрузчика и бэктестера описаны в [руководстве по текущему движку](docs/trading/engine-current-state.md).

## Принципы

1. Один пользовательский идентификатор на всю экосистему — Supabase Auth UUID.
2. Не создавать второй реестр пользователей, отдельную регистрацию или параллельную систему паролей.
3. Не менять существующие таблицы, RLS и Edge Functions проекта `raymondovich` без отдельной проверки и согласования.
4. Разделять интерфейс, торговую доменную логику, интеграции и инфраструктуру.
5. Все торговые эксперименты должны быть воспроизводимы по версии кода, параметрам и набору данных.
6. Win rate сам по себе не доказывает прибыльность; оценивать net expectancy, комиссии, funding, slippage и drawdown.
7. Секреты Bybit и привилегированные ключи хранятся только на серверной стороне.

## Текущий статус

Публичная заглушка и hash-маршруты входа реализованы. Каталог проектов, проект AI System Trader и его три инструмента доступны только после серверной Supabase Edge Function `admin-access` с обязательной JWT-проверкой. Остальные пользователи получают отказ в доступе. Нижняя навигация отображается только внутри AI System Trader. Кнопка управления ботом отключена и не вызывает никаких внешних действий. Обновлённый Cloudflare Worker `ai-sistem-treader-share` развёрнут; общая ссылка Mark Price использует `/api/share/mark-price`, а старый Last Price контракт сохранён. Локальная выгрузка и скачивание CSV/Manifest не зависят от Worker. HTTP API торгового движка, paper trading и live execution ещё не реализованы.

**Последняя регрессия:** cache-busting ключи CSS в корневом SPA и iframe entry points должны совпадать с версиями соответствующих файлов. Это проверяется тестом `tests/frontend/project-navigation.test.mjs`.


## Historical Data Bundle v2 — разработка

В ветке `feature/historical-bundle-multiexchange-spec` реализованы общая матрица возможностей рынка и первые чистые доменные контракты:
`catalog.js`, `decimal.mjs`, `quality.mjs`, `manifest.mjs`. Они задают каталог,
точную десятичную арифметику, нормализацию/аудит свечей и построение manifests.
Текущий экран Bundle пока сохраняет прежний функциональный объём Bybit BTCUSDT;
полная миграция монолитного загрузчика на новые контракты, поддержка пяти пар,
Binance, новых интервалов и пакетного выбора ещё не реализованы.

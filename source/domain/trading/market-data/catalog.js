/* Version: 1.0.1 */
/* Updated: 2026-12-07 */
"use strict";

const CANDLE_INTERVALS = [
  { id: "5m", durationMs: 300000, bybit: "5", binance: "5m" },
  { id: "15m", durationMs: 900000, bybit: "15", binance: "15m" },
  { id: "30m", durationMs: 1800000, bybit: "30", binance: "30m" },
  { id: "1h", durationMs: 3600000, bybit: "60", binance: "1h" },
  { id: "2h", durationMs: 7200000, bybit: "120", binance: "2h" }
];

const BYBIT_CANDLES = ["5m", "15m", "30m", "1h", "2h"];
const BINANCE_CANDLES = ["5m", "15m", "30m", "1h", "2h"];
const BYBIT_AUXILIARY = ["5m", "15m", "30m", "1h", "4h", "1d"];
const BINANCE_AUXILIARY = ["5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d"];

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export const MARKET_DATA_CATALOG = deepFreeze({
  schemaVersion: 1,
  defaultSymbol: "BTCUSDT",
  symbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT"],
  exchanges: {
    BYBIT: {
      id: "BYBIT",
      name: "Bybit",
      marketType: "linear",
      baseUrl: "https://api.bybit.com"
    },
    BINANCE: {
      id: "BINANCE",
      name: "Binance",
      marketType: "usdm",
      baseUrl: "https://fapi.binance.com"
    }
  },
  candleIntervals: CANDLE_INTERVALS,
  dataTypes: {
    LAST_PRICE: {
      label: "Last Price",
      family: "candles",
      exchanges: {
        BYBIT: { mode: "candles", endpoint: "kline", intervals: BYBIT_CANDLES },
        BINANCE: { mode: "candles", endpoint: "klines", intervals: BINANCE_CANDLES }
      }
    },
    MARK_PRICE: {
      label: "Mark Price",
      family: "candles",
      exchanges: {
        BYBIT: { mode: "candles", endpoint: "mark-price-kline", intervals: BYBIT_CANDLES },
        BINANCE: { mode: "candles", endpoint: "markPriceKlines", intervals: BINANCE_CANDLES }
      }
    },
    INDEX_PRICE: {
      label: "Index Price",
      family: "candles",
      exchanges: {
        BYBIT: { mode: "candles", endpoint: "index-price-kline", intervals: BYBIT_CANDLES },
        BINANCE: { mode: "candles", endpoint: "indexPriceKlines", intervals: BINANCE_CANDLES }
      }
    },
    PREMIUM_INDEX_PRICE: {
      label: "Premium Index",
      family: "candles",
      exchanges: {
        BYBIT: { mode: "candles", endpoint: "premium-index-price-kline", intervals: BYBIT_CANDLES },
        BINANCE: { mode: "candles", endpoint: "premiumIndexKlines", intervals: BINANCE_CANDLES }
      }
    },
    FUNDING_RATE: {
      label: "Funding Rate",
      family: "events",
      exchanges: {
        BYBIT: { mode: "events", endpoint: "funding/history" },
        BINANCE: { mode: "events", endpoint: "fundingRate" }
      }
    },
    OPEN_INTEREST: {
      label: "Open Interest",
      family: "series",
      exchanges: {
        BYBIT: { mode: "series", endpoint: "open-interest", intervals: BYBIT_AUXILIARY },
        BINANCE: {
          mode: "series",
          endpoint: "openInterestHist",
          intervals: BINANCE_AUXILIARY,
          retentionDays: 30
        }
      }
    },
    LONG_SHORT_RATIO: {
      label: "Long/Short Account Ratio",
      family: "series",
      exchanges: {
        BYBIT: { mode: "series", endpoint: "account-ratio", intervals: BYBIT_AUXILIARY },
        BINANCE: {
          mode: "series",
          endpoint: "globalLongShortAccountRatio",
          intervals: BINANCE_AUXILIARY,
          retentionDays: 30,
          semanticNote: "Global account ratio; preserve Binance field definitions."
        }
      }
    },
    BASIS: {
      label: "Basis",
      family: "series_or_snapshot",
      exchanges: {
        BYBIT: {
          mode: "snapshot",
          endpoint: "tickers",
          semanticNote: "Current ticker snapshot only; not a historical series."
        },
        BINANCE: {
          mode: "series",
          endpoint: "basis",
          intervals: BINANCE_CANDLES,
          retentionDays: 30
        }
      }
    },
    TAKER_BUY_SELL_VOLUME: {
      label: "Taker Buy/Sell Volume",
      family: "series",
      exchanges: {
        BINANCE: {
          mode: "series",
          endpoint: "takerlongshortRatio",
          intervals: BINANCE_AUXILIARY,
          retentionDays: 30
        }
      }
    },
    TICKER: {
      label: "Ticker",
      family: "snapshot",
      exchanges: {
        BYBIT: { mode: "snapshot", endpoint: "tickers" },
        BINANCE: { mode: "snapshot", endpoint: "ticker/24hr" }
      }
    },
    ORDER_BOOK: {
      label: "Order Book",
      family: "snapshot",
      exchanges: {
        BYBIT: { mode: "snapshot", endpoint: "orderbook" },
        BINANCE: { mode: "snapshot", endpoint: "depth" }
      }
    }
  }
});

export function getDatasetCapability(exchange, dataType, interval = null) {
  const exchangeId = String(exchange || "").toUpperCase();
  const definition = typeof dataType === "string" && Object.hasOwn(MARKET_DATA_CATALOG.dataTypes, dataType)
    ? MARKET_DATA_CATALOG.dataTypes[dataType]
    : null;
  if (!Object.hasOwn(MARKET_DATA_CATALOG.exchanges, exchangeId)) {
    return { supported: false, reason: "unknown_exchange", availableIntervals: [] };
  }
  if (!definition) {
    return { supported: false, reason: "unknown_data_type", availableIntervals: [] };
  }
  const provider = definition.exchanges[exchangeId];
  if (!provider) {
    return { supported: false, reason: "unsupported_exchange", availableIntervals: [] };
  }
  const availableIntervals = provider.intervals ? [...provider.intervals] : [];
  if (provider.mode === "events" || provider.mode === "snapshot") {
    return {
      supported: true,
      mode: provider.mode,
      endpoint: provider.endpoint,
      availableIntervals,
      retentionDays: provider.retentionDays ?? null
    };
  }
  if (typeof interval !== "string" || interval.length === 0) {
    return {
      supported: false,
      reason: "interval_required",
      mode: provider.mode,
      endpoint: provider.endpoint,
      availableIntervals,
      retentionDays: provider.retentionDays ?? null
    };
  }
  if (!availableIntervals.includes(interval)) {
    return {
      supported: false,
      reason: "unsupported_interval",
      mode: provider.mode,
      endpoint: provider.endpoint,
      availableIntervals,
      retentionDays: provider.retentionDays ?? null
    };
  }
  return {
    supported: true,
    mode: provider.mode,
    endpoint: provider.endpoint,
    availableIntervals,
    retentionDays: provider.retentionDays ?? null
  };
}

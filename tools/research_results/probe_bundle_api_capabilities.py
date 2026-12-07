#!/usr/bin/env python3
"""Bounded, read-only capability probe for public derivatives market-data APIs.

Checks five symbols, four OHLC families, five intervals, and two time anchors
on Bybit V5 Linear and Binance USDⓈ-M. It also checks current instrument
metadata and latest funding events. No credentials, writes, proxy, or retries.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT")
INTERVALS = {
    "5m": (5, "5", "5m"),
    "15m": (15, "15", "15m"),
    "30m": (30, "30", "30m"),
    "1h": (60, "60", "1h"),
    "2h": (120, "120", "2h"),
}
OHLC_FAMILIES = {
    "last": {
        "bybit": "/v5/market/kline",
        "binance": "/fapi/v1/klines",
    },
    "mark": {
        "bybit": "/v5/market/mark-price-kline",
        "binance": "/fapi/v1/markPriceKlines",
    },
    "index": {
        "bybit": "/v5/market/index-price-kline",
        "binance": "/fapi/v1/indexPriceKlines",
    },
    "premium": {
        "bybit": "/v5/market/premium-index-price-kline",
        "binance": "/fapi/v1/premiumIndexKlines",
    },
}
BASE_URLS = {
    "bybit": "https://api.bybit.com",
    "binance": "https://fapi.binance.com",
}
INTERVAL_MS = {name: minutes * 60_000 for name, (minutes, _, _) in INTERVALS.items()}
USER_AGENT = "raymondovich-bundle-capability-probe/1.0"
REQUEST_DELAY_SECONDS = 0.20
TIMEOUT_SECONDS = 15


def utc_now_ms() -> int:
    return int(datetime.now(timezone.utc).timestamp() * 1000)


def request_json(exchange: str, path: str, params: dict[str, Any]) -> dict[str, Any]:
    query = urllib.parse.urlencode(params)
    url = f"{BASE_URLS[exchange]}{path}?{query}" if query else f"{BASE_URLS[exchange]}{path}"
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    started = time.monotonic()
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            raw = response.read()
            http_status = response.status
        elapsed_ms = round((time.monotonic() - started) * 1000, 1)
        payload = json.loads(raw.decode("utf-8"))
        return {
            "http_status": http_status,
            "elapsed_ms": elapsed_ms,
            "payload": payload,
            "transport_error": None,
        }
    except urllib.error.HTTPError as error:
        body = error.read(2048).decode("utf-8", errors="replace")
        return {
            "http_status": error.code,
            "elapsed_ms": round((time.monotonic() - started) * 1000, 1),
            "payload": None,
            "http_error_body": body[:500],
            "transport_error": None,
        }
    except Exception as error:  # DNS, timeout, TLS, invalid JSON, etc.
        return {
            "http_status": None,
            "elapsed_ms": round((time.monotonic() - started) * 1000, 1),
            "payload": None,
            "http_error_body": None,
            "transport_error": f"{type(error).__name__}: {error}"[:500],
        }


def extract_rows(exchange: str, family: str, payload: Any) -> list[Any] | None:
    if exchange == "bybit":
        if not isinstance(payload, dict) or payload.get("retCode") != 0:
            return None
        result = payload.get("result")
        return result.get("list") if isinstance(result, dict) and isinstance(result.get("list"), list) else None
    if isinstance(payload, list):
        return payload
    return None


def classify(exchange: str, response: dict[str, Any], family: str | None = None) -> dict[str, Any]:
    payload = response["payload"]
    rows = extract_rows(exchange, family or "", payload) if family else None
    if response["transport_error"]:
        status = "transport_error"
    elif response["http_status"] != 200:
        status = "http_error"
    elif exchange == "bybit" and isinstance(payload, dict) and payload.get("retCode") != 0:
        status = "provider_error"
    elif exchange == "binance" and isinstance(payload, dict) and "code" in payload:
        status = "provider_error"
    elif family and rows is None:
        status = "unexpected_shape"
    elif family and not rows:
        status = "empty"
    else:
        status = "ok"
    timestamps: list[int] = []
    if rows:
        for row in rows:
            try:
                timestamps.append(int(row[0]))
            except (TypeError, ValueError, IndexError):
                continue
    return {
        "status": status,
        "http_status": response["http_status"],
        "elapsed_ms": response["elapsed_ms"],
        "row_count": len(rows) if rows is not None else None,
        "first_timestamp_ms": min(timestamps) if timestamps else None,
        "last_timestamp_ms": max(timestamps) if timestamps else None,
        "provider_code": payload.get("retCode") if isinstance(payload, dict) and exchange == "bybit"
            else payload.get("code") if isinstance(payload, dict) and exchange == "binance" else None,
        "provider_message": payload.get("retMsg") if isinstance(payload, dict) and exchange == "bybit"
            else payload.get("msg") if isinstance(payload, dict) and exchange == "binance" else None,
        "http_error_body": response.get("http_error_body"),
        "transport_error": response["transport_error"],
    }


def probe_ohlc(exchange: str, symbol: str, family: str, interval_name: str,
               interval_value: str, anchor_name: str, anchor_ms: int) -> dict[str, Any]:
    interval_ms = INTERVAL_MS[interval_name]
    start_ms = (anchor_ms // interval_ms) * interval_ms
    end_ms = start_ms + interval_ms * 2
    path = OHLC_FAMILIES[family][exchange]
    if exchange == "bybit":
        params = {
            "category": "linear", "symbol": symbol, "interval": interval_value,
            "start": start_ms, "end": end_ms, "limit": 2,
        }
    elif family == "index":
        params = {"pair": symbol, "interval": interval_value, "startTime": start_ms, "endTime": end_ms, "limit": 2}
    else:
        params = {"symbol": symbol, "interval": interval_value, "startTime": start_ms, "endTime": end_ms, "limit": 2}
    response = request_json(exchange, path, params)
    time.sleep(REQUEST_DELAY_SECONDS)
    result = classify(exchange, response, family)
    result.update({
        "exchange": exchange, "symbol": symbol, "family": family,
        "interval": interval_name, "anchor": anchor_name,
        "requested_start_ms": start_ms, "requested_end_ms": end_ms,
        "endpoint": path,
    })
    return result


def probe_metadata_and_funding() -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    bybit_metadata = request_json("bybit", "/v5/market/instruments-info", {"category": "linear", "limit": 1000})
    time.sleep(REQUEST_DELAY_SECONDS)
    payload = bybit_metadata["payload"]
    bybit_rows = payload.get("result", {}).get("list", []) if isinstance(payload, dict) else []
    for symbol in SYMBOLS:
        item = next((row for row in bybit_rows if row.get("symbol") == symbol), None)
        results.append({
            "exchange": "bybit", "kind": "instrument_metadata", "symbol": symbol,
            "status": "transport_error" if bybit_metadata["transport_error"] else "http_error" if bybit_metadata["http_status"] != 200 else "ok" if item else "not_found",
            "contract_status": item.get("status") if item else None,
            "launch_time": item.get("launchTime") if item else None,
            "tick_size": item.get("priceFilter", {}).get("tickSize") if item else None,
            "qty_step": item.get("lotSizeFilter", {}).get("qtyStep") if item else None,
            "http_status": bybit_metadata["http_status"],
            "http_error_body": bybit_metadata.get("http_error_body"),
            "transport_error": bybit_metadata["transport_error"],
        })

    binance_info = request_json("binance", "/fapi/v1/exchangeInfo", {})
    time.sleep(REQUEST_DELAY_SECONDS)
    payload = binance_info["payload"]
    binance_rows = payload.get("symbols", []) if isinstance(payload, dict) else []
    for symbol in SYMBOLS:
        item = next((row for row in binance_rows if row.get("symbol") == symbol), None)
        filters = {row.get("filterType"): row for row in item.get("filters", [])} if item else {}
        results.append({
            "exchange": "binance", "kind": "instrument_metadata", "symbol": symbol,
            "status": "transport_error" if binance_info["transport_error"] else "http_error" if binance_info["http_status"] != 200 else "ok" if item else "not_found",
            "contract_status": item.get("status") if item else None,
            "contract_type": item.get("contractType") if item else None,
            "onboard_date": item.get("onboardDate") if item else None,
            "tick_size": filters.get("PRICE_FILTER", {}).get("tickSize") if item else None,
            "qty_step": filters.get("LOT_SIZE", {}).get("stepSize") if item else None,
            "http_status": binance_info["http_status"],
            "http_error_body": binance_info.get("http_error_body"),
            "transport_error": binance_info["transport_error"],
        })

    for exchange, path, params_key in (
        ("bybit", "/v5/market/funding/history", "bybit"),
        ("binance", "/fapi/v1/fundingRate", "binance"),
    ):
        for symbol in SYMBOLS:
            params = {"category": "linear", "symbol": symbol, "limit": 2} if exchange == "bybit" else {"symbol": symbol, "limit": 2}
            response = request_json(exchange, path, params)
            time.sleep(REQUEST_DELAY_SECONDS)
            payload = response["payload"]
            rows = payload.get("result", {}).get("list", []) if exchange == "bybit" and isinstance(payload, dict) else payload if isinstance(payload, list) else None
            if response["transport_error"]:
                status = "transport_error"
            elif response["http_status"] != 200:
                status = "http_error"
            elif exchange == "bybit" and isinstance(payload, dict) and payload.get("retCode") != 0:
                status = "provider_error"
            elif rows is None:
                status = "unexpected_shape"
            else:
                status = "ok" if rows else "empty"
            timestamps = []
            for row in rows or []:
                value = row.get("fundingRateTimestamp") if exchange == "bybit" else row.get("fundingTime")
                try:
                    timestamps.append(int(value))
                except (TypeError, ValueError):
                    pass
            results.append({
                "exchange": exchange, "kind": "funding_latest", "symbol": symbol,
                "status": status, "row_count": len(rows) if rows is not None else None,
                "first_timestamp_ms": min(timestamps) if timestamps else None,
                "last_timestamp_ms": max(timestamps) if timestamps else None,
                "http_status": response["http_status"],
                "http_error_body": response.get("http_error_body"),
                "transport_error": response["transport_error"],
                "endpoint": path,
            })
    return results


def main() -> None:
    now_ms = utc_now_ms()
    anchors = {
        "recent": now_ms - 3 * 2 * 60 * 60 * 1000,
        "historical_90d": now_ms - 90 * 24 * 60 * 60 * 1000,
    }
    results: list[dict[str, Any]] = []
    for exchange in ("bybit", "binance"):
        for symbol in SYMBOLS:
            for family in OHLC_FAMILIES:
                for interval_name, (_, bybit_interval, binance_interval) in INTERVALS.items():
                    interval_value = bybit_interval if exchange == "bybit" else binance_interval
                    for anchor_name, anchor_ms in anchors.items():
                        results.append(probe_ohlc(exchange, symbol, family, interval_name,
                                                  interval_value, anchor_name, anchor_ms))
    metadata_and_funding = probe_metadata_and_funding()
    results.extend(metadata_and_funding)

    counts: dict[str, int] = {}
    for item in results:
        status = item.get("status", "unknown")
        counts[status] = counts.get(status, 0) + 1
    report = {
        "schema_version": "1.0.0",
        "probe": "historical-data-bundle-v2-capability",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "symbols": list(SYMBOLS),
        "intervals": list(INTERVALS),
        "ohlc_families": list(OHLC_FAMILIES),
        "anchors": {name: datetime.fromtimestamp(value / 1000, timezone.utc).isoformat()
                    for name, value in anchors.items()},
        "request_policy": {
            "public_endpoints_only": True, "credentials_used": False,
            "proxy_used": False, "retries": 0,
            "delay_seconds": REQUEST_DELAY_SECONDS, "timeout_seconds": TIMEOUT_SECONDS,
        },
        "summary": {
            "total_checks": len(results),
            "http_requests_expected": 400 + 2 + len(SYMBOLS) * 2,
            "status_counts": counts,
        },
        "results": results,
        "interpretation": (
            "A successful two-row sample confirms only that this endpoint returned data "
            "for this symbol/interval/anchor from this runner at retrieval time. It does "
            "not establish full historical coverage, continuity, completeness, or data quality."
        ),
    }
    output = Path("bundle-api-capability-report.json")
    output.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(report["summary"], sort_keys=True))
    print(f"Report written: {output}")


if __name__ == "__main__":
    main()

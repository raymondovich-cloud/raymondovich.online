import unittest

from probe_bundle_api_capabilities import classify, extract_rows


class CapabilityProbeTests(unittest.TestCase):
    def test_bybit_success_extracts_rows_and_timestamps(self):
        response = {
            "http_status": 200,
            "elapsed_ms": 12.5,
            "payload": {
                "retCode": 0,
                "retMsg": "OK",
                "result": {"list": [["1000", "1", "2", "0.5", "1.5"]]},
            },
            "http_error_body": None,
            "transport_error": None,
        }
        result = classify("bybit", response, "last")
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["row_count"], 1)
        self.assertEqual(result["first_timestamp_ms"], 1000)
        self.assertEqual(result["last_timestamp_ms"], 1000)

    def test_binance_success_extracts_array(self):
        payload = [[2000, "1", "2", "0.5", "1.5", "10"]]
        self.assertEqual(extract_rows("binance", "last", payload), payload)
        result = classify("binance", {
            "http_status": 200,
            "elapsed_ms": 9,
            "payload": payload,
            "http_error_body": None,
            "transport_error": None,
        }, "last")
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["first_timestamp_ms"], 2000)

    def test_bybit_provider_error_is_not_empty_data(self):
        result = classify("bybit", {
            "http_status": 200,
            "elapsed_ms": 4,
            "payload": {"retCode": 10001, "retMsg": "parameter error"},
            "http_error_body": None,
            "transport_error": None,
        }, "last")
        self.assertEqual(result["status"], "provider_error")
        self.assertEqual(result["provider_code"], 10001)

    def test_http_geo_block_is_not_transport_failure(self):
        result = classify("bybit", {
            "http_status": 403,
            "elapsed_ms": 3,
            "payload": None,
            "http_error_body": "blocked by region",
            "transport_error": None,
        }, "last")
        self.assertEqual(result["status"], "http_error")
        self.assertEqual(result["http_status"], 403)
        self.assertEqual(result["http_error_body"], "blocked by region")
        self.assertIsNone(result["transport_error"])

    def test_dns_or_timeout_is_transport_failure(self):
        result = classify("binance", {
            "http_status": None,
            "elapsed_ms": 15000,
            "payload": None,
            "http_error_body": None,
            "transport_error": "TimeoutError",
        }, "last")
        self.assertEqual(result["status"], "transport_error")


if __name__ == "__main__":
    unittest.main()

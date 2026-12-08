import unittest

from migration import catalog, compare_rows, run_parity


class ParityTests(unittest.TestCase):
    def test_fixed_query_preserves_business_rules(self):
        result = run_parity("fixed")
        self.assertTrue(result["passed"])
        self.assertEqual(result["differences"], [])
        self.assertEqual(
            [(r["sale_date"], r["region"], r["order_count"], r["net_cents"])
             for r in result["actual"]],
            [
                ("2024-06-01", "UNKNOWN", 1, 800),
                ("2024-06-01", "West", 3, 2599 + 0 - 500),
                ("2024-06-02", "East", 1, 1000),
                ("2024-06-02", "West", 1, 0),
            ],
        )

    def test_broken_query_counts_voided_order_and_preserves_group_count(self):
        result = run_parity("broken")
        self.assertFalse(result["passed"])
        self.assertEqual(len(result["expected"]), len(result["actual"]))
        self.assertEqual(result["differences"], [{
            "sale_date": "2024-06-01",
            "region": "West",
            "expected": {
                "sale_date": "2024-06-01", "region": "West", "order_count": 3, "net_cents": 2099,
            },
            "actual": {
                "sale_date": "2024-06-01", "region": "West", "order_count": 4, "net_cents": 14599,
            },
        }])

    def test_compare_reports_amount_drift_at_equal_order_counts(self):
        expected = [{"sale_date": "2024-06-01", "region": "West", "order_count": 3, "net_cents": 2099}]
        actual = [dict(expected[0], net_cents=2001)]
        self.assertEqual(compare_rows(expected, actual), [{
            "sale_date": "2024-06-01", "region": "West", "expected": expected[0], "actual": actual[0],
        }])

    def test_compare_reports_count_drift_at_equal_amounts(self):
        expected = [{"sale_date": "2024-06-01", "region": "West", "order_count": 3, "net_cents": 2099}]
        actual = [dict(expected[0], order_count=2)]
        self.assertEqual(len(compare_rows(expected, actual)), 1)

    def test_compare_reports_missing_and_unexpected_groups(self):
        expected = [{"sale_date": "2024-06-01", "region": "West", "order_count": 3, "net_cents": 2099}]
        actual = [dict(expected[0], region="East")]
        self.assertEqual(compare_rows(expected, actual), [
            {"sale_date": "2024-06-01", "region": "East", "expected": None, "actual": actual[0]},
            {"sale_date": "2024-06-01", "region": "West", "expected": expected[0], "actual": None},
        ])

    def test_compare_ignores_order_but_rejects_duplicate_groups(self):
        rows = run_parity("fixed")["actual"]
        self.assertEqual(compare_rows(rows, rows[::-1]), [])
        with self.assertRaisesRegex(ValueError, "duplicate day/region"):
            compare_rows(rows, rows + rows[:1])

    def test_unknown_candidate_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "candidate must be"):
            run_parity("other")

    def test_catalog_includes_vendor_sources_and_real_diff(self):
        data = catalog()
        self.assertIn("QUALIFY ROW_NUMBER()", data["legacy_sql"])
        self.assertIn("    WHERE status = 'POSTED'", data["broken_sql"])
        self.assertIn("WHERE event_rank = 1 AND status = 'POSTED'", data["fixed_sql"])
        self.assertIn("-    WHERE status = 'POSTED'", data["diff"])
        self.assertIn("+WHERE event_rank = 1 AND status = 'POSTED'", data["diff"])

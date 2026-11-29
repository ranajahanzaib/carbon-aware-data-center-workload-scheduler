import unittest
from datetime import datetime, timezone

from fetch_neso import next_settlement_start, normalize


class NesoFetchTests(unittest.TestCase):
    def test_settlement_rounding(self):
        self.assertEqual(
            next_settlement_start(datetime(2026, 1, 1, 10, 10, tzinfo=timezone.utc)).isoformat(),
            "2026-01-01T10:30:00+00:00",
        )
        self.assertEqual(
            next_settlement_start(datetime(2026, 1, 1, 10, 45, tzinfo=timezone.utc)).isoformat(),
            "2026-01-01T11:00:00+00:00",
        )

    def test_normalizes_forecast_without_claiming_actual(self):
        rows = normalize(
            {
                "data": [
                    {
                        "from": "2026-01-01T10:30Z",
                        "to": "2026-01-01T11:00Z",
                        "regions": [
                            {
                                "regionid": 13,
                                "shortname": "London",
                                "dnoregion": "Example DNO",
                                "intensity": {"forecast": 142, "index": "moderate"},
                                "generationmix": [{"fuel": "wind", "perc": 50}],
                            },
                            {"regionid": 1, "shortname": "Missing", "intensity": {"forecast": None}},
                        ],
                    }
                ]
            }
        )
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["carbon_intensity_gco2e_per_kwh"], 142)
        self.assertEqual(rows[0]["region"], "London")


if __name__ == "__main__":
    unittest.main()

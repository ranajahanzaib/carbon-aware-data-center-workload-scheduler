import json
import unittest
from copy import deepcopy
from pathlib import Path

from main import solve, validate_schedule


class OptimizerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture = Path(__file__).resolve().parents[2] / "data/fixtures/demo.json"
        cls.dataset = json.loads(fixture.read_text())

    def test_cp_sat_returns_feasible_capacity_respecting_assignments(self):
        result = solve({"dataset": self.dataset, "impact": "carbon"})
        self.assertEqual(result["policy"], "ortools_cp_sat")
        self.assertIn(result["solver"]["status"], {"OPTIMAL", "FEASIBLE"})
        self.assertTrue(result["capacity_valid"])
        self.assertGreater(result["metrics"]["scheduled"], 0)
        self.assertEqual(len(result["assignments"]), result["metrics"]["scheduled"])

    def test_water_objective_uses_water_accounting(self):
        result = solve({"dataset": self.dataset, "impact": "water"})
        self.assertEqual(result["impact"], "water")
        self.assertGreater(result["metrics"]["water_l"], 0)

    def test_independent_validator_rejects_capacity_overbooking(self):
        scenario = deepcopy(self.dataset)
        region = scenario["regions"][0]
        jobs = [
            job
            for job in scenario["workloads"]
            if region["id"] in job["allowed_regions"]
        ][:2]
        region["cpu_cores"] = 1
        for job in jobs:
            job["cpu_cores"] = 1
            job["allowed_regions"] = [region["id"]]
            job["release_hour"] = 0
        assignments = [
            {
                "workload_id": job["id"],
                "region_id": region["id"],
                "start_hour": 0,
                "finish_hour": job["duration_hours"],
            }
            for job in jobs
        ]
        self.assertFalse(validate_schedule(scenario, assignments))


if __name__ == "__main__":
    unittest.main()

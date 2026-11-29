"""Validate the checked-in synthetic scenario contract and explicit provenance."""
import json
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "data/fixtures/demo.json"
data = json.loads(path.read_text())
assert data["horizon_hours"] > 0
assert "SYNTHETIC" in data["provenance"]
assert len(data["regions"]) >= 2 and len(data["workloads"]) >= 1
for region in data["regions"]:
    assert len(region["profiles"]) >= data["horizon_hours"]
    assert all(p["co2e_g_per_kwh"] >= 0 and p["water_l_per_kwh"] >= 0 for p in region["profiles"])
for job in data["workloads"]:
    assert 0 <= job["release_hour"] < job["deadline_hour"] <= data["horizon_hours"]
    assert job["duration_hours"] > 0 and job["energy_kwh_per_hour"] > 0
print(f"Valid synthetic scenario: {len(data['regions'])} regions, {len(data['workloads'])} workloads, {data['horizon_hours']} hours")

"""Solve the shared scheduling contract with OR-Tools CP-SAT."""

from __future__ import annotations

import json
import sys
import time
from typing import Any

from ortools.sat.python import cp_model


def validate_schedule(data: dict[str, Any], assignments: list[dict[str, Any]]) -> bool:
    """Independently verify eligibility, windows, uniqueness, and hourly resources."""
    jobs = {job["id"]: job for job in data["workloads"]}
    regions = {region["id"]: region for region in data["regions"]}
    seen: set[str] = set()
    used: dict[str, list[dict[str, int]]] = {
        region_id: [
            {"cpu_cores": 0, "gpu_units": 0, "memory_gib": 0}
            for _ in range(data["horizon_hours"])
        ]
        for region_id in regions
    }
    for assignment in assignments:
        job = jobs.get(assignment["workload_id"])
        region = regions.get(assignment["region_id"])
        if job is None or region is None or job["id"] in seen:
            return False
        seen.add(job["id"])
        start, finish = assignment["start_hour"], assignment["finish_hour"]
        if (
            start < job["release_hour"]
            or finish != start + job["duration_hours"]
            or finish > job["deadline_hour"]
            or finish > data["horizon_hours"]
        ):
            return False
        if job["allowed_regions"] and region["id"] not in job["allowed_regions"]:
            return False
        for hour in range(start, finish):
            slot = used[region["id"]][hour]
            for resource in ("cpu_cores", "gpu_units", "memory_gib"):
                slot[resource] += int(job[resource])
                if slot[resource] > int(region[resource]):
                    return False
    return True


def solve(request: dict[str, Any]) -> dict[str, Any]:
    data = request["dataset"]
    impact = request.get("impact", "carbon")
    horizon = int(data["horizon_hours"])
    regions = data["regions"]
    jobs = data["workloads"]
    model = cp_model.CpModel()
    choices: dict[tuple[str, str, int], cp_model.IntVar] = {}
    by_job: dict[str, list[cp_model.IntVar]] = {job["id"]: [] for job in jobs}
    candidates: dict[tuple[str, str, int], tuple[dict[str, Any], dict[str, Any]]] = {}
    dropped: dict[str, cp_model.IntVar] = {}

    for job in jobs:
        earliest = max(0, int(job["release_hour"]))
        latest = min(
            int(job["deadline_hour"]) - int(job["duration_hours"]),
            horizon - int(job["duration_hours"]),
        )
        for region in regions:
            if job["allowed_regions"] and region["id"] not in job["allowed_regions"]:
                continue
            if (
                job["cpu_cores"] > region["cpu_cores"]
                or job["gpu_units"] > region["gpu_units"]
                or job["memory_gib"] > region["memory_gib"]
            ):
                continue
            for start in range(earliest, latest + 1):
                key = (job["id"], region["id"], start)
                variable = model.new_bool_var(f"x_{job['id']}_{region['id']}_{start}")
                choices[key] = variable
                by_job[job["id"]].append(variable)
                candidates[key] = (job, region)
        dropped[job["id"]] = model.new_bool_var(f"drop_{job['id']}")
        model.add(sum(by_job[job["id"]]) + dropped[job["id"]] == 1)

    for region in regions:
        for hour in range(horizon):
            active = [
                (key, var)
                for key, var in choices.items()
                if key[1] == region["id"]
                and key[2] <= hour < key[2] + int(candidates[key][0]["duration_hours"])
            ]
            for field, capacity in (
                ("cpu_cores", region["cpu_cores"]),
                ("gpu_units", region["gpu_units"]),
                ("memory_gib", region["memory_gib"]),
            ):
                model.add(
                    sum(int(candidates[key][0][field]) * var for key, var in active)
                    <= int(capacity)
                )

    objective_terms = []
    drop_penalty = 10**12
    for variable in dropped.values():
        objective_terms.append(drop_penalty * variable)
    for key, variable in choices.items():
        job, region = candidates[key]
        start = key[2]
        energy_per_hour = float(job["energy_kwh_per_hour"])
        intensity_field = "water_l_per_kwh" if impact == "water" else "co2e_g_per_kwh"
        multiplier = 10_000 if impact == "water" else 100
        impact_cost = sum(
            float(region["profiles"][hour][intensity_field])
            * energy_per_hour
            * float(region["pue"])
            for hour in range(start, start + int(job["duration_hours"]))
        )
        delay_cost = max(0, start - int(job["release_hour"])) * 15
        objective_terms.append(
            (round(impact_cost * multiplier) + delay_cost) * variable
        )
    model.minimize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 15.0
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = 42
    started = time.perf_counter()
    status = solver.solve(model)
    runtime_ms = int((time.perf_counter() - started) * 1000)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError(f"CP-SAT returned {solver.status_name(status)}")

    assignments = []
    unscheduled = []
    for job in jobs:
        picked = next(
            (
                key
                for key, variable in choices.items()
                if key[0] == job["id"] and solver.boolean_value(variable)
            ),
            None,
        )
        if picked is None:
            unscheduled.append(job["id"])
            continue
        _, region_id, start = picked
        region = next(item for item in regions if item["id"] == region_id)
        finish = start + int(job["duration_hours"])
        energy = float(job["energy_kwh_per_hour"]) * int(job["duration_hours"])
        co2 = sum(
            float(job["energy_kwh_per_hour"])
            * float(region["pue"])
            * float(region["profiles"][h]["co2e_g_per_kwh"])
            for h in range(start, finish)
        )
        water = sum(
            float(job["energy_kwh_per_hour"])
            * float(region["pue"])
            * float(region["profiles"][h]["water_l_per_kwh"])
            for h in range(start, finish)
        )
        assignments.append(
            {
                "workload_id": job["id"],
                "workload_name": job["name"],
                "region_id": region_id,
                "region_name": region["name"],
                "start_hour": start,
                "finish_hour": finish,
                "delay_hours": max(0, start - int(job["release_hour"])),
                "energy_kwh": energy,
                "co2e_g": co2,
                "water_l": water,
                "reason": f"CP-SAT selected {region_id} at hour {start} in a globally feasible minimum-objective schedule",
            }
        )
    assignments.sort(key=lambda a: (a["start_hour"], a["region_id"], a["workload_id"]))
    capacity_valid = validate_schedule(data, assignments)
    if not capacity_valid:
        raise RuntimeError("Independent schedule validation failed")
    count = len(assignments)
    energy = sum(a["energy_kwh"] for a in assignments)
    facility = sum(
        a["energy_kwh"]
        * float(next(r for r in regions if r["id"] == a["region_id"])["pue"])
        for a in assignments
    )
    metrics = {
        "scheduled": count,
        "unscheduled": len(unscheduled),
        "deadline_satisfaction_pct": count * 100.0 / len(jobs) if jobs else 0.0,
        "energy_kwh": energy,
        "facility_energy_kwh": facility,
        "co2e_kg": sum(a["co2e_g"] for a in assignments) / 1000.0,
        "water_l": sum(a["water_l"] for a in assignments),
        "mean_delay_hours": sum(a["delay_hours"] for a in assignments) / count
        if count
        else 0.0,
    }
    return {
        "policy": "ortools_cp_sat",
        "impact": impact,
        "assignments": assignments,
        "unscheduled_ids": unscheduled,
        "metrics": metrics,
        "capacity_valid": capacity_valid,
        "provenance": data["provenance"],
        "solver": {
            "name": "OR-Tools CP-SAT",
            "status": solver.status_name(status),
            "runtime_ms": runtime_ms,
            "objective_value": solver.objective_value,
            "best_bound": solver.best_objective_bound,
            "optimality_gap": abs(solver.objective_value - solver.best_objective_bound)
            / max(abs(solver.objective_value), 1.0),
        },
    }


if __name__ == "__main__":
    try:
        payload = json.load(sys.stdin)
        print(json.dumps(solve(payload), separators=(",", ":")))
    except (KeyError, TypeError, ValueError, RuntimeError) as exc:
        print(f"optimizer error: {exc}", file=sys.stderr)
        raise SystemExit(2)

# Scheduling policies

## Implemented Rust policies

The local engine exposes these strategies through `GET /api/v1/policies` and `POST /api/v1/simulations`:

- `baseline`: first-come, first-served order with earliest feasible placement.
- `earliest_deadline`: deadline, arrival, and ID ordering with earliest feasible placement.
- `priority`: descending workload priority, then deadline, arrival, and ID; the fixture's priority values are synthetic.
- `load_balanced`: earliest feasible workload ordering, scoring projected CPU, GPU, and memory use without reading electricity profiles.
- `carbon_temporal`: pin each job to its first allowed region with a feasible execution window, then choose its lowest-impact feasible time.
- `carbon_spatial`: keep each job at its earliest feasible time and choose the lowest-impact eligible region.
- `carbon`: hybrid greedy search over eligible regions and feasible times.

All policies use the same independent capacity and deadline validator. They are deterministic, non-preemptive heuristics; `carbon` is not a global optimum. The priority policy does not implement aging or starvation prevention.

## Greedy objective

For carbon-aware policies, feasible placements are checked against CPU, GPU, and memory capacity at every occupied hour. The placement score is the mean selected-profile intensity over the execution interval, plus `0.15 × wait hours` and `0.001 × region order`. The selected indicator is CO₂e by default or water intensity when selected. Jobs are assigned sequentially, so later choices see capacity already reserved by earlier jobs.

## CP-SAT

The Python optimizer defines binary assignment variables for eligible job/region/start combinations, one assignment-or-drop constraint per job, and per-region/per-hour CPU, GPU, and memory capacity constraints. It minimizes an integer-scaled selected environmental impact plus a delay penalty and a large explicit penalty for an unscheduled job. The solver uses one worker, seed 42, and a 15-second limit. Its response includes solver status, runtime, objective, bound, and gap.

The Rust policies and Python optimizer currently share the same small synthetic fixture. Solver performance on it is not a scalability benchmark.

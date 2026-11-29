# Optimization model

For each workload `j`, eligible region `r`, and feasible integer start `t`, CP-SAT creates a Boolean variable `x[j,r,t]`. A drop variable `u[j]` allows the model to represent infeasibility explicitly:

```text
Σ(r,t) x[j,r,t] + u[j] = 1
Σ(j,r,t active at h) cpu[j] × x[j,r,t] ≤ cpu_capacity[r]
Σ(j,r,t active at h) gpu[j] × x[j,r,t] ≤ gpu_capacity[r]
Σ(j,r,t active at h) memory[j] × x[j,r,t] ≤ memory_capacity[r]
```

The integer objective sums scaled regional profile impact × per-hour workload energy × PUE, plus an integer waiting penalty, plus a large unscheduled-job penalty. CO₂e and water use separate indicator fields and scaling. The solver has one worker, a fixed random seed, and a 15-second time limit. The result must pass an independent validator after extraction. `OPTIMAL` means the best bound equals the found objective; `FEASIBLE` means a valid schedule exists but optimality is unproven within the limit.

The current response includes solver status, runtime, objective value, best bound, and relative gap. No exhaustive small-instance cross-check has been added yet.

# Experimental methodology

The current paired comparison uses one fixed synthetic scenario, a first-come, first-served baseline, and a selected Rust policy (hybrid carbon-aware by default). A separate action runs the CP-SAT model with either the climate-impact or water objective. Workload and profile inputs are identical within a comparison. Schedule metrics are calculated from the returned assignments, and capacity feasibility is independently checked.

This is a software demonstration, not a published experiment. It has no real workload trace, observed electricity profile, forecast model, repeated sample distribution, confidence interval, baseline sensitivity analysis, or hardware throughput benchmark. A CP-SAT timeout can return a feasible incumbent rather than a proven optimum; the API preserves that solver status. Results must be described as scenario outputs and not generalized to actual infrastructure.

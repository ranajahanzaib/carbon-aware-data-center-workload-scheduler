# Simulation engine

The current Rust engine is a deterministic batch placement simulator. It orders jobs by release hour, then longer duration and ID, and evaluates allowed regions and contiguous start intervals. Capacity is represented as an hourly calendar of CPU cores, GPU units, and GiB of memory. Each assignment is checked against the entire interval before the calendar is updated.

The engine returns one assignment per scheduled workload, selected region, relative start and finish hours, delay, modeled IT electricity, CO₂e, water, and an explanation string. Jobs that have no feasible interval are returned as unscheduled. A second validation pass checks uniqueness, region eligibility, release/deadline windows, and every hourly resource sum.

This batch simulator does not model individual arrival events, failures, retries, checkpointing, storage, network transfer, data locality, or autoscaling. It is not a general discrete-event engine.

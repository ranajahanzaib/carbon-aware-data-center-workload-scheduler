# Known limitations

- The bundled run fixture's profiles, capacity, PUE, energy demand, priorities, and workload arrivals are synthetic. An optional NESO regional forecast acquisition exists, but the scheduler and UI do not consume it. Historical observed grid and workload datasets are not integrated.
- The regional figure is a schematic network, not a geographic map or geospatial boundary visualization.
- Rust exposes FCFS, EDF, priority, load-balanced, carbon-temporal, carbon-spatial, and hybrid carbon-aware greedy policies. They remain non-preemptive heuristics; priority aging, a policy trait/plugin interface, and exhaustive optimizer cross-checks are not implemented. CP-SAT is the only global optimizer.
- Capacity calendars account for CPU, GPU, and memory only. Storage, network capacity, GPU class, data locality, transfer overhead, and reservation constraints are absent.
- The simulator schedules whole contiguous jobs but does not emit a discrete-event trace or model failures, queue arrivals during a run, or autoscaling.
- The environmental model uses fixed PUE and average synthetic impact profiles. It omits marginal grid emissions, lifecycle inventories, uncertainty, and several water-footprint dimensions.
- The Go API is a local single-user service. Runs are local JSON files; authentication, cross-instance persistence, rate limiting by identity, SSE, and distributed orchestration are not implemented.
- The web console provides one shell with six views. Dedicated region and workload detail routes, forecast comparisons, advanced charts, and additional export formats are not implemented.
- Docker, Kubernetes deployment, the Kubernetes scheduler integration, OpenTelemetry, Prometheus, CI test matrix, and public benchmark results remain unimplemented.
- Browser-based visual and responsive QA has not been completed; interface behavior has been checked through local builds and API requests.

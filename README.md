# CarbonShift

**Computing in sync with the grid.** CarbonShift is an open-source research and engineering platform for comparing distributed workload schedules across space and time while accounting for regional electricity carbon intensity, facility water footprint, and physical infrastructure constraints.

[![CI](https://github.com/ranajahanzaib/carbon-aware-data-center-workload-scheduler/actions/workflows/ci.yml/badge.svg)](https://github.com/ranajahanzaib/carbon-aware-data-center-workload-scheduler/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Rust](https://img.shields.io/badge/Rust-1.85%2B-orange.svg)](crates/)
[![Go](https://img.shields.io/badge/Go-1.24%2B-00ADD8.svg)](services/api/)
[![Python](https://img.shields.io/badge/Python-3.11%2B%20|%20OR--Tools-3776AB.svg)](services/optimizer/)
[![Next.js](https://img.shields.io/badge/Next.js-15%2B-black.svg)](apps/web/)

---

![CarbonShift Operations Overview](docs/screenshots/overview.png)
_CarbonShift Operations Overview: multi-region operational dashboard comparing baseline first-come, first-served execution against carbon-aware spatial and temporal workload placement._

---

> **Demonstration data notice:** The bundled workload traces, data center resource envelopes, Power Usage Effectiveness (PUE) factors, grid electricity-impact profiles, and water intensity series are deterministic synthetic models designed for computational research. Output metrics describe model behavior on this scenario; they are not empirical measurements, operational telemetry, or promises of real-world facility savings.

---

## The Problem

Data centers consume over 1–2% of global electricity, a share rapidly expanding with intensive AI training, batch inference, and analytical workloads. However, grid carbon intensity and water consumption vary dramatically across hours and geography based on wind, solar, hydro availability, and ambient temperatures:

- **Temporal variance:** A workload executing at noon in a solar-heavy grid may produce a fraction of the emissions of the same workload running at 8 PM during fossil peaking hours.
- **Geographical variance:** Shifting compute from a coal-dependent grid to a hydro- or geothermal-rich region can immediately slash life-cycle carbon impact.
- **Infrastructure constraints:** Workloads cannot simply move arbitrarily. Real-world systems are constrained by finite CPU, GPU, and RAM capacities, non-negotiable service-level agreements (SLAs), release times, deadlines, and data-sovereignty restrictions.
- **Ecological trade-offs:** Carbon and water are not interchangeable. A region with zero-carbon hydroelectric power or evaporative cooling towers may have a significant water footprint, while a dry desert facility may have low water intensity but higher grid emissions.

CarbonShift provides a rigorous, reproducible environment to formulate, simulate, solve, and visualize these multi-objective scheduling challenges.

---

## Key Features

- **High-Performance Rust Scheduling Engine (`scheduler-core` & `scheduler-cli`):** Microsecond-latency deterministic non-preemptive heuristics supporting:
  - Baseline First-Come, First-Served (FCFS)
  - Earliest Deadline First (EDF)
  - Priority-Aware Scheduling
  - Resource Load Balancing (CPU, GPU, RAM)
  - Carbon-Aware Temporal Shifting (delaying jobs within allowable SLA windows)
  - Carbon-Aware Spatial Shifting (routing jobs to cleaner allowable regions)
  - Hybrid Spatio-Temporal Optimization
- **Mathematical Constraint Optimizer (`services/optimizer`):** Exact time-indexed assignment model implemented in Python using Google OR-Tools CP-SAT solver, enforcing non-overlapping resource capacity constraints and evaluating global objective bounds.
- **Robust Go REST API (`services/api`):** Production-grade HTTP service handling scenario projections, policy queries, synchronous simulation dispatch, artifact hashing, and experiment management.
- **Interactive Research Console (`apps/web`):** Next.js and TypeScript visual workbench with responsive grid intelligence plots, Gantt schedule observatory, heuristic-versus-solver comparisons, and CSV export.
- **Verifiable Audit Trail:** Every simulation run captures scenario input SHA-256 digests, parameter configurations, feasibility certifications, and solver gaps under `data/processed/runs/`.
- **Offline Synthetic Scenario & Live Data Tooling:** Bundled 4-region, 14-workload, 48-hour deterministic fixture plus an optional ingestion script (`scripts/fetch_neso.py`) for live UK NESO regional carbon intensity forecasts.

---

## Visual Tour & Feature Showcase

### 1. Operations Overview

The central cockpit displays aggregate performance indicators across the 48-hour horizon, comparing baseline FCFS against carbon-aware spatial and temporal placement. Users can immediately inspect total carbon avoided, water footprint changes, mean workload delay, and regional demand balance.

![Operations Overview](docs/screenshots/overview.png)

### 2. Grid Intelligence

Visualize 48-hour regional grid trajectories across Nordic West, Central Europe, US East, and UK South. Compare forecast carbon intensity (g CO₂e/kWh), water consumption intensity (L/kWh), and renewable generation fractions side-by-side to understand environmental arbitrage opportunities.

![Grid Intelligence](docs/screenshots/grid-intelligence.png)

### 3. Schedule Observatory

An interactive Gantt timeline mapping every computational job to its assigned data center and time slot. Inspect job duration, release hour, hard deadline, delay penalty, energy consumption, and resulting carbon footprint.

![Schedule Observatory](docs/screenshots/schedule-observatory.png)

### 4. Optimization Lab

Experiment with seven distinct scheduling heuristics or run the full OR-Tools CP-SAT integer programming solver. Inspect solver status (`OPTIMAL` vs. `FEASIBLE`), runtime latency, and the mathematical optimality gap.

![Optimization Lab](docs/screenshots/optimization-lab.png)

### 5. Experiment History & Audit Records

Every simulation and optimization execution is persisted with a deterministic SHA-256 fingerprint, timestamp, policy metadata, and metrics payload. Export schedules directly to CSV for external statistical analysis.

![Experiments & Audit Records](docs/screenshots/experiments.png)

### 6. Command-Line Interface (CLI)

For automated pipelines, continuous integration, and cluster batch processing, CarbonShift provides native CLI and API entry points.

![CLI Demonstration](docs/screenshots/cli-demo.png)

---

## Architecture

CarbonShift employs a polyglot modular architecture where each service handles its domain with optimal efficiency:

```text
┌────────────────────────────────────────────────────────┐
│                   Next.js Web Console                  │
│       (Interactive Exploration, Charts, Lab & CSV)      │
└───────────────────────────┬────────────────────────────┘
                            │ HTTP / JSON
┌───────────────────────────▼────────────────────────────┐
│                    Go REST API Server                  │
│     (Health, Scenario Projections, Runs & Artifacts)    │
└─────────────┬────────────────────────────┬─────────────┘
              │ stdin / stdout             │ stdin / stdout
┌─────────────▼──────────────┐ ┌───────────▼─────────────┐
│    Rust Scheduler Engine   │ │    Python OR-Tools      │
│  (7 Non-Preemptive Greedy  │ │     CP-SAT Solver       │
│    Heuristic Policies)     │ │  (Exact Mixed-Integer)  │
└────────────────────────────┘ └─────────────────────────┘
              ▲                            ▲
              └──────────────┬─────────────┘
                             │
               ┌─────────────┴────────────┐
               │ Deterministic Scenario   │
               │  data/fixtures/demo.json │
               └──────────────────────────┘
```

---

## Getting Started

### Prerequisites

- **Node.js** v20.9+ and **pnpm**
- **Rust / Cargo** (1.85+ stable)
- **Go** (1.24+ or 1.27+)
- **Python** 3.11+ and **uv**

### Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/ranajahanzaib/carbon-aware-data-center-workload-scheduler.git
cd carbon-aware-data-center-workload-scheduler

# 2. Install dependencies and compile binaries
make setup

# 3. Launch the full environment (API + Web Console)
make demo
```

Once started, open the printed URL (typically [http://localhost:3000](http://localhost:3000) or next available port). The API server runs at [http://localhost:8080](http://localhost:8080) (or next available port).

For active development with hot module reloading, run `make dev` instead of `make demo`.

---

## Developer Commands

The included `Makefile` automates build, validation, testing, and lifecycle tasks:

| Target           | Description                                                                                          |
| :--------------- | :--------------------------------------------------------------------------------------------------- |
| `make setup`     | Install frontend dependencies, lock Python packages, and build release binaries                      |
| `make dev`       | Start the Go API and Next.js development server with hot-reloading                                   |
| `make demo`      | Build all services and launch production-mode preview                                                |
| `make build`     | Build the Rust CLI binary, Go API binary, and Next.js frontend                                       |
| `make validate`  | Run all test suites: Python data checks, Rust unit tests, Go API tests, and OR-Tools optimizer tests |
| `make test`      | Alias for `make validate`                                                                            |
| `make lint`      | Run Rust `clippy` & `fmt`, Go `vet` & `fmt`, Python `ruff`, and Next.js `eslint` & `tsc`             |
| `make simulate`  | Execute a carbon-aware hybrid simulation via the local API                                           |
| `make optimize`  | Execute the OR-Tools CP-SAT constraint optimization via the local API                                |
| `make data`      | Validate the bundled synthetic scenario fixture                                                      |
| `make data-live` | Download and normalize 48-hour regional carbon forecasts from UK NESO                                |
| `make security`  | Run Gitleaks credential and secret scanning                                                          |
| `make clean`     | Clean build caches, Next.js artifacts, and generated run records                                     |

---

## CLI & API Usage

### Running the Rust Scheduler CLI Directly

The scheduler CLI accepts a JSON payload containing the scenario and policy parameters on `stdin` and writes the resulting schedule to `stdout`:

```bash
python3 -c "
import json
data = json.load(open('data/fixtures/demo.json'))
print(json.dumps({'dataset': data, 'policy': 'carbon', 'impact': 'carbon'}))
" | ./target/release/scheduler-cli | jq .metrics
```

Example JSON output:

```json
{
  "scheduled": 14,
  "unscheduled": 0,
  "deadline_satisfaction_pct": 100.0,
  "energy_kwh": 87.54,
  "facility_energy_kwh": 104.72,
  "co2e_kg": 21.08,
  "water_l": 61.31,
  "mean_delay_hours": 4.86,
  "capacity_valid": true
}
```

### Running Simulations via HTTP API

```bash
# Check service health
curl -s http://localhost:8080/api/v1/health

# Trigger a carbon-aware hybrid simulation
curl -s -X POST http://localhost:8080/api/v1/simulations \
  -H "Content-Type: application/json" \
  -d '{"policy": "carbon", "impact": "carbon"}'

# Trigger an OR-Tools CP-SAT constraint optimization run
curl -s -X POST http://localhost:8080/api/v1/optimizations \
  -H "Content-Type: application/json" \
  -d '{"impact": "carbon"}'
```

---

## Scheduling Policies

| Policy ID           | Policy Name                   | Decision Strategy                                                                                                                      |
| :------------------ | :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `baseline`          | First-Come, First-Served      | Earliest feasible placement at job release hour in arrival order.                                                                      |
| `earliest_deadline` | Earliest Deadline First       | Prioritizes jobs with the tightest deadline window.                                                                                    |
| `priority`          | Priority Based                | Prioritizes higher business priority workloads (1–5) before deadlines.                                                                 |
| `load_balanced`     | Load Balanced                 | Minimizes peak resource utilization across CPU, GPU, and RAM.                                                                          |
| `carbon_temporal`   | Carbon Aware · Temporal       | Locks region and shifts execution time within the allowable SLA window to minimize emissions.                                          |
| `carbon_spatial`    | Carbon Aware · Spatial        | Locks earliest start hour and routes jobs across allowable regions with cleaner instantaneous grids.                                   |
| `carbon`            | Carbon Aware · Hybrid         | Co-optimizes allowable regions and execution start times for maximum emissions reduction.                                              |
| `ortools_cp_sat`    | Exact Constraint Optimization | Formulates a binary integer programming model solved via CP-SAT to minimize global objective subject to resource capacity constraints. |

---

## Environmental Accounting & Modeling

### Facility Electricity

$$\text{Electricity}_{\text{facility}}(r, t) = \text{Electricity}_{\text{IT}}(j, t) \times \text{PUE}(r)$$

Where $\text{PUE}(r)$ represents the regional Power Usage Effectiveness factor reflecting cooling, lighting, and power distribution overheads.

### Grid Carbon Impact

$$\text{CO}_2\text{e}(j) = \sum_{t = s_j}^{s_j + d_j - 1} \text{Electricity}_{\text{facility}}(r_j, t) \times I_{\text{carbon}}(r_j, t)$$

Where $I_{\text{carbon}}(r, t)$ is the regional electricity greenhouse gas intensity in $\text{g CO}_2\text{e} / \text{kWh}$.

### Water Footprint

$$\text{Water}(j) = \sum_{t = s_j}^{s_j + d_j - 1} \text{Electricity}_{\text{facility}}(r_j, t) \times I_{\text{water}}(r_j, t)$$

Where $I_{\text{water}}(r, t)$ is the regional direct and indirect water intensity in $\text{L} / \text{kWh}$.

---

## Contributing & Security

Contributions are welcome! Please review [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).

Before submitting pull requests:

1. Run `make lint` to verify code formatting and static analysis across all languages.
2. Run `make validate` to ensure all unit and constraint solver tests pass.
3. Run `make security` to verify no credentials or private tokens are introduced.

To report security vulnerabilities, please refer to [.github/SECURITY.md](.github/SECURITY.md).

---

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use. The optional NESO data integration is separately attributed as documented in [docs/data-sources.md](docs/data-sources.md).

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you're working on: work@withrana.com

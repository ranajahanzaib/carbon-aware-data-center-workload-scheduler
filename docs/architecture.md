# Architecture

## Implemented flow

The Go API serves the demo contract from `data/fixtures/demo.json`. For each run it sends the full input and selected policy to one subprocess: the Rust CLI for one of seven deterministic policies, or the Python CLI for OR-Tools CP-SAT. The API stores the result atomically under `data/processed/runs/` and returns a run identifier. Next.js routes `/api/*` requests to Go through a rewrite, so the browser uses one origin.

```mermaid
flowchart LR
  F[Deterministic synthetic fixture] --> G[Go REST API]
  G --> R[Rust scheduler CLI]
  G --> P[Python OR-Tools CP-SAT]
  R --> A[JSON run artifacts]
  P --> A
  A --> W[Next.js console]
  G --> W
```

## Ownership

- Rust: placement search, resource calendars, seven deterministic policies, energy/impact aggregation, and independent feasibility validation.
- Python: global binary time-indexed optimization, solver status, objective, and bound.
- Go: request validation, subprocess limits/cancellation, REST responses, health checks, and local artifact persistence.
- Next.js: research views, profile plotting, navigation, CSV export, and display of provenance.

## Current boundaries

The JSON fixture defines the current data contract; the OpenAPI file documents HTTP routes, but a generated client is not included. The optional NESO acquisition is stored separately and is not consumed by the schedulers. Protocol Buffers, gRPC, Parquet, DuckDB, a database, authentication, and remote deployment are not implemented. Runs are local files and are not coordinated across multiple API replicas. The service is intended for one local user.

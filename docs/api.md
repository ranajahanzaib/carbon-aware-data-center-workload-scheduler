# Local API

Base path: `/api/v1`. Responses use JSON. Errors have the form `{"error":{"code":"...","message":"..."}}`.

| Method | Route               | Behavior                                                         |
| ------ | ------------------- | ---------------------------------------------------------------- |
| GET    | `/health`           | API readiness and service identity                               |
| GET    | `/demo`             | Full deterministic demo dataset                                  |
| GET    | `/overview`         | Same scenario payload used by the overview page                  |
| GET    | `/regions`          | Modeled regions and hourly profiles                              |
| GET    | `/workloads`        | Scenario workloads                                               |
| GET    | `/policies`         | Available Rust policies                                          |
| POST   | `/simulations`      | Run a Rust policy; body: `{"policy":"carbon","impact":"carbon"}` |
| POST   | `/optimizations`    | Run OR-Tools CP-SAT; body: `{"impact":"carbon"}`                 |
| GET    | `/simulations`      | List local persisted run records                                 |
| GET    | `/simulations/{id}` | Retrieve a saved run record                                      |

Rust policy identifiers are `baseline`, `earliest_deadline`, `priority`, `load_balanced`, `carbon_temporal`, `carbon_spatial`, and `carbon`; `GET /policies` returns their descriptions. The API uses Go's request context to cancel a subprocess, caps concurrent engine runs at two, limits request bodies, and applies a 40-second engine timeout. Artifact files are persisted through a temporary file followed by rename. It is intended for local use; it has no authentication and should not be exposed as a public service.

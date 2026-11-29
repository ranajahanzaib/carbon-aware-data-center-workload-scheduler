# Data provenance

The tracked `data/fixtures/demo.json` file is the input used by current scheduling runs. Its `provenance` value explicitly labels all profiles, capacity values, PUE values, workload priorities, and workloads as synthetic. `make data-live` can separately acquire an NESO regional forecast; local acquisitions are ignored by Git and are not inputs to current scheduling runs.

The synthetic scenario can be checked with `make data`. Run output records include the SHA-256 of the exact engine input payload and the scenario provenance string. The fixture itself is committed, so the hash, scenario JSON, engine source revision, and dependency lockfiles together identify the run inputs and software.

The NESO acquisition manifest records license, endpoint, retrieval time, geographic and temporal coverage, time zone, units, row count, and checksum. Do not replace the synthetic provenance label with a source-data label unless the input values and transformations are traceable to the source.

# Data sources and provenance

## Bundled scenario

`data/fixtures/demo.json` is a deterministic synthetic demonstration input generated for CarbonShift. It has four modeled regions, 48 hourly profile points per region, and fourteen workloads. Profile and capacity values are constructed scenario parameters; no source dataset or real facility is represented. The fixture's `provenance` field is returned with every API simulation and saved result.

## Live public grid data

`make data-live` optionally retrieves the official NESO Carbon Intensity API's Great Britain regional forecast for the next 48 hours. The acquisition is written to a new timestamped directory under `data/raw/` and does not alter the demo fixture. Each acquisition includes the untouched JSON response, a normalized CSV (one region and settlement period per row), and `manifest.json` with endpoint, retrieval time, UTC coverage, units, license, regional IDs, row count, and a SHA-256 checksum of the raw response. Raw acquisitions are local artifacts ignored by Git; keep the manifest with any exported analysis.

The API documents a CC BY 4.0 license. Its regional values are indicative forecast carbon intensity in gCO2e/kWh at 30-minute resolution. They are not actual measured emissions, and their API methodology is not a full electricity life-cycle assessment. The feed covers Great Britain and supplies no water or other impact indicators. Forecast profiles are kept separate from the synthetic demo; the scheduler and UI do not consume this acquired CSV.

Source: [NESO Carbon Intensity API](https://api.carbonintensity.org.uk/); [official API definitions and license information](https://carbon-intensity.github.io/api-definitions/).

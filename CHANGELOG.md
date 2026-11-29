# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Local CarbonShift research console, Go API, and run-artifact storage.
- Deterministic Rust scheduling policies with independent capacity validation.
- Python OR-Tools CP-SAT optimization for the synthetic demonstration scenario.
- Optional NESO Great Britain regional forecast acquisition with raw data preservation and a provenance manifest.
- Documentation for model assumptions, data provenance, API behavior, and known limitations.

### Limitations

- The scheduler uses the synthetic fixture; the optional NESO acquisition is not connected to scheduling.
- The service is local and unauthenticated. It is not intended for deployment on an untrusted network.

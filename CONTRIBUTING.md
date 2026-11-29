# Contributing

Contributions are welcome, including bug reports, documentation improvements, and code changes. For larger changes, open an issue first so the scope and approach can be discussed.

## Development setup

Install the tools listed in the [README](README.md), then run:

```bash
make setup
make validate
make lint
make build
```

The default fixture is synthetic and offline-ready. Do not commit local run artifacts, acquired datasets, API credentials, or other secrets. Data-source contributions should include provenance, license terms, units, transformations, and validation details.

## Pull requests

1. Create a branch from `main` and keep the change focused.
2. Add or update tests for behavior changes.
3. Run the relevant validation, lint, and build commands.
4. Update documentation when behavior, data provenance, or limitations change.
5. Open a pull request against `main` with a concise description, testing details, and any compatibility or data-impact notes.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Maintainers review submissions and may request changes before merging.

## Reporting issues

Use the repository's [bug report](https://github.com/ranajahanzaib/carbon-aware-data-center-workload-scheduler/issues/new?template=bug_report.md) or [feature request](https://github.com/ranajahanzaib/carbon-aware-data-center-workload-scheduler/issues/new?template=feature_request.md) form. Do not report security vulnerabilities in public issues; follow the [security policy](.github/SECURITY.md).

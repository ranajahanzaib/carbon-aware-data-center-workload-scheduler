.PHONY: setup api-build dev demo preview data data-live validate simulate optimize test lint security build clean

DEVELOPER_DIR ?= /Library/Developer/CommandLineTools
export DEVELOPER_DIR

setup:
	XDG_CACHE_HOME=$(CURDIR)/.cache/xdg pnpm install --frozen-lockfile --store-dir .cache/pnpm-store
	cargo build --workspace --release
	UV_CACHE_DIR=$(CURDIR)/.cache/uv uv lock --project services/optimizer --check
	UV_CACHE_DIR=$(CURDIR)/.cache/uv uv sync --project services/optimizer --locked

api-build:
	mkdir -p .cache
	cd services/api && GOCACHE=$(CURDIR)/.cache/go-build go build -o ../../.cache/carbonshift-api .

dev: api-build
	@set -e; \
	api_port=8080; \
	if command -v lsof >/dev/null 2>&1; then \
		while lsof -nP -iTCP:$$api_port -sTCP:LISTEN -t >/dev/null 2>&1; do \
			if curl -fsS http://127.0.0.1:$$api_port/api/v1/health >/dev/null 2>&1; then break; fi; \
			api_port=$$((api_port + 1)); \
		done; \
	fi; \
	api_pid=; \
	if ! curl -fsS http://127.0.0.1:$$api_port/api/v1/health >/dev/null 2>&1; then \
		CARBONSHIFT_ROOT=$(CURDIR) CARBONSHIFT_API_ADDR=127.0.0.1:$$api_port .cache/carbonshift-api & api_pid=$$!; \
	fi; \
	trap 'if [ -n "$$api_pid" ]; then kill $$api_pid 2>/dev/null || true; fi' EXIT INT TERM; \
	for attempt in $$(seq 1 60); do curl -fsS http://127.0.0.1:$$api_port/api/v1/health >/dev/null 2>&1 && break || sleep 0.5; done; \
	port=3000; if command -v lsof >/dev/null 2>&1; then while lsof -nP -iTCP:$$port -sTCP:LISTEN -t >/dev/null 2>&1; do port=$$((port + 1)); done; fi; \
	echo "CarbonShift web preview: http://localhost:$$port"; \
	cd apps/web && PORT=$$port CARBONSHIFT_API_URL=http://127.0.0.1:$$api_port node node_modules/next/dist/bin/next dev --webpack --hostname 0.0.0.0

preview: build
	@set -e; \
	api_port=8080; \
	if command -v lsof >/dev/null 2>&1; then \
		while lsof -nP -iTCP:$$api_port -sTCP:LISTEN -t >/dev/null 2>&1; do \
			if curl -fsS http://127.0.0.1:$$api_port/api/v1/health >/dev/null 2>&1; then break; fi; \
			api_port=$$((api_port + 1)); \
		done; \
	fi; \
	api_pid=; \
	if ! curl -fsS http://127.0.0.1:$$api_port/api/v1/health >/dev/null 2>&1; then \
		CARBONSHIFT_ROOT=$(CURDIR) CARBONSHIFT_API_ADDR=127.0.0.1:$$api_port .cache/carbonshift-api & api_pid=$$!; \
	fi; \
	trap 'if [ -n "$$api_pid" ]; then kill $$api_pid 2>/dev/null || true; fi' EXIT INT TERM; \
	for attempt in $$(seq 1 60); do curl -fsS http://127.0.0.1:$$api_port/api/v1/health >/dev/null 2>&1 && break || sleep 0.5; done; \
	port=3000; if command -v lsof >/dev/null 2>&1; then while lsof -nP -iTCP:$$port -sTCP:LISTEN -t >/dev/null 2>&1; do port=$$((port + 1)); done; fi; \
	echo "CarbonShift production preview: http://localhost:$$port"; \
	cd apps/web && PORT=$$port CARBONSHIFT_API_URL=http://127.0.0.1:$$api_port node node_modules/next/dist/bin/next start --hostname 0.0.0.0

demo: preview

data:
	python3 scripts/validate_fixture.py

data-live:
	python3 scripts/fetch_neso.py

validate: data
	python3 -m unittest discover -s scripts -p 'test_*.py'
	cargo test --workspace --lib --bins
	cd services/api && GOCACHE=$(CURDIR)/.cache/go-build go test ./...
	UV_CACHE_DIR=$(CURDIR)/.cache/uv uv run --project services/optimizer --locked python -m unittest discover -s services/optimizer -p 'test_*.py'

simulate:
	@api_port=8080; \
	if [ -f .cache/api-addr ]; then api_port=$$(cat .cache/api-addr | sed 's/.*://'); fi; \
	curl -fsS -X POST http://127.0.0.1:$$api_port/api/v1/simulations -H 'Content-Type: application/json' -d '{"policy":"carbon","impact":"carbon"}' | python3 -m json.tool

optimize:
	@api_port=8080; \
	if [ -f .cache/api-addr ]; then api_port=$$(cat .cache/api-addr | sed 's/.*://'); fi; \
	curl -fsS -X POST http://127.0.0.1:$$api_port/api/v1/optimizations -H 'Content-Type: application/json' -d '{"impact":"carbon"}' | python3 -m json.tool

test: validate

lint:
	cargo fmt --all --check
	cargo clippy --workspace --all-targets -- -D warnings
	cd services/api && test -z "$$(gofmt -l .)"
	cd services/api && GOCACHE=$(CURDIR)/.cache/go-build go vet ./...
	UV_CACHE_DIR=$(CURDIR)/.cache/uv uv run --project services/optimizer --locked ruff check services/optimizer
	UV_CACHE_DIR=$(CURDIR)/.cache/uv uv run --project services/optimizer --locked ruff format --check services/optimizer
	cd apps/web && ./node_modules/.bin/eslint .
	cd apps/web && ./node_modules/.bin/tsc --noEmit

security:
	@command -v gitleaks >/dev/null 2>&1 || { echo 'Install Gitleaks with: go install github.com/zricethezav/gitleaks/v8@v8.30.1'; exit 1; }
	gitleaks git --redact --no-banner .

build:
	cargo build --workspace --release
	mkdir -p .cache
	cd services/api && GOCACHE=$(CURDIR)/.cache/go-build go build -o ../../.cache/carbonshift-api .
	cd apps/web && ./node_modules/.bin/next build --webpack

clean:
	rm -rf target apps/web/.next data/processed/runs

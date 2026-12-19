# AppleEcho developer commands. Run `make` or `make help` for the list.
# Every command uses the project-local toolchain in .tools/ (pinned in toolchain.env).

SHELL := /bin/bash
ROOT := $(abspath $(dir $(lastword $(MAKEFILE_LIST))))
TOOLS := $(ROOT)/.tools

# Absolute paths: GNU Make 3.81 (the macOS version) runs simple recipe lines without a shell,
# and then ignores the exported PATH. The export still serves npm scripts and nested tools.
UV := $(TOOLS)/bin/uv
NPM := $(TOOLS)/node/bin/npm
export PATH := $(TOOLS)/node/bin:$(TOOLS)/bin:$(PATH)
export UV_PYTHON_INSTALL_DIR := $(TOOLS)/python
export UV_CACHE_DIR := $(TOOLS)/cache/uv
export npm_config_cache := $(TOOLS)/cache/npm

.DEFAULT_GOAL := help
.PHONY: help bootstrap setup hooks synth dev dev-backend dev-frontend test test-backend \
	test-frontend test-tools lint format build privacy-check check clean

help: ## List the commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

bootstrap: ## Install the pinned toolchain (uv, Python, Node) into .tools/
	@$(ROOT)/scripts/bootstrap-toolchain.sh

setup: bootstrap hooks ## Install toolchain, dependencies, git hooks and synthetic data
	cd backend && $(UV) sync --locked
	cd frontend && $(NPM) ci --no-fund --no-audit
	$(MAKE) synth

hooks: ## Enable the versioned git hooks (privacy guard)
	git -C $(ROOT) config core.hooksPath .githooks

synth: ## Regenerate the deterministic synthetic dataset (data/synthetic/)
	cd backend && $(UV) run --locked python -m appleecho.synthetic --force

dev: ## Run API and UI together (Ctrl-C stops both)
	@$(ROOT)/scripts/dev.sh

dev-backend: ## Run the API on http://127.0.0.1:8787 with auto-reload
	cd backend && APPLEECHO_RELOAD=1 $(UV) run --locked python -m appleecho.server

dev-frontend: ## Run the UI on http://127.0.0.1:5173
	cd frontend && $(NPM) run dev

test: test-backend test-frontend test-tools ## Run every test suite

test-backend: ## Backend tests (pytest)
	cd backend && $(UV) run --locked pytest

test-frontend: ## Frontend tests (Vitest)
	cd frontend && $(NPM) run test:run

test-tools: ## Repository tooling tests (privacy guard, .gitignore)
	$(UV) run --project backend --locked pytest scripts/tests -q

lint: ## Lint, format-check and type-check everything
	cd backend && $(UV) run --locked ruff check . && $(UV) run --locked ruff format --check .
	$(UV) run --project backend --locked ruff check scripts && $(UV) run --project backend --locked ruff format --check scripts
	cd frontend && $(NPM) run lint && $(NPM) run typecheck

format: ## Auto-format and auto-fix backend and script code
	cd backend && $(UV) run --locked ruff format . && $(UV) run --locked ruff check --fix .
	$(UV) run --project backend --locked ruff format scripts

build: ## Production build of the frontend
	cd frontend && $(NPM) run build

privacy-check: ## Scan everything git would commit for private data
	$(UV) run --project backend --locked python scripts/privacy_check.py --all

check: lint test build privacy-check ## Everything a CI run would do

clean: ## Remove build output and caches (keeps the toolchain and dependencies)
	rm -rf frontend/dist .pytest_cache .ruff_cache backend/.pytest_cache backend/.ruff_cache scripts/.ruff_cache scripts/tests/.pytest_cache

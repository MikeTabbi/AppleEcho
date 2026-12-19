#!/usr/bin/env bash
# Installs AppleEcho's pinned toolchain (uv, a uv-managed Python, Node.js) into ./.tools.
#
# Nothing outside the repository is modified: no Homebrew, no sudo, no shell-profile edits.
# Downloads come from the official release locations and are verified against SHA-256 checksums.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=../toolchain.env
source "$ROOT/toolchain.env"

TOOLS="$ROOT/.tools"
DOWNLOADS="$TOOLS/downloads"
mkdir -p "$TOOLS/bin" "$DOWNLOADS"

[[ "$(uname -s)" == "Darwin" ]] || { echo "AppleEcho's bootstrap supports macOS only." >&2; exit 1; }
case "$(uname -m)" in
  arm64)  node_arch="darwin-arm64"; uv_target="aarch64-apple-darwin" ;;
  x86_64) node_arch="darwin-x64";   uv_target="x86_64-apple-darwin" ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

verify_sha256() { # <file> <expected-hex>
  local actual
  actual="$(shasum -a 256 "$1" | awk '{print $1}')"
  if [[ "$actual" != "$2" ]]; then
    echo "Checksum mismatch for $1" >&2
    echo "  expected: $2" >&2
    echo "  actual:   $actual" >&2
    exit 1
  fi
}

# ── uv ───────────────────────────────────────────────────────────────────────
if [[ "$("$TOOLS/bin/uv" --version 2>/dev/null | awk '{print $2}')" != "$UV_VERSION" ]]; then
  echo "→ Installing uv $UV_VERSION"
  tarball="uv-$uv_target.tar.gz"
  base="https://github.com/astral-sh/uv/releases/download/$UV_VERSION"
  curl -fsSL "$base/$tarball" -o "$DOWNLOADS/$tarball"
  curl -fsSL "$base/$tarball.sha256" -o "$DOWNLOADS/$tarball.sha256"
  verify_sha256 "$DOWNLOADS/$tarball" "$(awk '{print $1}' "$DOWNLOADS/$tarball.sha256")"
  unpack="$(mktemp -d "$DOWNLOADS/uv.XXXXXX")"
  tar -xzf "$DOWNLOADS/$tarball" -C "$unpack"
  install -m 0755 "$unpack/uv-$uv_target/uv" "$unpack/uv-$uv_target/uvx" "$TOOLS/bin/"
  rm -rf "$unpack"
fi

# ── Node.js ──────────────────────────────────────────────────────────────────
if [[ "$("$TOOLS/node/bin/node" --version 2>/dev/null)" != "v$NODE_VERSION" ]]; then
  echo "→ Installing Node.js v$NODE_VERSION"
  tarball="node-v$NODE_VERSION-$node_arch.tar.gz"
  base="https://nodejs.org/dist/v$NODE_VERSION"
  curl -fsSL "$base/$tarball" -o "$DOWNLOADS/$tarball"
  curl -fsSL "$base/SHASUMS256.txt" -o "$DOWNLOADS/node-v$NODE_VERSION-SHASUMS256.txt"
  expected="$(awk -v f="$tarball" '$2 == f { print $1 }' "$DOWNLOADS/node-v$NODE_VERSION-SHASUMS256.txt")"
  [[ -n "$expected" ]] || { echo "No published checksum for $tarball" >&2; exit 1; }
  verify_sha256 "$DOWNLOADS/$tarball" "$expected"
  rm -rf "$TOOLS/node"
  mkdir -p "$TOOLS/node"
  tar -xzf "$DOWNLOADS/$tarball" -C "$TOOLS/node" --strip-components=1
fi

# ── Python (managed by uv, stored inside .tools) ─────────────────────────────
export UV_PYTHON_INSTALL_DIR="$TOOLS/python"
export UV_CACHE_DIR="$TOOLS/cache/uv"
"$TOOLS/bin/uv" python install "$PYTHON_VERSION" --no-bin --quiet  # --no-bin: never write into ~/.local/bin

rm -rf "$DOWNLOADS"  # verified archives are no longer needed

python_bin="$("$TOOLS/bin/uv" python find "$PYTHON_VERSION" --managed-python)"
echo "✓ Toolchain ready in .tools/: uv $("$TOOLS/bin/uv" --version | awk '{print $2}'), \
Python $("$python_bin" -c 'import platform; print(platform.python_version())'), \
Node $("$TOOLS/node/bin/node" --version)"

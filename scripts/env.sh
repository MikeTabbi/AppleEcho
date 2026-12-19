# Use AppleEcho's project-local toolchain in your current shell (bash or zsh):
#
#     source scripts/env.sh
#
# The Makefile sets the same variables itself, so this is only needed when you
# run npm, node or uv directly.
if [ -n "${BASH_SOURCE:-}" ]; then _ae_src="${BASH_SOURCE[0]}"; else _ae_src="$0"; fi
_ae_root="$(cd "$(dirname "$_ae_src")/.." && pwd)"

export PATH="$_ae_root/.tools/node/bin:$_ae_root/.tools/bin:$PATH"
export UV_PYTHON_INSTALL_DIR="$_ae_root/.tools/python"
export UV_CACHE_DIR="$_ae_root/.tools/cache/uv"
export npm_config_cache="$_ae_root/.tools/cache/npm"

unset _ae_src _ae_root

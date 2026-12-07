#!/usr/bin/env bash
#
# One-click build of Seelen UI into a Windows installer (NSIS .exe).
#
#   bash scripts/build-release.sh
#
# What it does, in order:
#   1. Checks the toolchain (node, npm, cargo, rustup target).
#   2. Installs the frontend dependencies (this also regenerates the core lib bindings).
#   3. Generates your own minisign signing key (only once, it is reused afterwards).
#   4. Syncs the public key into the sources that verify the bundle integrity.
#   5. Builds the hook DLL (sluhk.dll) and the app binaries.
#   6. Bundles the NSIS installer.
#
# The signing key is needed because the release build signs the SHA256SUMS file
# (see src/build.rs) and the app refuses to start when the signature does not
# match. The key lives in .signing/ and is never committed.
#
# Options:
#   --target <triple>   Rust target to build (default: x86_64-pc-windows-msvc)
#   --password <pass>   Password of the signing key (default: $SEELEN_SIGNING_PASSWORD or "seelen")
#   --no-sync-pubkey    Do not touch the public key in the sources (only when the
#                       key already matches the one compiled into the app)
#   --msix              Also build the MSIX package (needs the Windows SDK)
#   --clean             Remove target/ and dist/ before building
#   --skip-install      Do not run `npm install`
#
set -euo pipefail

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

TARGET="x86_64-pc-windows-msvc"
PASSWORD="${SEELEN_SIGNING_PASSWORD:-seelen}"
SIGNING_DIR="$REPO_ROOT/.signing"
PRIVATE_KEY_FILE="$SIGNING_DIR/seelen.key"
PUBLIC_KEY_FILE="$SIGNING_DIR/seelen.key.pub"

SYNC_PUBKEY=1
BUILD_MSIX=0
CLEAN=0
SKIP_INSTALL=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)
      TARGET="$2"
      shift 2
      ;;
    --password)
      PASSWORD="$2"
      shift 2
      ;;
    --no-sync-pubkey)
      SYNC_PUBKEY=0
      shift
      ;;
    --msix)
      BUILD_MSIX=1
      shift
      ;;
    --clean)
      CLEAN=1
      shift
      ;;
    --skip-install)
      SKIP_INSTALL=1
      shift
      ;;
    -h | --help)
      # Print the header comment of this file (everything up to the `set -e` line).
      sed -n '2,/^set -euo/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' | sed '/^set -euo/d'
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
step() {
  echo ""
  echo "==> $*"
}

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

need() {
  command -v "$1" >/dev/null 2>&1 || fail "'$1' is not found in the PATH."
}

# ---------------------------------------------------------------------------
# 1. Toolchain
# ---------------------------------------------------------------------------
step "Checking the toolchain"

need node
need npm
need cargo

node_major="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$node_major" -lt 20 ]]; then
  fail "Node 20+ is required (found $(node -v)). The CI uses Node 24."
fi
echo "  node    $(node -v)"
echo "  npm     $(npm -v)"
echo "  cargo   $(cargo --version)"
echo "  target  $TARGET"

if ! rustup target list --installed 2>/dev/null | grep -qx "$TARGET"; then
  echo "  installing rust target $TARGET ..."
  rustup target add "$TARGET"
fi

# The local CLI is used on purpose: `npx tauri` would download a different
# version than the one the project depends on.
TAURI="node_modules/.bin/tauri"

# ---------------------------------------------------------------------------
# 2. Frontend dependencies
# ---------------------------------------------------------------------------
if [[ "$SKIP_INSTALL" -eq 0 ]]; then
  step "Installing the frontend dependencies"
  # The postinstall runs `build:lib`, which regenerates the Rust -> TS bindings.
  npm install
else
  step "Skipping 'npm install' (--skip-install)"
fi

[[ -x "$TAURI" ]] || fail "The Tauri CLI is not installed, run 'npm install' first."

# ---------------------------------------------------------------------------
# 3. Signing key
# ---------------------------------------------------------------------------
step "Preparing the signing key"

mkdir -p "$SIGNING_DIR"

if [[ ! -f "$PRIVATE_KEY_FILE" ]]; then
  echo "  no key found, generating a new one in .signing/"
  "$TAURI" signer generate --ci \
    --password "$PASSWORD" \
    --write-keys "$PRIVATE_KEY_FILE"
else
  echo "  reusing the existing key in .signing/seelen.key"
fi

[[ -f "$PRIVATE_KEY_FILE" ]] || fail "The private key was not created at $PRIVATE_KEY_FILE"
[[ -f "$PUBLIC_KEY_FILE" ]] || fail "The public key was not created at $PUBLIC_KEY_FILE"

# The key file holds the base64 of the minisign key, which is what build.rs expects.
export TAURI_SIGNING_PRIVATE_KEY="$(tr -d '\r\n' <"$PRIVATE_KEY_FILE")"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$PASSWORD"

# ---------------------------------------------------------------------------
# 4. Public key sync
# ---------------------------------------------------------------------------
# The app verifies SHA256SUMS with a public key that is compiled into the
# binary, so the key generated above has to be written into the sources.
if [[ "$SYNC_PUBKEY" -eq 1 ]]; then
  step "Syncing the public key into the sources"

  npx --yes tsx scripts/sync-pubkey.ts "$PUBLIC_KEY_FILE"

  echo ""
  echo "  NOTE: the sources were modified on purpose. Revert them before committing:"
  echo "        git checkout src/background/utils/updater.rs \\"
  echo "          src/background/utils/integrity/checksums.rs src/tauri.conf.json"
else
  step "Skipping the public key sync (--no-sync-pubkey)"
fi

# ---------------------------------------------------------------------------
# 5. Build
# ---------------------------------------------------------------------------
if [[ "$CLEAN" -eq 1 ]]; then
  step "Cleaning the previous build"
  rm -rf target dist
fi

step "Building the hook DLL (sluhk.dll)"
# The installer template copies sluhk.dll from the target folder, so it has to
# be built before the bundling step.
cargo build --release --target "$TARGET" -p sluhk

step "Building the app binaries"
# --no-bundle keeps the build and the bundling apart, so the bundle can be
# rebuilt without recompiling the Rust code.
"$TAURI" build --ci --verbose --no-bundle --target "$TARGET"

step "Bundling the NSIS installer"
# --no-sign skips the Windows code signing (Authenticode). The minisign
# signature of SHA256SUMS is still produced, it is done by the build script.
"$TAURI" bundle --ci --verbose --no-sign --target "$TARGET"

# ---------------------------------------------------------------------------
# 6. MSIX (optional)
# ---------------------------------------------------------------------------
if [[ "$BUILD_MSIX" -eq 1 ]]; then
  step "Building the MSIX package"
  npx --yes tsx scripts/bundle.msix.ts --target "$TARGET"
fi

# ---------------------------------------------------------------------------
# Result
# ---------------------------------------------------------------------------
VERSION="$(node -p 'require("./package.json").version')"
case "$TARGET" in
  *aarch64*) ARCH="arm64" ;;
  *) ARCH="x64" ;;
esac

OUT_DIR="target/$TARGET/release"
if [[ ! -d "$OUT_DIR" ]]; then
  OUT_DIR="target/release"
fi

step "Done"
echo ""
echo "  version  $VERSION"
echo "  arch     $ARCH"
echo ""
echo "  installer: $OUT_DIR/bundle/nsis/Seelen UI_${VERSION}_${ARCH}-setup.exe"
echo "  binaries:  $OUT_DIR/seelen-ui.exe, slu.exe, slu-service.exe, sluhk.dll"
if [[ "$BUILD_MSIX" -eq 1 ]]; then
  echo "  msix:      $OUT_DIR/bundle/msix/Seelen.UI_${VERSION}_${ARCH}.msix"
fi
echo ""
echo "  The signing key is in .signing/ (not committed). Keep it safe: without it"
echo "  the updater cannot sign the new releases."

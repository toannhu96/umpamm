#!/usr/bin/env bash
# Builds the resolver as SBPF v3 and, with "deploy", deploys it to devnet.
#
# Devnet only accepts SBPF v3 programs (SIMD-0500). Anchor 1.0.1 pins platform
# tools v1.52, which cannot emit v3, so the deployable binary is built with
# cargo-build-sbf >= 4.2 and platform tools v1.56 directly, and deployed with
# a Solana CLI >= 4.2. `anchor build` is still used for the IDL.
set -euo pipefail

cd "$(dirname "$0")/.."

BUILD_SBF="${BUILD_SBF:-$HOME/.local/cargo-build-sbf-4/bin/cargo-build-sbf}"
SOLANA_CLI="${SOLANA_CLI:-$HOME/.local/share/solana-4.4.2/active_release/bin/solana}"
PLATFORM_TOOLS="v1.56"
DEVNET_GENESIS="EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"

"$BUILD_SBF" --arch v3 --tools-version "$PLATFORM_TOOLS" \
  --manifest-path programs/resolver/Cargo.toml --sbf-out-dir target/deploy

if [ "${1:-}" != "deploy" ]; then
  exit 0
fi

genesis="$("$SOLANA_CLI" genesis-hash --url devnet)"
if [ "$genesis" != "$DEVNET_GENESIS" ]; then
  echo "refusing to deploy: cluster is not devnet" >&2
  exit 1
fi

"$SOLANA_CLI" program deploy target/deploy/resolver.so \
  --program-id keys/resolver-keypair.json \
  --keypair keys/deployer.json \
  --url devnet

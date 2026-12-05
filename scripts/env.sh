# Source this to put the pinned toolchain first on PATH for this shell only.
# Anchor 1.0.1, Solana 3.0.14, surfpool 1.6.0 (installed side by side with any other versions).
export PATH="$HOME/.local/anchor-1.0.1/bin:$HOME/.local/surfpool-1.6.0:$HOME/.local/share/solana-3.0.14/active_release/bin:$HOME/.cargo/bin:$PATH"
export RUSTUP_TOOLCHAIN=1.89.0

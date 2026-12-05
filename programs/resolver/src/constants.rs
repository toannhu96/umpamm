use anchor_lang::prelude::*;

/// Predict pm-AMM program (same ID on devnet and mainnet).
pub const PM_AMM_ID: Pubkey = pubkey!("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
/// Metaplex Token Metadata program, called by pm-AMM during market creation.
pub const TOKEN_METADATA_ID: Pubkey = pubkey!("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");

pub const SET_SEED: &[u8] = b"set";
pub const RESOLUTION_SEED: &[u8] = b"resolution";
pub const AUTHORITY_SEED: &[u8] = b"authority";

pub const MAX_REPORTERS: usize = 5;
pub const MAX_COUNCIL: usize = 5;
pub const MAX_RULE_LEN: usize = 128;
pub const MIN_QUORUM: u8 = 2;
pub const MIN_COUNCIL_THRESHOLD: u8 = 2;

/// Lamports lent to the market authority PDA so it can pay rent and Metaplex
/// fees inside pm-AMM's `initialize_market`. Whatever is left is refunded to
/// the creator in the same instruction.
pub const MARKET_CREATION_BUDGET: u64 = 80_000_000;

/// Outcome encoding used in reports, votes and results.
pub const OUTCOME_NONE: u8 = 0;
pub const OUTCOME_YES: u8 = 1;
pub const OUTCOME_NO: u8 = 2;

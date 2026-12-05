//! Hand-built CPI calls into pm-AMM. Layouts verified against
//! `idl/pm_amm.json` at pm-AMM commit d5b407b.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};

use crate::constants::*;

const INITIALIZE_MARKET_DISCRIMINATOR: [u8; 8] = [35, 35, 189, 193, 155, 48, 170, 203];
const RESOLVE_MARKET_DISCRIMINATOR: [u8; 8] = [155, 23, 80, 173, 46, 74, 23, 239];

/// pm-AMM `Side` enum: Yes = 0, No = 1.
fn side_byte(outcome: u8) -> u8 {
    if outcome == OUTCOME_YES {
        0
    } else {
        1
    }
}

pub struct InitializeMarketKeys {
    pub authority: Pubkey,
    pub market: Pubkey,
    pub collateral_mint: Pubkey,
    pub yes_mint: Pubkey,
    pub no_mint: Pubkey,
    pub vault: Pubkey,
    pub yes_metadata: Pubkey,
    pub no_metadata: Pubkey,
    pub token_metadata_program: Pubkey,
    pub system_program: Pubkey,
    pub token_program: Pubkey,
    pub rent: Pubkey,
}

pub fn initialize_market_ix(
    keys: &InitializeMarketKeys,
    market_id: u64,
    end_ts: i64,
    name: &str,
    initial_price_bps: u16,
) -> Instruction {
    let mut data = Vec::with_capacity(8 + 8 + 8 + 4 + name.len() + 2);
    data.extend_from_slice(&INITIALIZE_MARKET_DISCRIMINATOR);
    data.extend_from_slice(&market_id.to_le_bytes());
    data.extend_from_slice(&end_ts.to_le_bytes());
    data.extend_from_slice(&(name.len() as u32).to_le_bytes());
    data.extend_from_slice(name.as_bytes());
    data.extend_from_slice(&initial_price_bps.to_le_bytes());

    Instruction {
        program_id: PM_AMM_ID,
        accounts: vec![
            AccountMeta::new(keys.authority, true),
            AccountMeta::new(keys.market, false),
            AccountMeta::new_readonly(keys.collateral_mint, false),
            AccountMeta::new(keys.yes_mint, false),
            AccountMeta::new(keys.no_mint, false),
            AccountMeta::new(keys.vault, false),
            AccountMeta::new(keys.yes_metadata, false),
            AccountMeta::new(keys.no_metadata, false),
            AccountMeta::new_readonly(keys.token_metadata_program, false),
            AccountMeta::new_readonly(keys.system_program, false),
            AccountMeta::new_readonly(keys.token_program, false),
            AccountMeta::new_readonly(keys.rent, false),
        ],
        data,
    }
}

pub fn resolve_market_ix(authority: Pubkey, market: Pubkey, outcome: u8) -> Instruction {
    let mut data = Vec::with_capacity(9);
    data.extend_from_slice(&RESOLVE_MARKET_DISCRIMINATOR);
    data.push(side_byte(outcome));

    Instruction {
        program_id: PM_AMM_ID,
        accounts: vec![
            AccountMeta::new_readonly(authority, true),
            AccountMeta::new(market, false),
        ],
        data,
    }
}

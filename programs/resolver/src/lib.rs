//! Resolver for Predict pm-AMM markets.
//!
//! A PDA of this program is `market.authority` for every market created
//! through it, so a market can only be settled by reporter quorum, a dispute
//! window and a council, never by one key.

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod pm_amm_cpi;
pub mod state;

use instructions::*;

declare_id!("E62ySUY4nMDN8mvaidbEPj4uoxiMMq4AA6hLfLaZn5qK");

#[program]
pub mod resolver {
    use super::*;

    /// Register an immutable set of reporters and council members.
    pub fn create_reporter_set(
        ctx: Context<CreateReporterSet>,
        params: ReporterSetParams,
    ) -> Result<()> {
        instructions::create_reporter_set::handler(ctx, params)
    }

    /// Create a pm-AMM market whose authority is a PDA of this program.
    pub fn create_market(
        ctx: Context<CreateMarket>,
        market_id: u64,
        end_ts: i64,
        name: String,
        initial_price_bps: u16,
        rule: String,
    ) -> Result<()> {
        instructions::create_market::handler(ctx, market_id, end_ts, name, initial_price_bps, rule)
    }

    /// A reporter posts a bond and an outcome (1 = yes, 2 = no) after the end.
    pub fn report(ctx: Context<Report>, outcome: u8) -> Result<()> {
        instructions::report::handler(ctx, outcome)
    }

    /// Anyone freezes a proposed outcome inside the dispute window.
    pub fn dispute(ctx: Context<Dispute>) -> Result<()> {
        instructions::dispute::dispute_handler(ctx)
    }

    /// Anyone hands a market without quorum to the council after the grace period.
    pub fn escalate(ctx: Context<Escalate>) -> Result<()> {
        instructions::dispute::escalate_handler(ctx)
    }

    /// A council member votes on a disputed market.
    pub fn council_rule(ctx: Context<CouncilRule>, outcome: u8) -> Result<()> {
        instructions::council_rule::handler(ctx, outcome)
    }

    /// Anyone settles the pm-AMM market once the outcome can no longer change.
    pub fn finalize(ctx: Context<Finalize>) -> Result<()> {
        instructions::finalize::handler(ctx)
    }

    /// A reporter or disputer pulls what the outcome owes them.
    pub fn claim_bond(ctx: Context<ClaimBond>) -> Result<()> {
        instructions::claim_bond::handler(ctx)
    }

    /// Send the creator's share of swap fees to the market's creator.
    pub fn withdraw_fees(ctx: Context<WithdrawFees>) -> Result<()> {
        instructions::withdraw_fees::handler(ctx)
    }
}

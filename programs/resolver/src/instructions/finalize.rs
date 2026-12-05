use anchor_lang::prelude::*;
use anchor_lang::solana_program::program::invoke_signed;

use crate::constants::*;
use crate::errors::ResolverError;
use crate::pm_amm_cpi::resolve_market_ix;
use crate::state::{count, ReporterSet, Resolution, ResolutionState};

#[derive(Accounts)]
pub struct Finalize<'info> {
    pub caller: Signer<'info>,
    #[account(
        mut,
        has_one = reporter_set @ ResolverError::AccountMismatch,
        has_one = market @ ResolverError::AccountMismatch,
    )]
    pub resolution: Box<Account<'info, Resolution>>,
    pub reporter_set: Box<Account<'info, ReporterSet>>,
    #[account(
        seeds = [AUTHORITY_SEED, resolution.market_id.to_le_bytes().as_ref()],
        bump = resolution.authority_bump,
    )]
    pub authority: SystemAccount<'info>,
    /// CHECK: matched to the resolution by `has_one`; pm-AMM checks the rest.
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: address-checked.
    #[account(address = PM_AMM_ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
}

struct Decision {
    outcome: u8,
    disputer_refund_only: bool,
}

/// Last resort when neither reporters nor council decided: YES needs more
/// reports than NO; anything else, including no reports at all, is NO. This
/// matches the rule that YES must be shown and everything else is NO.
fn fallback_outcome(reports: &[u8]) -> u8 {
    if count(reports, OUTCOME_YES) > count(reports, OUTCOME_NO) {
        OUTCOME_YES
    } else {
        OUTCOME_NO
    }
}

/// Which outcome may be settled right now, if any.
fn decide(resolution: &Resolution, set: &ReporterSet, now: i64) -> Result<Decision> {
    match resolution.state {
        ResolutionState::Proposed => {
            let window_end = resolution
                .proposed_at
                .checked_add(set.dispute_window)
                .ok_or(ResolverError::MathOverflow)?;
            require!(now >= window_end, ResolverError::TooEarly);
            Ok(Decision {
                outcome: resolution.proposed_outcome,
                disputer_refund_only: false,
            })
        }
        ResolutionState::Ruled => Ok(Decision {
            outcome: resolution.final_outcome,
            disputer_refund_only: false,
        }),
        ResolutionState::Disputed => {
            // The council stayed silent, so the market must still settle.
            let timeout_end = resolution
                .disputed_at
                .checked_add(set.council_timeout)
                .ok_or(ResolverError::MathOverflow)?;
            require!(now >= timeout_end, ResolverError::TooEarly);
            if resolution.proposed_outcome != OUTCOME_NONE {
                // A quorum proposal stands; the disputer was never judged.
                return Ok(Decision {
                    outcome: resolution.proposed_outcome,
                    disputer_refund_only: true,
                });
            }
            Ok(Decision {
                outcome: fallback_outcome(&resolution.reports[..set.reporters.len()]),
                disputer_refund_only: false,
            })
        }
        ResolutionState::Open | ResolutionState::Finalized => err!(ResolverError::WrongState),
    }
}

/// Lamports each correct party receives: its own bond plus an equal share of
/// the bonds lost by wrong parties. Zero when nobody was correct.
fn payout_per_winner(
    resolution: &Resolution,
    reporters: usize,
    decision: &Decision,
) -> Result<u64> {
    let active = &resolution.reports[..reporters];
    let other = if decision.outcome == OUTCOME_YES {
        OUTCOME_NO
    } else {
        OUTCOME_YES
    };
    let disputer_judged = resolution.has_disputer() && !decision.disputer_refund_only;
    let disputer_correct = disputer_judged && decision.outcome != resolution.proposed_outcome;
    let disputer_wrong = disputer_judged && !disputer_correct;

    let winners = count(active, decision.outcome) as u64 + disputer_correct as u64;
    let losers = count(active, other) as u64 + disputer_wrong as u64;
    if winners == 0 {
        return Ok(0);
    }
    let slashed = resolution
        .bond_lamports
        .checked_mul(losers)
        .ok_or(ResolverError::MathOverflow)?;
    resolution
        .bond_lamports
        .checked_add(slashed / winners)
        .ok_or(ResolverError::MathOverflow.into())
}

pub fn handler(ctx: Context<Finalize>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let set = &ctx.accounts.reporter_set;
    let decision = decide(&ctx.accounts.resolution, set, now)?;
    let payout = payout_per_winner(&ctx.accounts.resolution, set.reporters.len(), &decision)?;

    let market_id_bytes = ctx.accounts.resolution.market_id.to_le_bytes();
    let authority_seeds: &[&[u8]] = &[
        AUTHORITY_SEED,
        &market_id_bytes,
        &[ctx.accounts.resolution.authority_bump],
    ];
    let ix = resolve_market_ix(
        ctx.accounts.authority.key(),
        ctx.accounts.market.key(),
        decision.outcome,
    );
    invoke_signed(
        &ix,
        &[
            ctx.accounts.authority.to_account_info(),
            ctx.accounts.market.to_account_info(),
        ],
        &[authority_seeds],
    )?;

    let resolution = &mut ctx.accounts.resolution;
    resolution.final_outcome = decision.outcome;
    resolution.disputer_refund_only = decision.disputer_refund_only;
    resolution.payout_per_winner = payout;
    resolution.state = ResolutionState::Finalized;
    Ok(())
}

use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::constants::*;
use crate::errors::ResolverError;
use crate::state::{count, is_outcome, ReporterSet, Resolution, ResolutionState};

#[derive(Accounts)]
pub struct Report<'info> {
    #[account(mut)]
    pub reporter: Signer<'info>,
    #[account(mut, has_one = reporter_set @ ResolverError::AccountMismatch)]
    pub resolution: Box<Account<'info, Resolution>>,
    pub reporter_set: Box<Account<'info, ReporterSet>>,
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<Report>, outcome: u8) -> Result<()> {
    require!(is_outcome(outcome), ResolverError::InvalidOutcome);
    let now = Clock::get()?.unix_timestamp;
    let set = &ctx.accounts.reporter_set;
    let resolution = &ctx.accounts.resolution;

    require!(
        resolution.state == ResolutionState::Open,
        ResolverError::WrongState
    );
    require!(now >= resolution.end_ts, ResolverError::MarketNotEnded);
    let index = set
        .reporters
        .iter()
        .position(|key| *key == ctx.accounts.reporter.key())
        .ok_or(ResolverError::NotReporter)?;
    require!(
        resolution.reports[index] == OUTCOME_NONE,
        ResolverError::AlreadyActed
    );

    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.key(),
            system_program::Transfer {
                from: ctx.accounts.reporter.to_account_info(),
                to: ctx.accounts.resolution.to_account_info(),
            },
        ),
        resolution.bond_lamports,
    )?;

    let reporter_count = set.reporters.len();
    let quorum = set.quorum;
    let resolution = &mut ctx.accounts.resolution;
    resolution.reports[index] = outcome;

    let active = &resolution.reports[..reporter_count];
    let yes = count(active, OUTCOME_YES);
    let no = count(active, OUTCOME_NO);
    let remaining = count(active, OUTCOME_NONE);

    if yes >= quorum || no >= quorum {
        resolution.state = ResolutionState::Proposed;
        resolution.proposed_outcome = if yes >= quorum {
            OUTCOME_YES
        } else {
            OUTCOME_NO
        };
        resolution.proposed_at = now;
    } else if yes + remaining < quorum && no + remaining < quorum {
        // Neither side can still reach quorum: hand the market to the council.
        resolution.state = ResolutionState::Disputed;
        resolution.disputed_at = now;
    }
    Ok(())
}

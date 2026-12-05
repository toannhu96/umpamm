use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ResolverError;
use crate::state::{count, is_outcome, ReporterSet, Resolution, ResolutionState};

#[derive(Accounts)]
pub struct CouncilRule<'info> {
    pub member: Signer<'info>,
    #[account(mut, has_one = reporter_set @ ResolverError::AccountMismatch)]
    pub resolution: Box<Account<'info, Resolution>>,
    pub reporter_set: Box<Account<'info, ReporterSet>>,
}

pub fn handler(ctx: Context<CouncilRule>, outcome: u8) -> Result<()> {
    require!(is_outcome(outcome), ResolverError::InvalidOutcome);
    let set = &ctx.accounts.reporter_set;
    let resolution = &mut ctx.accounts.resolution;
    require!(
        resolution.state == ResolutionState::Disputed,
        ResolverError::WrongState
    );
    // After the timeout the fallback in `finalize` applies; a late vote must
    // not be able to race it.
    let deadline = resolution
        .disputed_at
        .checked_add(set.council_timeout)
        .ok_or(ResolverError::MathOverflow)?;
    require!(
        Clock::get()?.unix_timestamp < deadline,
        ResolverError::CouncilTimedOut
    );
    let index = set
        .council
        .iter()
        .position(|key| *key == ctx.accounts.member.key())
        .ok_or(ResolverError::NotCouncil)?;
    require!(
        resolution.council_votes[index] == OUTCOME_NONE,
        ResolverError::AlreadyActed
    );

    resolution.council_votes[index] = outcome;
    let votes = count(&resolution.council_votes[..set.council.len()], outcome);
    if votes >= set.council_threshold {
        resolution.final_outcome = outcome;
        resolution.state = ResolutionState::Ruled;
    }
    Ok(())
}

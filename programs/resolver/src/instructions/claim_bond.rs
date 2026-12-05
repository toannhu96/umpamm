use anchor_lang::prelude::*;

use crate::errors::ResolverError;
use crate::state::{ReporterSet, Resolution, ResolutionState};

#[derive(Accounts)]
pub struct ClaimBond<'info> {
    #[account(mut)]
    pub claimant: Signer<'info>,
    #[account(mut, has_one = reporter_set @ ResolverError::AccountMismatch)]
    pub resolution: Box<Account<'info, Resolution>>,
    pub reporter_set: Box<Account<'info, ReporterSet>>,
}

/// Pull-based payout. Correct parties get their bond plus a share of the bonds
/// lost by wrong parties; wrong parties have nothing to claim.
pub fn handler(ctx: Context<ClaimBond>) -> Result<()> {
    let claimant = ctx.accounts.claimant.key();
    let set = &ctx.accounts.reporter_set;
    let resolution = &mut ctx.accounts.resolution;
    require!(
        resolution.state == ResolutionState::Finalized,
        ResolverError::WrongState
    );

    let mut total: u64 = 0;
    for (index, key) in set.reporters.iter().enumerate() {
        let is_correct = resolution.reports[index] == resolution.final_outcome;
        if *key == claimant && is_correct && !resolution.reporter_claimed[index] {
            resolution.reporter_claimed[index] = true;
            total = total
                .checked_add(resolution.payout_per_winner)
                .ok_or(ResolverError::MathOverflow)?;
        }
    }

    if resolution.has_disputer() && resolution.disputer == claimant && !resolution.disputer_claimed
    {
        let owed = if resolution.disputer_refund_only {
            resolution.bond_lamports
        } else if resolution.final_outcome != resolution.proposed_outcome {
            resolution.payout_per_winner
        } else {
            0
        };
        if owed > 0 {
            resolution.disputer_claimed = true;
            total = total.checked_add(owed).ok_or(ResolverError::MathOverflow)?;
        }
    }

    require!(total > 0, ResolverError::NothingToClaim);
    ctx.accounts.resolution.sub_lamports(total)?;
    ctx.accounts.claimant.add_lamports(total)?;
    Ok(())
}

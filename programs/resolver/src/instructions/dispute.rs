use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::errors::ResolverError;
use crate::state::{ReporterSet, Resolution, ResolutionState};

#[derive(Accounts)]
pub struct Dispute<'info> {
    #[account(mut)]
    pub disputer: Signer<'info>,
    #[account(mut, has_one = reporter_set @ ResolverError::AccountMismatch)]
    pub resolution: Box<Account<'info, Resolution>>,
    pub reporter_set: Box<Account<'info, ReporterSet>>,
    pub system_program: Program<'info, System>,
}

/// Anyone can freeze a proposed outcome inside the dispute window by posting
/// the same bond a reporter posts. The council then decides.
pub fn dispute_handler(ctx: Context<Dispute>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let resolution = &ctx.accounts.resolution;
    require!(
        resolution.state == ResolutionState::Proposed,
        ResolverError::WrongState
    );
    let window_end = resolution
        .proposed_at
        .checked_add(ctx.accounts.reporter_set.dispute_window)
        .ok_or(ResolverError::MathOverflow)?;
    require!(now < window_end, ResolverError::DisputeWindowClosed);
    require!(
        !ctx.accounts
            .reporter_set
            .council
            .contains(&ctx.accounts.disputer.key()),
        ResolverError::CouncilCannotDispute
    );

    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.key(),
            system_program::Transfer {
                from: ctx.accounts.disputer.to_account_info(),
                to: ctx.accounts.resolution.to_account_info(),
            },
        ),
        resolution.bond_lamports,
    )?;

    let resolution = &mut ctx.accounts.resolution;
    resolution.state = ResolutionState::Disputed;
    resolution.disputer = ctx.accounts.disputer.key();
    resolution.disputed_at = now;
    Ok(())
}

#[derive(Accounts)]
pub struct Escalate<'info> {
    #[account(mut, has_one = reporter_set @ ResolverError::AccountMismatch)]
    pub resolution: Box<Account<'info, Resolution>>,
    pub reporter_set: Box<Account<'info, ReporterSet>>,
}

/// Anyone can hand a market to the council when reporters have not reached
/// quorum by `end_ts + report_grace`, so markets cannot wait forever.
pub fn escalate_handler(ctx: Context<Escalate>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let resolution = &mut ctx.accounts.resolution;
    require!(
        resolution.state == ResolutionState::Open,
        ResolverError::WrongState
    );
    let grace_end = resolution
        .end_ts
        .checked_add(ctx.accounts.reporter_set.report_grace)
        .ok_or(ResolverError::MathOverflow)?;
    require!(now >= grace_end, ResolverError::TooEarly);

    resolution.state = ResolutionState::Disputed;
    resolution.disputed_at = now;
    Ok(())
}

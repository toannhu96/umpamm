use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ResolverError;
use crate::state::ReporterSet;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct ReporterSetParams {
    pub set_id: u64,
    pub reporters: Vec<Pubkey>,
    pub quorum: u8,
    pub council: Vec<Pubkey>,
    pub council_threshold: u8,
    pub dispute_window: i64,
    pub report_grace: i64,
    pub council_timeout: i64,
    pub bond_lamports: u64,
}

#[derive(Accounts)]
#[instruction(params: ReporterSetParams)]
pub struct CreateReporterSet<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + ReporterSet::INIT_SPACE,
        seeds = [SET_SEED, creator.key().as_ref(), params.set_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub reporter_set: Account<'info, ReporterSet>,
    pub system_program: Program<'info, System>,
}

/// A group needs a strict majority to act, so two sides can never both reach it.
fn is_valid_group(members: usize, needed: u8, max: usize, min_needed: u8) -> bool {
    let needed = needed as usize;
    members <= max && needed >= min_needed as usize && needed <= members && needed * 2 > members
}

fn has_duplicates(keys: &[Pubkey]) -> bool {
    keys.iter()
        .enumerate()
        .any(|(i, key)| keys[..i].contains(key))
}

pub fn handler(ctx: Context<CreateReporterSet>, params: ReporterSetParams) -> Result<()> {
    require!(
        is_valid_group(
            params.reporters.len(),
            params.quorum,
            MAX_REPORTERS,
            MIN_QUORUM
        ),
        ResolverError::InvalidReporterSet
    );
    require!(
        is_valid_group(
            params.council.len(),
            params.council_threshold,
            MAX_COUNCIL,
            MIN_COUNCIL_THRESHOLD
        ),
        ResolverError::InvalidReporterSet
    );
    // Reporters and council must be distinct keys, and disjoint from each other.
    let all_keys: Vec<Pubkey> = params
        .reporters
        .iter()
        .chain(params.council.iter())
        .copied()
        .collect();
    require!(
        !has_duplicates(&all_keys),
        ResolverError::InvalidReporterSet
    );
    let windows = [
        params.dispute_window,
        params.report_grace,
        params.council_timeout,
    ];
    require!(
        windows
            .iter()
            .all(|window| (MIN_WINDOW_SECS..=MAX_WINDOW_SECS).contains(window)),
        ResolverError::InvalidWindow
    );
    require!(
        params.bond_lamports >= MIN_BOND_LAMPORTS,
        ResolverError::InvalidBond
    );

    let set = &mut ctx.accounts.reporter_set;
    set.creator = ctx.accounts.creator.key();
    set.set_id = params.set_id;
    set.reporters = params.reporters;
    set.quorum = params.quorum;
    set.council = params.council;
    set.council_threshold = params.council_threshold;
    set.dispute_window = params.dispute_window;
    set.report_grace = params.report_grace;
    set.council_timeout = params.council_timeout;
    set.bond_lamports = params.bond_lamports;
    set.bump = ctx.bumps.reporter_set;
    Ok(())
}

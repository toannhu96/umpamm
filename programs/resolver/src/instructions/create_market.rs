use anchor_lang::prelude::*;
use anchor_lang::solana_program::program::invoke_signed;
use anchor_lang::system_program;
use anchor_spl::associated_token::{self, AssociatedToken};
use anchor_spl::token::{Mint, Token};

use crate::constants::*;
use crate::errors::ResolverError;
use crate::pm_amm_cpi::{initialize_market_ix, InitializeMarketKeys};
use crate::state::{ReporterSet, Resolution, ResolutionState};

#[derive(Accounts)]
#[instruction(market_id: u64)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    pub reporter_set: Box<Account<'info, ReporterSet>>,

    #[account(
        init,
        payer = creator,
        space = 8 + Resolution::INIT_SPACE,
        seeds = [RESOLUTION_SEED, market.key().as_ref()],
        bump,
    )]
    pub resolution: Box<Account<'info, Resolution>>,

    /// The pm-AMM `market.authority`. System-owned, holds no data, and only
    /// this program can sign for it.
    #[account(
        mut,
        seeds = [AUTHORITY_SEED, market_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub authority: SystemAccount<'info>,

    /// CHECK: pm-AMM market PDA; seeds checked here, created by pm-AMM.
    #[account(
        mut,
        seeds = [b"market", market_id.to_le_bytes().as_ref()],
        bump,
        seeds::program = PM_AMM_ID,
    )]
    pub market: UncheckedAccount<'info>,

    pub collateral_mint: Box<Account<'info, Mint>>,

    /// CHECK: created and checked by pm-AMM.
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: created and checked by pm-AMM.
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: created and checked by pm-AMM.
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: created and checked by Metaplex.
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: created and checked by Metaplex.
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,

    /// CHECK: the authority's associated token account for the collateral
    /// mint; the associated token program checks the address. pm-AMM pays the
    /// creator's share of swap fees here.
    #[account(mut)]
    pub fee_account: UncheckedAccount<'info>,

    /// CHECK: address-checked.
    #[account(address = PM_AMM_ID)]
    pub pm_amm_program: UncheckedAccount<'info>,
    /// CHECK: address-checked.
    #[account(address = TOKEN_METADATA_ID)]
    pub token_metadata_program: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn handler(
    ctx: Context<CreateMarket>,
    market_id: u64,
    end_ts: i64,
    name: String,
    initial_price_bps: u16,
    rule: String,
) -> Result<()> {
    require!(
        !rule.is_empty() && rule.len() <= MAX_RULE_LEN,
        ResolverError::InvalidRule
    );

    let market_id_bytes = market_id.to_le_bytes();
    let authority_bump = ctx.bumps.authority;
    let authority_seeds: &[&[u8]] = &[AUTHORITY_SEED, &market_id_bytes, &[authority_bump]];
    let system_program_id = ctx.accounts.system_program.key();

    // 1. Lend the authority PDA the lamports pm-AMM will spend on its behalf.
    system_program::transfer(
        CpiContext::new(
            system_program_id,
            system_program::Transfer {
                from: ctx.accounts.creator.to_account_info(),
                to: ctx.accounts.authority.to_account_info(),
            },
        ),
        MARKET_CREATION_BUDGET,
    )?;

    // 2. Create the pm-AMM market with the PDA as its authority.
    let ix = initialize_market_ix(
        &InitializeMarketKeys {
            authority: ctx.accounts.authority.key(),
            market: ctx.accounts.market.key(),
            collateral_mint: ctx.accounts.collateral_mint.key(),
            yes_mint: ctx.accounts.yes_mint.key(),
            no_mint: ctx.accounts.no_mint.key(),
            vault: ctx.accounts.vault.key(),
            yes_metadata: ctx.accounts.yes_metadata.key(),
            no_metadata: ctx.accounts.no_metadata.key(),
            token_metadata_program: ctx.accounts.token_metadata_program.key(),
            system_program: system_program_id,
            token_program: ctx.accounts.token_program.key(),
            rent: ctx.accounts.rent.key(),
        },
        market_id,
        end_ts,
        &name,
        initial_price_bps,
    );
    invoke_signed(
        &ix,
        &[
            ctx.accounts.authority.to_account_info(),
            ctx.accounts.market.to_account_info(),
            ctx.accounts.collateral_mint.to_account_info(),
            ctx.accounts.yes_mint.to_account_info(),
            ctx.accounts.no_mint.to_account_info(),
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.yes_metadata.to_account_info(),
            ctx.accounts.no_metadata.to_account_info(),
            ctx.accounts.token_metadata_program.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.rent.to_account_info(),
        ],
        &[authority_seeds],
    )?;

    // 3. Refund everything pm-AMM did not spend. The PDA is left empty; it
    //    only needs to sign `resolve_market` later.
    let leftover = ctx.accounts.authority.lamports();
    if leftover > 0 {
        system_program::transfer(
            CpiContext::new_with_signer(
                system_program_id,
                system_program::Transfer {
                    from: ctx.accounts.authority.to_account_info(),
                    to: ctx.accounts.creator.to_account_info(),
                },
                &[authority_seeds],
            ),
            leftover,
        )?;
    }

    // 4. Create the fee account pm-AMM requires on every swap.
    associated_token::create_idempotent(CpiContext::new(
        ctx.accounts.associated_token_program.key(),
        associated_token::Create {
            payer: ctx.accounts.creator.to_account_info(),
            associated_token: ctx.accounts.fee_account.to_account_info(),
            authority: ctx.accounts.authority.to_account_info(),
            mint: ctx.accounts.collateral_mint.to_account_info(),
            system_program: ctx.accounts.system_program.to_account_info(),
            token_program: ctx.accounts.token_program.to_account_info(),
        },
    ))?;

    // 5. Record how this market will be resolved.
    let resolution = &mut ctx.accounts.resolution;
    resolution.market = ctx.accounts.market.key();
    resolution.market_id = market_id;
    resolution.reporter_set = ctx.accounts.reporter_set.key();
    resolution.creator = ctx.accounts.creator.key();
    resolution.collateral_mint = ctx.accounts.collateral_mint.key();
    resolution.end_ts = end_ts;
    resolution.rule = rule;
    resolution.state = ResolutionState::Open;
    resolution.proposed_outcome = OUTCOME_NONE;
    resolution.proposed_at = 0;
    resolution.disputed_at = 0;
    resolution.final_outcome = OUTCOME_NONE;
    resolution.reports = [OUTCOME_NONE; MAX_REPORTERS];
    resolution.reporter_claimed = [false; MAX_REPORTERS];
    resolution.council_votes = [OUTCOME_NONE; MAX_COUNCIL];
    resolution.disputer = Pubkey::default();
    resolution.disputer_claimed = false;
    resolution.disputer_refund_only = false;
    resolution.bond_lamports = ctx.accounts.reporter_set.bond_lamports;
    resolution.payout_per_winner = 0;
    resolution.authority_bump = authority_bump;
    resolution.bump = ctx.bumps.resolution;
    Ok(())
}

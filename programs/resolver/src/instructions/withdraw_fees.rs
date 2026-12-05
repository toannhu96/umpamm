use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::errors::ResolverError;
use crate::state::Resolution;

#[derive(Accounts)]
pub struct WithdrawFees<'info> {
    pub caller: Signer<'info>,
    pub resolution: Box<Account<'info, Resolution>>,
    #[account(
        seeds = [AUTHORITY_SEED, resolution.market_id.to_le_bytes().as_ref()],
        bump = resolution.authority_bump,
    )]
    pub authority: SystemAccount<'info>,
    #[account(
        mut,
        token::mint = resolution.collateral_mint,
        token::authority = authority,
    )]
    pub fee_account: Box<Account<'info, TokenAccount>>,
    /// Fees can only go to the person who created the market.
    #[account(
        mut,
        constraint = creator_token.owner == resolution.creator @ ResolverError::InvalidFeeDestination,
        constraint = creator_token.mint == resolution.collateral_mint @ ResolverError::InvalidFeeDestination,
    )]
    pub creator_token: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

/// Anyone can trigger the payout; the destination is fixed to the creator.
pub fn handler(ctx: Context<WithdrawFees>) -> Result<()> {
    let amount = ctx.accounts.fee_account.amount;
    require!(amount > 0, ResolverError::NothingToClaim);

    let market_id_bytes = ctx.accounts.resolution.market_id.to_le_bytes();
    let authority_seeds: &[&[u8]] = &[
        AUTHORITY_SEED,
        &market_id_bytes,
        &[ctx.accounts.resolution.authority_bump],
    ];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.fee_account.to_account_info(),
                to: ctx.accounts.creator_token.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
            },
            &[authority_seeds],
        ),
        amount,
    )
}

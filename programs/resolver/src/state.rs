use anchor_lang::prelude::*;

use crate::constants::*;

/// An immutable group of reporters and a council. Anyone can register one;
/// a market's creator chooses which set resolves the market.
#[account]
#[derive(InitSpace)]
pub struct ReporterSet {
    pub creator: Pubkey,
    pub set_id: u64,
    #[max_len(MAX_REPORTERS)]
    pub reporters: Vec<Pubkey>,
    /// Matching reports needed to propose an outcome.
    pub quorum: u8,
    #[max_len(MAX_COUNCIL)]
    pub council: Vec<Pubkey>,
    /// Matching council votes needed to rule on a disputed market.
    pub council_threshold: u8,
    /// Seconds a proposed outcome can be disputed.
    pub dispute_window: i64,
    /// Seconds after `end_ts` before a market without quorum can be escalated.
    pub report_grace: i64,
    /// Seconds the council has to rule before a disputed proposal stands.
    pub council_timeout: i64,
    /// Bond in lamports posted by each reporter and by a disputer.
    pub bond_lamports: u64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ResolutionState {
    /// Waiting for reports.
    Open,
    /// Quorum reached; the dispute window is running.
    Proposed,
    /// Waiting for the council.
    Disputed,
    /// The council has ruled; `finalize` can settle.
    Ruled,
    /// pm-AMM market resolved; bonds can be claimed.
    Finalized,
}

/// Per-market resolution record. Also holds all bonds as lamports.
#[account]
#[derive(InitSpace)]
pub struct Resolution {
    pub market: Pubkey,
    pub market_id: u64,
    pub reporter_set: Pubkey,
    pub creator: Pubkey,
    pub collateral_mint: Pubkey,
    pub end_ts: i64,
    /// What the market asks, in a form reporters can check. Never changes.
    #[max_len(MAX_RULE_LEN)]
    pub rule: String,
    pub state: ResolutionState,
    /// Outcome proposed by reporter quorum (0 if none).
    pub proposed_outcome: u8,
    pub proposed_at: i64,
    pub disputed_at: i64,
    /// Outcome sent to pm-AMM (0 until ruled or finalized).
    pub final_outcome: u8,
    /// One slot per reporter in the set, same order: 0 none, 1 yes, 2 no.
    pub reports: [u8; MAX_REPORTERS],
    pub reporter_claimed: [bool; MAX_REPORTERS],
    /// One slot per council member in the set, same order.
    pub council_votes: [u8; MAX_COUNCIL],
    /// Default key when nobody disputed.
    pub disputer: Pubkey,
    pub disputer_claimed: bool,
    /// True when the council timed out: the disputer gets the bond back.
    pub disputer_refund_only: bool,
    /// Bond size copied from the set at creation.
    pub bond_lamports: u64,
    /// Lamports each correct party can claim, set by `finalize`.
    pub payout_per_winner: u64,
    pub authority_bump: u8,
    pub bump: u8,
}

impl Resolution {
    pub fn has_disputer(&self) -> bool {
        self.disputer != Pubkey::default()
    }
}

pub fn is_outcome(value: u8) -> bool {
    value == OUTCOME_YES || value == OUTCOME_NO
}

pub fn count(slots: &[u8], outcome: u8) -> u8 {
    slots.iter().filter(|s| **s == outcome).count() as u8
}

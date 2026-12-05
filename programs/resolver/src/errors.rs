use anchor_lang::prelude::*;

#[error_code]
pub enum ResolverError {
    #[msg("Reporter set is invalid: check sizes, quorum, threshold and duplicate keys")]
    InvalidReporterSet,
    #[msg("Time windows must be between 30 seconds and 30 days")]
    InvalidWindow,
    #[msg("Bond is below the minimum")]
    InvalidBond,
    #[msg("The council's time to rule has passed")]
    CouncilTimedOut,
    #[msg("A council member cannot dispute a market they would rule on")]
    CouncilCannotDispute,
    #[msg("Rule must be 1 to 128 bytes")]
    InvalidRule,
    #[msg("Outcome must be yes or no")]
    InvalidOutcome,
    #[msg("Signer is not a reporter in this market's set")]
    NotReporter,
    #[msg("Signer is not a council member in this market's set")]
    NotCouncil,
    #[msg("This key has already reported or voted")]
    AlreadyActed,
    #[msg("The market has not reached its end time")]
    MarketNotEnded,
    #[msg("The market is not in the state this instruction needs")]
    WrongState,
    #[msg("The dispute window has closed")]
    DisputeWindowClosed,
    #[msg("It is too early for this step")]
    TooEarly,
    #[msg("Nothing to claim for this signer")]
    NothingToClaim,
    #[msg("Fee destination must be the market creator's token account")]
    InvalidFeeDestination,
    #[msg("Account does not match the market")]
    AccountMismatch,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}

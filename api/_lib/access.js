// Momentum 60 is bought once. A purchase is recorded as access that runs to a date
// that never arrives, so the database rules that compare an access date with the
// present keep working unchanged. A refund or lost dispute clears the date.
export const NEVER_EXPIRES='9999-12-31T00:00:00.000Z';
// Marks Stripe payments as ours (metadata `brand`): the Stripe account is shared,
// and other brands' webhooks use the same key to ignore what is not theirs.
export const APP_TAG='momentum60';

// Every record is kept for at least this long. MPI's National Programmes require 4 years;
// this app keeps everything for 7 (matching NZ business record-keeping) and never deletes
// records at all: they are voided with a reason, and businesses are archived. Deleting an account
// (auth:deleteAccount) wipes the person's name and email, not the records they made.
export const RETENTION_YEARS = 7;


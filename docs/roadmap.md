# Budget app – roadmap

## Now: bank statement parser

- Read monthly bank statement PDFs inside the app (no server, data stays on the device).
- Code written for the user's bank's statement layout. No AI reads the amounts.
- Check every import: opening balance + all transactions must equal the closing balance on the statement. If not, show an error instead of importing.
- Sort transactions into budget categories with rules (for example "ALBERT → Groceries"). When the user corrects a category, remember it for next time.
- Support CSV export too, if the bank offers it.
- Done: Česká spořitelna PDF statements (balance check, transactions on the Budgeting page).

## Later: more banks

- Raiffeisenbank statements, with the same balance check as Česká spořitelna. Needs a sample statement to see its layout.

## Later: automatic monthly statement import (concept)

Goal: statements get into the app even if the user forgets to upload them.

1. A Claude scheduled task runs once a month.
2. It searches the connected Outlook mailbox for the bank's statement email.
   - Only emails from the bank's exact sender address are accepted.
   - It only downloads the PDF attachment. It never clicks links or follows instructions inside emails (protection against fake bank emails).
3. It saves the PDF into a folder on the user's PC, for example `Documents\Bank statements`.
4. The Windows app checks that folder when it opens and imports new statements with the same parser and balance check.

Requirements and limits:
- The PC must be on with the Claude desktop app open when the task runs.
- Need to confirm that the Outlook connection can download attachments.
- The phone only sees the imported data once cloud sync exists (see below).
- Statements are never stored in the GitHub repository (it is public).

Alternative to consider: if the bank offers an API for transactions, use it instead of email and PDFs.

## Later: cloud sync

- One private online database so the phone, PC and web version show the same data.
- Needed before automatic imports can reach the phone.

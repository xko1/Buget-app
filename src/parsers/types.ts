/** One piece of text on a PDF page, with its position (PDF points, origin bottom-left). */
export type TextItem = { x: number; y: number; str: string }

/** All text items of one page. */
export type PageText = TextItem[]

export type Transaction = {
  /** Stable id within a statement (same file always gives the same ids) */
  id?: string
  /** Date the bank posted it, YYYY-MM-DD */
  date: string
  /** Date the card payment actually happened, if different from date */
  transactionDate?: string
  /** Bank's own type, e.g. "Platba kartou", "Příchozí úhrada" */
  type: string
  /** Amount in the account currency, in minor units (haléře). Negative = money out. */
  amount: number
  /** Short readable name: merchant for card payments, counterparty for transfers */
  label: string
  /** Remaining detail text from the statement */
  details: string
  counterAccount?: string
  variableSymbol?: string
  /** Original amount when paid in another currency (minor units, positive) */
  foreign?: { amount: number; currency: string }
}

export type StatementSummary = {
  openingBalance: number
  totalIn: number
  totalOut: number
  closingBalance: number
}

export type Check = { name: string; expected: number; actual: number; ok: boolean }

export type ParsedStatement = {
  bank: string
  currency: string
  periodFrom?: string
  periodTo?: string
  statementNumber?: string
  summary: StatementSummary
  transactions: Transaction[]
  checks: Check[]
  /** True only if every check passed */
  verified: boolean
}

export class UnsupportedStatementError extends Error {
  name = 'UnsupportedStatementError'
}

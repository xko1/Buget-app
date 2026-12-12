import type { ParsedStatement } from './parsers'
import { categorize } from './categories'
import type { Assignments } from './categories'

/** What the user had saved on a given day, before the statements take over. */
export type SavingsStart = { amount: number; date: string }

export type SavingsMonth = {
  /** First day of the statement period, YYYY-MM-DD */
  month: string
  /** Net amount put into savings that month (withdrawals subtract) */
  added: number
  /** Savings total at the end of that month */
  total: number
  count: number
}

export type SavingsSummary = {
  start: SavingsStart
  added: number
  total: number
  /** Newest first */
  months: SavingsMonth[]
}

/**
 * Starting amount + everything in the Savings category after the start date.
 * Money sent to savings is negative on the statement, so it is flipped to positive here.
 */
export function savingsSummary(
  statements: ParsedStatement[], assignments: Assignments, start: SavingsStart,
): SavingsSummary {
  const chronological = [...statements].sort((a, b) => (a.periodFrom ?? '').localeCompare(b.periodFrom ?? ''))
  let total = start.amount
  const months: SavingsMonth[] = []
  for (const st of chronological) {
    const items = st.transactions.filter((t) => t.date > start.date && categorize(t, assignments) === 'savings')
    const added = -items.reduce((s, t) => s + t.amount, 0)
    total += added
    months.push({ month: st.periodFrom ?? '', added, total, count: items.length })
  }
  return { start, added: total - start.amount, total, months: months.reverse() }
}

const KEY = 'savingsStart'

export function loadSavingsStart(): SavingsStart | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (v && Number.isFinite(v.amount) && /^\d{4}-\d{2}-\d{2}$/.test(v.date)) return { amount: v.amount, date: v.date }
  } catch { /* storage not available */ }
  return null
}

export function saveSavingsStart(v: SavingsStart | null) {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v))
    else localStorage.removeItem(KEY)
  } catch { /* storage not available */ }
}

/** "120 000,50" or "120000.5" -> 12000050 (haléře). Returns null if it isn't a number. */
export function parseMoneyInput(text: string): number | null {
  const clean = text.replace(/[\s ]/g, '').replace(/kč$/i, '').replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null
  return Math.round(Number(clean) * 100)
}

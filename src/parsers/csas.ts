/*
 * Parser for Česká spořitelna ("Výpis z účtu") PDF statements.
 *
 * Works on positioned text, because the PDF is a table:
 *   x < 90      posting date (Zaúčtováno)
 *   90 – 240    type and description lines
 *   240 – 390   counter-account / counterparty
 *   390 – 470   variable / constant / specific symbol
 *   x > 470     amount (Částka)
 *
 * Amounts are kept as whole haléře (integers) so totals are exact.
 */
import type { Check, PageText, ParsedStatement, TextItem, Transaction } from './types'
import { UnsupportedStatementError } from './types'

const COL_TYPE = 90
const COL_COUNTER = 240
const COL_SYMBOL = 390
const COL_AMOUNT = 470

const DATE = /^(\d{2})\.(\d{2})\.(\d{4})$/
const AMOUNT = /^[+-]?\d{1,3}(?:[  ]\d{3})*\.\d{2}$/

/** "-1 400.00" -> -140000 */
export function parseAmount(s: string): number {
  const clean = s.replace(/[  ]/g, '')
  const neg = clean.startsWith('-')
  const [whole, frac] = clean.replace(/^[+-]/, '').split('.')
  const value = Number(whole) * 100 + Number(frac)
  return neg ? -value : value
}

function isoDate(s: string): string {
  const m = DATE.exec(s.trim())
  if (!m) return s
  return `${m[3]}-${m[2]}-${m[1]}`
}

type Row = { y: number; items: TextItem[] }

/** Group text items into visual rows (top to bottom), each sorted left to right. */
function toRows(page: PageText): Row[] {
  const rows: Row[] = []
  const sorted = page.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x)
  for (const item of sorted) {
    const row = rows.find((r) => Math.abs(r.y - item.y) <= 2)
    if (row) row.items.push(item)
    else rows.push({ y: item.y, items: [item] })
  }
  for (const r of rows) r.items.sort((a, b) => a.x - b.x)
  return rows.sort((a, b) => b.y - a.y)
}

const rowText = (r: Row) => r.items.map((i) => i.str.trim()).join(' ')

const FOOTER = /Pokračování na další straně|^strana\b|Česká spořitelna, a\.s\.|zapsaná v obchodním|^SBV/

type Block = { header: Row; lines: Row[] }

function between(items: TextItem[], from: number, to: number) {
  return items.filter((i) => i.x >= from && i.x < to).map((i) => i.str.trim()).join(' ').trim()
}

function buildTransaction(block: Block): Transaction {
  const h = block.header.items
  const date = isoDate(h[0].str)
  let type = between(h, COL_TYPE, COL_COUNTER)
  const counterAccount = between(h, COL_COUNTER, COL_SYMBOL) || undefined
  const variableSymbol = between(h, COL_SYMBOL, COL_AMOUNT) || undefined

  let amountItem = h.find((i) => i.x >= COL_AMOUNT && AMOUNT.test(i.str.trim()))
  // Some entries (e.g. "Ceny za služby") carry the amount on a following line.
  if (!amountItem) {
    for (const line of block.lines) {
      amountItem = line.items.find((i) => i.x >= COL_AMOUNT && AMOUNT.test(i.str.trim()))
      if (amountItem) break
    }
  }
  if (!amountItem) throw new Error(`No amount found for entry on ${date} (${type})`)
  const amount = parseAmount(amountItem.str)

  let transactionDate: string | undefined
  let merchant = ''
  let foreign: Transaction['foreign']
  const counterparty: string[] = []
  const details: string[] = []

  for (const line of block.lines) {
    const items = line.items.filter((i) => i !== amountItem)
    if (items.length === 0) continue
    const first = items[0].str.trim()

    // Card detail: "XXXXXXXXXXXX1849 d.tran.30.10.2026 | CZ BRNO | MCDONALDS VANK"
    const card = /^X+\d{4} d\.tran\.\s*(\d{2}\.\d{2}\.\d{4})/.exec(first)
    if (card) {
      transactionDate = isoDate(card[1])
      merchant = between(items, 375, 10000) || between(items, 300, 10000)
      continue
    }

    // Currency line: "GBP | 9.99 d.přep.01.11.2026 | 9.99 kurz GBP 29.990"
    if (/^[A-Z]{3}$/.test(first) && items[1] && /d\.(přep|zúč)\./.test(items[1].str)) {
      if (first !== 'CZK') {
        const m = /^([\d  ]+\.\d{2})/.exec(items[1].str.trim())
        if (m) foreign = { amount: parseAmount(m[1]), currency: first }
      }
      continue
    }

    // Foreign transfer amount: "-400.00 EUR | 25.061/1.000"
    const fx = /^[+-]?([\d  ]+\.\d{2}) ([A-Z]{3})$/.exec(first)
    if (fx) {
      if (!foreign && fx[2] !== 'CZK') foreign = { amount: parseAmount(fx[1]), currency: fx[2] }
      continue
    }

    // Lines holding only symbols (constant / specific symbol)
    if (items.every((i) => i.x >= COL_SYMBOL)) continue

    const left = between(items, 0, COL_COUNTER)
    // "okamžitá" (instant) continues the type on the next line
    if (left === 'okamžitá' && details.length === 0) { type = `${type} ${left}`; continue }
    if (/^Číslo instrukce:/.test(left)) continue
    const mid = between(items, COL_COUNTER, COL_SYMBOL)
    if (mid && !/^\d+[.,]\d+\/\d/.test(mid) && !/^[A-Z]{2}$/.test(mid)) counterparty.push(mid)
    if (left && !DATE.test(left)) details.push(left)
  }

  const isStanding = /^Trvalý příkaz/.test(type)
  const fallback = counterAccount
    ? `${isStanding ? 'Standing order' : 'Transfer'} ${amount < 0 ? 'to' : 'from'} ${counterAccount}`
    : type
  const label = merchant || counterparty[0] || details[0] || fallback
  const rest = [...counterparty, ...details].filter((d, i, all) => d !== label && all.indexOf(d) === i)
  return {
    date,
    transactionDate: transactionDate && transactionDate !== date ? transactionDate : undefined,
    type,
    amount,
    label,
    details: rest.join(' · '),
    counterAccount,
    variableSymbol,
    foreign,
  }
}

function findValue(rows: Row[], label: string): number | undefined {
  for (const r of rows) {
    const idx = r.items.findIndex((i) => i.str.trim() === label)
    if (idx === -1) continue
    const value = r.items.slice(idx + 1).find((i) => AMOUNT.test(i.str.trim()))
    if (value) return parseAmount(value.str)
  }
  return undefined
}

export function isCsasStatement(pages: PageText[]): boolean {
  const text = pages[0]?.map((i) => i.str).join(' ') ?? ''
  return /Výpis z účtu/.test(text) && /(Česk[áé] spořiteln|GIBACZPX|\/0800)/.test(text)
}

export function parseCsasStatement(pages: PageText[]): ParsedStatement {
  if (!isCsasStatement(pages)) {
    throw new UnsupportedStatementError('This does not look like a Česká spořitelna statement.')
  }

  const firstRows = toRows(pages[0])
  const firstText = firstRows.map(rowText).join('\n')

  const summaryRows = firstRows.slice(0, firstRows.findIndex((r) => /PŘEHLED POHYBŮ/.test(rowText(r))))
  const openingBalance = findValue(summaryRows, 'Počáteční zůstatek:')
  const totalIn = findValue(summaryRows, 'Celkem přišlo:')
  const totalOut = findValue(summaryRows, 'Celkem odešlo:')
  const closingBalance = findValue(summaryRows, 'Konečný zůstatek:')
  if ([openingBalance, totalIn, totalOut, closingBalance].some((v) => v === undefined)) {
    throw new UnsupportedStatementError('Could not find the balance summary on the first page.')
  }

  const period = /Období:\s*(\d{2}\.\d{2}\.\d{4})\s*-\s*(\d{2}\.\d{2}\.\d{4})/.exec(firstText)
  const number = /Číslo výpisu:\s*(\d+)/.exec(firstText)
  const currency = /Měna účtu:\s*([A-Z]{3})/.exec(firstText)?.[1] ?? 'CZK'

  // Walk every page's table and cut it into blocks, one per transaction.
  const blocks: Block[] = []
  let current: Block | undefined
  let finished = false
  for (const page of pages) {
    if (finished) break
    let inTable = false
    for (const row of toRows(page)) {
      const text = rowText(row)
      if (!inTable) {
        if (row.items.some((i) => i.str.trim() === 'Popis' && i.x >= COL_TYPE && i.x < COL_COUNTER)) inTable = true
        continue
      }
      if (/Konečný zůstatek:/.test(text)) { finished = true; break }
      if (FOOTER.test(text)) break
      const first = row.items[0]
      // A new entry starts with the posting date AND a type. A date with no type
      // (e.g. under "Vratka platby kartou") is the "Provedeno" date of the entry above.
      const hasType = row.items.some((i) => i.x >= COL_TYPE && i.x < COL_COUNTER)
      if (first.x < COL_TYPE && DATE.test(first.str.trim()) && hasType) {
        current = { header: row, lines: [] }
        blocks.push(current)
      } else if (current) {
        current.lines.push(row)
      }
    }
  }

  const transactions = blocks.map(buildTransaction)
  // Stable ids: same date, amount and name get a running number
  const seen = new Map<string, number>()
  for (const t of transactions) {
    const base = `${t.date}|${t.amount}|${t.label}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    t.id = `${base}|${n}`
  }

  const sumIn = transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
  const sumOut = transactions.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0)
  const check = (name: string, expected: number, actual: number): Check =>
    ({ name, expected, actual, ok: expected === actual })
  const checks = [
    check('Money in', totalIn!, sumIn),
    check('Money out', totalOut!, sumOut),
    check('Closing balance', closingBalance!, openingBalance! + sumIn + sumOut),
  ]

  return {
    bank: 'Česká spořitelna',
    currency,
    periodFrom: period ? isoDate(period[1]) : undefined,
    periodTo: period ? isoDate(period[2]) : undefined,
    statementNumber: number?.[1],
    summary: {
      openingBalance: openingBalance!,
      totalIn: totalIn!,
      totalOut: totalOut!,
      closingBalance: closingBalance!,
    },
    transactions,
    checks,
    verified: checks.every((c) => c.ok),
  }
}

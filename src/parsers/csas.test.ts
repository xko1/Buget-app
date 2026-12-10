/*
 * Tests for the Česká spořitelna parser.
 * Uses a MADE-UP statement laid out like the real one. No real bank data belongs in this repo.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAmount, parseCsasStatement } from './csas'
import type { PageText } from './types'
import { UnsupportedStatementError } from './types'

/** Build a page from rows of [x, text] at decreasing heights. */
function page(rows: Array<Array<[number, string]>>, top = 800): PageText {
  return rows.flatMap((row, i) => row.map(([x, str]) => ({ x, y: top - i * 11, str })))
}

const tableHeader: Array<Array<[number, string]>> = [
  [[48, 'Zaúčtováno'], [99, 'Položka'], [244, 'Číslo protiúčtu'], [398, 'Variabilní symbol'], [522, 'Částka']],
  [[48, 'Provedeno'], [99, 'Čerpání / Splácení kontokorentu'], [244, 'Název protiúčtu']],
  [[99, 'Částka obratu cizí měny'], [244, 'Kurz měny obratu / Kurz měny účtu']],
  [[99, 'Popis']],
]

const footer: Array<Array<[number, string]>> = [
  [[462, 'Pokračování na další straně']],
  [[42, 'Česká spořitelna, a.s., Praha 4, Olbrachtova 1929/62, PSČ 140 00']],
]

const page1 = page([
  [[173, 'Výpis z účtu']],
  [[173, 'Plus účet České spořitelny'], [415, 'Období: 01.01.2030 - 31.01.2030']],
  [[173, 'Číslo účtu/kód banky: 1234567890/0800'], [415, 'Číslo výpisu: 001']],
  [[58, 'Měna účtu: CZK']],
  [[58, 'Počáteční zůstatek:'], [284, '10 000.00']],
  [[58, 'Celkem přišlo:'], [290, '25 379.00']],
  [[58, 'Celkem odešlo:'], [288, '-2 846.50']],
  [[58, 'Konečný zůstatek:'], [284, '32 532.50']],
  [[66, 'PŘEHLED POHYBŮ NA ÚČTU'], [338, 'Počáteční zůstatek:'], [692, '10 000.00']],
  ...tableHeader,
  // Card payment in CZK
  [[48, '02.01.2030'], [99, 'Platba kartou'], [398, '1012030'], [519, '-250.50']],
  [[398, '1178']],
  [[99, 'XXXXXXXXXXXX1111 d.tran.01.01.2030'], [326, 'CZ Brno'], [389, 'TEST SHOP']],
  [[99, 'CZK'], [130, '250.50 d.zúč. 02.01.2030'], [326, 'částka v Kč:'], [390, '250.50']],
  // Salary
  [[48, '05.01.2030'], [99, 'Příchozí úhrada'], [244, '1111111111/0100'], [504, '+25 000.00']],
  [[244, 'EXAMPLE EMPLOYER']],
  [[99, 'SALARY JANUARY']],
  ...footer,
])

const page2 = page([
  [[173, 'Výpis z účtu']],
  ...tableHeader,
  // Card payment in EUR
  [[48, '10.01.2030'], [99, 'Platba kartou'], [398, '8012030'], [519, '-500.00']],
  [[398, '1178']],
  [[99, 'XXXXXXXXXXXX2222 d.tran.08.01.2030'], [326, 'DE Berlin'], [385, 'CAFE EXAMPLE']],
  [[99, 'EUR'], [133, '20.00 d.přep.08.01.2030'], [326, '20.00 kurz EUR 25.000']],
  // Refund, with an execution date line that must not start a new entry
  [[48, '12.01.2030'], [99, 'Vratka platby kartou'], [398, '11012030'], [516, '+379.00']],
  [[48, '11.01.2030'], [398, '0308']],
  [[99, 'XXXXXXXXXXXX2222 d.tran.11.01.2030'], [326, 'CZ Brno'], [385, 'TRAIN TICKETS']],
  // Instant transfer with a message
  [[48, '15.01.2030'], [99, 'Tuzemská odchozí úhrada'], [244, '2222222222/0300'], [519, '-596.00']],
  [[99, 'okamžitá']],
  [[99, 'Phone bill']],
  // Standing order without a message
  [[48, '20.01.2030'], [99, 'Trvalý příkaz'], [244, '3333333333/0800'], [512, '-1 500.00']],
  [[99, 'Číslo instrukce: 1']],
  // Fees, amount on the next line
  [[48, '31.01.2030'], [99, 'Ceny za služby']],
  [[99, 'Cena za vedení účtu'], [530, '0.00']],
  [[244, 'Konečný zůstatek:'], [498, '32 532.50']],
  [[72, 'SLUŽBY K ÚČTU:']],
  [[99, '01.02.2030'], [99, 'Some marketing text 999.00']],
])

test('parseAmount handles signs, spaces and decimals', () => {
  assert.equal(parseAmount('-1 400.00'), -140000)
  assert.equal(parseAmount('+96 813.00'), 9681300)
  assert.equal(parseAmount('0.05'), 5)
})

test('parses a made-up statement and verifies the totals', () => {
  const r = parseCsasStatement([page1, page2])
  assert.equal(r.bank, 'Česká spořitelna')
  assert.equal(r.periodFrom, '2030-01-01')
  assert.equal(r.periodTo, '2030-01-31')
  assert.equal(r.statementNumber, '001')
  assert.equal(r.transactions.length, 7)
  assert.ok(r.verified, JSON.stringify(r.checks))

  const [card, salary, eur, refund, instant, standing, fee] = r.transactions
  assert.deepEqual(
    [card.label, card.amount, card.transactionDate],
    ['TEST SHOP', -25050, '2030-01-01'],
  )
  assert.equal(salary.label, 'EXAMPLE EMPLOYER')
  assert.equal(salary.details, 'SALARY JANUARY')
  assert.deepEqual(eur.foreign, { amount: 2000, currency: 'EUR' })
  assert.deepEqual([refund.label, refund.amount], ['TRAIN TICKETS', 37900])
  assert.deepEqual([instant.type, instant.label], ['Tuzemská odchozí úhrada okamžitá', 'Phone bill'])
  assert.equal(standing.label, 'Standing order to 3333333333/0800')
  assert.deepEqual([fee.label, fee.amount], ['Cena za vedení účtu', 0])
})

test('reports a mismatch instead of passing silently', () => {
  const broken = page2.filter((i) => i.str !== '-596.00')
  const r = parseCsasStatement([page1, broken.concat({ x: 519, y: page2.find((i) => i.str === '-596.00')!.y, str: '-596.01' })])
  assert.equal(r.verified, false)
  assert.ok(r.checks.some((c) => !c.ok))
})

test('rejects statements from other banks', () => {
  assert.throws(
    () => parseCsasStatement([page([[[100, 'Account statement'], [300, 'Some Other Bank']]])]),
    UnsupportedStatementError,
  )
})

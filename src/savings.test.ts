import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseMoneyInput, savingsSummary } from './savings'
import type { ParsedStatement, Transaction } from './parsers'

// Made-up data only.
const tx = (id: string, date: string, amount: number, acc: string): Transaction =>
  ({ id, date, amount, type: 'Tuzemská odchozí úhrada', label: `Transfer to ${acc}`, details: '', counterAccount: acc })

const statement = (periodFrom: string, transactions: Transaction[]): ParsedStatement => ({
  bank: 'Test', currency: 'CZK', periodFrom, transactions, checks: [], verified: true,
  summary: { openingBalance: 0, totalIn: 0, totalOut: 0, closingBalance: 0 },
})

test('adds savings payments after the start date, month by month', () => {
  const assignments = { rules: { 'acc:9/0800': { category: 'savings' as const, label: 'x' } }, single: {} }
  const s = savingsSummary([
    statement('2030-02-01', [tx('b', '2030-02-10', -500000, '9/0800'), tx('c', '2030-02-20', 100000, '9/0800')]),
    statement('2030-01-01', [tx('a0', '2030-01-05', -999900, '9/0800'), tx('a', '2030-01-15', -300000, '9/0800'), tx('x', '2030-01-16', -5000, '1/0100')]),
  ], assignments, { amount: 10000000, date: '2030-01-10' })
  assert.deepEqual(s.months.map((m) => [m.month, m.added, m.total]), [
    ['2030-02-01', 400000, 10700000],
    ['2030-01-01', 300000, 10300000],
  ])
  assert.equal(s.total, 10700000)
})

test('reads typed amounts', () => {
  assert.equal(parseMoneyInput('150 000'), 15000000)
  assert.equal(parseMoneyInput('1234,5 Kč'), 123450)
  assert.equal(parseMoneyInput('abc'), null)
})

test('an empty start date adds every uploaded month', () => {
  const assignments = { rules: { 'acc:9/0800': { category: 'savings' as const, label: 'x' } }, single: {} }
  const s = savingsSummary([statement('2030-01-01', [tx('a', '2030-01-15', -300000, '9/0800')])],
    assignments, { amount: 100, date: '' })
  assert.equal(s.total, 300100)
})

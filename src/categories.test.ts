import { test } from 'node:test'
import assert from 'node:assert/strict'
import { categorize, emptyAssignments, ruleKey, sourceOf, summarize } from './categories'
import type { Transaction } from './parsers'

// Made-up transactions only.
let n = 0
const tx = (label: string, amount: number, type = 'Platba kartou', counterAccount?: string): Transaction =>
  ({ id: `t${++n}`, date: '2030-01-01', type, amount, label, details: '', counterAccount })

test('sorts common shops into categories', () => {
  assert.equal(categorize(tx('BILLA 123', -100), emptyAssignments), 'food')
  assert.equal(categorize(tx('Wolt', -100), emptyAssignments), 'food')
  assert.equal(categorize(tx('BOLT.EU/O/1234', -100), emptyAssignments), 'transport')
  assert.equal(categorize(tx('NETFLIX.COM', -100), emptyAssignments), 'fun')
  assert.equal(categorize(tx('Alza.cz', -100), emptyAssignments), 'shopping')
  assert.equal(categorize(tx('ATM', -100, 'Výběr hotovosti z bankomatu'), emptyAssignments), 'cash')
  assert.equal(categorize(tx('EXAMPLE EMPLOYER', 5000, 'Příchozí úhrada'), emptyAssignments), 'income')
  assert.equal(categorize(tx('Unknown place', -100), emptyAssignments), 'other')
  assert.equal(categorize(tx('IBKR', -100, 'Zahraniční odchozí úhrada'), emptyAssignments), 'investing')
})

test('the user’s choice wins and applies to the same account', () => {
  const a = tx('Transfer to 1/0800', -1000, 'Tuzemská odchozí úhrada', '1/0800')
  const b = tx('Transfer to 1/0800', -500, 'Tuzemská odchozí úhrada', '1/0800')
  const assignments = { rules: { [ruleKey(a)]: { category: 'savings' as const, label: a.label } }, single: {} }
  assert.equal(categorize(b, assignments), 'savings')
  assert.equal(sourceOf(b, assignments), 'rule')
})

test('a one-off choice changes only that transaction and beats a rule', () => {
  const a = tx('BILLA 1', -100)
  const b = tx('BILLA 1', -200)
  const assignments = {
    rules: { [ruleKey(a)]: { category: 'food' as const, label: 'BILLA' } },
    single: { [a.id!]: 'fun' as const },
  }
  assert.equal(categorize(a, assignments), 'fun')
  assert.equal(sourceOf(a, assignments), 'single')
  assert.equal(categorize(b, assignments), 'food')
})

test('saved = income minus spending; savings transfers are not spending', () => {
  const list = [
    tx('EXAMPLE EMPLOYER', 50000, 'Příchozí úhrada'),
    tx('BILLA 1', -2000),
    tx('Transfer to 9/0800', -30000, 'Tuzemská odchozí úhrada', '9/0800'),
    tx('GAMES SHOP', 500, 'Vratka platby kartou'),
  ]
  const s = summarize(list, { rules: { 'acc:9/0800': { category: 'savings', label: 'x' } }, single: {} })
  assert.equal(s.income, 50000)
  assert.equal(s.spending, 1500)
  assert.equal(s.movedToSavings, 30000)
  assert.equal(s.result, 48500)
})

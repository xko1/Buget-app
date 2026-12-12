import { test } from 'node:test'
import assert from 'node:assert/strict'
import { categorize, ruleKey, summarize } from './categories'
import type { Transaction } from './parsers'

// Made-up transactions only.
const tx = (label: string, amount: number, type = 'Platba kartou', counterAccount?: string): Transaction =>
  ({ date: '2030-01-01', type, amount, label, details: '', counterAccount })

test('sorts common shops into categories', () => {
  assert.equal(categorize(tx('BILLA 123', -100), {}), 'food')
  assert.equal(categorize(tx('Wolt', -100), {}), 'food')
  assert.equal(categorize(tx('BOLT.EU/O/1234', -100), {}), 'transport')
  assert.equal(categorize(tx('NETFLIX.COM', -100), {}), 'fun')
  assert.equal(categorize(tx('Alza.cz', -100), {}), 'shopping')
  assert.equal(categorize(tx('ATM', -100, 'Výběr hotovosti z bankomatu'), {}), 'cash')
  assert.equal(categorize(tx('EXAMPLE EMPLOYER', 5000, 'Příchozí úhrada'), {}), 'income')
  assert.equal(categorize(tx('Unknown place', -100), {}), 'other')
})

test('the user’s choice wins and applies to the same account', () => {
  const a = tx('Transfer to 1/0800', -1000, 'Tuzemská odchozí úhrada', '1/0800')
  const b = tx('Transfer to 1/0800', -500, 'Tuzemská odchozí úhrada', '1/0800')
  const overrides = { [ruleKey(a)]: 'savings' as const }
  assert.equal(categorize(b, overrides), 'savings')
})

test('saved = income minus spending; savings transfers are not spending', () => {
  const list = [
    tx('EXAMPLE EMPLOYER', 50000, 'Příchozí úhrada'),
    tx('BILLA 1', -2000),
    tx('Transfer to 9/0800', -30000, 'Tuzemská odchozí úhrada', '9/0800'),
    tx('GAMES SHOP', 500, 'Vratka platby kartou'),
  ]
  const s = summarize(list, { 'acc:9/0800': 'savings' })
  assert.equal(s.income, 50000)
  assert.equal(s.spending, 1500)
  assert.equal(s.movedToSavings, 30000)
  assert.equal(s.result, 48500)
})

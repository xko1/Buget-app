import type { Transaction } from './parsers'

export type CategoryId =
  | 'food' | 'housing' | 'fun' | 'transport' | 'shopping' | 'cash' | 'other'
  | 'savings' | 'income'

export type Category = { id: CategoryId; name: string; color: string; kind: 'spending' | 'savings' | 'income' }

export const CATEGORIES: Category[] = [
  { id: 'food', name: 'Food', color: '#f59e0b', kind: 'spending' },
  { id: 'housing', name: 'Housing & bills', color: '#3b82f6', kind: 'spending' },
  { id: 'fun', name: 'Fun & travel', color: '#ec4899', kind: 'spending' },
  { id: 'transport', name: 'Transport', color: '#8b5cf6', kind: 'spending' },
  { id: 'shopping', name: 'Shopping', color: '#14b8a6', kind: 'spending' },
  { id: 'cash', name: 'Cash', color: '#64748b', kind: 'spending' },
  { id: 'other', name: 'Other', color: '#94a3b8', kind: 'spending' },
  { id: 'savings', name: 'Savings & investments', color: '#10b981', kind: 'savings' },
  { id: 'income', name: 'Income', color: '#059669', kind: 'income' },
]

export const categoryById = (id: CategoryId) => CATEGORIES.find((c) => c.id === id)!

/** Built-in rules: if the shop / description contains one of these words. Generic names only. */
const RULES: [CategoryId, RegExp][] = [
  ['transport', /bolt\.eu\/o|\buber\b(?!.*eats)|liftago|regiojet|ceske drahy|české dráhy|\bcd\.cz|hl\. ?n[aá]dr|\bdpp\b|\bdpmb\b|idos|leo express|flixbus|shell|\bomv\b|\bmol\b|orlen|benzina|contipark|parking|parkov/i],
  ['food', /billa|albert|lidl|kaufland|tesco|penny|globus|makro|rohlik|rohlík|kosik|košík|zabka|žabka|mcdonald|\bmcd\b|restaurace mcd|\bkfc\b|burger|^bk \d|starbucks|costa coffee|caf[eé]|caffe|coffee|kav[aá]rn|restaura|pizz|sushi|bistro|wolt|foodora|bolt\.eu\/f|bolt food|damejidlo|bageter|pek[aá]rn|potravin|gourmet|uber ?eats/i],
  ['housing', /n[aá]jem|\brent\b|\bsvj\b|čez|\bcez\b|\bpre\b|innogy|e\.on|plynárens|plynarens|\bo2\b|vodafone|t-mobile|tmobile|\bupc\b|internet|elektřin|elektrin/i],
  ['fun', /netflix|spotify|\bhbo\b|max\.com|disney|crunchyroll|steam|battle\.net|playstation|xbox|nintendo|google play|apple\.com|audioteka|nvidia|\bkino\b|cinema|booking|bkg\*|hotel|airbnb|airalo|ticket|vstupenk|games/i],
  ['shopping', /alza|ikea|\bdm\b|rossmann|amazon|aliexpress|temu|mall\.cz|datart|notino|zalando|decathlon|h&m|\bhm\b/i],
  // "U1234567" is the reference format for deposits to an Interactive Brokers account
  ['savings', /\bibkr\b|^U\d{7,8}\b|interactive brokers|trading ?212|\bxtb\b|portu|fondee|degiro|anycoin|coinmate/i],
]

/** Key used to remember the user's choice: the account for transfers, otherwise the shop name. */
export function ruleKey(t: Transaction) {
  if (t.counterAccount) return `acc:${t.counterAccount}`
  return `name:${t.label.toLowerCase().replace(/[\d*#]+/g, ' ').replace(/\s+/g, ' ').trim()}`
}

export type Overrides = Record<string, CategoryId>

export function categorize(t: Transaction, overrides: Overrides): CategoryId {
  const own = overrides[ruleKey(t)]
  if (own) return own
  if (/^Výběr hotovosti/.test(t.type)) return 'cash'
  const text = `${t.label} ${t.details}`
  const rule = RULES.find(([, re]) => re.test(text))
  if (rule) return rule[0]
  // Money in that isn't a refund counts as income
  if (t.amount > 0 && !/^Vratka/.test(t.type)) return 'income'
  return 'other'
}

const KEY = 'categoryRules'

export function loadOverrides(): Overrides {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function saveOverrides(o: Overrides) {
  try { localStorage.setItem(KEY, JSON.stringify(o)) } catch { /* storage not available */ }
}

export type MonthSummary = {
  income: number
  /** Positive number: what was spent, after refunds */
  spending: number
  /** Positive number: net amount moved to savings & investments */
  movedToSavings: number
  /** income - spending: positive = saved, negative = lost */
  result: number
  byCategory: { category: Category; amount: number; count: number }[]
}

export function summarize(transactions: Transaction[], overrides: Overrides): MonthSummary {
  const totals = new Map<CategoryId, { amount: number; count: number }>()
  for (const t of transactions) {
    const id = categorize(t, overrides)
    const cur = totals.get(id) ?? { amount: 0, count: 0 }
    cur.amount += t.amount
    cur.count++
    totals.set(id, cur)
  }
  const get = (id: CategoryId) => totals.get(id)?.amount ?? 0
  const spendingCats = CATEGORIES.filter((c) => c.kind === 'spending')
  const spending = -spendingCats.reduce((s, c) => s + get(c.id), 0)
  const income = get('income')
  return {
    income,
    spending,
    movedToSavings: -get('savings'),
    result: income - spending,
    byCategory: spendingCats
      .map((category) => ({ category, amount: -get(category.id), count: totals.get(category.id)?.count ?? 0 }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.amount - a.amount),
  }
}

import { useMemo, useState } from 'react'
import type { ParsedStatement } from './parsers'
import { date, money, monthName, typeLabel } from './format'
import { categorize, categoryById, ruleKey, sourceOf, summarize } from './categories'
import type { Assignments, CategoryId } from './categories'
import type { Transaction } from './parsers'
import CategoryDialog from './CategoryDialog'
import type { AssignMode } from './CategoryDialog'

type Filter = 'all' | 'out' | 'in'

export default function BudgetingPage({ statements, onUpload, assignments, onAssign, onResetTx, onRemoveRule }: {
  statements: ParsedStatement[]
  onUpload: () => void
  assignments: Assignments
  onAssign: (t: Transaction, category: CategoryId, mode: AssignMode) => void
  onResetTx: (t: Transaction) => void
  onRemoveRule: (key: string) => void
}) {
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [selected, setSelected] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState<CategoryId | null>(null)

  const st = statements[Math.min(selected, statements.length - 1)]
  const summary = useMemo(() => (st ? summarize(st.transactions, assignments) : null), [st, assignments])

  // Outgoing transfers to other accounts still in "Other": maybe the user's own savings
  const unsure = useMemo(() => {
    if (!st) return []
    const seen = new Set<string>()
    return st.transactions.filter((t) => {
      const key = ruleKey(t)
      if (!t.counterAccount || t.amount >= 0 || seen.has(key) || assignments.rules[key]) return false
      if (categorize(t, assignments) !== 'other') return false
      seen.add(key)
      return true
    }).map((t) => ({
      t,
      total: st.transactions.filter((x) => ruleKey(x) === ruleKey(t)).reduce((s, x) => s + x.amount, 0),
    })).sort((a, b) => a.total - b.total)
  }, [st, assignments])

  const rows = useMemo(() => {
    if (!st) return []
    const q = search.trim().toLowerCase()
    return st.transactions
      .filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0))
      .filter((t) => !catFilter || categorize(t, assignments) === catFilter)
      .filter((t) => !q || `${t.label} ${t.details} ${typeLabel(t.type)}`.toLowerCase().includes(q))
      .map((t, i) => ({ t, i }))
      // Newest first, by the day the payment was made
      .sort((a, b) => (b.t.transactionDate ?? b.t.date).localeCompare(a.t.transactionDate ?? a.t.date) || b.i - a.i)
      .map(({ t }) => t)
  }, [st, filter, search, catFilter, assignments])

  if (!st) {
    return (
      <>
        <header className="page-header">
          <h1>Budgeting</h1>
          <p className="subtitle">Your income and spending, read from your bank statements.</p>
        </header>
        <div className="empty">
          <p>No statements imported yet.</p>
          <button className="upload-button" onClick={onUpload}>Upload a statement</button>
        </div>
      </>
    )
  }

  const { totalIn, totalOut } = st.summary
  const cur = st.currency
  const shownTotal = rows.reduce((s, t) => s + t.amount, 0)

  // Split money in / out so the top figures add up with the result box
  const split = { income: 0, refunds: 0, fromSavings: 0, toSavings: 0, spentGross: 0 }
  for (const t of st.transactions) {
    const kind = categoryById(categorize(t, assignments)).kind
    if (t.amount > 0) {
      if (kind === 'income') split.income += t.amount
      else if (kind === 'savings') split.fromSavings += t.amount
      else split.refunds += t.amount
    } else if (kind === 'savings') split.toSavings -= t.amount
    else split.spentGross -= t.amount
  }
  const inParts = [
    ['income', split.income],
    ['refunds', split.refunds],
    ['from savings & investing', split.fromSavings],
  ].filter(([, v]) => v !== 0) as [string, number][]
  const outParts = [
    ['spending', split.spentGross],
    ['to savings & investing', split.toSavings],
  ].filter(([, v]) => v !== 0) as [string, number][]

  return (
    <>
      <header className="page-header">
        <h1>Budgeting</h1>
        <p className="subtitle">
          {st.bank}
          {st.periodFrom && st.periodTo && ` · ${date(st.periodFrom)} – ${date(st.periodTo)}`}
        </p>
      </header>

      {statements.length > 1 && (
        <div className="month-tabs" role="tablist" aria-label="Statement month">
          {statements.map((s, i) => (
            <button key={`${s.periodFrom}-${s.statementNumber}`} role="tab"
              aria-selected={i === selected} className={i === selected ? 'active' : ''}
              onClick={() => setSelected(i)}>
              {s.periodFrom ? monthName(s.periodFrom) : `Statement ${s.statementNumber}`}
            </button>
          ))}
        </div>
      )}

      <section className="stats">
        <div className="stat">
          <span className="stat-label">Money in</span>
          <span className="stat-value pos">{money(totalIn, cur)}</span>
          {inParts.length > 1 && (
            <span className="stat-parts">
              {inParts.map(([name, v]) => <span key={name}>{money(v, cur)} {name}</span>)}
            </span>
          )}
        </div>
        <div className="stat">
          <span className="stat-label">Money out</span>
          <span className="stat-value">{money(-totalOut, cur)}</span>
          {outParts.length > 1 && (
            <span className="stat-parts">
              {outParts.map(([name, v]) => <span key={name}>{money(v, cur)} {name}</span>)}
            </span>
          )}
        </div>
        <div className="stat">
          <span className="stat-label">Difference</span>
          <span className={`stat-value ${totalIn + totalOut >= 0 ? 'pos' : ''}`}>
            {money(totalIn + totalOut, cur, true)}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">Balance at end</span>
          <span className="stat-value">{money(st.summary.closingBalance, cur)}</span>
        </div>
      </section>

      <p className="verified">
        ✓ All {st.transactions.length} transactions read. Totals match the bank’s figures on the statement.
      </p>

      {summary && (
        <section className="result-section">
          <div className={`result ${summary.result >= 0 ? 'saved' : 'lost'}`}>
            <span className="result-label">
              {summary.result >= 0 ? 'You saved' : 'You lost'} in {st.periodFrom ? monthName(st.periodFrom) : 'this period'}
            </span>
            <span className="result-value">{money(Math.abs(summary.result), cur)}</span>
            <dl className="result-lines">
              <div><dt>Income</dt><dd>{money(summary.income, cur)}</dd></div>
              <div><dt>Spending{split.refunds > 0 ? ' (after refunds)' : ''}</dt><dd>−{money(summary.spending, cur)}</dd></div>
              <div className="result-total">
                <dt>{summary.result >= 0 ? 'Saved' : 'Lost'}</dt>
                <dd>{money(summary.result, cur, true)}</dd>
              </div>
            </dl>
            <p className="result-note">
              {summary.movedToSavings > 0
                ? `${money(summary.movedToSavings, cur)} was moved to Savings and Investing. That counts as saved, not spent.`
                : 'Money moved to Savings or Investing counts as saved, not spent.'}
            </p>
          </div>

          <div className="cat-box">
            <h2>Where the money went</h2>
            <ul className="cat-list">
              {summary.byCategory.map(({ category, amount, count }) => {
                // Share of all money out (spending + savings + investing)
                const allOut = summary.spending + summary.movedToSavings
                const pct = allOut > 0 ? Math.max(0, (amount / allOut) * 100) : 0
                return (
                  <li key={category.id}>
                    <button className={catFilter === category.id ? 'active' : ''}
                      aria-pressed={catFilter === category.id}
                      onClick={() => setCatFilter(catFilter === category.id ? null : category.id)}>
                      <span className="cat-row">
                        <span className="cat-dot" style={{ background: category.color }} />
                        <span className="cat-name">{category.name}</span>
                        <span className="cat-count">{count}×</span>
                        <span className={`cat-amount ${amount < 0 ? 'pos' : ''}`}>
                          {amount < 0 ? `${money(-amount, cur, true)} refunded` : money(amount, cur)}
                        </span>
                      </span>
                      <span className="cat-bar">
                        <span style={{ width: `${pct}%`, background: category.color }} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="cat-hint">Tap a category to see its transactions. Savings and Investing count as saved, not spent. Refunds are subtracted from their category, even when they’re for an earlier purchase.</p>
          </div>
        </section>
      )}

      {unsure.length > 0 && (
        <section className="unsure">
          <h2>Are any of these your own savings accounts?</h2>
          <p>Money moved to your own savings or investment account isn’t spending. Mark it so your result is right. The app remembers your choice for future statements.</p>
          <ul>
            {unsure.map(({ t, total }) => {
              return (
                <li key={ruleKey(t)}>
                  <span className="tx-main">
                    <span className="tx-label" title={t.label}>{t.label}</span>
                    <span className="tx-sub">{money(total, cur)} this month</span>
                  </span>
                  <span className="unsure-actions">
                    <button className="upload-button small"
                      onClick={() => onAssign(t, 'savings', 'rule')}>My savings</button>
                    <button className="ghost-button"
                      onClick={() => onAssign(t, 'other', 'rule')}>No</button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="tx-section">
        <div className="tx-toolbar">
          <div className="segmented" role="group" aria-label="Filter transactions">
            {(['all', 'out', 'in'] as Filter[]).map((f) => (
              <button key={f} className={filter === f ? 'active' : ''} aria-pressed={filter === f}
                onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : f === 'out' ? 'Money out' : 'Money in'}
              </button>
            ))}
          </div>
          {catFilter && (
            <button className="chip-clear" onClick={() => setCatFilter(null)}>
              {categoryById(catFilter).name} ✕
            </button>
          )}
          <input className="search" type="search" placeholder="Search, e.g. Billa"
            value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search transactions" />
        </div>

        <ul className="tx-list">
          {rows.map((t, i) => (
            <li key={i}>
              <span className="tx-date">{date(t.transactionDate ?? t.date)}</span>
              <span className="tx-main">
                <span className="tx-label" title={t.label}>{t.label}</span>
                <span className="tx-sub" title={`${typeLabel(t.type)}${t.details ? ` · ${t.details}` : ''}`}>
                  {typeLabel(t.type)}
                  {t.details && ` · ${t.details}`}
                </span>
              </span>
              <CategoryChip t={t} assignments={assignments} onClick={() => setEditing(t)} />
              <span className="tx-amount-wrap">
                <span className={`tx-amount ${t.amount > 0 ? 'pos' : ''}`}>{money(t.amount, cur, true)}</span>
                {t.foreign && <span className="tx-foreign">{money(t.foreign.amount, t.foreign.currency)}</span>}
              </span>
            </li>
          ))}
          {rows.length === 0 && <li className="tx-none">No transactions match.</li>}
        </ul>
        <p className="tx-footer">
          {rows.length} of {st.transactions.length} transactions · total {money(shownTotal, cur, true)}
        </p>
      </section>

      <RulesList assignments={assignments} onRemove={onRemoveRule} />

      {editing && (
        <CategoryDialog
          t={editing}
          current={categorize(editing, assignments)}
          source={sourceOf(editing, assignments)}
          sameCount={st.transactions.filter((x) => ruleKey(x) === ruleKey(editing)).length}
          onSave={(category, mode) => { onAssign(editing, category, mode); setEditing(null) }}
          onReset={() => { onResetTx(editing); setEditing(null) }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function CategoryChip({ t, assignments, onClick }: {
  t: Transaction
  assignments: Assignments
  onClick: () => void
}) {
  const cat = categoryById(categorize(t, assignments))
  const source = sourceOf(t, assignments)
  return (
    <button className="cat-chip" onClick={onClick} aria-label={`Category: ${cat.name}. Change`}>
      <span className="cat-dot" style={{ background: cat.color }} />
      <span className="cat-chip-name">{cat.name}</span>
      {source !== 'auto' && (
        <span className="cat-chip-mark" title={source === 'single' ? 'Set for this transaction only' : 'Remembered'}>
          {source === 'single' ? 'manual' : 'remembered'}
        </span>
      )}
    </button>
  )
}

function RulesList({ assignments, onRemove }: { assignments: Assignments; onRemove: (key: string) => void }) {
  const rules = Object.entries(assignments.rules).sort((a, b) => a[1].label.localeCompare(b[1].label))
  if (rules.length === 0) return null
  return (
    <details className="rules">
      <summary>Remembered categories ({rules.length})</summary>
      <p>These shops and accounts always get the category you chose, also in future statements.</p>
      <ul>
        {rules.map(([key, r]) => {
          const cat = categoryById(r.category)
          return (
            <li key={key}>
              <span className="rule-label" title={r.label}>{r.label}</span>
              <span className="rule-cat"><span className="cat-dot" style={{ background: cat.color }} />{cat.name}</span>
              <button className="ghost-button" onClick={() => onRemove(key)}>Forget</button>
            </li>
          )
        })}
      </ul>
    </details>
  )
}

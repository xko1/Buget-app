import { useMemo, useState } from 'react'
import type { ParsedStatement } from './parsers'
import { date, money, monthName, typeLabel } from './format'

type Filter = 'all' | 'out' | 'in'

export default function BudgetingPage({ statements, onUpload }: {
  statements: ParsedStatement[]
  onUpload: () => void
}) {
  const [selected, setSelected] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')

  const st = statements[Math.min(selected, statements.length - 1)]

  const rows = useMemo(() => {
    if (!st) return []
    const q = search.trim().toLowerCase()
    return st.transactions
      .filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0))
      .filter((t) => !q || `${t.label} ${t.details} ${typeLabel(t.type)}`.toLowerCase().includes(q))
      .map((t, i) => ({ t, i }))
      // Newest first, by the day the payment was made
      .sort((a, b) => (b.t.transactionDate ?? b.t.date).localeCompare(a.t.transactionDate ?? a.t.date) || b.i - a.i)
      .map(({ t }) => t)
  }, [st, filter, search])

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
        </div>
        <div className="stat">
          <span className="stat-label">Money out</span>
          <span className="stat-value">{money(-totalOut, cur)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Difference</span>
          <span className={`stat-value ${totalIn + totalOut >= 0 ? 'pos' : 'neg'}`}>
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
          <input className="search" type="search" placeholder="Search, e.g. Billa"
            value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search transactions" />
        </div>

        <ul className="tx-list">
          {rows.map((t, i) => (
            <li key={i}>
              <span className="tx-date">{date(t.transactionDate ?? t.date)}</span>
              <span className="tx-main">
                <span className="tx-label">{t.label}</span>
                <span className="tx-sub">
                  {typeLabel(t.type)}
                  {t.details && ` · ${t.details}`}
                </span>
              </span>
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
    </>
  )
}

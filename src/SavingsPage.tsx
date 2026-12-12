import { useState } from 'react'
import type { ParsedStatement } from './parsers'
import type { Assignments } from './categories'
import { parseMoneyInput, savingsSummary } from './savings'
import type { SavingsStart } from './savings'
import { date, money, monthName } from './format'

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function StartForm({ initial, onSave, onCancel }: {
  initial: SavingsStart | null
  onSave: (v: SavingsStart) => void
  onCancel?: () => void
}) {
  const [amount, setAmount] = useState(initial ? String(initial.amount / 100).replace('.', ',') : '')
  const [day, setDay] = useState(initial?.date ?? '')
  const [error, setError] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const value = parseMoneyInput(amount)
    if (value === null) { setError('Enter an amount, for example 150 000'); return }
    if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) { setError('Choose a valid date, or leave it empty'); return }
    onSave({ amount: value, date: day })
  }

  return (
    <form className="start-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="start-amount">Starting amount</label>
        <div className="input-suffix">
          <input id="start-amount" inputMode="decimal" autoComplete="off" placeholder="150 000"
            value={amount} onChange={(e) => { setAmount(e.target.value); setError('') }} />
          <span>Kč</span>
        </div>
      </div>
      <div className="field">
        <label htmlFor="start-date">Saved as of <span className="optional">(optional)</span></label>
        <div className="date-row">
          <input id="start-date" type="date" value={day} max={todayIso()}
            onChange={(e) => { setDay(e.target.value); setError('') }} />
          {day && <button type="button" className="ghost-button" onClick={() => setDay('')}>Clear</button>}
        </div>
      </div>
      <p className="field-hint">
        {day
          ? 'Savings payments after this date are added to your starting amount.'
          : 'Empty: your starting amount is what you had before your first statement, and savings from all uploaded statements are added.'}
      </p>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="form-actions">
        {onCancel && <button type="button" className="ghost-button" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="upload-button">Save</button>
      </div>
    </form>
  )
}

export default function SavingsPage({ statements, assignments, start, onSaveStart, onGoBudgeting }: {
  statements: ParsedStatement[]
  assignments: Assignments
  start: SavingsStart | null
  onSaveStart: (v: SavingsStart | null) => void
  onGoBudgeting: () => void
}) {
  const [editing, setEditing] = useState(false)

  const header = (
    <header className="page-header">
      <h1>Savings</h1>
      <p className="subtitle">Your starting amount plus what you put into savings each month.</p>
    </header>
  )

  if (!start) {
    return (
      <>
        {header}
        <section className="panel">
          <h2>Set your starting amount</h2>
          <StartForm initial={null} onSave={onSaveStart} />
        </section>
      </>
    )
  }

  const s = savingsSummary(statements, assignments, start)
  const noneMarked = s.months.every((m) => m.count === 0 && m.skipped === 0)
  const skipped = s.months.reduce((n, m) => n + m.skipped, 0)

  return (
    <>
      {header}

      <section className="savings-total">
        <span className="savings-label">Total savings</span>
        <span className="savings-value">{money(s.total)}</span>
        <span className="savings-sub">
          {money(start.amount)} {start.date ? `on ${date(start.date)}` : 'to start with'}
          {s.added !== 0 && ` ${s.added > 0 ? '+' : '−'} ${money(Math.abs(s.added))} from statements`}
        </span>
        {!editing && (
          <button className="savings-edit" onClick={() => setEditing(true)}>Edit starting amount</button>
        )}
      </section>

      {editing && (
        <section className="panel">
          <h2>Edit starting amount</h2>
          <StartForm initial={start}
            onSave={(v) => { onSaveStart(v); setEditing(false) }}
            onCancel={() => setEditing(false)} />
        </section>
      )}

      {statements.length === 0 ? (
        <div className="notice">
          Upload a bank statement and mark the transfers to your savings account as <strong>Savings</strong>.
          They will be added here month by month.
        </div>
      ) : skipped > 0 ? (
        <div className="notice">
          {skipped} savings {skipped === 1 ? 'payment is' : 'payments are'} not added because {skipped === 1 ? 'it is' : 'they are'} on
          or before your start date ({date(start.date)}).
          <button className="text-button" onClick={() => onSaveStart({ ...start, date: '' })}>
            Add all uploaded statements instead
          </button>
        </div>
      ) : noneMarked ? (
        <div className="notice">
          No savings payments found yet. In Budgeting, set the transfers to your savings account to
          the <strong>Savings</strong> category.
          <button className="text-button" onClick={onGoBudgeting}>Go to Budgeting</button>
        </div>
      ) : null}

      {s.months.length > 0 && (
        <section className="months">
          <h2>Month by month</h2>
          <ul className="month-list">
            {s.months.map((m) => (
              <li key={m.month}>
                <span className="month-name">{m.month ? monthName(m.month) : 'Statement'}</span>
                <span className={`month-added ${m.added > 0 ? 'pos' : m.added < 0 ? 'neg' : ''}`}>
                  {m.added === 0 ? 'nothing added' : money(m.added, 'CZK', true)}
                </span>
                <span className="month-total">{money(m.total)}</span>
              </li>
            ))}
            <li className="month-start">
              <span className="month-name">Starting amount{start.date ? ` · ${date(start.date)}` : ''}</span>
              <span className="month-added" />
              <span className="month-total">{money(start.amount)}</span>
            </li>
          </ul>
          <p className="months-hint">
            Only payments in the Savings category count. Money taken back out of savings is subtracted.
            {start.date && ` Payments on or before ${date(start.date)} are not added, because your starting amount already includes them.`}
          </p>
        </section>
      )}
    </>
  )
}

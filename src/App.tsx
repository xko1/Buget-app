import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import './App.css'
import { parseStatementFile, UnsupportedStatementError } from './parsers'
import type { ParsedStatement } from './parsers'
import { money, monthName } from './format'
import BudgetingPage from './BudgetingPage'
import { categoryById, loadAssignments, ruleKey, saveAssignments, summarize } from './categories'
import type { Assignments, CategoryId } from './categories'
import type { Transaction } from './parsers'
import type { AssignMode } from './CategoryDialog'
import SavingsPage from './SavingsPage'
import { loadSavingsStart, saveSavingsStart, savingsSummary } from './savings'
import type { SavingsStart } from './savings'

type PageId = 'home' | 'investments' | 'budgeting' | 'networth' | 'goals' | 'savings'

const icons: Record<PageId, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  investments: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  budgeting: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M16 15h2" />
    </>
  ),
  networth: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  goals: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  savings: (
    <>
      <path d="M19 10c0-3.3-3.1-6-7-6S5 6.7 5 10c0 1.9 1 3.6 2.5 4.7V18a1 1 0 0 0 1 1h1.5a1 1 0 0 0 1-1v-1h2v1a1 1 0 0 0 1 1h1.5a1 1 0 0 0 1-1v-3.3c.8-.6 1.4-1.3 1.8-2.2H20a1 1 0 0 0 1-1v-1.5a1 1 0 0 0-1-1z" />
      <path d="M10 4.3V3M15.5 10h.01" />
    </>
  ),
}

const menu: { id: PageId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'investments', label: 'Investments' },
  { id: 'budgeting', label: 'Budgeting' },
  { id: 'networth', label: 'Net worth' },
  { id: 'goals', label: 'Goals' },
  { id: 'savings', label: 'Savings' },
]

const themes = [
  { name: 'Green', accent: '#10b981', light: '#34d399', soft: '#e7f8f1' },
  { name: 'Blue', accent: '#3b82f6', light: '#60a5fa', soft: '#e8f0fe' },
  { name: 'Purple', accent: '#8b5cf6', light: '#a78bfa', soft: '#f1ebfe' },
  { name: 'Pink', accent: '#ec4899', light: '#f472b6', soft: '#fdeaf4' },
  { name: 'Red', accent: '#ef4444', light: '#f87171', soft: '#fdecec' },
  { name: 'Orange', accent: '#f97316', light: '#fb923c', soft: '#feefe5' },
  { name: 'Yellow', accent: '#eab308', light: '#facc15', soft: '#fdf7dc' },
  { name: 'Teal', accent: '#14b8a6', light: '#2dd4bf', soft: '#e3f7f5' },
]

function loadTheme() {
  try {
    const saved = localStorage.getItem('theme')
    if (saved && themes.some((t) => t.name === saved)) return saved
  } catch { /* storage not available */ }
  return 'Green'
}

export type Statement = {
  id: number
  file: File
  addedAt: Date
  status: 'reading' | 'done' | 'error'
  result?: ParsedStatement
  error?: string
}

/** Statements whose totals matched, so their transactions can be trusted. */
export function verifiedStatements(statements: Statement[]) {
  return statements
    .filter((s) => s.status === 'done' && s.result?.verified)
    .map((s) => s.result!)
    .sort((a, b) => (b.periodFrom ?? '').localeCompare(a.periodFrom ?? ''))
}

function StatementStatus({ st }: { st: Statement }) {
  if (st.status === 'reading') return <span className="status reading">Reading…</span>
  if (st.status === 'error') return <span className="status bad">{st.error}</span>
  const r = st.result!
  if (!r.verified) {
    return <span className="status bad">Totals don’t match the statement – not imported. Please let me know.</span>
  }
  return (
    <span className="status good">
      ✓ {r.transactions.length} transactions · {r.periodFrom ? monthName(r.periodFrom) : r.bank} · totals match
    </span>
  )
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function UploadIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />
    </svg>
  )
}

function Icon({ id }: { id: PageId }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[id]}
    </svg>
  )
}

function HomePage({ onOpen, statements, onUpload, onRemove, assignments, savingsStart }: {
  assignments: Assignments
  savingsStart: SavingsStart | null
  onOpen: (id: PageId) => void
  statements: Statement[]
  onUpload: () => void
  onRemove: (id: number) => void
}) {
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long',
  })
  const latest = verifiedStatements(statements)[0]
  const latestSum = latest ? summarize(latest.transactions, assignments) : null
  const cards: { id: PageId; title: string; hint: string; value?: string }[] = [
    { id: 'networth', title: 'Net worth', hint: 'Add your accounts and assets to see your net worth.' },
    latest
      ? {
          id: 'budgeting', title: 'Monthly budget',
          value: money(latestSum!.spending, latest.currency),
          hint: `Spent in ${latest.periodFrom ? monthName(latest.periodFrom) : 'the last statement'} · ${
            latestSum!.result >= 0 ? 'saved' : 'lost'} ${money(Math.abs(latestSum!.result), latest.currency)}.`,
        }
      : { id: 'budgeting', title: 'Monthly budget', hint: 'Upload a bank statement to see your spending.' },
    savingsStart
      ? {
          id: 'savings', title: 'Savings',
          value: money(savingsSummary(verifiedStatements(statements), assignments, savingsStart).total),
          hint: 'Starting amount plus what you saved each month.',
        }
      : { id: 'savings', title: 'Savings', hint: 'Enter your starting amount to track your savings.' },
    { id: 'investments', title: 'Investments', hint: 'Add investments to follow their value.' },
    { id: 'goals', title: 'Goals', hint: 'Create a savings goal to track your progress.' },
  ]
  return (
    <>
      <header className="page-header">
        <p className="eyebrow">{today}</p>
        <h1>Welcome back</h1>
        <p className="subtitle">Here’s an overview of your finances.</p>
      </header>
      <section className="cards">
        {cards.map((c) => (
          <button key={c.id} className="card" onClick={() => onOpen(c.id)}>
            <div className="card-top">
              <span className="card-icon"><Icon id={c.id} /></span>
              <span className="card-title">{c.title}</span>
            </div>
            <div className={`card-value ${c.value ? 'has-value' : ''}`}>{c.value ?? '—'}</div>
            <p className="card-hint">{c.hint}</p>
          </button>
        ))}
      </section>

      <section className="statements">
        <div className="section-head">
          <h2>Bank statements</h2>
          {statements.length > 0 && (
            <button className="text-button" onClick={onUpload}>Upload more</button>
          )}
        </div>
        {statements.length === 0 ? (
          <button className="drop-hint" onClick={onUpload}>
            <UploadIcon />
            <span>No statements yet. Tap here or use the upload button at the top to add your monthly bank statements. They are read on this device and never sent anywhere.</span>
          </button>
        ) : (
          <ul className="file-list">
            {statements.map((st) => (
              <li key={st.id}>
                <span className="file-ext">{st.file.name.split('.').pop()?.toUpperCase().slice(0, 4)}</span>
                <span className="file-info">
                  <span className="file-name" title={st.file.name}>{st.file.name}</span>
                  <span className="file-meta">
                    {formatSize(st.file.size)} · added {st.addedAt.toLocaleDateString()}
                  </span>
                  <StatementStatus st={st} />
                </span>
                <button className="remove" aria-label={`Remove ${st.file.name}`}
                  onClick={() => onRemove(st.id)}>×</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function PlaceholderPage({ id }: { id: PageId }) {
  const label = menu.find((m) => m.id === id)!.label
  return (
    <>
      <header className="page-header">
        <h1>{label}</h1>
      </header>
      <div className="empty">
        <span className="empty-icon"><Icon id={id} /></span>
        <p>This page is coming soon.</p>
      </div>
    </>
  )
}

export default function App() {
  const [page, setPage] = useState<PageId>('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const [theme, setTheme] = useState(loadTheme)
  const [themeOpen, setThemeOpen] = useState(false)
  const [statements, setStatements] = useState<Statement[]>([])
  const [assignments, setAssignments] = useState<Assignments>(loadAssignments)
  const [savingsStart, setSavingsStart] = useState<SavingsStart | null>(loadSavingsStart)

  const updateSavingsStart = (v: SavingsStart | null) => {
    setSavingsStart(v)
    saveSavingsStart(v)
    setToast('Starting amount saved')
  }

  const updateAssignments = (fn: (a: Assignments) => Assignments) =>
    setAssignments((prev) => {
      const next = fn(prev)
      saveAssignments(next)
      return next
    })

  const assign = (t: Transaction, category: CategoryId, mode: AssignMode) => {
    const name = categoryById(category).name
    if (mode === 'single') {
      updateAssignments((a) => ({ ...a, single: { ...a.single, [t.id!]: category } }))
      setToast(`${t.label} → ${name} (this transaction only)`)
      return
    }
    const key = ruleKey(t)
    updateAssignments((a) => {
      const single = { ...a.single }
      delete single[t.id!]
      return { rules: { ...a.rules, [key]: { category, label: t.label } }, single }
    })
    const count = statements.flatMap((s) => s.result?.transactions ?? []).filter((x) => ruleKey(x) === key).length
    setToast(`${t.label} → ${name}, remembered${count > 1 ? ` (${count} transactions)` : ''}`)
  }

  const resetTx = (t: Transaction) => {
    updateAssignments((a) => {
      const single = { ...a.single }
      delete single[t.id!]
      return { ...a, single }
    })
    setToast(`${t.label}: manual choice removed`)
  }

  const removeRule = (key: string) => {
    const label = assignments.rules[key]?.label ?? 'Rule'
    updateAssignments((a) => {
      const rules = { ...a.rules }
      delete rules[key]
      return { ...a, rules }
    })
    setToast(`${label} is no longer remembered`)
  }
  const [toast, setToast] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)

  const pickFiles = () => fileInput.current?.click()

  const onFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return
    const added: Statement[] = Array.from(list).map((file) => ({
      id: nextId.current++, file, addedAt: new Date(), status: 'reading',
    }))
    setStatements((prev) => [...added, ...prev])
    setToast(added.length === 1 ? `Reading ${added[0].file.name}…` : `Reading ${added.length} statements…`)
    setPage('home')
    if (fileInput.current) fileInput.current.value = ''

    for (const st of added) {
      const update = (patch: Partial<Statement>) =>
        setStatements((prev) => prev.map((x) => (x.id === st.id ? { ...x, ...patch } : x)))
      parseStatementFile(st.file)
        .then((result) => {
          setStatements((prev) => {
            const dup = prev.some((x) => x.id !== st.id && x.status === 'done' && x.result
              && x.result.bank === result.bank && x.result.periodFrom === result.periodFrom
              && x.result.statementNumber === result.statementNumber)
            return prev.map((x) => x.id !== st.id ? x
              : dup ? { ...x, status: 'error', error: 'This statement is already imported.' }
              : { ...x, status: 'done', result })
          })
          setToast(result.verified
            ? `✓ Imported ${result.transactions.length} transactions`
            : 'Totals don’t match – statement not imported')
        })
        .catch((e: unknown) => {
          console.warn('Could not read statement', e)
          setToast('Could not read the statement')
          update({
            status: 'error',
            error: e instanceof UnsupportedStatementError ? e.message : 'Could not read this file.',
          })
        })
    }
  }

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const t = themes.find((x) => x.name === theme)!
    const root = document.documentElement.style
    root.setProperty('--accent', t.accent)
    root.setProperty('--accent-light', t.light)
    root.setProperty('--accent-soft', t.soft)
    try { localStorage.setItem('theme', theme) } catch { /* ignore */ }
  }, [theme])

  const open = (id: PageId) => {
    setPage(id)
    setMenuOpen(false)
  }

  return (
    <div className="layout">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <button className="brand" onClick={() => open('home')} aria-label="Go to Home">
          <span className="brand-mark">B</span>
          <span>Budget</span>
        </button>
        <nav>
          {menu.map((m) => (
            <button key={m.id}
              className={`nav-item ${page === m.id ? 'active' : ''}`}
              aria-current={page === m.id ? 'page' : undefined}
              onClick={() => open(m.id)}>
              <Icon id={m.id} />
              <span>{m.label}</span>
            </button>
          ))}
        </nav>

        <div className="theme-picker">
          <button className="theme-toggle" aria-expanded={themeOpen} aria-controls="theme-swatches"
            onClick={() => setThemeOpen((o) => !o)}>
            <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.9 1.4-1.9-.3-.9.3-1.8 1.3-1.8H17a4 4 0 0 0 4-4c0-5-4-9.3-9-9.3z" />
              <circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7.5" r="1" /><circle cx="15" cy="7.5" r="1" />
            </svg>
            <span>Theme</span>
            <span className="theme-current" style={{ background: themes.find((t) => t.name === theme)!.accent }} />
            <svg className={`chevron ${themeOpen ? 'open' : ''}`} viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
          {themeOpen && (
            <div className="swatches" id="theme-swatches">
              {themes.map((t) => (
                <button key={t.name}
                  className={`swatch ${theme === t.name ? 'selected' : ''}`}
                  style={{ background: t.accent }}
                  title={t.name}
                  aria-label={`${t.name} colour`}
                  aria-pressed={theme === t.name}
                  onClick={() => setTheme(t.name)} />
              ))}
            </div>
          )}
        </div>
      </aside>

      {menuOpen && <div className="backdrop" onClick={() => setMenuOpen(false)} />}

      <div className="main">
        <div className="topbar">
          <button className="menu-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <span className="topbar-title">{menu.find((m) => m.id === page)!.label}</span>
          <button className="upload-button" onClick={pickFiles} aria-label="Upload bank statements">
            <UploadIcon />
            <span className="upload-text">Upload</span>
          </button>
          <button className={`home-button ${page === 'home' ? 'current' : ''}`}
            aria-label="Go to Home" onClick={() => open('home')}>
            <Icon id="home" />
          </button>
        </div>
        <main className="content">
          {page === 'home'
            ? <HomePage onOpen={open} statements={statements} onUpload={pickFiles} assignments={assignments} savingsStart={savingsStart}
                onRemove={(id) => setStatements((prev) => prev.filter((x) => x.id !== id))} />
            : page === 'budgeting'
              ? <BudgetingPage statements={verifiedStatements(statements)} onUpload={pickFiles}
                  assignments={assignments} onAssign={assign} onResetTx={resetTx} onRemoveRule={removeRule} />
              : page === 'savings'
                ? <SavingsPage statements={verifiedStatements(statements)} assignments={assignments}
                    start={savingsStart} onSaveStart={updateSavingsStart} onGoBudgeting={() => open('budgeting')} />
                : <PlaceholderPage id={page} />}
        </main>
        <input ref={fileInput} type="file" multiple hidden
          accept=".pdf,application/pdf"
          onChange={(e) => onFiles(e.target.files)} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </div>
  )
}

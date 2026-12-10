import { useState } from 'react'
import type { ReactNode } from 'react'
import './App.css'

type PageId = 'home' | 'investments' | 'budgeting' | 'networth' | 'goals'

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
}

const menu: { id: PageId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'investments', label: 'Investments' },
  { id: 'budgeting', label: 'Budgeting' },
  { id: 'networth', label: 'Net worth' },
  { id: 'goals', label: 'Goals' },
]

function Icon({ id }: { id: PageId }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[id]}
    </svg>
  )
}

function HomePage({ onOpen }: { onOpen: (id: PageId) => void }) {
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long',
  })
  const cards: { id: PageId; title: string; hint: string }[] = [
    { id: 'networth', title: 'Net worth', hint: 'Add your accounts and assets to see your net worth.' },
    { id: 'budgeting', title: 'This month’s budget', hint: 'Set up a budget to track your spending.' },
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
            <div className="card-value">—</div>
            <p className="card-hint">{c.hint}</p>
          </button>
        ))}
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

  const open = (id: PageId) => {
    setPage(id)
    setMenuOpen(false)
  }

  return (
    <div className="layout">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-mark">B</span>
          <span>Budget</span>
        </div>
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
        </div>
        <main className="content">
          {page === 'home' ? <HomePage onOpen={open} /> : <PlaceholderPage id={page} />}
        </main>
      </div>
    </div>
  )
}

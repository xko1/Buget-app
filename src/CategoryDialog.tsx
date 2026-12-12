import { useEffect, useRef, useState } from 'react'
import type { Transaction } from './parsers'
import { CATEGORIES } from './categories'
import type { CategoryId, Source } from './categories'
import { date, money } from './format'

export type AssignMode = 'single' | 'rule'

export default function CategoryDialog({ t, current, source, sameCount, onSave, onReset, onClose }: {
  t: Transaction
  current: CategoryId
  source: Source
  /** How many transactions in this statement share the shop / account */
  sameCount: number
  onSave: (category: CategoryId, mode: AssignMode) => void
  onReset: () => void
  onClose: () => void
}) {
  const [category, setCategory] = useState<CategoryId>(current)
  const [mode, setMode] = useState<AssignMode>(source === 'rule' ? 'rule' : 'single')
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const what = t.counterAccount ? 'this account' : 'this shop'

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="cat-dialog-title"
        ref={panel} onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <h2 id="cat-dialog-title">Choose a category</h2>
            <p className="dialog-tx">
              {t.label} · {date(t.transactionDate ?? t.date)} · {money(t.amount, 'CZK', true)}
            </p>
          </div>
          <button className="dialog-close" aria-label="Close" onClick={onClose}>×</button>
        </div>

        <div className="cat-options" role="radiogroup" aria-label="Category">
          {CATEGORIES.map((c) => (
            <button key={c.id} role="radio" aria-checked={category === c.id}
              className={`cat-option ${category === c.id ? 'selected' : ''}`}
              style={category === c.id ? { borderColor: c.color, background: `${c.color}14` } : undefined}
              onClick={() => setCategory(c.id)}>
              <span className="cat-dot" style={{ background: c.color }} />
              {c.name}
            </button>
          ))}
        </div>

        <fieldset className="mode">
          <legend>Apply to</legend>
          <label className={mode === 'single' ? 'selected' : ''}>
            <input type="radio" name="mode" checked={mode === 'single'} onChange={() => setMode('single')} />
            <span>
              <strong>Only this transaction</strong>
              <small>Other payments to {what} keep their category.</small>
            </span>
          </label>
          <label className={mode === 'rule' ? 'selected' : ''}>
            <input type="radio" name="mode" checked={mode === 'rule'} onChange={() => setMode('rule')} />
            <span>
              <strong>Always for “{t.label}”</strong>
              <small>
                Remembered for future statements too
                {sameCount > 1 ? ` · changes ${sameCount} transactions this month` : ''}.
              </small>
            </span>
          </label>
        </fieldset>

        <div className="dialog-actions">
          {source === 'single' && (
            <button className="ghost-button" onClick={onReset}>Undo manual choice</button>
          )}
          <span className="spacer" />
          <button className="ghost-button" onClick={onClose}>Cancel</button>
          <button className="upload-button" onClick={() => onSave(category, mode)}>Save</button>
        </div>
      </div>
    </div>
  )
}

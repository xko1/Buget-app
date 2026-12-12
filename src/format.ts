/** Minor units (haléře) -> "1 234,50 Kč" */
export function money(minor: number, currency = 'CZK', signed = false) {
  const text = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency }).format(minor / 100 || 0)
  return signed && minor > 0 ? `+${text}` : text
}

/** "2026-11-05" -> "5. 11. 2026" */
export function date(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('cs-CZ')
}

/** "2026-11-05" -> "November 2026" */
export function monthName(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

const TYPES: [RegExp, string][] = [
  [/^Vratka platby kartou/, 'Card refund'],
  [/^Platba kartou/, 'Card payment'],
  [/^Výběr hotovosti/, 'Cash withdrawal'],
  [/^Příchozí SEPA/, 'Incoming SEPA transfer'],
  [/^Příchozí/, 'Incoming transfer'],
  [/^Zahraniční odchozí/, 'Outgoing foreign transfer'],
  [/^Tuzemská odchozí úhrada okamžitá/, 'Instant transfer'],
  [/^Tuzemská odchozí/, 'Outgoing transfer'],
  [/^Trvalý příkaz/, 'Standing order'],
  [/^Inkaso/, 'Direct debit'],
  [/^Ceny za služby/, 'Bank fees'],
]

/** Bank's Czech transaction type -> short English label */
export function typeLabel(type: string) {
  return TYPES.find(([re]) => re.test(type))?.[1] ?? type
}

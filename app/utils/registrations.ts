// Pure helpers for registration agent attribution
// (registration-agent-attribution.md): the report's optional date range, the
// per-row agent label and the "Never" fallback for `mostRecent`.
import type { CustomerCreatedBy, RegistrationReportRow } from '~/types/customer'

/** Display text for the row where no agent is attached to the registration. */
export const SELF_REGISTERED_LABEL = 'Self-registered'

/** Row label in the report table; the null-agent row is the self sign-up bucket. */
export function reportAgentLabel(row: Pick<RegistrationReportRow, 'agentId' | 'agentName'>): string {
  if (row.agentId == null) return SELF_REGISTERED_LABEL
  return row.agentName?.trim() || 'Unknown agent'
}

/** List/detail display for a customer's `createdBy` object. */
export function createdByLabel(createdBy?: CustomerCreatedBy | null): string {
  return createdBy?.name?.trim() || SELF_REGISTERED_LABEL
}

/**
 * `yyyy-mm-dd` from a native date input, parsed as a LOCAL calendar day.
 * `new Date('2026-12-01')` would shift to UTC and move the bound across days,
 * so the components are read manually.
 */
function parseDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value?.trim() ?? '')
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  if (isNaN(date.getTime())) return null
  // Date() rolls overflow (2026-13-45) into another month instead of failing,
  // so the components must round-trip for the value to count as a real day.
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null
}

/** Inclusive lower bound for a day: local 00:00:00.000, as the API's date-time. */
export function dayStartISO(value: string): string | null {
  const date = parseDay(value)
  if (!date) return null
  date.setHours(0, 0, 0, 0)
  return date.toISOString()
}

/** Inclusive upper bound for a day: local 23:59:59.999. */
export function dayEndISO(value: string): string | null {
  const date = parseDay(value)
  if (!date) return null
  date.setHours(23, 59, 59, 999)
  return date.toISOString()
}

/** '' when the range is usable (either or both bounds blank). */
export function validateRange(from: string, to: string): string {
  const start = parseDay(from)
  const end = parseDay(to)
  if (from && !start) return 'Enter a valid start date'
  if (to && !end) return 'Enter a valid end date'
  if (start && end && start.getTime() > end.getTime()) return 'The start date must be on or before the end date'
  return ''
}

/**
 * Query string for GET /customer/admin/registration-report. Both bounds are
 * optional — omitting them entirely returns all-time data (doc §3).
 */
export function reportQuery(from: string, to: string): string {
  const params = new URLSearchParams()
  if (!validateRange(from, to)) {
    const start = dayStartISO(from)
    const end = dayEndISO(to)
    if (start) params.set('from', start)
    if (end) params.set('to', end)
  }
  return params.toString()
}

/** `mostRecent` column: formatted date, or "Never" for the null row. */
export function formatMostRecent(value?: string | null): string {
  if (!value) return 'Never'
  const date = new Date(value)
  if (isNaN(date.getTime())) return 'Never'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Echoes the applied range back to the header ("All time" when unbounded). */
export function formatRange(from?: string | null, to?: string | null): string {
  const fmt = (value?: string | null) => {
    if (!value) return ''
    const date = new Date(value)
    if (isNaN(date.getTime())) return ''
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }
  const start = fmt(from)
  const end = fmt(to)
  if (!start && !end) return 'All time'
  if (start && !end) return `From ${start}`
  if (!start && end) return `Up to ${end}`
  return `${start} – ${end}`
}

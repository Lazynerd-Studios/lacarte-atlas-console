import { describe, expect, it } from 'vitest'
import {
  createdByLabel,
  dayEndISO,
  dayStartISO,
  formatMostRecent,
  formatRange,
  reportAgentLabel,
  reportQuery,
  SELF_REGISTERED_LABEL,
  validateRange,
} from '../registrations'

const AGENT_ID = '0f9d5a2e-4a6f-4c1b-9b6a-2f3c1d5e7a90'

describe('agent labels', () => {
  it('reads the null-agent row as the self sign-up bucket', () => {
    expect(reportAgentLabel({ agentId: null, agentName: 'Self-registered' })).toBe(SELF_REGISTERED_LABEL)
    expect(reportAgentLabel({ agentId: null, agentName: '' })).toBe(SELF_REGISTERED_LABEL)
  })

  it('keeps a named agent and falls back when the name is blank', () => {
    expect(reportAgentLabel({ agentId: AGENT_ID, agentName: ' John Doe ' })).toBe('John Doe')
    expect(reportAgentLabel({ agentId: AGENT_ID, agentName: '' })).toBe('Unknown agent')
  })

  it('labels a missing createdBy on a customer row as self-registered', () => {
    expect(createdByLabel(null)).toBe(SELF_REGISTERED_LABEL)
    expect(createdByLabel(undefined)).toBe(SELF_REGISTERED_LABEL)
    expect(createdByLabel({ id: AGENT_ID, name: 'Ama', email: 'ama@lacarte.com' })).toBe('Ama')
  })
})

describe('report date bounds', () => {
  it('reads the date-input value as a local calendar day, not UTC', () => {
    const start = dayStartISO('2026-12-01')
    const end = dayEndISO('2026-12-01')
    expect(start).not.toBeNull()
    expect(end).not.toBeNull()
    const s = new Date(start!)
    const e = new Date(end!)
    expect([s.getFullYear(), s.getMonth(), s.getDate()]).toEqual([2026, 11, 1])
    expect(s.getHours()).toBe(0)
    expect([e.getFullYear(), e.getMonth(), e.getDate()]).toEqual([2026, 11, 1])
    expect(e.getHours()).toBe(23)
    expect(e.getMinutes()).toBe(59)
    expect(end! > start!).toBe(true)
  })

  it('rejects malformed values instead of guessing a day', () => {
    expect(dayStartISO('2026-13-45')).toBeNull()
    expect(dayStartISO('01-12-2026')).toBeNull()
    expect(dayStartISO('')).toBeNull()
  })
})

describe('range validation', () => {
  it('accepts an open or empty range', () => {
    expect(validateRange('', '')).toBe('')
    expect(validateRange('2026-12-01', '')).toBe('')
    expect(validateRange('', '2026-12-31')).toBe('')
    expect(validateRange('2026-12-01', '2026-12-01')).toBe('')
  })

  it('flags a reversed range and malformed dates', () => {
    expect(validateRange('2026-12-31', '2026-12-01')).toContain('on or before')
    expect(validateRange('nope', '')).toContain('start date')
    expect(validateRange('', 'nope')).toContain('end date')
  })
})

describe('reportQuery', () => {
  it('omits both bounds for all-time data', () => {
    expect(reportQuery('', '')).toBe('')
  })

  it('sends only the bound that was picked', () => {
    expect(new URLSearchParams(reportQuery('2026-12-01', '')).get('to')).toBeNull()
    const params = new URLSearchParams(reportQuery('2026-12-01', '2026-12-15'))
    expect(params.get('from')).toBe(dayStartISO('2026-12-01'))
    expect(params.get('to')).toBe(dayEndISO('2026-12-15'))
  })

  it('sends nothing while the range is invalid', () => {
    expect(reportQuery('2026-12-31', '2026-12-01')).toBe('')
  })
})

describe('report formatting', () => {
  it('renders the most-recent column as a date or "Never"', () => {
    expect(formatMostRecent(null)).toBe('Never')
    expect(formatMostRecent(undefined)).toBe('Never')
    expect(formatMostRecent('not-a-date')).toBe('Never')
    expect(formatMostRecent('2026-12-16T10:00:00.000Z')).toMatch(/2026/)
  })

  it.each([
    [null, null, 'All time'],
    ['2026-12-01T00:00:00.000Z', null, 'From Dec 1, 2026'],
    [null, '2026-12-31T23:59:59.999Z', 'Up to Dec 31, 2026'],
    ['2026-12-01T00:00:00.000Z', '2026-12-31T23:59:59.999Z', 'Dec 1, 2026 – Dec 31, 2026'],
  ] as const)('describes %o → %o as "%s"', (from, to, label) => {
    expect(formatRange(from, to)).toBe(label)
  })
})

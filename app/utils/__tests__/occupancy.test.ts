import { describe, expect, it } from 'vitest'
import {
  OCCUPANCY_FILTER_OPTIONS,
  OCCUPANCY_ROLES,
  isOccupancyFilter,
  isOccupancyRole,
  occupancyLabel,
  occupancyQuery,
  occupancyTone,
} from '../occupancy'

describe('occupancy role labels', () => {
  it('exposes the four backend enum values in form order', () => {
    expect(OCCUPANCY_ROLES).toEqual(['homeowner', 'estate_manager', 'tenant', 'other'])
  })

  it.each([
    ['homeowner', 'Homeowner'],
    ['estate_manager', 'Estate Manager'],
    ['tenant', 'Tenant'],
    ['other', 'Other'],
  ])('labels %s as %s', (value, label) => {
    expect(occupancyLabel(value as (typeof OCCUPANCY_ROLES)[number])).toBe(label)
  })

  it('renders unset and unknown values as "Not set"', () => {
    expect(occupancyLabel(null)).toBe('Not set')
    expect(occupancyLabel(undefined)).toBe('Not set')
    expect(occupancyLabel('landlord')).toBe('Not set')
  })

  it('keeps unset rows muted instead of flagging them as an error', () => {
    expect(occupancyTone(null)).toEqual({ bg: 'transparent', fg: '#9ca3af' })
    expect(occupancyTone('homeowner').bg).not.toBe('transparent')
  })
})

describe('occupancy role guards', () => {
  it.each([['homeowner', true], ['estate_manager', true], ['owner', false], [null, false], [42, false]])(
    'isOccupancyRole(%o) === %s',
    (value, expected) => expect(isOccupancyRole(value)).toBe(expected),
  )

  it('accepts the toolbar options including the two synthetic ones', () => {
    expect(isOccupancyFilter('all')).toBe(true)
    expect(isOccupancyFilter('not_set')).toBe(true)
    expect(isOccupancyFilter('tenant')).toBe(true)
    expect(isOccupancyFilter('unknown')).toBe(false)
    expect(isOccupancyFilter('')).toBe(false)
  })
})

describe('occupancy filter → query parameters', () => {
  it('sends neither parameter for "All"', () => {
    expect(occupancyQuery('all')).toEqual({})
  })

  it('maps "Not set" to missingOccupancyRole rather than an empty occupancyRole', () => {
    expect(occupancyQuery('not_set')).toEqual({ missingOccupancyRole: 'true' })
  })

  it.each(OCCUPANCY_ROLES)('sends occupancyRole=%s for that selection', (role) => {
    expect(occupancyQuery(role)).toEqual({ occupancyRole: role })
  })

  it('orders the dropdown All → roles → Not set', () => {
    expect(OCCUPANCY_FILTER_OPTIONS.map(o => o.value)).toEqual([
      'all', 'homeowner', 'estate_manager', 'tenant', 'other', 'not_set',
    ])
  })
})

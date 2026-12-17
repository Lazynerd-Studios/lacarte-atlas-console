// Pure presentation helpers for the occupancy/ownership field
// (occupancy-ownership-details.md). The value is a plain nullable enum on the
// customer record — nothing here infers it; these functions only map values to
// labels/tones and translate the toolbar selection into list query params.
import type { OccupancyRole } from '~/types/customer'

/** Stored enum values, in form/display order. */
export const OCCUPANCY_ROLES: OccupancyRole[] = [
  'homeowner',
  'estate_manager',
  'tenant',
  'other',
]

const OCCUPANCY_ROLE_LABELS: Record<OccupancyRole, string> = {
  homeowner: 'Homeowner',
  estate_manager: 'Estate Manager',
  tenant: 'Tenant',
  other: 'Other',
}

/** Label for a stored value. null/undefined/unknown all render as "Not set". */
export function occupancyLabel(role?: OccupancyRole | string | null): string {
  if (!role) return 'Not set'
  return OCCUPANCY_ROLE_LABELS[role as OccupancyRole] ?? 'Not set'
}

export function isOccupancyRole(value: unknown): value is OccupancyRole {
  return typeof value === 'string' && (OCCUPANCY_ROLES as string[]).includes(value)
}

/** Chip colours for a stored value; unset rows stay muted rather than red. */
export function occupancyTone(role?: OccupancyRole | null): { bg: string; fg: string } {
  switch (role) {
    case 'homeowner':
      return { bg: '#dcfce7', fg: '#16a34a' }
    case 'estate_manager':
      return { bg: '#eff6ff', fg: '#3b82f6' }
    case 'tenant':
      return { bg: '#fff7ed', fg: '#c2410c' }
    case 'other':
      return { bg: '#f3f4f6', fg: '#6b7280' }
    default:
      return { bg: 'transparent', fg: '#9ca3af' }
  }
}

/**
 * Toolbar selection. `all` sends neither parameter, `not_set` sends
 * `missingOccupancyRole=true`, a role sends `occupancyRole=<value>` (doc §1).
 */
export type OccupancyFilter = 'all' | 'not_set' | OccupancyRole

export const OCCUPANCY_FILTER_OPTIONS: { value: OccupancyFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...OCCUPANCY_ROLES.map(role => ({ value: role, label: OCCUPANCY_ROLE_LABELS[role] })),
  { value: 'not_set', label: 'Not set' },
]

export function isOccupancyFilter(value: unknown): value is OccupancyFilter {
  return typeof value === 'string' && OCCUPANCY_FILTER_OPTIONS.some(o => o.value === value)
}

/** Query parameters the selection contributes to GET /customer/admin/list. */
export function occupancyQuery(filter: OccupancyFilter): Record<string, string> {
  if (filter === 'all') return {}
  if (filter === 'not_set') return { missingOccupancyRole: 'true' }
  return { occupancyRole: filter }
}

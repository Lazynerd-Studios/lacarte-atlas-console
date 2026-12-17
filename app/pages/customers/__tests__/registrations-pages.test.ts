import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { computed, onMounted, ref, watch } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import MyRegistrationsPage from '../my-registrations.vue'
import RegistrationReportPage from '../registration-report.vue'
import { dayEndISO, dayStartISO } from '~/utils/registrations'

enableAutoUnmount(afterEach)

const AGENT_ID = '0f9d5a2e-4a6f-4c1b-9b6a-2f3c1d5e7a90'

const api = {
  authFetch: vi.fn(),
}

function response(status: number, body: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body }
}

function customerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    userId: 'u1',
    phoneNumber: '0541234567',
    status: 'active',
    createdVia: 'admin',
    createdById: AGENT_ID,
    occupancyRole: 'estate_manager',
    user: { id: 'u1', name: 'Ama Mensah', email: 'ama@lacarte.com' },
    customerType: { id: 'ct1', name: 'Subscription' },
    zone: { id: 'z1', name: 'Haatso' },
    createdAt: '2026-12-16T10:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  api.authFetch.mockReset().mockResolvedValue(
    response(200, { data: [], pagination: { total: 0 }, from: null, to: null }),
  )
  for (const [name, implementation] of Object.entries({
    ref, computed, watch, onMounted,
    useRoute: () => ({ query: {}, hash: '' }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    definePageMeta: () => {},
    useApi: () => api,
    useAppToast: () => ({ error: vi.fn(), success: vi.fn() }),
  })) vi.stubGlobal(name, implementation)
})

afterEach(() => vi.unstubAllGlobals())

async function open(component: any) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)', component: { template: '<div />' } }],
  })
  await router.push('/customers')
  await router.isReady()
  const wrapper = mount(component, {
    global: {
      plugins: [router],
      stubs: { UIcon: true, NuxtLink: true, PageSkeleton: true, AppPagination: true },
    },
  })
  await flushPromises()
  return wrapper
}

function requests() {
  return api.authFetch.mock.calls.map(([url]) => new URL(url as string, 'https://example.test'))
}

function firstRequest() {
  const [url] = requests()
  expect(url).toBeDefined()
  return url!
}

function lastRequest() {
  const url = requests().at(-1)
  expect(url).toBeDefined()
  return url!
}

/** The report's From/To pickers, in document order. */
function rangeInputs(wrapper: VueWrapper) {
  const [from, to] = wrapper.findAll('input[type="date"]')
  expect(from, 'date inputs').toBeTruthy()
  expect(to, 'date inputs').toBeTruthy()
  return [from!, to!] as const
}

describe('my registrations page', () => {
  it('asks the token-scoped endpoint for the page rather than passing an agent id', async () => {
    api.authFetch.mockResolvedValue(response(200, { data: [customerRow()], pagination: { total: 1 } }))
    const wrapper = await open(MyRegistrationsPage)

    expect(requests()).toHaveLength(1)
    const query = firstRequest().searchParams
    expect(firstRequest().pathname).toBe('/customer/admin/my-registrations')
    expect(query.get('page')).toBe('1')
    expect(query.get('limit')).toBe('20')
    // The backend derives the agent from the bearer token; a client-supplied id
    // would let any admin read another agent's book.
    expect(query.has('createdById')).toBe(false)
    expect(wrapper.text()).toContain('Ama Mensah')
  })

  it('explains a 403 instead of rendering an empty table', async () => {
    api.authFetch.mockResolvedValue(response(403, { message: 'No team member linked to this account' }))
    const wrapper = await open(MyRegistrationsPage)

    expect(wrapper.text()).toContain("isn't linked to a team member")
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('surfaces the backend message on a hard failure and retries on demand', async () => {
    api.authFetch
      .mockResolvedValueOnce(response(500, { message: 'Registrations are unavailable right now' }))
      .mockResolvedValueOnce(response(200, { data: [], pagination: { total: 0 } }))
    const wrapper = await open(MyRegistrationsPage)

    expect(wrapper.text()).toContain('Could not load your registrations')
    expect(wrapper.text()).toContain('Registrations are unavailable right now')

    await wrapper.findAll('button').find(b => b.text() === 'Try again')!.trigger('click')
    await flushPromises()
    expect(requests()).toHaveLength(2)
  })

  it('sends the search text and status filter, and shows unset occupancy', async () => {
    api.authFetch.mockResolvedValue(response(200, {
      data: [customerRow(), customerRow({ id: 'c2', occupancyRole: null })],
      pagination: { total: 2 },
    }))
    const wrapper = await open(MyRegistrationsPage)

    await wrapper.get('input[type="text"]').setValue('ama')
    await wrapper.get('select').setValue('suspended')
    await flushPromises()

    const query = requests().at(-1)!.searchParams
    expect(query.get('search')).toBe('ama')
    expect(query.get('status')).toBe('suspended')
    expect(query.get('page')).toBe('1')

    const body = wrapper.get('tbody').text()
    expect(body).toContain('Estate Manager')
    expect(body).toContain('Not set')
  })
})

describe('registration report page', () => {
  const REPORT = {
    data: [
      { agentId: AGENT_ID, agentName: 'John Doe', total: 150, thisMonth: 12, last30Days: 45, mostRecent: '2026-12-16T10:00:00.000Z' },
      { agentId: null, agentName: 'Self-registered', total: 320, thisMonth: 28, last30Days: 89, mostRecent: null },
    ],
    from: null,
    to: null,
  }

  it('loads all-time data when no range is picked', async () => {
    api.authFetch.mockResolvedValue(response(200, REPORT))
    const wrapper = await open(RegistrationReportPage)

    expect(requests()).toHaveLength(1)
    expect(firstRequest().pathname).toBe('/customer/admin/registration-report')
    expect(firstRequest().search).toBe('')
    expect(wrapper.text()).toContain('All time')
  })

  it('labels the null-agent row as Self-registered and a missing date as Never', async () => {
    api.authFetch.mockResolvedValue(response(200, REPORT))
    const wrapper = await open(RegistrationReportPage)

    const rows = wrapper.findAll('tbody tr')
    expect(rows[1]!.text()).toContain('Self-registered')
    expect(rows[1]!.text()).toContain('Never')
    // Rows partition every registration, so the footer sums the range
    expect(rows.at(-1)!.text()).toContain('470')
    expect(rows.at(-1)!.text()).toContain('134')
  })

  it('sends the picked day as local midnight-to-end-of-day bounds', async () => {
    api.authFetch.mockResolvedValue(response(200, REPORT))
    const wrapper = await open(RegistrationReportPage)
    const [from, to] = rangeInputs(wrapper)

    await from.setValue('2026-12-01')
    await to.setValue('2026-12-15')
    await flushPromises()

    const query = lastRequest().searchParams
    expect(query.get('from')).toBe(dayStartISO('2026-12-01'))
    expect(query.get('to')).toBe(dayEndISO('2026-12-15'))
  })

  it('keeps a one-sided range one-sided', async () => {
    api.authFetch.mockResolvedValue(response(200, REPORT))
    const wrapper = await open(RegistrationReportPage)
    const [from] = rangeInputs(wrapper)

    await from.setValue('2026-12-01')
    await flushPromises()

    const query = lastRequest().searchParams
    expect(query.get('from')).toBe(dayStartISO('2026-12-01'))
    expect(query.has('to')).toBe(false)
  })

  it('refuses to request a reversed range and says why', async () => {
    api.authFetch.mockResolvedValue(response(200, REPORT))
    const wrapper = await open(RegistrationReportPage)
    const [from, to] = rangeInputs(wrapper)

    await from.setValue('2026-12-31')
    await to.setValue('2026-12-01')
    await flushPromises()

    expect(wrapper.text()).toContain('on or before')
    // One mount fetch, one fetch from the valid "from" change — the invalid
    // combination must not reach the backend.
    expect(requests()).toHaveLength(2)
  })

  it('clears both bounds through the All time preset', async () => {
    api.authFetch.mockResolvedValue(response(200, REPORT))
    const wrapper = await open(RegistrationReportPage)
    const [from, to] = rangeInputs(wrapper)

    await from.setValue('2026-12-01')
    await to.setValue('2026-12-15')
    await flushPromises()

    await wrapper.findAll('button').find(b => b.text() === 'All time')!.trigger('click')
    await flushPromises()

    expect(lastRequest().search).toBe('')
    expect((from.element as HTMLInputElement).value).toBe('')
    expect((to.element as HTMLInputElement).value).toBe('')
  })

  it('explains a 403 as a missing customers.view permission', async () => {
    api.authFetch.mockResolvedValue(response(403, { message: 'Forbidden' }))
    const wrapper = await open(RegistrationReportPage)

    expect(wrapper.text()).toContain("You don't have access to this report")
    expect(wrapper.text()).toContain('customers.view')
    expect(wrapper.find('table').exists()).toBe(false)
  })
})

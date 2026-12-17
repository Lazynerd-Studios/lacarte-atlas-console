import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, onMounted, ref, watch } from 'vue'
import { createMemoryHistory, createRouter, useRoute, useRouter } from 'vue-router'
import CustomersPage from '../index.vue'

enableAutoUnmount(afterEach)

const AGENT_ID = '0f9d5a2e-4a6f-4c1b-9b6a-2f3c1d5e7a90'
const OTHER_AGENT_ID = '7a3c1d5e-9b6a-4c1b-8d2f-0f9d5a2e4a6f'
const MY_AGENT_ID = 'b2f3c1d5-7a90-4e6a-9b6a-0f9d5a2e4a6f'

const api = {
  get: vi.fn(),
  request: vi.fn(),
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'c1',
    userId: 'u1',
    customerTypeId: 'ct1',
    zoneId: 'z1',
    phoneNumber: '0541234567',
    bins: [],
    status: 'active',
    createdVia: 'admin',
    createdById: AGENT_ID,
    createdBy: { id: AGENT_ID, name: 'Ama Mensah', email: 'ama@lacarte.com' },
    occupancyRole: 'tenant',
    address: 'Haatso',
    city: 'Accra',
    user: { id: 'u1', name: 'Ama Mensah', email: 'ama@lacarte.com' },
    customerType: { id: 'ct1', name: 'Subscription' },
    zone: { id: 'z1', name: 'Haatso' },
    createdAt: '2026-12-16T10:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  api.get.mockReset().mockResolvedValue({ data: [row()], pagination: { total: 1 } })
  api.request.mockReset().mockImplementation((path: string) => {
    if (path.startsWith('/team/')) {
      return Promise.resolve({
        data: [
          { id: AGENT_ID, user: { name: 'Ama Mensah' } },
          { id: OTHER_AGENT_ID, user: { name: 'Kofi Boateng' } },
        ],
      })
    }
    return Promise.resolve({
      registered: 1, profile_incomplete: 1, not_priced: 1,
      ready_to_order: 1, active: 1, onboarded: 1, total: 6,
    })
  })
  for (const [name, implementation] of Object.entries({
    ref, computed, watch, onMounted, useRoute, useRouter,
    definePageMeta: () => {},
    useApi: () => api,
    useAppToast: () => ({ error: vi.fn(), success: vi.fn() }),
    usePermissions: () => ({ hasPermission: () => true }),
    useAuthStore: () => ({
      teamMember: { id: MY_AGENT_ID, firstName: 'Selorm', lastName: 'Attah' },
      user: { name: 'Selorm Attah' },
    }),
  })) vi.stubGlobal(name, implementation)
})

afterEach(() => vi.unstubAllGlobals())

async function openPage(url: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/customers', component: CustomersPage }],
  })
  await router.push(url)
  await router.isReady()
  const wrapper = mount(CustomersPage, {
    global: {
      plugins: [router],
      stubs: {
        UIcon: true, NuxtLink: true, PageSkeleton: true, AppPagination: true,
        LazyCustomerModal: true, LazyBulkImportCustomersModal: true,
        LazySuspendModal: true, LazyConfirmDialog: true,
      },
    },
  })
  await flushPromises()
  return { wrapper, router }
}

/** The paged list request, as opposed to the count/agents side-loads. */
function lastListQuery() {
  const requests = api.get.mock.calls
    .map(([path]) => new URL(path, 'https://example.test'))
    .filter(url => url.searchParams.get('limit') === '20')
  expect(requests.length).toBeGreaterThan(0)
  return requests.at(-1)!.searchParams
}

function selectByTitle(wrapper: ReturnType<typeof mount>, title: string) {
  const select = wrapper.findAll('select').find(s => s.attributes('title') === title)
  expect(select, `select[title="${title}"]`).toBeTruthy()
  return select!
}

describe('registration agent filter (createdById)', () => {
  it('lists team members by name and sends their id', async () => {
    const { wrapper } = await openPage('/customers')
    const agent = selectByTitle(wrapper, 'Filter by registration agent')

    // The signed-in admin isn't in the /team/ payload, so they're offered first
    expect(agent.findAll('option').map(o => o.text())).toEqual([
      'All Agents', 'Selorm Attah', 'Ama Mensah', 'Kofi Boateng',
    ])

    await agent.setValue(OTHER_AGENT_ID)
    await flushPromises()

    expect(lastListQuery().get('createdById')).toBe(OTHER_AGENT_ID)
  })

  it('does not duplicate the signed-in admin when /team/ already returns them', async () => {
    api.request.mockImplementation((path: string) => {
      if (path.startsWith('/team/')) {
        return Promise.resolve({
          data: [
            { id: MY_AGENT_ID, user: { name: 'Selorm Attah' } },
            { id: AGENT_ID, user: { name: 'Ama Mensah' } },
          ],
        })
      }
      return Promise.resolve({ total: 0 })
    })
    const { wrapper } = await openPage('/customers')

    expect(selectByTitle(wrapper, 'Filter by registration agent')
      .findAll('option').map(o => o.text()))
      .toEqual(['All Agents', 'Selorm Attah', 'Ama Mensah'])
  })

  it('pages through /team/ so agents beyond the first page are selectable', async () => {
    api.request.mockImplementation((path: string) => {
      if (path.startsWith('/team/')) {
        const page = new URL(path, 'https://example.test').searchParams.get('page')
        return Promise.resolve(page === '1'
          ? { data: [{ id: AGENT_ID, user: { name: 'Ama Mensah' } }], pagination: { hasNextPage: true } }
          : { data: [{ id: OTHER_AGENT_ID, user: { name: 'Kofi Boateng' } }], pagination: { hasNextPage: false } })
      }
      return Promise.resolve({ total: 0 })
    })
    const { wrapper } = await openPage('/customers')

    const teamCalls = api.request.mock.calls.map(([p]) => p).filter(p => p.startsWith('/team/'))
    expect(teamCalls).toEqual(['/team/?page=1&limit=100', '/team/?page=2&limit=100'])
    expect(selectByTitle(wrapper, 'Filter by registration agent')
      .findAll('option').map(o => o.text()))
      .toEqual(['All Agents', 'Selorm Attah', 'Ama Mensah', 'Kofi Boateng'])
  })

  it('reads a deep-linked agent filter from the URL on mount', async () => {
    const { wrapper } = await openPage(`/customers?createdById=${AGENT_ID}&subscribed=false`)

    expect(lastListQuery().get('createdById')).toBe(AGENT_ID)
    // The other filters must survive the deep link
    expect(lastListQuery().get('subscribed')).toBe('false')
    expect(selectByTitle(wrapper, 'Filter by registration agent').element.value).toBe(AGENT_ID)
  })

  it('labels the filter "My registrations" when it points at the signed-in admin', async () => {
    const { wrapper } = await openPage(`/customers?createdById=${MY_AGENT_ID}`)

    const chip = wrapper.get('[title="Clear agent filter"]')
    expect(chip.text()).toContain('My registrations')

    await chip.trigger('click')
    await flushPromises()

    expect(lastListQuery().has('createdById')).toBe(false)
  })

  it('renders the agent name per row and falls back to Self-registered', async () => {
    api.get.mockResolvedValue({
      data: [
        row(),
        row({ id: 'c2', createdById: null, createdBy: null }),
      ],
      pagination: { total: 2 },
    })
    const { wrapper } = await openPage('/customers')

    const body = wrapper.get('tbody').text()
    expect(body).toContain('Ama Mensah')
    expect(body).toContain('Self-registered')
  })
})

describe('occupancy role filter', () => {
  it('offers All → the four roles → Not set', async () => {
    const { wrapper } = await openPage('/customers')

    expect(selectByTitle(wrapper, 'Filter by occupancy role')
      .findAll('option').map(o => o.text()))
      .toEqual(['All Occupancy', 'Homeowner', 'Estate Manager', 'Tenant', 'Other', 'Not set'])
  })

  it('sends occupancyRole for a specific value and no missing flag', async () => {
    const { wrapper } = await openPage('/customers?occupancy=estate_manager')
    const query = lastListQuery()

    expect(query.get('occupancyRole')).toBe('estate_manager')
    expect(query.has('missingOccupancyRole')).toBe(false)
  })

  it('sends missingOccupancyRole=true for "Not set" instead of an invalid enum value', async () => {
    const { wrapper } = await openPage('/customers?occupancy=not_set')
    const query = lastListQuery()

    expect(query.get('missingOccupancyRole')).toBe('true')
    expect(query.has('occupancyRole')).toBe(false)

    await selectByTitle(wrapper, 'Filter by occupancy role').setValue('all')
    await flushPromises()
    expect(lastListQuery().has('missingOccupancyRole')).toBe(false)
  })

  it('ignores an occupancy value the backend would reject with 400', async () => {
    await openPage('/customers?occupancy=landlord')
    const query = lastListQuery()

    expect(query.has('occupancyRole')).toBe(false)
    expect(query.has('missingOccupancyRole')).toBe(false)
  })

  it('shows the column value and renders unset as "Not set"', async () => {
    api.get.mockResolvedValue({
      data: [row(), row({ id: 'c2', occupancyRole: null })],
      pagination: { total: 2 },
    })
    const { wrapper } = await openPage('/customers')

    const body = wrapper.get('tbody').text()
    expect(body).toContain('Tenant')
    expect(body).toContain('Not set')
  })

  it('composes with the agent and onboarding filters in one request', async () => {
    await openPage(`/customers?createdById=${AGENT_ID}&occupancy=homeowner&onboardingStage=not_priced`)
    const query = lastListQuery()

    expect(query.get('createdById')).toBe(AGENT_ID)
    expect(query.get('occupancyRole')).toBe('homeowner')
    expect(query.get('onboardingStage')).toBe('not_priced')
  })
})

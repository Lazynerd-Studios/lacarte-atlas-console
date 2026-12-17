import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import CustomerModal from '../CustomerModal.vue'
import EditCustomerModal from '../EditCustomerModal.vue'
import type { Customer } from '~/types/customer'

// The create modal pulls TomTom geocoding into module scope; the occupancy
// payload has nothing to do with it, so keep the SDK out of the test graph.
vi.mock('@tomtom-org/maps-sdk/services', () => ({
  geocode: vi.fn(),
  reverseGeocode: vi.fn(),
}))

enableAutoUnmount(afterEach)

const api = {
  get: vi.fn(),
  request: vi.fn(),
}
const toast = { error: vi.fn(), success: vi.fn(), warning: vi.fn() }
const renderError = vi.fn()

const CUSTOMER: Customer = {
  id: 'c1',
  userId: 'u1',
  customerTypeId: 'ct1',
  zoneId: 'z1',
  phoneNumber: '0541234567',
  address: 'Haatso',
  city: 'Accra',
  region: 'Greater Accra',
  postalCode: '',
  country: 'Ghana',
  placeName: 'Haatso',
  status: 'active',
  createdVia: 'admin',
  createdById: '0f9d5a2e-4a6f-4c1b-9b6a-2f3c1d5e7a90',
  createdBy: { id: '0f9d5a2e-4a6f-4c1b-9b6a-2f3c1d5e7a90', name: 'Ama Mensah', email: 'ama@lacarte.com' },
  occupancyRole: 'estate_manager',
  user: {
    id: 'u1', name: 'Kofi Owusu', email: 'kofi@lacarte.com', emailVerified: true,
    role: 'customer', banned: false, createdAt: '2026-12-16T10:00:00.000Z', updatedAt: '2026-12-16T10:00:00.000Z',
  },
  customerType: { id: 'ct1', name: 'Residential', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' },
  zone: { id: 'z1', name: 'Haatso', color: '#ffb400', isActive: true },
  defaultItemTypeId: null,
  defaultEstimatedQuantityId: null,
  bins: [],
  createdAt: '2026-12-16T10:00:00.000Z',
  updatedAt: '2026-12-16T10:00:00.000Z',
  locationUpdatedAt: null,
  location: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockReset().mockImplementation((path: string) => {
    if (path.includes('types')) return Promise.resolve([{ id: 'ct1', name: 'Residential' }])
    if (path.includes('zone')) return Promise.resolve([{ id: 'z1', name: 'Haatso', color: '#ffb400' }])
    return Promise.resolve([])
  })
  api.request.mockReset().mockResolvedValue({ id: 'created-1' })
  for (const [name, implementation] of Object.entries({
    ref, reactive, computed, watch, onMounted, nextTick,
    useApi: () => api,
    useAppToast: () => toast,
    useRuntimeConfig: () => ({ public: { tomtomApiKey: 'test-key' } }),
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  })) vi.stubGlobal(name, implementation)
})

afterEach(() => vi.unstubAllGlobals())

const global = { stubs: { UIcon: true, NuxtLink: true }, config: { errorHandler: renderError } }

function openCreate() {
  const wrapper = mount(CustomerModal, { global })
  return wrapper
}

function openEdit(overrides: Partial<Customer> = {}) {
  return mount(EditCustomerModal, {
    global,
    props: { customer: { ...CUSTOMER, ...overrides } },
  })
}

/** The occupancy dropdown, identified by the enum values only it offers. */
function occupancySelect(wrapper: ReturnType<typeof mount>) {
  const select = wrapper.findAll('select')
    .find(s => s.findAll('option').some(o => o.element.value === 'estate_manager'))
  expect(select, 'occupancy role select').toBeTruthy()
  return select!
}

function zoneSelect(wrapper: ReturnType<typeof mount>) {
  const select = wrapper.findAll('select')
    .find(s => s.findAll('option').some(o => o.element.value === 'z1'))
  expect(select, 'zone select').toBeTruthy()
  return select!
}

function button(wrapper: ReturnType<typeof mount>, label: string) {
  const found = wrapper.findAll('button').find(b => b.text() === label)
  expect(found, `button "${label}"`).toBeTruthy()
  return found!
}

async function submitCreate(occupancy?: string) {
  const wrapper = openCreate()
  await flushPromises()
  await wrapper.get('input[placeholder="John"]').setValue('Ama')
  await wrapper.get('input[placeholder="Doe"]').setValue('Mensah')
  await wrapper.get('input[type="email"]').setValue('ama@example.com')
  await wrapper.get('input[type="tel"]').setValue('0541234567')
  await zoneSelect(wrapper).setValue('z1')
  if (occupancy !== undefined) await occupancySelect(wrapper).setValue(occupancy)
  await button(wrapper, 'Add Customer').trigger('click')
  await flushPromises()
  return wrapper
}

function createdPayload(wrapper: ReturnType<typeof mount>) {
  const call = api.request.mock.calls.find(([path, init]) =>
    path === '/customer/admin/' && (init as RequestInit | undefined)?.method === 'POST')
  expect(call, 'POST /customer/admin/').toBeTruthy()
  return JSON.parse((call![1] as RequestInit).body as string) as Record<string, unknown>
}

describe('create customer — occupancyRole (doc §4)', () => {
  it('offers the four roles plus an explicit "Not set"', async () => {
    const wrapper = await submitCreate()

    expect(occupancySelect(wrapper).findAll('option').map(o => o.text())).toEqual([
      'Not set', 'Homeowner', 'Estate Manager', 'Tenant', 'Other',
    ])
  })

  it('omits the key entirely when the field is left blank', async () => {
    const wrapper = await submitCreate()

    expect(createdPayload(wrapper)).not.toHaveProperty('occupancyRole')
  })

  it('sends the selected enum value', async () => {
    const wrapper = await submitCreate('tenant')

    expect(createdPayload(wrapper).occupancyRole).toBe('tenant')
  })

  it('maps an unrecognised-role 400 to an inline error and resets the field', async () => {
    api.request.mockRejectedValue(new Error('Please select a valid occupancy role'))
    const wrapper = await submitCreate('tenant')

    expect(wrapper.text()).toContain('Please select a valid occupancy role')
    expect(occupancySelect(wrapper).element.value).toBe('')
    expect(renderError).not.toHaveBeenCalled()
  })
})

describe('edit customer — occupancyRole (doc §5)', () => {
  it('pre-fills the stored role', async () => {
    const wrapper = openEdit()
    await flushPromises()

    expect(occupancySelect(wrapper).element.value).toBe('estate_manager')
  })

  it('keeps sending the unchanged role so an edit never silently clears it', async () => {
    const wrapper = openEdit()
    await flushPromises()
    await button(wrapper, 'Save Changes').trigger('click')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toHaveProperty('occupancyRole', 'estate_manager')
  })

  it('sends null to clear a role back to "Not set"', async () => {
    const wrapper = openEdit()
    await flushPromises()
    await occupancySelect(wrapper).setValue('')
    await button(wrapper, 'Save Changes').trigger('click')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toHaveProperty('occupancyRole', null)
  })

  it('sends a newly chosen role', async () => {
    const wrapper = openEdit({ occupancyRole: null })
    await flushPromises()
    await occupancySelect(wrapper).setValue('homeowner')
    await button(wrapper, 'Save Changes').trigger('click')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toHaveProperty('occupancyRole', 'homeowner')
  })
})

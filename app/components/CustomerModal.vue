<script setup lang="ts">
import { geocode, reverseGeocode } from '@tomtom-org/maps-sdk/services'
import type { Feature, Point } from 'geojson'
import type { OccupancyRole } from '~/types/customer'
import { OCCUPANCY_ROLES, occupancyLabel } from '~/utils/occupancy'

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'success', customerId: string): void
}>()

const api = useApi()
const toast = useAppToast()
const config = useRuntimeConfig()

interface CustomerType { id: string; name: string; pricingMode?: 'per_bin' | 'full_truck'; requiresEntityName?: boolean; entityNameLabel?: string | null }
interface Zone { id: string; name: string }

type TomTomPlace = Feature<Point, {
  address?: {
    freeformAddress?: string
    streetNameAndNumber?: string
    municipality?: string
    countrySubdivision?: string
    postalCode?: string
    country?: string
    countryCode?: string
    countryCodeISO3?: string
    localName?: string
  }
}>

const form = reactive({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  customerTypeId: '',
  zoneId: '',
  entityName: '',
  // Occupancy ownership (occupancy-ownership-details.md): optional on create —
  // the key is omitted entirely when left blank so the record stays "Not set".
  occupancyRole: '' as OccupancyRole | '',
  address: '',
  city: '',
  region: '',
  postalCode: '',
  country: '',
  placeName: '',
  latitude: '',
  longitude: '',
})

// Center of Ghana (approx) for biasing geocode results
const GHANA_CENTER: [number, number] = [-1.0232, 7.9465]
const GHANA_RADIUS_METERS = 300000

const customerTypes = ref<CustomerType[]>([])
const zones = ref<Zone[]>([])
const loading = ref(false)

// Entity names (§3): the business-name field is driven entirely by the selected
// category and re-evaluates live when the selector changes.
const selectedType = computed(() => customerTypes.value.find(t => t.id === form.customerTypeId))
const needsEntityName = computed(() => selectedType.value?.requiresEntityName ?? false)
const entityFieldLabel = computed(() => selectedType.value?.entityNameLabel?.trim() || 'Business name')
const entityNameInput = ref<HTMLInputElement | null>(null)

const addressSuggestions = ref<TomTomPlace[]>([])
const showSuggestions = ref(false)
const geocoding = ref(false)
let geocodeTimeout: ReturnType<typeof setTimeout> | null = null
let suppressAddressWatch = false

function debouncedGeocode(query: string) {
  if (geocodeTimeout) clearTimeout(geocodeTimeout)
  if (!query.trim()) {
    addressSuggestions.value = []
    showSuggestions.value = false
    return
  }
  geocodeTimeout = setTimeout(() => fetchAddressSuggestions(query), 500)
}

async function fetchAddressSuggestions(query: string) {
  geocoding.value = true
  try {
    const results = await geocode({
      query,
      limit: 10,
      position: GHANA_CENTER,
      apiKey: config.public.tomtomApiKey as string,
    }) as { features: TomTomPlace[] }
    const features = (results.features || []).filter((place) => {
      const cc = place.properties.address?.countryCode
      return !cc || cc.toUpperCase() === 'GH'
    })
    addressSuggestions.value = features.slice(0, 5)
    showSuggestions.value = features.length > 0
  } catch (err) {
    console.error('TomTom geocode error:', err)
    addressSuggestions.value = []
    showSuggestions.value = false
  } finally {
    geocoding.value = false
  }
}

function selectAddressSuggestion(place: TomTomPlace) {
  const addr = place.properties.address || {}
  suppressAddressWatch = true
  form.address = addr.streetNameAndNumber || addr.freeformAddress || form.address
  form.city = addr.municipality || addr.localName || ''
  form.region = addr.countrySubdivision || ''
  form.postalCode = addr.postalCode || ''
  form.country = addr.country || ''
  form.placeName = addr.municipality || addr.localName || ''
  const [lng, lat] = place.geometry.coordinates
  form.longitude = String(lng)
  form.latitude = String(lat)
  showSuggestions.value = false
  addressSuggestions.value = []
  nextTick(() => { suppressAddressWatch = false })
}

watch(() => form.address, (query) => {
  if (suppressAddressWatch) return
  debouncedGeocode(query)
})

// --- Device location (field sign-ups) -------------------------------------
// Staff sign customers up on-site, so one tap grabs the device GPS position
// and reverse-geocodes it to fill the address fields automatically.
const locating = ref(false)
const geoError = ref('')

function fillFormFromPlace(place: TomTomPlace) {
  const addr = place.properties.address || {}
  suppressAddressWatch = true
  form.address = addr.streetNameAndNumber || addr.freeformAddress || form.address
  form.city = addr.municipality || addr.localName || form.city
  form.region = addr.countrySubdivision || form.region
  form.postalCode = addr.postalCode || form.postalCode
  form.country = addr.country || form.country
  form.placeName = addr.municipality || addr.localName || form.placeName
  const [lng, lat] = place.geometry.coordinates
  form.longitude = String(lng)
  form.latitude = String(lat)
  nextTick(() => { suppressAddressWatch = false })
}

async function fetchCurrentLocation() {
  if (locating.value) return
  geoError.value = ''

  if (!('geolocation' in navigator)) {
    geoError.value = 'Location is not supported on this device.'
    return
  }

  locating.value = true
  try {
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      })
    })
    const { latitude, longitude } = position.coords
    form.latitude = String(latitude)
    form.longitude = String(longitude)

    // Resolve the coordinates into address fields; the pickup still works with
    // just coordinates if the lookup fails
    try {
      const place = await reverseGeocode({
        position: [longitude, latitude],
        apiKey: config.public.tomtomApiKey as string,
      }) as TomTomPlace
      if (place) fillFormFromPlace(place)
      toast.success('Location captured')
    } catch (err) {
      console.error('Reverse geocode error:', err)
      toast.success('Coordinates captured — fill the address details manually')
    }
  } catch (err) {
    const e = err as GeolocationPositionError
    if (e?.code === e.PERMISSION_DENIED) {
      geoError.value = 'Location permission denied. Allow location access for this site and try again.'
    } else if (e?.code === e.TIMEOUT) {
      geoError.value = 'Getting your location timed out. Try again in an open area.'
    } else {
      geoError.value = 'Could not determine your location. Check GPS/network and try again.'
    }
  } finally {
    locating.value = false
  }
}

async function fetchCustomerTypes() {
  const data = await api.get<CustomerType[]>('/customer/admin/types/', 'Failed to load customer types')
  if (data) {
    customerTypes.value = data
    const first = data[0]
    if (first && !form.customerTypeId) {
      form.customerTypeId = first.id
    }
  }
}

async function fetchZones() {
  const data = await api.get<Zone[]>('/zone/public/list', 'Failed to load zones')
  if (data) {
    zones.value = data
  }
}

onMounted(() => {
  fetchCustomerTypes()
  fetchZones()
})

const errors = reactive<Record<string, string>>({})

function validate() {
  Object.keys(errors).forEach(k => delete errors[k])
  if (!form.firstName.trim())  errors.firstName = 'Required'
  if (!form.lastName.trim())   errors.lastName = 'Required'
  if (!form.email.trim())      errors.email = 'Required'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'Invalid email'
  if (!form.phone.trim())      errors.phone = 'Required'
  if (!form.customerTypeId)    errors.customerTypeId = 'Required'
  if (!form.zoneId)            errors.zoneId = 'Required'
  // Required only for categories with the business-name flag on (§3)
  if (needsEntityName.value && !form.entityName.trim()) errors.entityName = `${entityFieldLabel.value} is required`
  return Object.keys(errors).length === 0
}

async function submit() {
  if (!validate()) return
  loading.value = true
  const payload: Record<string, unknown> = {
    email: form.email.trim(),
    name: `${form.firstName.trim()} ${form.lastName.trim()}`.trim(),
    phoneNumber: form.phone.trim(),
    customerTypeId: form.customerTypeId,
    zoneId: form.zoneId,
    address: form.address.trim(),
    city: form.city.trim(),
    region: form.region.trim(),
    postalCode: form.postalCode.trim(),
    country: form.country.trim(),
    placeName: form.placeName.trim(),
    location: {
      latitude: Number(form.latitude) || 0,
      longitude: Number(form.longitude) || 0,
    },
  }
  // Bin sizes are no longer part of the create request (multi-bin-sizes): a
  // per_bin customer's bin inventory is set afterwards via
  // PUT /customer/admin/:id/bins, so we route the admin to the Bin Mix tab.
  // Entity name: send ONLY for entity categories — the key must be omitted for
  // non-entity types (sending "" is rejected with 400).
  if (needsEntityName.value) {
    payload.entityName = form.entityName.trim()
  }
  // Occupancy role is optional; blank omits the key so the record stays "Not set" (doc §4)
  if (form.occupancyRole) {
    payload.occupancyRole = form.occupancyRole
  }
  // Raw request (not api.post) so entity-name 400s can be mapped to inline
  // field errors per §7 instead of a generic toast.
  try {
    const result = await api.request<{ id: string }>('/customer/admin/', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    toast.success('Customer created successfully')
    emit('success', result?.id ?? '')
  } catch (err: unknown) {
    handleCreateError(err)
  } finally {
    loading.value = false
  }
}

// §7: entity-name failures are 400 { message } — map to the right UI treatment
function handleCreateError(err: unknown) {
  const m = err instanceof Error ? err.message : String(err ?? '')
  const lower = m.toLowerCase()
  if (lower.includes('business name is required')) {
    errors.entityName = m
    nextTick(() => entityNameInput.value?.focus())
  } else if (lower.includes('business name is not allowed')) {
    // Unreachable when the field is hidden for non-entity types; clear and inform
    form.entityName = ''
    toast.error('Business name not allowed for this category', m)
  } else if (lower.includes('150 characters')) {
    errors.entityName = m
  } else if (lower.includes('occupancy role')) {
    // Doc §1: an unrecognised value is a 400 with a fixed message — the dropdown
    // should make this unreachable, but surface it inline if the API still says so.
    errors.occupancyRole = m
    form.occupancyRole = ''
  } else if (lower.includes('customer type not found')) {
    fetchCustomerTypes()
    toast.error('Category unavailable', 'The selected category no longer exists — the list has been refreshed.')
  } else {
    toast.error('Failed to create customer', m)
  }
}

const chevronBg = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`

function inputStyle(field: string) {
  return `width:100%;height:39px;padding:0 12px;background:white;border:1px solid ${errors[field] ? '#ef4444' : '#e5e7eb'};border-radius:16px;font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif;outline:none;box-sizing:border-box`
}

function onFocus(e: Event, field: string) {
  if (!errors[field]) (e.target as HTMLElement).style.borderColor = '#ffb400'
}
function onBlur(e: Event, field: string) {
  if (!errors[field]) (e.target as HTMLElement).style.borderColor = '#e5e7eb'
}
</script>

<template>
  <div
    style="position:fixed;inset:0;background:rgba(0,0,0,0.5);z-index:50;display:flex;align-items:center;justify-content:center;padding:24px"
    @click.self="emit('close')"
  >
    <div style="background:white;border:1px solid #e5e7eb;border-radius:16px;width:510px;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 10px 15px rgba(0,0,0,0.1),0 4px 6px rgba(0,0,0,0.1);position:relative">

      <!-- Header -->
      <div style="padding:24px 24px 16px;flex-shrink:0;border-bottom:1px solid #e5e7eb">
        <p style="font-size:20px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif">Add New Customer</p>
      </div>

      <!-- Close button -->
      <button
        style="position:absolute;top:16px;right:16px;width:28px;height:28px;border:none;background:none;cursor:pointer;display:flex;align-items:center;justify-content:center;border-radius:8px;opacity:0.7"
        @click="emit('close')"
        @mouseover="($event.currentTarget as HTMLElement).style.background='#f3f4f6'"
        @mouseleave="($event.currentTarget as HTMLElement).style.background='transparent'"
      >
        <UIcon name="i-lucide-x" style="width:16px;height:16px;color:#111" />
      </button>

      <!-- Scrollable body -->
      <div style="flex:1;overflow-y:auto;padding:24px;display:flex;flex-direction:column;gap:16px">

        <!-- First / Last name -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">First Name</label>
            <input v-model="form.firstName" type="text" placeholder="John" :style="inputStyle('firstName')"
              @focus="onFocus($event, 'firstName')" @blur="onBlur($event, 'firstName')" />
            <span v-if="errors.firstName" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.firstName }}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Last Name</label>
            <input v-model="form.lastName" type="text" placeholder="Doe" :style="inputStyle('lastName')"
              @focus="onFocus($event, 'lastName')" @blur="onBlur($event, 'lastName')" />
            <span v-if="errors.lastName" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.lastName }}</span>
          </div>
        </div>

        <!-- Email -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Email</label>
          <input v-model="form.email" type="email" placeholder="john.doe@email.com" :style="inputStyle('email')"
            @focus="onFocus($event, 'email')" @blur="onBlur($event, 'email')" />
          <span v-if="errors.email" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.email }}</span>
        </div>

        <!-- Phone -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Phone</label>
          <input v-model="form.phone" type="tel" placeholder="0541234567" :style="inputStyle('phone')"
            @focus="onFocus($event, 'phone')" @blur="onBlur($event, 'phone')" />
          <span v-if="errors.phone" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.phone }}</span>
        </div>

        <!-- Customer Type -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Customer Type</label>
          <select
            v-model="form.customerTypeId"
            :style="`width:100%;height:42px;padding:0 16px;background:white;border:1px solid ${errors.customerTypeId ? '#ef4444' : '#e5e7eb'};border-radius:16px;font-size:14px;color:${form.customerTypeId ? '#1a1a1a' : '#9ca3af'};font-family:'Manrope',sans-serif;outline:none;cursor:pointer;appearance:none;background-image:${chevronBg};background-repeat:no-repeat;background-position:right 12px center;box-sizing:border-box`"
            @focus="($event.target as HTMLElement).style.borderColor='#ffb400'"
            @blur="($event.target as HTMLElement).style.borderColor=errors.customerTypeId ? '#ef4444' : '#e5e7eb'"
          >
            <option value="" disabled>Select a customer type</option>
            <option v-for="t in customerTypes" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
          <span v-if="errors.customerTypeId" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.customerTypeId }}</span>
        </div>

        <!-- Occupancy ownership — optional, applies to every customer type (doc §4) -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Occupancy Role</label>
          <select
            v-model="form.occupancyRole"
            :style="`width:100%;height:42px;padding:0 16px;background:white;border:1px solid ${errors.occupancyRole ? '#ef4444' : '#e5e7eb'};border-radius:16px;font-size:14px;color:${form.occupancyRole ? '#1a1a1a' : '#9ca3af'};font-family:'Manrope',sans-serif;outline:none;cursor:pointer;appearance:none;background-image:${chevronBg};background-repeat:no-repeat;background-position:right 12px center;box-sizing:border-box`"
            @focus="($event.target as HTMLElement).style.borderColor='#ffb400'"
            @blur="($event.target as HTMLElement).style.borderColor=errors.occupancyRole ? '#ef4444' : '#e5e7eb'"
          >
            <option value="">Not set</option>
            <option v-for="role in OCCUPANCY_ROLES" :key="role" :value="role">{{ occupancyLabel(role) }}</option>
          </select>
          <span v-if="errors.occupancyRole" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.occupancyRole }}</span>
          <span v-else style="font-size:12px;color:#9ca3af;font-family:'Manrope',sans-serif">Optional — how the customer relates to the property.</span>
        </div>

        <!-- Business name (entity names) — rendered only when the selected category requires it -->
        <div v-if="needsEntityName" style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ entityFieldLabel }} <span style="color:#ef4444">*</span></label>
          <input ref="entityNameInput" v-model="form.entityName" type="text" maxlength="150" :placeholder="entityFieldLabel" :style="inputStyle('entityName')"
            @focus="onFocus($event, 'entityName')" @blur="onBlur($event, 'entityName')" />
          <span v-if="errors.entityName" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.entityName }}</span>
        </div>

        <!-- Bin sizes are set after creation on the customer's Bin Mix tab (multi-bin-sizes) -->

        <!-- Current location capture (field sign-ups) -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <button
            type="button"
            :disabled="locating"
            :style="`width:100%;height:42px;display:flex;align-items:center;justify-content:center;gap:8px;background:${locating ? '#fffbeb' : 'rgba(255,180,0,0.1)'};border:1px dashed #ffb400;border-radius:16px;font-size:14px;font-weight:600;color:#b45309;font-family:'Manrope',sans-serif;cursor:${locating ? 'wait' : 'pointer'};opacity:${locating ? 0.7 : 1}`"
            @click="fetchCurrentLocation"
          >
            <UIcon
              :name="locating ? 'i-lucide-loader-2' : 'i-lucide-locate-fixed'"
              :style="`width:16px;height:16px;${locating ? 'animation:spinPlain 1s linear infinite' : ''}`"
            />
            {{ locating ? 'Getting location...' : 'Use My Current Location' }}
          </button>
          <span v-if="geoError" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ geoError }}</span>
          <span v-else style="font-size:12px;color:#9ca3af;font-family:'Manrope',sans-serif">Standing at the customer's place? Tap to capture GPS and auto-fill the address.</span>
        </div>

        <!-- Address -->
        <div style="display:flex;flex-direction:column;gap:6px;position:relative">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Address</label>
          <div style="position:relative">
            <input
              v-model="form.address"
              type="text"
              placeholder="Start typing to search (powered by TomTom)"
              :style="inputStyle('address')"
              @focus="onFocus($event, 'address')"
              @blur="onBlur($event, 'address')"
            />
            <UIcon
              v-if="geocoding"
              name="i-lucide-loader-2"
              style="position:absolute;right:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:#6b7280;animation:spin 1s linear infinite"
            />
          </div>
          <div
            v-if="showSuggestions && addressSuggestions.length > 0"
            style="position:absolute;top:100%;left:0;right:0;z-index:10;background:white;border:1px solid #e5e7eb;border-radius:12px;box-shadow:0 4px 12px rgba(0,0,0,0.1);margin-top:4px;max-height:200px;overflow-y:auto"
          >
            <button
              v-for="(place, i) in addressSuggestions"
              :key="i"
              type="button"
              style="width:100%;text-align:left;padding:10px 12px;background:none;border:none;cursor:pointer;font-size:13px;color:#1a1a1a;font-family:'Manrope',sans-serif;border-bottom:1px solid #f3f4f6"
              @click="selectAddressSuggestion(place)"
              @mouseover="($event.currentTarget as HTMLElement).style.background='#f9fafb'"
              @mouseleave="($event.currentTarget as HTMLElement).style.background='white'"
            >
              {{ place.properties.address?.freeformAddress || place.properties.address?.streetNameAndNumber || 'Address' }}
            </button>
          </div>
        </div>

        <!-- City / Region -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">City</label>
            <input v-model="form.city" type="text" placeholder="Accra" :style="inputStyle('city')"
              @focus="onFocus($event, 'city')" @blur="onBlur($event, 'city')" />
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Region</label>
            <input v-model="form.region" type="text" placeholder="Greater Accra" :style="inputStyle('region')"
              @focus="onFocus($event, 'region')" @blur="onBlur($event, 'region')" />
          </div>
        </div>

        <!-- Postal Code / Country -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Postal Code</label>
            <input v-model="form.postalCode" type="text" placeholder="00233" :style="inputStyle('postalCode')"
              @focus="onFocus($event, 'postalCode')" @blur="onBlur($event, 'postalCode')" />
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Country</label>
            <input v-model="form.country" type="text" placeholder="Ghana" :style="inputStyle('country')"
              @focus="onFocus($event, 'country')" @blur="onBlur($event, 'country')" />
          </div>
        </div>

        <!-- Place Name -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Place Name</label>
          <input v-model="form.placeName" type="text" placeholder="Landmark / area name" :style="inputStyle('placeName')"
            @focus="onFocus($event, 'placeName')" @blur="onBlur($event, 'placeName')" />
        </div>

        <!-- Location -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Latitude</label>
            <input v-model="form.latitude" type="text" placeholder="5.6037" :style="inputStyle('latitude')"
              @focus="onFocus($event, 'latitude')" @blur="onBlur($event, 'latitude')" />
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Longitude</label>
            <input v-model="form.longitude" type="text" placeholder="-0.1870" :style="inputStyle('longitude')"
              @focus="onFocus($event, 'longitude')" @blur="onBlur($event, 'longitude')" />
          </div>
        </div>

        <!-- Zone -->
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Zone</label>
          <select
            v-model="form.zoneId"
            :style="`width:100%;height:42px;padding:0 16px;background:white;border:1px solid ${errors.zoneId ? '#ef4444' : '#e5e7eb'};border-radius:16px;font-size:14px;color:${form.zoneId ? '#1a1a1a' : '#9ca3af'};font-family:'Manrope',sans-serif;outline:none;cursor:pointer;appearance:none;background-image:${chevronBg};background-repeat:no-repeat;background-position:right 12px center;box-sizing:border-box`"
            @focus="($event.target as HTMLElement).style.borderColor='#ffb400'"
            @blur="($event.target as HTMLElement).style.borderColor=errors.zoneId ? '#ef4444' : '#e5e7eb'"
          >
            <option value="" disabled>Select a zone</option>
            <option v-for="z in zones" :key="z.id" :value="z.id">{{ z.name }}</option>
          </select>
          <span v-if="errors.zoneId" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ errors.zoneId }}</span>
        </div>

      </div>

      <!-- Footer -->
      <div style="padding:17px 24px;border-top:1px solid #e5e7eb;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0">
        <button
          style="height:40px;padding:0 16px;background:#ececec;border:none;border-radius:20px;font-size:14px;font-weight:500;color:#111;font-family:'Manrope',sans-serif;cursor:pointer"
          @click="emit('close')"
        >Cancel</button>
        <button
          :disabled="loading"
          :style="`height:40px;padding:0 20px;background:${loading ? '#f3f4f6' : '#ffb400'};border:none;border-radius:20px;font-size:14px;font-weight:500;color:${loading ? '#9ca3af' : '#0a0d12'};font-family:'Manrope',sans-serif;cursor:${loading ? 'not-allowed' : 'pointer'};box-shadow:0 1px 3px rgba(255,180,0,0.2)`"
          @click="submit"
        >{{ loading ? 'Creating...' : 'Add Customer' }}</button>
      </div>
    </div>
  </div>
</template>

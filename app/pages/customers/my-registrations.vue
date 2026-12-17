<script setup lang="ts">
import type { CustomerListItem } from '~/types/customer'
import { occupancyLabel, occupancyTone } from '~/utils/occupancy'

definePageMeta({ layout: 'dashboard' })

// GET /customer/admin/my-registrations (registration-agent-attribution.md §2).
// The endpoint derives the agent from the bearer token and 403s when the signed-in
// admin has no team member record, so the status code — not the message text —
// drives the UI. authFetch is used instead of api.get to keep that status.
const api = useApi()
const router = useRouter()

type LoadState = 'loading' | 'ready' | 'forbidden' | 'error'

const state = ref<LoadState>('loading')
const errorMessage = ref('')
const rows = ref<CustomerListItem[]>([])
const total = ref(0)
const page = ref(1)
const perPage = 20
const search = ref('')
const statusFilter = ref('all')
const refreshing = ref(false)

async function fetchRegistrations() {
  refreshing.value = true
  const params = new URLSearchParams()
  params.set('page', String(page.value))
  params.set('limit', String(perPage))
  if (search.value.trim()) params.set('search', search.value.trim())
  if (statusFilter.value !== 'all') params.set('status', statusFilter.value)

  try {
    const res = await api.authFetch(`/customer/admin/my-registrations?${params}`)

    if (res.status === 403) {
      state.value = 'forbidden'
      rows.value = []
      total.value = 0
      refreshing.value = false
      return
    }

    const body = await res.json().catch(() => null) as { message?: string } | null
    if (!res.ok) {
      state.value = 'error'
      errorMessage.value = body?.message || `Request failed (${res.status})`
      refreshing.value = false
      return
    }

    rows.value = (body as { data?: CustomerListItem[] } | null)?.data ?? []
    total.value = (body as { pagination?: { total?: number } } | null)?.pagination?.total ?? 0
    state.value = 'ready'
  } catch (err: unknown) {
    // authFetch already ended the session and redirected on a 401; anything
    // reaching here is a network/parse failure.
    state.value = 'error'
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load your registrations'
  } finally {
    refreshing.value = false
  }
}

watch([search, statusFilter], () => { page.value = 1; fetchRegistrations() })
watch(page, fetchRegistrations)

onMounted(fetchRegistrations)

function goToList() {
  void router.push('/customers')
}

function planBadge(name: string | undefined) {
  if (!name) return { bg: '#e5e7eb', border: '#e5e7eb', color: '#6b7280', label: '—' }
  const lower = name.toLowerCase()
  if (lower.includes('subscription')) return { bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.2)', color: '#3b82f6', label: name }
  return { bg: '#e5e7eb', border: '#e5e7eb', color: '#6b7280', label: name }
}

function statusBadge(status: string) {
  if (status === 'active')  return { bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.2)', color: '#22c55e' }
  if (status === 'overdue') return { bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.2)', color: '#ef4444' }
  return { bg: '#e5e7eb', border: '#e5e7eb', color: '#6b7280' }
}

function registeredOn(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
</script>

<template>
  <div style="display:flex;flex-direction:column;gap:24px">
    <PageSkeleton v-if="state === 'loading'" type="table" :rows="8" :cards="0" />

    <!-- No team member record (doc §2): 403 gets an explanation, not a blank table -->
    <template v-else-if="state === 'forbidden'">
      <div>
        <h1 style="font-size:32px;font-weight:700;color:#111;font-family:'Manrope',sans-serif;line-height:1.3;margin:0">My Registrations</h1>
      </div>
      <div style="background:white;border:1px solid #fde68a;border-radius:16px;padding:28px;display:flex;gap:14px;align-items:flex-start">
        <div style="width:40px;height:40px;border-radius:12px;background:#fffbeb;display:flex;align-items:center;justify-content:center;flex-shrink:0">
          <UIcon name="i-lucide-user-x" style="width:20px;height:20px;color:#b45309" />
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <p style="font-size:16px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;margin:0">Your account isn't linked to a team member</p>
          <p style="font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif;margin:0">
            Registrations are attributed to a team member profile, and this login has none, so there is nothing to show as "mine".
            Ask an administrator to add you under Team, then reload this page.
          </p>
          <button
            style="margin-top:10px;height:38px;padding:0 18px;background:#ffb400;border:none;border-radius:20px;font-size:14px;font-weight:500;color:#0a0d12;font-family:'Manrope',sans-serif;cursor:pointer;align-self:flex-start"
            @click="goToList"
          >Browse all customers</button>
        </div>
      </div>
    </template>

    <template v-else-if="state === 'error'">
      <div>
        <h1 style="font-size:32px;font-weight:700;color:#111;font-family:'Manrope',sans-serif;line-height:1.3;margin:0">My Registrations</h1>
      </div>
      <div style="background:white;border:1px solid #fecaca;border-radius:16px;padding:28px;display:flex;gap:14px;align-items:flex-start">
        <div style="width:40px;height:40px;border-radius:12px;background:#fef2f2;display:flex;align-items:center;justify-content:center;flex-shrink:0">
          <UIcon name="i-lucide-triangle-alert" style="width:20px;height:20px;color:#ef4444" />
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <p style="font-size:16px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;margin:0">Could not load your registrations</p>
          <p style="font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif;margin:0">{{ errorMessage }}</p>
          <button
            style="margin-top:10px;height:38px;padding:0 18px;background:#ececec;border:none;border-radius:20px;font-size:14px;font-weight:500;color:#111;font-family:'Manrope',sans-serif;cursor:pointer;align-self:flex-start"
            @click="fetchRegistrations"
          >Try again</button>
        </div>
      </div>
    </template>

    <template v-else>
      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
        <div>
          <h1 style="font-size:32px;font-weight:700;color:#111;font-family:'Manrope',sans-serif;line-height:1.3;margin:0">My Registrations</h1>
          <p style="font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif;margin-top:4px">Customers you registered — {{ total }} total</p>
        </div>
        <div style="display:flex;align-items:center;gap:10px">
          <NuxtLink to="/customers/registration-report" style="text-decoration:none">
            <button
              style="height:40px;padding:0 20px;background:white;border:1px solid #e5e7eb;border-radius:1000px;font-size:14px;font-weight:500;color:#111;font-family:'Manrope',sans-serif;cursor:pointer;display:flex;align-items:center;gap:8px"
            >
              <UIcon name="i-lucide-chart-no-axes-column" style="width:15px;height:15px;color:#6b7280" />
              Registration Report
            </button>
          </NuxtLink>
          <button
            :disabled="refreshing"
            style="height:40px;padding:0 20px;background:#ffb400;border:none;border-radius:1000px;font-size:14px;font-weight:500;color:#0a0d12;font-family:'Manrope',sans-serif;cursor:pointer"
            @click="fetchRegistrations"
          >{{ refreshing ? 'Refreshing…' : 'Refresh' }}</button>
        </div>
      </div>

      <!-- Filters -->
      <div style="background:white;border:1px solid #ececec;border-radius:16px;padding:25px;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:16px;align-items:center" class="filters-grid">
          <div style="position:relative">
            <UIcon name="i-lucide-search" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:#6b7280" />
            <input
              v-model="search"
              type="text"
              placeholder="Search your customers by name, email or phone"
              style="width:100%;height:38px;padding-left:40px;padding-right:16px;background:white;border:1px solid #e5e7eb;border-radius:16px;font-size:14px;color:#111;outline:none;font-family:'Manrope',sans-serif;box-sizing:border-box"
            />
          </div>
          <div style="position:relative">
            <select
              v-model="statusFilter"
              style="width:100%;height:40px;padding:0 36px 0 16px;background:white;border:1px solid #e5e7eb;border-radius:16px;font-size:14px;color:#0a0d12;font-family:'Manrope',sans-serif;outline:none;cursor:pointer;appearance:none"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>
            <UIcon name="i-lucide-chevron-down" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:#6b7280;pointer-events:none" />
          </div>
          <NuxtLink to="/customers" style="text-decoration:none;white-space:nowrap;font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif">
            View all customers →
          </NuxtLink>
        </div>
      </div>

      <!-- Table -->
      <div class="table-scroll" style="background:white;border:1px solid #ececec;border-radius:16px;padding:1px;box-shadow:0 1px 3px rgba(0,0,0,0.1);transition:opacity 0.15s" :style="refreshing ? 'opacity:0.6' : 'opacity:1'">
        <table style="width:100%;border-collapse:collapse;min-width:900px">
          <thead>
            <tr style="background:#f8f9fa;border-bottom:1px solid #e5e7eb">
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Name</th>
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Phone</th>
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Zone</th>
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Plan</th>
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Occupancy</th>
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Registered</th>
              <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Status</th>
              <th style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="c in rows"
              :key="c.id"
              style="border-bottom:1px solid #e5e7eb"
              @mouseover="($event.currentTarget as HTMLElement).style.background='#fafafa'"
              @mouseleave="($event.currentTarget as HTMLElement).style.background='transparent'"
            >
              <td style="padding:16px;font-family:'Manrope',sans-serif;white-space:nowrap">
                <p style="font-size:14px;font-weight:500;color:#1a1a1a;margin:0">{{ c.displayName || c.user?.name || '—' }}</p>
                <p v-if="c.displayName && c.user?.name && c.displayName !== c.user.name" style="font-size:12px;color:#6b7280;margin:2px 0 0">{{ c.user.name }}</p>
              </td>
              <td style="padding:16px;font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">{{ c.phoneNumber }}</td>
              <td style="padding:16px;font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">{{ c.zone?.name || '—' }}</td>
              <td style="padding:16px">
                <span :style="`font-size:12px;font-weight:500;font-family:'Manrope',sans-serif;color:${planBadge(c.customerType?.name).color};background:${planBadge(c.customerType?.name).bg};border:1px solid ${planBadge(c.customerType?.name).border};border-radius:14px;padding:3px 10px;white-space:nowrap`">
                  {{ planBadge(c.customerType?.name).label }}
                </span>
              </td>
              <td style="padding:16px">
                <span :style="`font-size:12px;font-weight:500;font-family:'Manrope',sans-serif;color:${occupancyTone(c.occupancyRole).fg};background:${occupancyTone(c.occupancyRole).bg};border-radius:14px;padding:3px 10px;white-space:nowrap`">
                  {{ occupancyLabel(c.occupancyRole) }}
                </span>
              </td>
              <td style="padding:16px;font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">{{ registeredOn(c.createdAt) }}</td>
              <td style="padding:16px">
                <span :style="`font-size:12px;font-weight:500;font-family:'Manrope',sans-serif;color:${statusBadge(c.status).color};background:${statusBadge(c.status).bg};border:1px solid ${statusBadge(c.status).border};border-radius:14px;padding:3px 10px;white-space:nowrap;text-transform:capitalize`">
                  {{ c.status }}
                </span>
              </td>
              <td style="padding:16px">
                <div style="display:flex;align-items:center;justify-content:flex-end">
                  <NuxtLink :to="`/customers/${c.id}`" style="text-decoration:none">
                    <button
                      style="width:32px;height:32px;border-radius:20px;background:none;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center"
                      title="View"
                      @mouseover="($event.currentTarget as HTMLElement).style.background='#f3f4f6'"
                      @mouseleave="($event.currentTarget as HTMLElement).style.background='transparent'"
                    >
                      <UIcon name="i-lucide-eye" style="width:16px;height:16px;color:#6b7280" />
                    </button>
                  </NuxtLink>
                </div>
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="8" style="padding:48px 16px;text-align:center;font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif">
                You haven't registered any customers yet
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <AppPagination :page="page" :total="total" :per-page="perPage" @update:page="page = $event" />
    </template>
  </div>
</template>

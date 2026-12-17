<script setup lang="ts">
import type { RegistrationReportRow } from '~/types/customer'
import {
  formatMostRecent,
  formatRange,
  reportAgentLabel,
  reportQuery,
  validateRange,
} from '~/utils/registrations'

definePageMeta({ layout: 'dashboard' })

// GET /customer/admin/registration-report (registration-agent-attribution.md §3).
// Both bounds are optional; omitting them returns all-time aggregates. Permission
// is customers.view, so the page lives under /customers (the /reports section is
// gated on reports.view by permissions.global.ts).
const api = useApi()

const rows = ref<RegistrationReportRow[]>([])
const rangeFrom = ref('')
const rangeTo = ref('')
const appliedRange = ref<{ from: string | null; to: string | null }>({ from: null, to: null })
const state = ref<'loading' | 'ready' | 'forbidden' | 'error'>('loading')
const errorMessage = ref('')
const loading = ref(false)

const rangeError = computed(() => validateRange(rangeFrom.value, rangeTo.value))
const rangeLabel = computed(() => formatRange(appliedRange.value.from, appliedRange.value.to))

const totals = computed(() => {
  const sum = (pick: (r: RegistrationReportRow) => number) => rows.value.reduce((acc, r) => acc + (pick(r) || 0), 0)
  const recent = rows.value
    .map(r => r.mostRecent)
    .filter((v): v is string => !!v)
    .sort()
    .at(-1) ?? null
  return {
    total: sum(r => r.total),
    thisMonth: sum(r => r.thisMonth),
    last30Days: sum(r => r.last30Days),
    mostRecent: recent,
  }
})

async function fetchReport() {
  if (rangeError.value) return
  loading.value = true
  const query = reportQuery(rangeFrom.value, rangeTo.value)
  try {
    const res = await api.authFetch(`/customer/admin/registration-report${query ? `?${query}` : ''}`)

    if (res.status === 403) {
      state.value = 'forbidden'
      rows.value = []
      return
    }

    const body = await res.json().catch(() => null) as { message?: string; data?: RegistrationReportRow[]; from?: string | null; to?: string | null } | null
    if (!res.ok) {
      state.value = 'error'
      errorMessage.value = body?.message || `Request failed (${res.status})`
      return
    }

    rows.value = body?.data ?? []
    appliedRange.value = { from: body?.from ?? null, to: body?.to ?? null }
    state.value = 'ready'
  } catch (err: unknown) {
    state.value = 'error'
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load the registration report'
  } finally {
    loading.value = false
  }
}

// Auto-refresh on date change (doc §3 allows a submit button instead)
watch([rangeFrom, rangeTo], () => {
  if (!validateRange(rangeFrom.value, rangeTo.value)) fetchReport()
})

function dayValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function applyPreset(kind: 'month' | 'last30' | 'all') {
  const now = new Date()
  if (kind === 'all') {
    rangeFrom.value = ''
    rangeTo.value = ''
    return
  }
  rangeTo.value = ''
  rangeFrom.value = kind === 'month'
    ? dayValue(new Date(now.getFullYear(), now.getMonth(), 1))
    : dayValue(new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000))
}

onMounted(fetchReport)
</script>

<template>
  <div style="display:flex;flex-direction:column;gap:24px">

    <!-- Header -->
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <div>
        <h1 style="font-size:32px;font-weight:700;color:#111;font-family:'Manrope',sans-serif;line-height:1.3;margin:0">Registration Report</h1>
        <p style="font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif;margin-top:4px">
          Customers registered per agent · <span style="font-weight:500;color:#111">{{ rangeLabel }}</span>
        </p>
      </div>
      <div style="display:flex;align-items:center;gap:10px">
        <NuxtLink to="/customers/my-registrations" style="text-decoration:none">
          <button
            style="height:40px;padding:0 20px;background:white;border:1px solid #e5e7eb;border-radius:1000px;font-size:14px;font-weight:500;color:#111;font-family:'Manrope',sans-serif;cursor:pointer;display:flex;align-items:center;gap:8px"
          >
            <UIcon name="i-lucide-user-check" style="width:15px;height:15px;color:#6b7280" />
            My Registrations
          </button>
        </NuxtLink>
        <button
          :disabled="loading"
          style="height:40px;padding:0 20px;background:#ffb400;border:none;border-radius:1000px;font-size:14px;font-weight:500;color:#0a0d12;font-family:'Manrope',sans-serif;cursor:pointer"
          @click="fetchReport"
        >{{ loading ? 'Loading…' : 'Refresh' }}</button>
      </div>
    </div>

    <!-- Controls card -->
    <div style="background:white;border:1px solid #ececec;border-radius:16px;padding:25px;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
      <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:16px;align-items:end" class="filters-grid">
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:13px;font-weight:500;color:#6b7280;font-family:'Manrope',sans-serif">From</label>
          <input
            v-model="rangeFrom"
            type="date"
            :max="rangeTo || undefined"
            style="width:100%;height:40px;padding:0 12px;background:white;border:1px solid #e5e7eb;border-radius:16px;font-size:14px;color:#111;font-family:'Manrope',sans-serif;outline:none;box-sizing:border-box"
          />
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <label style="font-size:13px;font-weight:500;color:#6b7280;font-family:'Manrope',sans-serif">To</label>
          <input
            v-model="rangeTo"
            type="date"
            :min="rangeFrom || undefined"
            style="width:100%;height:40px;padding:0 12px;background:white;border:1px solid #e5e7eb;border-radius:16px;font-size:14px;color:#111;font-family:'Manrope',sans-serif;outline:none;box-sizing:border-box"
          />
        </div>
        <button
          type="button"
          style="height:40px;padding:0 18px;background:#ececec;border:none;border-radius:20px;font-size:14px;font-weight:500;color:#111;font-family:'Manrope',sans-serif;cursor:pointer"
          @click="applyPreset('all')"
        >All time</button>
      </div>

      <p v-if="rangeError" style="font-size:13px;color:#ef4444;font-family:'Manrope',sans-serif;margin:12px 0 0">{{ rangeError }}</p>

      <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
        <button
          type="button"
          @click="applyPreset('month')"
          style="display:flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:1000px;border:1px solid #e5e7eb;background:#fff;font-size:13px;font-weight:600;color:#6b7280;font-family:'Manrope',sans-serif;cursor:pointer"
        >
          <UIcon name="i-lucide-calendar" style="width:14px;height:14px" />
          This month
        </button>
        <button
          type="button"
          @click="applyPreset('last30')"
          style="display:flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:1000px;border:1px solid #e5e7eb;background:#fff;font-size:13px;font-weight:600;color:#6b7280;font-family:'Manrope',sans-serif;cursor:pointer"
        >
          <UIcon name="i-lucide-history" style="width:14px;height:14px" />
          Last 30 days
        </button>
      </div>
    </div>

    <!-- Forbidden: the endpoint is customers.view-gated -->
    <div
      v-if="state === 'forbidden'"
      style="background:white;border:1px solid #fecaca;border-radius:16px;padding:28px;display:flex;gap:14px;align-items:flex-start"
    >
      <div style="width:40px;height:40px;border-radius:12px;background:#fef2f2;display:flex;align-items:center;justify-content:center;flex-shrink:0">
        <UIcon name="i-lucide-lock" style="width:20px;height:20px;color:#ef4444" />
      </div>
      <div style="display:flex;flex-direction:column;gap:6px">
        <p style="font-size:16px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;margin:0">You don't have access to this report</p>
        <p style="font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif;margin:0">Registration reporting requires the customers.view permission.</p>
      </div>
    </div>

    <PageSkeleton v-else-if="state === 'loading'" type="table" :rows="6" :cards="0" />

    <div
      v-else-if="state === 'error'"
      style="background:white;border:1px solid #fecaca;border-radius:16px;padding:28px"
    >
      <p style="font-size:16px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;margin:0 0 6px">Could not load the report</p>
      <p style="font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif;margin:0 0 14px">{{ errorMessage }}</p>
      <button
        style="height:38px;padding:0 18px;background:#ececec;border:none;border-radius:20px;font-size:14px;font-weight:500;color:#111;font-family:'Manrope',sans-serif;cursor:pointer"
        @click="fetchReport"
      >Try again</button>
    </div>

    <!-- Table -->
    <div v-else class="table-scroll" style="background:white;border:1px solid #ececec;border-radius:16px;padding:1px;box-shadow:0 1px 3px rgba(0,0,0,0.1);transition:opacity 0.15s" :style="loading ? 'opacity:0.6' : 'opacity:1'">
      <table style="width:100%;border-collapse:collapse;min-width:760px">
        <thead>
          <tr style="background:#f8f9fa;border-bottom:1px solid #e5e7eb">
            <th style="padding:14px 16px;text-align:left;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Agent</th>
            <th style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Total</th>
            <th style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">This Month</th>
            <th style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Last 30 Days</th>
            <th style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif;white-space:nowrap">Most Recent</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, i) in rows"
            :key="row.agentId ?? 'self-registered'"
            :style="`border-bottom:${i < rows.length - 1 ? '1px solid #e5e7eb' : 'none'}`"
            @mouseover="($event.currentTarget as HTMLElement).style.background='#fafafa'"
            @mouseleave="($event.currentTarget as HTMLElement).style.background='transparent'"
          >
            <td style="padding:16px;font-family:'Manrope',sans-serif">
              <div style="display:flex;align-items:center;gap:10px">
                <div
                  :style="`width:30px;height:30px;border-radius:9999px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;background:${row.agentId ? '#fff9e6' : '#f3f4f6'};color:${row.agentId ? '#b45309' : '#6b7280'}`"
                >
                  {{ reportAgentLabel(row).charAt(0).toUpperCase() }}
                </div>
                <span :style="`font-size:14px;font-weight:${row.agentId ? '500' : '400'};color:${row.agentId ? '#1a1a1a' : '#6b7280'};font-style:${row.agentId ? 'normal' : 'italic'}`">
                  {{ reportAgentLabel(row) }}
                </span>
              </div>
            </td>
            <td style="padding:16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ row.total }}</td>
            <td style="padding:16px;text-align:right;font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ row.thisMonth }}</td>
            <td style="padding:16px;text-align:right;font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ row.last30Days }}</td>
            <td style="padding:16px;text-align:right;font-size:13px;color:#6b7280;font-family:'Manrope',sans-serif;white-space:nowrap">{{ formatMostRecent(row.mostRecent) }}</td>
          </tr>
          <tr v-if="rows.length === 0">
            <td colspan="5" style="padding:48px 16px;text-align:center;font-size:14px;color:#6b7280;font-family:'Manrope',sans-serif">No registrations in this range</td>
          </tr>
          <!-- Rows partition by agent (the null row included), so the sums are the range totals -->
          <tr v-if="rows.length" style="background:#f8f9fa;border-top:1px solid #e5e7eb">
            <td style="padding:14px 16px;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif">All agents</td>
            <td style="padding:14px 16px;text-align:right;font-size:14px;font-weight:700;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ totals.total }}</td>
            <td style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ totals.thisMonth }}</td>
            <td style="padding:14px 16px;text-align:right;font-size:14px;font-weight:600;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ totals.last30Days }}</td>
            <td style="padding:14px 16px;text-align:right;font-size:13px;color:#6b7280;font-family:'Manrope',sans-serif;white-space:nowrap">{{ formatMostRecent(totals.mostRecent) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

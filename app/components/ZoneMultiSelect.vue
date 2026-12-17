<script setup lang="ts">
// Checkbox list for assigning several zones. The first selected id is the
// primary zone, matching the backend's `zoneIds` contract (first entry = primary).
const props = defineProps<{
  modelValue: string[]
  zones: { id: string; name: string; color?: string }[]
  max?: number
  error?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string[]): void
}>()

function toggle(id: string) {
  const next = props.modelValue.includes(id)
    ? props.modelValue.filter(z => z !== id)
    : [...props.modelValue, id]
  emit('update:modelValue', next)
}

function makePrimary(id: string) {
  emit('update:modelValue', [id, ...props.modelValue.filter(z => z !== id)])
}
</script>

<template>
  <div style="display:flex;flex-direction:column;gap:6px">
    <div style="display:flex;align-items:center;justify-content:space-between">
      <label style="font-size:14px;font-weight:500;color:#1a1a1a;font-family:'Manrope',sans-serif">Zones</label>
      <span style="font-size:12px;color:#9ca3af;font-family:'Manrope',sans-serif">{{ modelValue.length }} selected</span>
    </div>
    <div v-if="zones.length === 0" style="font-size:13px;color:#9ca3af;padding:10px 0;font-family:'Manrope',sans-serif">No zones available</div>
    <div
      v-else
      :style="`border:1px solid ${error ? '#ef4444' : '#e5e7eb'};border-radius:16px;max-height:180px;overflow-y:auto`"
    >
      <label
        v-for="(z, zi) in zones"
        :key="z.id"
        :style="`display:flex;align-items:center;gap:10px;padding:10px 14px;cursor:pointer;${zi < zones.length - 1 ? 'border-bottom:1px solid #f5f5f5' : ''}`"
      >
        <input
          type="checkbox"
          :checked="modelValue.includes(z.id)"
          style="width:16px;height:16px;accent-color:#ffb400;cursor:pointer;flex-shrink:0"
          @change="toggle(z.id)"
        />
        <span :style="`display:inline-block;width:8px;height:8px;border-radius:50%;background:${z.color ?? '#d1d5db'};flex-shrink:0`"></span>
        <span style="font-size:14px;color:#1a1a1a;font-family:'Manrope',sans-serif">{{ z.name }}</span>
        <span
          v-if="modelValue[0] === z.id"
          style="margin-left:auto;font-size:11px;font-weight:600;color:#b45309;background:rgba(255,180,0,0.15);border-radius:10px;padding:2px 8px;font-family:'Manrope',sans-serif"
        >Primary</span>
        <button
          v-else-if="modelValue.includes(z.id)"
          type="button"
          style="margin-left:auto;font-size:12px;color:#6b7280;background:none;border:none;cursor:pointer;font-family:'Manrope',sans-serif;text-decoration:underline"
          @click.prevent="makePrimary(z.id)"
        >Make primary</button>
      </label>
    </div>
    <span v-if="error" style="font-size:12px;color:#ef4444;font-family:'Manrope',sans-serif">{{ error }}</span>
    <span v-else style="font-size:12px;color:#9ca3af;font-family:'Manrope',sans-serif">
      The first zone selected is the driver's primary zone{{ max ? ` (max ${max})` : '' }}
    </span>
  </div>
</template>

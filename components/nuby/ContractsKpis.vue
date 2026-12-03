<script setup lang="ts">
import { formatCOP } from '~/lib/nuby'
import type { ContractKpis, ExpiryFilter } from '~/lib/nuby'

defineProps<{
  kpis: ContractKpis
  /** Filtro de vencimiento activo, para resaltar la tarjeta */
  expiry: ExpiryFilter
}>()

const emit = defineEmits<{ toggleExpiry: [value: ExpiryFilter] }>()
</script>

<template>
  <div class="grid grid-cols-5 gap-3">
    <div class="flex flex-col gap-0.5 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
      <span class="text-2xl font-bold tabular-nums leading-tight text-harbor-black">{{ kpis.count }}</span>
      <span class="text-xs font-semibold text-harbor-black/60">Contratos activos</span>
    </div>

    <div class="flex flex-col gap-0.5 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
      <span class="text-2xl font-bold tabular-nums leading-tight text-harbor-black">{{ formatCOP(kpis.canonTotal) }}</span>
      <span class="text-xs font-semibold text-harbor-black/60">Canon total</span>
    </div>

    <div
      class="flex flex-col gap-0.5 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3"
      title="Suma de canon x % de comision de cada contrato"
    >
      <span class="text-2xl font-bold tabular-nums leading-tight text-harbor-black">{{ formatCOP(kpis.commissionTotal) }}</span>
      <span class="text-xs font-semibold text-harbor-black/60">Comision estimada</span>
    </div>

    <button
      type="button"
      class="flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors"
      :class="expiry === '60' ? 'border-harbor-blue bg-harbor-blue/10' : 'border-harbor-gray bg-harbor-pure-white hover:border-harbor-blue'"
      :aria-pressed="expiry === '60'"
      @click="emit('toggleExpiry', '60')"
    >
      <span class="text-2xl font-bold tabular-nums leading-tight" :class="kpis.expiring60 ? 'text-amber-700' : 'text-harbor-black'">
        {{ kpis.expiring60 }}
      </span>
      <span class="text-xs font-semibold text-harbor-black/60">Vencen en 60 dias</span>
    </button>

    <button
      type="button"
      class="flex flex-col items-start gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors"
      :class="expiry === 'past' ? 'border-harbor-blue bg-harbor-blue/10' : 'border-harbor-gray bg-harbor-pure-white hover:border-harbor-blue'"
      :aria-pressed="expiry === 'past'"
      title="Activos en Nuby con fecha fin anterior a hoy (prorrogados o pendientes de actualizar)"
      @click="emit('toggleExpiry', 'past')"
    >
      <span class="text-2xl font-bold tabular-nums leading-tight" :class="kpis.pastEndDate ? 'text-harbor-error' : 'text-harbor-black'">
        {{ kpis.pastEndDate }}
      </span>
      <span class="text-xs font-semibold text-harbor-black/60">Fecha fin ya paso</span>
    </button>
  </div>
</template>

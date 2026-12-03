<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { compareContracts, daysUntil, formatCOP, formatYmd, partiesLabel } from '~/lib/nuby'
import type { ContractSortKey } from '~/lib/nuby'
import type { NubyContract } from '~/types/nuby'

const PAGE = 100

const props = defineProps<{
  contracts: NubyContract[]
  now: number
  selectedId: number | null
  loading: boolean
}>()

const emit = defineEmits<{ select: [id: number] }>()

const sortKey = ref<ContractSortKey>('endDate')
const sortAsc = ref(true)
const visible = ref(PAGE)

const sorted = computed(() => {
  const list = [...props.contracts].sort((a, b) => compareContracts(a, b, sortKey.value))
  return sortAsc.value ? list : list.reverse()
})

const rows = computed(() => sorted.value.slice(0, visible.value))

// Al cambiar filtros u orden se vuelve a la primera tanda. Se compara por ids:
// el padre recalcula la lista cada minuto (reloj) aunque no cambie nada.
watch([() => props.contracts.map(c => c.id).join(','), sortKey, sortAsc], () => { visible.value = PAGE })

function sortBy(key: ContractSortKey) {
  if (sortKey.value === key) sortAsc.value = !sortAsc.value
  else {
    sortKey.value = key
    sortAsc.value = key !== 'canon'
  }
}

const COLUMNS: { key: ContractSortKey | null; label: string; class?: string }[] = [
  { key: 'consecutivo', label: 'Contrato' },
  { key: 'address', label: 'Propiedad' },
  { key: null, label: 'Propietario' },
  { key: null, label: 'Inquilino' },
  { key: null, label: 'Uso' },
  { key: 'canon', label: 'Canon', class: 'text-right' },
  { key: null, label: 'Comision', class: 'text-right' },
  { key: 'endDate', label: 'Fecha fin' },
]

function endBadge(c: NubyContract): { text: string; class: string } | null {
  const days = daysUntil(c.endDate, props.now)
  if (days === null) return null
  if (days < 0) return { text: `hace ${-days} d`, class: 'bg-harbor-error/10 text-harbor-error' }
  if (days <= 60) return { text: days === 0 ? 'hoy' : `en ${days} d`, class: 'bg-harbor-warning/15 text-amber-700' }
  return null
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-harbor-gray bg-harbor-pure-white">
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="border-b border-harbor-gray bg-harbor-neutral-white text-left">
          <tr>
            <th
              v-for="col in COLUMNS"
              :key="col.label"
              scope="col"
              class="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/50 whitespace-nowrap"
              :class="col.class"
              :aria-sort="col.key && sortKey === col.key ? (sortAsc ? 'ascending' : 'descending') : undefined"
            >
              <button
                v-if="col.key"
                type="button"
                class="inline-flex items-center gap-1 uppercase hover:text-harbor-black"
                @click="sortBy(col.key)"
              >
                {{ col.label }}
                <component
                  :is="sortAsc ? ArrowUp : ArrowDown"
                  v-if="sortKey === col.key"
                  class="h-3 w-3"
                />
              </button>
              <template v-else>{{ col.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && !contracts.length">
            <td :colspan="COLUMNS.length" class="px-3 py-10 text-center text-harbor-black/50">Cargando contratos desde Nuby...</td>
          </tr>
          <tr v-else-if="!contracts.length">
            <td :colspan="COLUMNS.length" class="px-3 py-10 text-center text-harbor-black/50">No hay contratos que coincidan con los filtros.</td>
          </tr>
          <tr
            v-for="c in rows"
            :key="c.id"
            tabindex="0"
            class="cursor-pointer border-b border-harbor-gray/60 last:border-0 transition-colors hover:bg-harbor-blue/5 focus:outline-none focus-visible:bg-harbor-blue/10"
            :class="{ 'bg-harbor-blue/10': selectedId === c.id }"
            @click="emit('select', c.id)"
            @keydown.enter="emit('select', c.id)"
          >
            <td class="px-3 py-2.5 font-mono text-xs font-semibold text-harbor-black/80 whitespace-nowrap">{{ c.consecutivo }}</td>
            <td class="px-3 py-2.5 max-w-[260px]">
              <p class="truncate font-semibold text-harbor-black" :title="c.address">{{ c.address }}</p>
              <p class="text-xs text-harbor-black/50">Cod. {{ c.propertyId }}<template v-if="c.stratum"> · Estrato {{ c.stratum }}</template></p>
            </td>
            <td class="px-3 py-2.5 max-w-[200px] truncate text-harbor-black/80" :title="c.ownersRaw ?? undefined">
              {{ partiesLabel(c.owners, c.ownersRaw) }}
            </td>
            <td class="px-3 py-2.5 max-w-[200px] truncate text-harbor-black/80" :title="c.tenantsRaw ?? undefined">
              {{ partiesLabel(c.tenants, c.tenantsRaw) }}
            </td>
            <td class="px-3 py-2.5 text-harbor-black/70 whitespace-nowrap">{{ c.use ?? '—' }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums font-semibold text-harbor-black whitespace-nowrap">{{ formatCOP(c.canonTotal) }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums text-harbor-black/70 whitespace-nowrap">
              {{ c.commissionPct === null ? '—' : `${c.commissionPct}%` }}
            </td>
            <td class="px-3 py-2.5 whitespace-nowrap">
              <span class="text-harbor-black/80">{{ formatYmd(c.endDate) }}</span>
              <span
                v-if="endBadge(c)"
                class="ml-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                :class="endBadge(c)!.class"
              >
                {{ endBadge(c)!.text }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="sorted.length > rows.length"
      class="flex items-center justify-between border-t border-harbor-gray px-4 py-2.5 text-xs text-harbor-black/60"
    >
      <span>Mostrando {{ rows.length }} de {{ sorted.length }}</span>
      <button type="button" class="font-bold text-harbor-blue-dark hover:underline" @click="visible += PAGE">
        Ver {{ Math.min(PAGE, sorted.length - rows.length) }} mas
      </button>
    </div>
  </div>
</template>

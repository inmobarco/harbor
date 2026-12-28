<script setup lang="ts">
import { computed } from 'vue'
import { Input } from '~/components/ui/input'
import { baseRent, formatCop, formatDateOnly, formatPct, leaseEnd, parseInteger, pctInput, rateFor, renewalResult } from '~/lib/contracts'
import { CONTRACT_SIDE_LABELS, type IndexRate, type OverviewContractBase, type RenewalDraft } from '~/types/contract'

/** Renovacion de un lado. Edita el borrador recibido. */
const props = defineProps<{
  draft: RenewalDraft
  contract: OverviewContractBase
  rates: IndexRate[]
  errors: Record<string, string>
  /** La API pidio una nota (vivienda por encima del IPC). */
  noteRequired?: boolean
}>()

const base = computed(() => baseRent(props.contract, props.draft.startDate))
const rate = computed(() => rateFor(props.rates, props.draft.startDate))
const result = computed(() => renewalResult(props.draft, base.value, rate.value))
const indexYear = computed(() => Number(props.draft.startDate.slice(0, 4)) - 1)
const end = computed(() => leaseEnd(props.draft.startDate, parseInteger(props.draft.months) ?? 0))

function setPct(value: string | number) {
  props.draft.pct = String(value)
  props.draft.rentTyped = false
}
function setRent(value: string | number) {
  props.draft.rent = String(value)
  props.draft.rentTyped = true
}
/** El campo que no se escribe muestra el valor calculado. */
const pctValue = computed(() => (props.draft.rentTyped ? pctInput(result.value.pct) : props.draft.pct))
const rentValue = computed(() => (props.draft.rentTyped ? props.draft.rent : String(result.value.rent ?? '')))

const err = (field: string) => props.errors[`${props.draft.side}.${field}`]
const cls = (field: string) => (err(field) ? 'border-harbor-error' : '')
const id = (field: string) => `rn-${props.draft.side}-${field}`
</script>

<template>
  <section class="rounded-lg border border-harbor-gray p-4" :class="{ 'bg-harbor-surface-gray/40': !draft.enabled }">
    <label class="flex items-center gap-2 text-sm font-bold text-harbor-black">
      <input v-model="draft.enabled" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark">
      Renovar {{ CONTRACT_SIDE_LABELS[draft.side].toLowerCase() }}
      <span class="font-mono text-xs font-semibold text-harbor-black/50">CTO {{ contract.cto }}</span>
    </label>
    <div v-if="draft.enabled" class="mt-3 grid grid-cols-6 gap-3">
      <ContractsField class="col-span-3" label="Desde" :for="id('start')" required :error="err('start_date')">
        <Input :id="id('start')" v-model="draft.startDate" type="date" :class="cls('start_date')" />
      </ContractsField>
      <ContractsField class="col-span-3" label="Meses" :for="id('months')" required :error="err('months')" :hint="end ? `Hasta el ${formatDateOnly(end)}` : null">
        <Input :id="id('months')" v-model="draft.months" type="number" min="1" max="60" :class="cls('months')" />
      </ContractsField>

      <div class="col-span-6 space-y-1.5 text-sm" role="radiogroup" aria-label="Incremento">
        <label class="flex items-center gap-2">
          <input v-model="draft.mode" type="radio" :name="id('mode')" value="ipc" class="h-4 w-4 accent-harbor-blue-dark">
          Incremento según IPC
          <span class="text-harbor-black/50">{{ rate ? `${indexYear}: ${formatPct(rate.pct)}` : `falta el de ${indexYear}` }}</span>
        </label>
        <label class="flex items-center gap-2">
          <input v-model="draft.mode" type="radio" :name="id('mode')" value="manual" class="h-4 w-4 accent-harbor-blue-dark"> Aplicar manualmente
        </label>
        <p v-if="err('increase_mode')" class="text-xs text-harbor-error">
          {{ err('increase_mode') }}. <NuxtLink to="/documentos/ipc" class="font-bold underline">Registrar el IPC</NuxtLink>
        </p>
      </div>

      <template v-if="draft.mode === 'manual'">
        <ContractsField class="col-span-3" label="Porcentaje" :for="id('pct')" :error="err('increase_pct')">
          <Input :id="id('pct')" :model-value="pctValue" inputmode="decimal" autocomplete="off" class="font-mono" :class="cls('increase_pct')" @update:model-value="setPct" />
        </ContractsField>
        <ContractsField class="col-span-3" label="Canon nuevo" :for="id('rent')" :error="err('rent_amount')">
          <Input :id="id('rent')" :model-value="rentValue" inputmode="numeric" autocomplete="off" class="font-mono" :class="cls('rent_amount')" @update:model-value="setRent" />
        </ContractsField>
      </template>
      <p class="col-span-6 rounded-lg bg-harbor-surface-gray/60 px-3 py-2 text-sm text-harbor-black">
        {{ formatCop(base) }} → <span class="font-bold">{{ result.rent === null ? '—' : formatCop(result.rent) }}</span>
        <span v-if="result.pct !== null" class="text-harbor-black/60"> ({{ formatPct(result.pct) }})</span>
      </p>
      <p v-if="draft.mode === 'ipc' && err('rent_amount')" class="col-span-6 text-xs text-harbor-error">{{ err('rent_amount') }}</p>

      <ContractsField class="col-span-6" label="Nota" :for="id('notes')" :required="noteRequired" :error="err('notes')">
        <Input :id="id('notes')" v-model="draft.notes" maxlength="2000" autocomplete="off" :class="cls('notes')" />
      </ContractsField>
    </div>
  </section>
</template>

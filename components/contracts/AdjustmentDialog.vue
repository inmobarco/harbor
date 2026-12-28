<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Input } from '~/components/ui/input'
import { bogotaDate, changedFields, cleanSpaces, formatCop, parseDigits, parseInteger } from '~/lib/contracts'
import { ADJUSTMENT_MAX_MONTHS, RENT_MAX, type AdjustmentConcept, type ContractSide, type RecurringAdjustment } from '~/types/contract'

/** Crear o editar un descuento o cobro mensual de un lado. */
const props = defineProps<{ open: boolean, contractId: number, side: ContractSide, item: RecurringAdjustment | null }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { fetchConcepts, saveAdjustment } = useContractOperations()
const catalog = useContractAction()
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()
const concepts = ref<AdjustmentConcept[]>([])

type Duration = 'once' | 'months' | 'forever'
const form = reactive({ conceptId: '', description: '', amount: '', firstMonth: '', duration: 'once' as Duration, months: '2', notes: '' })

async function loadConcepts() {
  if (!concepts.value.length) concepts.value = await catalog.run(() => fetchConcepts(props.side)) ?? []
}

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  loadConcepts()
  const a = props.item
  Object.assign(form, {
    conceptId: a ? String(a.conceptId) : '',
    description: a?.description ?? '',
    amount: a ? String(a.amount) : '',
    firstMonth: (a?.firstPeriod ?? bogotaDate()).slice(0, 7),
    duration: !a || a.months === 1 ? 'once' : a.months === null ? 'forever' : 'months',
    months: String(a?.months && a.months > 1 ? a.months : 2),
    notes: a?.notes ?? '',
  })
}, { immediate: true })

const EFFECT: Record<ContractSide, Record<-1 | 1, string>> = {
  owner: { [-1]: 'se le gira menos', 1: 'se le gira más' },
  lease: { [-1]: 'paga menos', 1: 'paga más' },
}
const options = computed(() => concepts.value.map(c => ({ value: String(c.id), label: `${c.name} (${EFFECT[props.side][c.direction]})` })))
const DURATIONS: { value: Duration, label: string }[] = [
  { value: 'once', label: 'Un solo mes' },
  { value: 'months', label: 'Varios meses' },
  { value: 'forever', label: 'Sin fin' },
]

const months = computed(() => (form.duration === 'once' ? 1 : form.duration === 'forever' ? null : parseInteger(form.months)))
const amountPreview = computed(() => {
  const n = parseDigits(form.amount)
  if (n === null) return null
  return months.value && months.value > 1 ? `${formatCop(n)} cada mes, ${formatCop(n * months.value)} en total` : `${formatCop(n)}${form.duration === 'once' ? '' : ' cada mes'}`
})

async function submit() {
  const amount = parseDigits(form.amount)
  const errors: Record<string, string> = {}
  if (!form.conceptId) errors.concept_id = 'Elige el concepto'
  if (!cleanSpaces(form.description)) errors.description = 'La razón es obligatoria'
  if (!amount || amount > RENT_MAX) errors.amount = `Mayor que 0 y hasta ${formatCop(RENT_MAX)}`
  if (!/^\d{4}-\d{2}$/.test(form.firstMonth)) errors.first_period = 'Elige el mes'
  if (form.duration === 'months' && (!months.value || months.value < 1 || months.value > ADJUSTMENT_MAX_MONTHS)) errors.months = `De 1 a ${ADJUSTMENT_MAX_MONTHS}`
  if (!check(errors)) return

  const body = {
    concept_id: Number(form.conceptId),
    description: form.description.trim(),
    amount,
    first_period: `${form.firstMonth}-01`,
    months: months.value,
    notes: form.notes.trim() || null,
  }
  const a = props.item
  let changes: Record<string, unknown> = body
  if (a) {
    changes = changedFields<Record<string, unknown>>({
      concept_id: a.conceptId, description: a.description, amount: a.amount, first_period: a.firstPeriod, months: a.months, notes: a.notes,
    }, body)
    // Los meses cuentan desde el primero: si este cambia, se envian los dos
    if ('first_period' in changes) changes.months = body.months
  }
  if (Object.keys(changes).length && !await run(() => saveAdjustment(props.contractId, a?.id ?? null, changes))) return
  emit('update:open', false)
  emit('saved')
}
const SHOWN = ['concept_id', 'description', 'amount', 'first_period', 'months', 'notes']
const cls = (key: string) => (fieldErrors.value[key] ? 'border-harbor-error' : '')
</script>

<template>
  <ContractsFormDialog
    :open="open"
    :title="item ? 'Editar descuento o cobro' : 'Agregar descuento o cobro'"
    :description="side === 'owner' ? 'Cambia lo que se le gira al propietario. Al arrendatario no lo afecta.' : 'Cambia lo que paga el arrendatario. El giro al propietario no cambia.'"
    :confirm-label="item ? 'Guardar cambios' : 'Agregar'"
    :busy="busy"
    :error="error"
    :error-items="unplaced(k => SHOWN.includes(k))"
    @update:open="v => emit('update:open', v)"
    @submit="submit"
  >
    <ContractsNotice v-if="catalog.error.value" tone="error" :title="catalog.error.value">
      <button type="button" class="font-bold underline" @click="loadConcepts">Reintentar</button>
    </ContractsNotice>
    <ContractsSelectField v-model="form.conceptId" label="Concepto" required :options="options" :current-label="item?.concept" :error="fieldErrors.concept_id" />
    <ContractsField label="Razón" for="adj-description" required :error="fieldErrors.description">
      <Input id="adj-description" v-model="form.description" maxlength="300" autocomplete="off" placeholder="Arregló la ducha" :class="cls('description')" />
    </ContractsField>
    <div class="grid grid-cols-2 gap-3">
      <ContractsField label="Valor de cada mes" for="adj-amount" required :error="fieldErrors.amount" :hint="amountPreview">
        <Input id="adj-amount" v-model="form.amount" inputmode="numeric" autocomplete="off" class="font-mono" :class="cls('amount')" />
      </ContractsField>
      <ContractsField label="Desde el mes" for="adj-first" required :error="fieldErrors.first_period">
        <Input id="adj-first" v-model="form.firstMonth" type="month" :class="cls('first_period')" />
      </ContractsField>
    </div>
    <div class="flex flex-wrap items-center gap-4 text-sm" role="radiogroup" aria-label="Duración">
      <label v-for="d in DURATIONS" :key="d.value" class="flex items-center gap-2">
        <input v-model="form.duration" type="radio" name="adj-duration" :value="d.value" class="h-4 w-4 accent-harbor-blue-dark"> {{ d.label }}
      </label>
      <Input v-if="form.duration === 'months'" v-model="form.months" type="number" min="1" :max="ADJUSTMENT_MAX_MONTHS" class="w-24" :class="cls('months')" aria-label="Cuántos meses" />
      <p v-if="fieldErrors.months" class="text-xs text-harbor-error">{{ fieldErrors.months }}</p>
    </div>
    <ContractsField label="Notas" for="adj-notes" :error="fieldErrors.notes">
      <Input id="adj-notes" v-model="form.notes" maxlength="2000" autocomplete="off" />
    </ContractsField>
    <p v-if="item" class="text-xs text-harbor-black/50">Los giros ya marcados como pagados conservan su propio cálculo.</p>
  </ContractsFormDialog>
</template>

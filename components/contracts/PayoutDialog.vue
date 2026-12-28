<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Input } from '~/components/ui/input'
import { ContractApiError, bogotaDate, formatCop, formatDateOnly, formatPeriod, isIsoDate, parseDigits, payoutLines } from '~/lib/contracts'
import type { OverviewOwner, PayoutCalculation } from '~/types/contract'

/**
 * "Marcar pagado": registra el giro de un mes que ya se hizo. No factura ni
 * mueve dinero. Propone lo que calcula la API y pide confirmar sus avisos.
 */
const props = defineProps<{ open: boolean, owner: OverviewOwner }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved', warnings: string[]): void }>()

const { getPayout, recordPayout } = useContractOperations()
const calc = useContractAction()
const { busy, error, fieldErrors, reset, check, run } = useContractAction()

/** Mes del input: "2026-12". */
const month = ref('')
const calculation = ref<PayoutCalculation | null>(null)
const amount = ref('')
const paidOn = ref('')
const notes = ref('')
const confirmed = ref(false)
let seq = 0

async function calculate() {
  const n = ++seq
  calculation.value = null
  confirmed.value = false
  reset()
  // Cada mes se pide aparte: solo cuenta la ultima respuesta
  try {
    calc.error.value = null
    const result = await getPayout(props.owner.id, `${month.value}-01`)
    if (n !== seq) return
    calculation.value = result
    amount.value = String(Math.max(0, result.netAmount))
  } catch (e) {
    if (n === seq) calc.error.value = e instanceof ContractApiError ? e.message : 'No se pudo calcular el giro'
  }
}

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  paidOn.value = bogotaDate()
  notes.value = ''
  month.value = bogotaDate().slice(0, 7)
  calculate()
}, { immediate: true })

const validMonth = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(month.value))
function onMonth(value: string | number) {
  month.value = String(value)
  if (validMonth.value) calculate()
}

const typed = computed(() => parseDigits(amount.value))
const amountHint = computed(() => {
  const c = calculation.value
  if (!c) return null
  if (c.netAmount < 0) return `El cálculo da ${formatCop(c.netAmount)}: se propone 0.`
  return typed.value !== null && typed.value !== c.netAmount ? `Distinto del calculado: ${formatCop(c.netAmount)}. Se guardan los dos.` : formatCop(typed.value ?? 0)
})

async function submit() {
  const today = bogotaDate()
  if (!check({
    ...(typed.value === null ? { amount: 'El valor es obligatorio' } : {}),
    ...(!isIsoDate(paidOn.value) ? { paid_on: 'La fecha es obligatoria' } : paidOn.value > today ? { paid_on: 'No puede ser futura' } : {}),
  })) return
  const warnings = await run(() => recordPayout(props.owner.id, {
    period: `${month.value}-01`,
    amount: typed.value!,
    paid_on: paidOn.value,
    notes: notes.value.trim() || null,
  }))
  if (!warnings) return
  emit('update:open', false)
  emit('saved', warnings)
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    title="Marcar pagado"
    description="Registra un giro que ya se hizo. No factura ni mueve dinero: eso sigue en Nuby."
    confirm-label="Marcar pagado"
    :busy="busy"
    :disabled="!calculation || !validMonth || !!calculation.paid || (!!calculation.warnings.length && !confirmed)"
    :error="error"
    @update:open="v => emit('update:open', v)"
    @submit="submit"
  >
    <ContractsField label="Mes" for="po-month" required :error="fieldErrors.period">
      <Input id="po-month" :model-value="month" type="month" @update:model-value="onMonth" />
    </ContractsField>
    <ContractsNotice v-if="calc.error.value" tone="error" :title="calc.error.value">
      <button type="button" class="font-bold underline" @click="calculate">Reintentar</button>
    </ContractsNotice>
    <p v-else-if="!calculation" class="flex items-center gap-2 text-sm text-harbor-black/50" role="status"><Loader2 class="h-4 w-4 animate-spin" /> Calculando…</p>
    <ContractsNotice v-else-if="calculation.paid" tone="info" :title="`${formatPeriod(calculation.period)} ya está pagado`">
      {{ calculation.paid.paidAmount === null ? '' : formatCop(calculation.paid.paidAmount) }} el {{ formatDateOnly(calculation.paid.paidOn) }}. Para cambiarlo, deshazlo en la lista de giros.
    </ContractsNotice>
    <template v-else>
      <ContractsOverviewAmountLines :lines="payoutLines(calculation, owner)" />
      <div class="grid grid-cols-2 gap-3">
        <ContractsField label="Valor girado" for="po-amount" required :error="fieldErrors.amount" :hint="amountHint">
          <Input id="po-amount" v-model="amount" inputmode="numeric" autocomplete="off" class="font-mono" :class="fieldErrors.amount ? 'border-harbor-error' : ''" />
        </ContractsField>
        <ContractsField label="Fecha del pago" for="po-date" required :error="fieldErrors.paid_on">
          <Input id="po-date" v-model="paidOn" type="date" :max="bogotaDate()" :class="fieldErrors.paid_on ? 'border-harbor-error' : ''" />
        </ContractsField>
      </div>
      <ContractsField label="Notas" for="po-notes" :error="fieldErrors.notes">
        <Input id="po-notes" v-model="notes" maxlength="2000" autocomplete="off" />
      </ContractsField>
      <ContractsNotice v-if="calculation.warnings.length" tone="warning" :items="calculation.warnings">
        <label class="mt-2 flex items-center gap-2 font-semibold">
          <input v-model="confirmed" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark"> Lo revisé y quiero marcarlo pagado
        </label>
      </ContractsNotice>
    </template>
  </ContractsFormDialog>
</template>

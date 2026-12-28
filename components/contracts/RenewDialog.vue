<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { baseRent, formatCop, rateFor, renewalDraft, renewalPayload, validateRenewal } from '~/lib/contracts'
import type { ContractSide, IndexRate, OverviewLease, OverviewOwner, RenewalDraft } from '~/types/contract'

/** Renovar uno o los dos lados, con incremento por IPC o manual. */
const props = defineProps<{ open: boolean, lease: OverviewLease | null, owner: OverviewOwner | null }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved', warnings: string[]): void }>()

const { fetchIndexRates, renew } = useContractOperations()
const catalog = useContractAction()
const { busy, error, fieldErrors, failure, reset, check, run, unplaced } = useContractAction()

const rates = ref<IndexRate[]>([])
const drafts = ref<RenewalDraft[]>([])
const contractOf = (side: ContractSide) => (side === 'lease' ? props.lease : props.owner)!

async function loadRates() {
  rates.value = await catalog.run(fetchIndexRates) ?? []
}

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  loadRates()
  drafts.value = [
    ...(props.lease ? [renewalDraft(props.lease, 'lease')] : []),
    ...(props.owner ? [renewalDraft(props.owner, 'owner')] : []),
  ].filter((d): d is RenewalDraft => d !== null)
}, { immediate: true })

const enabled = computed(() => drafts.value.filter(d => d.enabled))
const noteRequired = computed(() => failure.value?.code === 'note_required')

/** Los lados que no se pueden renovar, para no ocultarlos sin explicacion. */
const terminated = computed(() => [
  ...(props.lease?.terminatedOn ? ['El arrendatario tiene fecha de terminación: no se renueva.'] : []),
  ...(props.owner?.terminatedOn ? ['El propietario tiene fecha de terminación: no se renueva.'] : []),
])

async function submit() {
  const sides = enabled.value.map((d) => {
    const base = baseRent(contractOf(d.side), d.startDate)
    return { draft: d, base, rate: rateFor(rates.value, d.startDate) }
  })
  if (!check(Object.assign({}, ...sides.map(s => validateRenewal(s.draft, s.base, s.rate))))) return
  const body = Object.fromEntries(sides.map(s => [s.draft.side, renewalPayload(s.draft, s.base, s.rate)]))
  // Con el id del arrendatario la API encuentra a su propietario. El del
  // propietario solo sirve para renovarlo a el: tomaria su arrendatario vigente
  const warnings = await run(() => renew(contractOf(enabled.value.some(d => d.side === 'lease') ? 'lease' : 'owner').id, body))
  if (warnings) {
    emit('update:open', false)
    emit('saved', warnings)
    return
  }
  const f = failure.value
  if (f?.code === 'note_required') fieldErrors.value = { [`${f.detail.side}.notes`]: 'Escribe la nota y vuelve a guardar' }
  if (f?.code === 'rent_mismatch') fieldErrors.value = { [`${f.detail.side}.rent_amount`]: `Debería ser ${formatCop(Number(f.detail.expected_rent_amount))}` }
  if (f?.code === 'index_rate_missing') fieldErrors.value = Object.fromEntries(enabled.value.filter(d => d.mode === 'ipc').map(d => [`${d.side}.increase_mode`, f.message]))
}
const SHOWN = /^(lease|owner)\.(start_date|months|increase_mode|increase_pct|rent_amount|notes)$/
</script>

<template>
  <ContractsFormDialog
    :open="open"
    wide
    title="Renovar"
    description="Extiende el fin del contrato y registra el canon nuevo, que rige desde el primer día de la renovación. Se puede registrar por anticipado."
    :confirm-label="enabled.length === 2 ? 'Renovar los dos' : 'Renovar'"
    :busy="busy"
    :disabled="!enabled.length || catalog.busy.value"
    :error="error"
    :error-items="unplaced(k => SHOWN.test(k))"
    @update:open="v => emit('update:open', v)"
    @submit="submit"
  >
    <ContractsNotice v-if="terminated.length" tone="info" :items="terminated" />
    <ContractsNotice v-if="catalog.error.value" tone="error" :title="catalog.error.value">
      <button type="button" class="font-bold underline" @click="loadRates">Reintentar</button>
    </ContractsNotice>
    <div class="grid items-start gap-3" :class="drafts.length > 1 ? 'grid-cols-2' : ''">
      <ContractsRenewSideFields
        v-for="d in drafts"
        :key="d.side"
        :draft="d"
        :contract="contractOf(d.side)"
        :rates="rates"
        :errors="fieldErrors"
        :note-required="noteRequired && failure?.detail.side === d.side"
      />
    </div>
  </ContractsFormDialog>
</template>

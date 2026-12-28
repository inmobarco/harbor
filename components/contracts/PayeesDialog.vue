<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ContractApiError, cleanSpaces, emptyPayeeDraft, normalizeAccountNumber, parsePct, pctInput, personName, validatePayees } from '~/lib/contracts'
import type { OverviewOwner, PayeeDraft } from '~/types/contract'

/** A que cuentas se gira y con que porcentaje. Una cuenta nueva se registra primero en su titular. */
const props = defineProps<{ open: boolean, owner: OverviewOwner }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { updateSide } = useContracts()
const { createAccount } = useContractRecords()
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()

/** Aqui el id local de cada titular es el del tercero. */
const holders = computed(() => {
  const owners = props.owner.parties.filter(p => p.role === 'owner').map(p => ({ localId: String(p.id), personId: p.id, name: personName(p) }))
  // Titulares de cuentas en uso que ya no son propietarios
  for (const p of props.owner.payees) {
    if (!owners.some(o => o.personId === p.holderId)) owners.push({ localId: String(p.holderId), personId: p.holderId, name: `${p.holderName} (no es propietario)` })
  }
  return owners
})

const payees = ref<PayeeDraft[]>([])
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  payees.value = props.owner.payees.map(p => ({ ...emptyPayeeDraft(String(p.holderId), pctInput(p.sharePct)), bankAccountId: String(p.bankAccountId) }))
}, { immediate: true })

/** Registra la cuenta escrita, o usa la guardada si es la misma. Queda elegida: reintentar no la duplica. */
async function ensureAccount(p: PayeeDraft): Promise<void> {
  if (p.bankAccountId) return
  try {
    const created = await createAccount(Number(p.ownerLocalId), {
      bank: cleanSpaces(p.bank),
      account_type: p.accountType,
      account_number: normalizeAccountNumber(p.accountNumber) ?? '',
    })
    p.bankAccountId = String(created.id)
  } catch (e) {
    const existing = e instanceof ContractApiError && e.code === 'bank_account_exists' ? Number(e.detail.bank_account_id) : 0
    if (!existing) throw e
    p.bankAccountId = String(existing)
  }
}

async function save() {
  const errors: Record<string, string> = {}
  validatePayees(payees.value, errors)
  if (!check(errors)) return
  const saved = await run(async () => {
    for (const p of payees.value) await ensureAccount(p)
    return updateSide('owner', props.owner.id, {
      payees: payees.value.map(p => ({ bank_account_id: Number(p.bankAccountId), share_pct: parsePct(p.sharePct) })),
    })
  })
  if (!saved) return
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    wide
    title="Editar cuentas de giro"
    description="Solo cambia a dónde se gira este contrato. Para corregir el número de una cuenta, hazlo en el tercero."
    confirm-label="Guardar cuentas"
    :busy="busy"
    :error="error"
    :error-items="unplaced(k => k.startsWith('payees'))"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <ContractsPayeesEditor :payees="payees" :owners="holders" :errors="fieldErrors" />
  </ContractsFormDialog>
</template>

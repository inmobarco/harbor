<script setup lang="ts">
import { reactive, watch } from 'vue'
import { Input } from '~/components/ui/input'
import { changedFields, cleanSpaces, ctoList, normalizeAccountNumber, validateAccount } from '~/lib/contracts'
import { ACCOUNT_TYPE_LABELS, type BankAccount } from '~/types/contract'

/** Agrega o corrige una cuenta de un tercero. Corregirla cambia el giro de todos los contratos que la usan. */
const props = defineProps<{ open: boolean, personId: number, account: BankAccount | null }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { createAccount, updateAccount } = useContractRecords()
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()

const form = reactive({ bank: '', accountType: 'ahorros', accountNumber: '' })
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  form.bank = props.account?.bank ?? ''
  form.accountType = props.account?.accountType ?? 'ahorros'
  form.accountNumber = props.account?.accountNumber ?? ''
}, { immediate: true })

const typeOptions = Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => ({ value, label }))

async function save() {
  const errors: Record<string, string> = {}
  validateAccount(form, '', errors)
  if (!check(errors)) return
  const body = { bank: cleanSpaces(form.bank), account_type: form.accountType, account_number: normalizeAccountNumber(form.accountNumber) ?? '' }
  const current = props.account
  if (!current) {
    if (!await run(() => createAccount(props.personId, body))) return
  } else {
    const changes = changedFields({ bank: current.bank, account_type: current.accountType, account_number: current.accountNumber }, body)
    if (Object.keys(changes).length && !await run(() => updateAccount(current.id, changes))) return
  }
  emit('saved')
  emit('update:open', false)
}

const cls = (key: string) => (fieldErrors.value[key] ? 'border-harbor-error' : '')
</script>

<template>
  <ContractsFormDialog
    :open="open"
    :title="account ? 'Corregir cuenta' : 'Agregar cuenta'"
    :description="account ? 'Cambia en todos los contratos que giran a ella.' : 'Queda registrada en el tercero. Para girarle, elígela en su contrato.'"
    confirm-label="Guardar cuenta"
    :busy="busy"
    :error="error"
    :error-items="unplaced(k => ['bank', 'account_number'].includes(k))"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <ContractsNotice v-if="account?.contracts.length" tone="warning" :items="[`Cambia el giro de los contratos: CTO ${ctoList(account.contracts)}`]" />
    <div class="grid grid-cols-6 gap-3">
      <ContractsField class="col-span-3" label="Banco" for="ac-bank" required :error="fieldErrors.bank">
        <Input id="ac-bank" v-model="form.bank" maxlength="80" autocomplete="off" placeholder="Bancolombia" :class="cls('bank')" />
      </ContractsField>
      <ContractsSelectField v-model="form.accountType" class="col-span-3" label="Tipo" :options="typeOptions" />
      <ContractsField class="col-span-6" label="Número de cuenta" for="ac-number" required :error="fieldErrors.account_number">
        <Input id="ac-number" v-model="form.accountNumber" maxlength="40" inputmode="numeric" autocomplete="off" class="font-mono" :class="cls('account_number')" />
      </ContractsField>
    </div>
  </ContractsFormDialog>
</template>

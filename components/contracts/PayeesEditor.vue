<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Plus, Trash2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { emptyPayeeDraft, pctInput, sharesTotal } from '~/lib/contracts'
import { ACCOUNT_TYPE_LABELS, type BankAccount, type PayeeDraft, type SelectOption } from '~/types/contract'

/**
 * Cuentas a las que se gira y que parte recibe cada una. Edita la lista
 * recibida. De un propietario registrado se pueden elegir sus cuentas
 * guardadas; si no, se escribe una nueva.
 */
const props = defineProps<{
  payees: PayeeDraft[]
  owners: { localId: string, personId: number | null, name: string }[]
  errors: Record<string, string>
}>()

const { listAccounts } = useContractRecords()

/** Cuentas guardadas por tercero. */
const accounts = ref<Record<number, BankAccount[]>>({})
watch(() => props.owners.map(o => o.personId), (ids) => {
  for (const id of ids) {
    if (id === null || accounts.value[id]) continue
    accounts.value[id] = []
    // Si falla, se puede escribir la cuenta: la API usa la guardada si es la misma
    listAccounts(id).then((found) => { accounts.value[id] = found }).catch(() => { delete accounts.value[id] })
  }
}, { immediate: true })

const ownerOptions = computed<SelectOption[]>(() =>
  props.owners.map((o, i) => ({ value: o.localId, label: o.name || `Propietario ${i + 1}` })))

function accountOptions(p: PayeeDraft): SelectOption[] {
  const personId = props.owners.find(o => o.localId === p.ownerLocalId)?.personId
  return (personId ? accounts.value[personId] ?? [] : []).map(a => ({
    value: String(a.id),
    label: `${a.bank} · ${ACCOUNT_TYPE_LABELS[a.accountType] ?? a.accountType} · ${a.accountNumber}`,
  }))
}

const typeOptions = Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => ({ value, label }))
const total = computed(() => sharesTotal(props.payees.map(p => p.sharePct)))

function add() {
  const rest = Math.max(0, Math.round((100 - total.value) * 100) / 100)
  props.payees.push(emptyPayeeDraft(props.owners[0]?.localId ?? '', pctInput(rest || null)))
}

function setOwner(p: PayeeDraft, localId: string) {
  p.ownerLocalId = localId
  p.bankAccountId = ''
}

// Al quitar un propietario, sus cuentas nuevas pasan al primero
watch(() => props.owners.map(o => o.localId), (ids) => {
  for (const p of props.payees) if (!ids.includes(p.ownerLocalId)) setOwner(p, ids[0] ?? '')
})

const err = (i: number, field: string) => props.errors[`payees.${i}.${field}`]
const cls = (i: number, field: string) => (err(i, field) ? 'border-harbor-error' : '')
</script>

<template>
  <div class="space-y-3">
    <div v-for="(p, i) in payees" :key="p.localId" class="grid grid-cols-12 items-start gap-3 rounded-lg border border-harbor-gray/70 p-3">
      <ContractsSelectField :model-value="p.ownerLocalId" class="col-span-5" label="Titular" :options="ownerOptions" @update:model-value="v => setOwner(p, v)" />
      <ContractsSelectField
        v-model="p.bankAccountId"
        class="col-span-5"
        label="Cuenta"
        :options="accountOptions(p)"
        empty-label="Cuenta nueva"
        :error="err(i, 'bank_account_id')"
      />
      <ContractsField class="col-span-2" label="Porcentaje" :for="`py-share-${p.localId}`" required :error="err(i, 'share_pct')">
        <Input :id="`py-share-${p.localId}`" v-model="p.sharePct" inputmode="decimal" autocomplete="off" class="text-right font-mono" :class="cls(i, 'share_pct')" />
      </ContractsField>
      <template v-if="!p.bankAccountId">
        <ContractsField class="col-span-4" label="Banco" :for="`py-bank-${p.localId}`" required :error="err(i, 'account.bank')">
          <Input :id="`py-bank-${p.localId}`" v-model="p.bank" maxlength="80" autocomplete="off" placeholder="Bancolombia" :class="cls(i, 'account.bank')" />
        </ContractsField>
        <ContractsSelectField v-model="p.accountType" class="col-span-3" label="Tipo" :options="typeOptions" />
        <ContractsField class="col-span-5" label="Número de cuenta" :for="`py-num-${p.localId}`" required :error="err(i, 'account.account_number')">
          <Input :id="`py-num-${p.localId}`" v-model="p.accountNumber" maxlength="40" inputmode="numeric" autocomplete="off" class="font-mono" :class="cls(i, 'account.account_number')" />
        </ContractsField>
      </template>
      <div class="col-span-12 flex justify-end">
        <button type="button" class="inline-flex items-center gap-1 text-xs font-semibold text-harbor-black/50 hover:text-harbor-error" @click="payees.splice(i, 1)">
          <Trash2 class="h-3.5 w-3.5" /> Quitar cuenta
        </button>
      </div>
    </div>

    <p v-if="errors.payees" class="text-xs text-harbor-error" role="alert">{{ errors.payees }}</p>
    <div class="flex items-center gap-3">
      <Button v-if="payees.length < 10" type="button" variant="outline" size="sm" :disabled="!owners.length" @click="add">
        <Plus class="h-4 w-4" /> Agregar cuenta
      </Button>
      <p v-if="payees.length" class="text-xs" :class="total === 100 ? 'text-emerald-700' : 'text-amber-700'">
        Suman {{ pctInput(total) }} %<template v-if="total !== 100"> de 100 %</template>
      </p>
      <p v-else class="text-xs text-harbor-black/50">Sin cuentas. Se pueden agregar después.</p>
    </div>
  </div>
</template>

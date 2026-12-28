<script setup lang="ts">
import { ref, watch } from 'vue'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { ctoList } from '~/lib/contracts'
import { ACCOUNT_TYPE_LABELS, PARTY_ROLE_LABELS, type BankAccount, type PersonRecord } from '~/types/contract'

/** Registro de un tercero: datos, contratos y cuentas. Habeas Data: vive solo aqui. */
const props = defineProps<{ personId: number }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const { getPerson, deleteAccount } = useContractRecords()
const { busy, error, run } = useContractAction()
const person = ref<PersonRecord | null>(null)

async function load() {
  const id = props.personId
  const found = await run(() => getPerson(id))
  if (found && id === props.personId) person.value = found
}
watch(() => props.personId, () => {
  person.value = null
  load()
}, { immediate: true })

const editOpen = ref(false)
function onEdited() {
  emit('changed')
  load()
}

const accountOpen = ref(false)
const account = ref<BankAccount | null>(null)
function editAccount(a: BankAccount | null) {
  account.value = a
  accountOpen.value = true
}

const removal = useContractAction()
const removeOpen = ref(false)
function askRemove(a: BankAccount) {
  removal.reset()
  account.value = a
  removeOpen.value = true
}
async function remove() {
  const a = account.value
  if (!a || !await removal.run(() => deleteAccount(a.id))) return
  removeOpen.value = false
  load()
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <ContractsNotice v-if="error" tone="error" :title="error">
      <button type="button" class="font-bold underline" @click="load">Reintentar</button>
    </ContractsNotice>
    <Loader2 v-if="busy && !person" class="mx-auto my-16 h-6 w-6 animate-spin text-harbor-black/40" />

    <template v-if="person">
      <ContractsOverviewSection title="Datos del tercero">
        <template #actions><Button variant="outline" size="sm" @click="editOpen = true"><Pencil class="h-4 w-4" /> Editar tercero</Button></template>
        <ContractsOverviewPersonCard :person="person" :role="person.kind === 'legal' ? 'Persona jurídica' : 'Persona natural'" show-withholding />
      </ContractsOverviewSection>

      <ContractsOverviewSection title="Contratos">
        <ul v-if="person.contracts.length" class="divide-y divide-harbor-gray/60">
          <li v-for="c in person.contracts" :key="`${c.id}-${c.role}`" class="flex items-center justify-between gap-3 py-2 text-sm">
            <span>
              <NuxtLink :to="`/documentos/contratos/${c.id}`" class="font-mono font-semibold text-harbor-blue-dark hover:underline">CTO {{ c.cto }}</NuxtLink>
              <span class="ml-2 text-harbor-black/60">{{ PARTY_ROLE_LABELS[c.role] }}</span>
            </span>
            <span v-if="c.terminatedOn" class="text-xs text-harbor-black/50">Con fecha de terminación</span>
          </li>
        </ul>
        <p v-else class="text-sm text-harbor-black/50">Sin contratos.</p>
      </ContractsOverviewSection>

      <ContractsOverviewSection title="Cuentas bancarias">
        <template #actions><Button variant="outline" size="sm" @click="editAccount(null)"><Plus class="h-4 w-4" /> Agregar cuenta</Button></template>
        <ul v-if="person.accounts.length" class="divide-y divide-harbor-gray/60">
          <li v-for="a in person.accounts" :key="a.id" class="flex items-center justify-between gap-3 py-2 text-sm">
            <div>
              <p>{{ a.bank }} · {{ ACCOUNT_TYPE_LABELS[a.accountType] ?? a.accountType }} · <span class="font-mono">{{ a.accountNumber }}</span></p>
              <p class="text-xs text-harbor-black/50">{{ a.contracts.length ? `Recibe el giro de CTO ${ctoList(a.contracts)}` : 'Ningún contrato la usa' }}</p>
            </div>
            <div class="flex shrink-0 gap-1">
              <Button variant="ghost" size="sm" @click="editAccount(a)"><Pencil class="h-4 w-4" /> Corregir</Button>
              <Button variant="ghost" size="sm" :disabled="!!a.contracts.length" :title="a.contracts.length ? 'Primero asígnales otra cuenta a sus contratos' : undefined" @click="askRemove(a)"><Trash2 class="h-4 w-4" /> Eliminar</Button>
            </div>
          </li>
        </ul>
        <p v-else class="text-sm text-harbor-black/50">Sin cuentas registradas.</p>
      </ContractsOverviewSection>

      <ContractsPersonEditDialog v-model:open="editOpen" :person="person" full @saved="onEdited" />
      <ContractsAccountDialog v-model:open="accountOpen" :person-id="person.id" :account="account" @saved="load" />
      <ContractsFormDialog
        v-model:open="removeOpen"
        title="Eliminar cuenta"
        :description="account ? `${account.bank} · ${account.accountNumber}. Ningún contrato la usa.` : ''"
        confirm-label="Eliminar cuenta"
        destructive
        :busy="removal.busy.value"
        :error="removal.error.value"
        @submit="remove"
      />
    </template>
  </div>
</template>

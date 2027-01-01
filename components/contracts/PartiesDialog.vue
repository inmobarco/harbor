<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import {
  PERSON_FIELD_KEYS,
  emptyPersonDraft,
  partiesChanges,
  payeeWarnings,
  personDraftFrom,
  repeatedDocuments,
  validateParties,
  type PartiesBefore,
  type PartiesDraft,
} from '~/lib/contracts'
import { scrollToFirstError } from '~/lib/scrollToError'
import { MAX_CO_DEBTORS, MAX_OWNERS, type LeasePersonDraft, type OverviewLease, type OverviewOwner } from '~/types/contract'

/** Quienes firman un lado: arrendatario y codeudores, o propietarios y apoderado. */
const props = defineProps<{ open: boolean, contract: OverviewLease | OverviewOwner }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved', warnings: string[]): void }>()

const { updateSide } = useContracts()
const { busy, error, fieldErrors, failure, reset, check, run, unplaced } = useContractAction()

const owner = computed(() => ('parties' in props.contract ? props.contract : null))
const side = computed(() => (owner.value ? 'owner' as const : 'lease' as const))
const listKey = computed(() => (owner.value ? 'owners' : 'co_debtors'))
const max = computed(() => (owner.value ? MAX_OWNERS : MAX_CO_DEBTORS))
const noun = computed(() => (owner.value ? 'Propietario' : 'Codeudor'))

const before = ref<PartiesBefore>({ tenant: null, others: [], attorney: null })
const draft = reactive<PartiesDraft>({ tenant: null, others: [], attorney: null })
/** Lo escrito del apoderado, por si se apaga y se vuelve a encender el interruptor. */
let attorneyDraft: LeasePersonDraft | null = null
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  const c = props.contract
  before.value = 'parties' in c
    ? { tenant: null, others: c.parties.filter(p => p.role === 'owner'), attorney: c.parties.find(p => p.role === 'attorney') ?? null }
    : { tenant: c.tenant, others: c.coDebtors, attorney: null }
  // Un importado puede no tener arrendatario: se ofrece escribirlo
  draft.tenant = 'parties' in c ? null : c.tenant ? personDraftFrom(c.tenant) : emptyPersonDraft()
  draft.others = before.value.others.map(personDraftFrom)
  draft.attorney = before.value.attorney ? personDraftFrom(before.value.attorney) : null
  attorneyDraft = draft.attorney
}, { immediate: true })

const hasAttorney = computed({
  get: () => draft.attorney !== null,
  set: (on: boolean) => {
    if (on) draft.attorney = attorneyDraft ?? (attorneyDraft = emptyPersonDraft())
    else draft.attorney = null
    fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.startsWith('attorney')))
  },
})

const duplicates = computed(() => repeatedDocuments([...(draft.tenant ? [draft.tenant] : []), ...draft.others, ...(draft.attorney ? [draft.attorney] : [])]))
const shown = computed(() => new Set([
  listKey.value,
  'tenant', ...PERSON_FIELD_KEYS.map(k => `tenant.${k}`),
  ...draft.others.flatMap((_, i) => [`${listKey.value}.${i}`, ...PERSON_FIELD_KEYS.map(k => `${listKey.value}.${i}.${k}`)]),
  ...(draft.attorney ? ['attorney', ...PERSON_FIELD_KEYS.map(k => `attorney.${k}`)] : []),
]))

const { conflicts, open: conflictOpen, receive, resolve } = useNameConflicts(
  (c) => {
    if (c.role === 'tenant') return draft.tenant ?? undefined
    if (c.role === 'attorney') return draft.attorney ?? undefined
    return draft.others[c.position - 1]
  },
  () => save(),
)

const body = ref<HTMLElement | null>(null)
async function save() {
  if (!check(validateParties(before.value, draft, side.value))) return scrollToFirstError(body.value)
  const changes = partiesChanges(before.value, draft, side.value)
  if (!Object.keys(changes).length) return emit('update:open', false)
  const saved = await run(() => updateSide(side.value, props.contract.id, changes))
  if (saved) {
    emit('saved', owner.value ? payeeWarnings(owner.value.payees, draft.others) : [])
    emit('update:open', false)
  } else if (receive(failure.value)) error.value = null
  else scrollToFirstError(body.value)
}

function remove(index: number) {
  draft.others.splice(index, 1)
  // Los indices de los errores ya no corresponden
  fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.startsWith(listKey.value)))
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    wide
    :title="owner ? 'Editar propietarios y apoderado' : 'Editar arrendatario y codeudores'"
    description="Agrega, quita o cambia personas en este contrato. El celular y el correo de un tercero registrado cambian en todos sus contratos."
    confirm-label="Guardar personas"
    :busy="busy"
    :error="error"
    :error-items="unplaced(k => shown.has(k))"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <div ref="body" class="space-y-3">
      <ContractsLeasePersonFields v-if="draft.tenant" :person="draft.tenant" title="Arrendatario" error-prefix="tenant" id-prefix="pt-tenant" :errors="fieldErrors" :duplicate="duplicates.has(draft.tenant.localId)" :disabled="busy" />
      <ContractsLeasePersonFields
        v-for="(p, i) in draft.others"
        :key="p.localId"
        :person="p"
        :title="draft.others.length > 1 ? `${noun} ${i + 1}` : noun"
        :error-prefix="`${listKey}.${i}`"
        :id-prefix="`pt-${p.localId}`"
        :errors="fieldErrors"
        :duplicate="duplicates.has(p.localId)"
        :removable="!owner || draft.others.length > 1"
        :disabled="busy"
        :owner="!!owner"
        @remove="remove(i)"
      />
      <p v-if="fieldErrors[listKey]" class="text-xs text-harbor-error" role="alert">{{ fieldErrors[listKey] }}</p>
      <Button v-if="draft.others.length < max" type="button" variant="outline" size="sm" @click="draft.others.push(emptyPersonDraft())">
        <Plus class="h-4 w-4" /> Agregar {{ noun.toLowerCase() }}
      </Button>
      <template v-if="owner">
        <label class="flex w-fit items-center gap-2 pt-2 text-sm text-harbor-black">
          <input v-model="hasAttorney" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark" :disabled="busy">
          El propietario actúa por medio de apoderado
        </label>
        <p v-if="before.attorney && !draft.attorney" class="text-xs text-amber-700">Al guardar se quita el apoderado {{ [before.attorney.firstNames, before.attorney.lastNames].filter(Boolean).join(' ') }}.</p>
        <ContractsLeasePersonFields
          v-if="draft.attorney"
          :person="draft.attorney"
          title="Apoderado"
          error-prefix="attorney"
          id-prefix="pt-attorney"
          :errors="fieldErrors"
          :duplicate="duplicates.has(draft.attorney.localId)"
          :disabled="busy"
          owner
        />
      </template>
    </div>
    <template #notice>
      <ContractsNameConflictDialog v-model:open="conflictOpen" :conflicts="conflicts" @use-stored="c => resolve(c, c.stored)" @corrected="resolve" />
    </template>
  </ContractsFormDialog>
</template>

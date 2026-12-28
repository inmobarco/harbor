<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import {
  ContractApiError,
  applyStoredPerson,
  describeFieldKey,
  emptyPersonDraft,
  normalizeIdNumber,
  personPatch,
} from '~/lib/contracts'
import { CONTRACT_ID_TYPES, type ContractPerson } from '~/types/contract'

/**
 * Corrige nombre, tipo de persona o documento de un tercero guardado
 * (PATCH /staff/persons/{id}). Es la unica via para hacerlo: el formulario
 * del contrato no los cambia. Los contratos ya generados no cambian.
 * El contacto no se edita aqui: lo actualiza el contrato al guardarse.
 */
const props = defineProps<{
  open: boolean
  person: ContractPerson | null
  /** Nombre a proponer (p. ej. el enviado en un conflicto de nombre). */
  suggestedNames?: { firstNames: string, lastNames: string | null } | null
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', person: ContractPerson): void
}>()

const { updatePerson } = useContractRecords()

const form = reactive(emptyPersonDraft())
const saving = ref(false)
const error = ref<string | null>(null)
const errorLines = ref<string[]>([])
const localErrors = ref<Record<string, string>>({})

watch(() => [props.open, props.person] as const, ([isOpen, person]) => {
  if (!isOpen || !person) return
  applyStoredPerson(form, person)
  if (props.suggestedNames) {
    form.firstNames = props.suggestedNames.firstNames
    form.lastNames = props.suggestedNames.lastNames ?? ''
  }
  error.value = null
  errorLines.value = []
  localErrors.value = {}
}, { immediate: true })

const legal = computed(() => form.kind === 'legal')

function setKind(kind: 'natural' | 'legal') {
  form.kind = kind
  if (kind === 'legal') form.idType = 'NIT'
}

function validate(): boolean {
  const e: Record<string, string> = {}
  if (!form.firstNames.trim()) e.first_names = legal.value ? 'La razón social es obligatoria' : 'Los nombres son obligatorios'
  if (!legal.value && !form.lastNames.trim()) e.last_names = 'Los apellidos son obligatorios'
  if (!normalizeIdNumber(form.idType, form.idNumber)) e.id_number = 'Documento inválido para su tipo'
  if (legal.value && form.idCheckDigit.trim() && !/^\d$/.test(form.idCheckDigit.trim())) e.id_check_digit = 'Un solo dígito'
  localErrors.value = e
  return !Object.keys(e).length
}

async function save() {
  if (!props.person || saving.value || !validate()) return
  // Solo identidad: el contacto lo maneja el formulario del contrato
  const changes = personPatch(props.person, form)
  for (const k of ['phone', 'email', 'emergency_contact_name', 'emergency_contact_phone']) delete changes[k]
  if (!Object.keys(changes).length) {
    emit('saved', props.person)
    emit('update:open', false)
    return
  }
  saving.value = true
  error.value = null
  errorLines.value = []
  try {
    const updated = await updatePerson(props.person.id, changes)
    emit('saved', updated)
    emit('update:open', false)
  } catch (e) {
    if (e instanceof ContractApiError) {
      error.value = e.message
      errorLines.value = Object.entries(e.fieldErrors).map(([k, m]) => (k === '_' ? m : `${describeFieldKey(k)}: ${m}`))
    } else {
      error.value = 'No se pudo actualizar el tercero.'
    }
  } finally {
    saving.value = false
  }
}

function onOpenChange(value: boolean) {
  if (!saving.value) emit('update:open', value)
}
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent class="sm:max-w-[560px]">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">Editar tercero</DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">
          Corrige nombre o documento. Los contratos ya generados no cambian: conservan lo que se imprimió.
        </DialogDescription>
      </DialogHeader>

      <form novalidate class="flex flex-col gap-3" @submit.prevent="save">
        <fieldset :disabled="saving" class="grid grid-cols-6 gap-3">
          <div class="col-span-6">
            <div class="inline-flex rounded-lg bg-harbor-surface-gray p-0.5" role="radiogroup" aria-label="Tipo de persona">
              <button
                v-for="k in (['natural', 'legal'] as const)"
                :key="k"
                type="button"
                role="radio"
                :aria-checked="form.kind === k"
                class="rounded-md px-4 py-1.5 text-sm font-semibold transition-colors"
                :class="form.kind === k ? 'bg-harbor-pure-white text-harbor-black shadow-sm' : 'text-harbor-black/60 hover:text-harbor-black'"
                @click="setKind(k)"
              >
                {{ k === 'natural' ? 'Persona natural' : 'Persona jurídica' }}
              </button>
            </div>
          </div>

          <div :class="legal ? 'col-span-6' : 'col-span-3'" class="space-y-1.5">
            <Label for="pe-first" class="text-xs font-semibold text-harbor-black/70">{{ legal ? 'Razón social *' : 'Nombres *' }}</Label>
            <Input id="pe-first" v-model="form.firstNames" autocomplete="off" :class="localErrors.first_names ? 'border-harbor-error' : ''" />
            <p v-if="localErrors.first_names" class="text-xs text-harbor-error">{{ localErrors.first_names }}</p>
          </div>
          <div v-if="!legal" class="col-span-3 space-y-1.5">
            <Label for="pe-last" class="text-xs font-semibold text-harbor-black/70">Apellidos *</Label>
            <Input id="pe-last" v-model="form.lastNames" autocomplete="off" :class="localErrors.last_names ? 'border-harbor-error' : ''" />
            <p v-if="localErrors.last_names" class="text-xs text-harbor-error">{{ localErrors.last_names }}</p>
          </div>

          <div class="col-span-2 space-y-1.5">
            <Label class="text-xs font-semibold text-harbor-black/70">Tipo *</Label>
            <Select v-model="form.idType" :disabled="legal || saving">
              <SelectTrigger aria-label="Tipo de documento"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="t in CONTRACT_ID_TYPES" :key="t" :value="t">{{ t }}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div :class="legal ? 'col-span-3' : 'col-span-4'" class="space-y-1.5">
            <Label for="pe-doc" class="text-xs font-semibold text-harbor-black/70">Número *</Label>
            <Input id="pe-doc" v-model="form.idNumber" autocomplete="off" class="font-mono" :class="localErrors.id_number ? 'border-harbor-error' : ''" />
            <p v-if="localErrors.id_number" class="text-xs text-harbor-error">{{ localErrors.id_number }}</p>
          </div>
          <div v-if="legal" class="col-span-1 space-y-1.5">
            <Label for="pe-dv" class="text-xs font-semibold text-harbor-black/70">DV</Label>
            <Input id="pe-dv" v-model="form.idCheckDigit" autocomplete="off" maxlength="1" inputmode="numeric" class="font-mono" :class="localErrors.id_check_digit ? 'border-harbor-error' : ''" />
            <p v-if="localErrors.id_check_digit" class="text-xs text-harbor-error">{{ localErrors.id_check_digit }}</p>
          </div>
        </fieldset>

        <div v-if="error" class="rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error" role="alert">
          <p class="font-semibold">{{ error }}</p>
          <ul v-if="errorLines.length" class="mt-1 list-disc pl-5">
            <li v-for="(l, i) in errorLines" :key="i">{{ l }}</li>
          </ul>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" :disabled="saving" @click="emit('update:open', false)">Cancelar</Button>
          <Button type="submit" :disabled="saving">
            <Loader2 v-if="saving" class="h-4 w-4 animate-spin" />
            Guardar tercero
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

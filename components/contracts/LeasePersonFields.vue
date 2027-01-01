<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { CheckCircle2, Loader2, Pencil, Trash2, UserPlus, X } from 'lucide-vue-next'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { ContractApiError, applyStoredIdentity, applyStoredPerson, clearPerson, documentKey } from '~/lib/contracts'
import { CONTRACT_ID_TYPES, type ContractPerson, type LeasePersonDraft } from '~/types/contract'

/**
 * Campos de una persona del contrato (arrendatario, codeudor, propietario o
 * apoderado). Edita el objeto recibido en su lugar, como los editores de
 * mantenimiento.
 *
 * Al completar tipo y numero de documento busca el tercero guardado
 * (POST /staff/persons/lookup). Si existe, llena el formulario y deja nombre y
 * documento de solo lectura: se corrigen con "Editar tercero" (PATCH). El
 * contacto sigue editable: el contrato lo actualiza al guardar.
 */
const props = defineProps<{
  person: LeasePersonDraft
  title: string
  /** Prefijo de las llaves de error: "tenant", "co_debtors.0", "owners.0" o "attorney". */
  errorPrefix: string
  /** Prefijo de los id de los inputs, unico en la pagina. */
  idPrefix: string
  errors: Record<string, string>
  /** El documento se repite con otra persona del contrato. */
  duplicate?: boolean
  removable?: boolean
  disabled?: boolean
  /**
   * Propietario o apoderado: celular y correo opcionales, y lugar de expedicion
   * y direccion de notificacion, que se imprimen en su contrato.
   */
  owner?: boolean
}>()

const emit = defineEmits<{ (e: 'remove'): void }>()

const { lookupPerson } = useContractRecords()

type LookupState = 'idle' | 'loading' | 'found' | 'new' | 'error'
const lookupState = ref<LookupState>(props.person.storedId ? 'found' : 'idle')
const lookupError = ref<string | null>(null)
/** Documento de la ultima busqueda, para no repetirla si no cambio. */
let lastKey: string | null = props.person.storedId ? documentKey(props.person) : null
let controller: AbortController | null = null

const locked = computed(() => props.person.storedId !== null)
const legal = computed(() => props.person.kind === 'legal')

onBeforeUnmount(() => controller?.abort())

async function lookup() {
  if (locked.value) return
  const key = documentKey(props.person)
  if (!key) {
    // Documento incompleto o invalido: la validacion lo marcara al enviar
    lookupState.value = 'idle'
    lastKey = null
    return
  }
  if (key === lastKey && lookupState.value !== 'error') return
  lastKey = key

  controller?.abort()
  const ctrl = new AbortController()
  controller = ctrl
  lookupState.value = 'loading'
  lookupError.value = null
  try {
    const found = await lookupPerson(props.person.idType, props.person.idNumber, ctrl.signal)
    if (ctrl.signal.aborted || documentKey(props.person) !== key) return
    if (found) {
      applyStoredPerson(props.person, found)
      lookupState.value = 'found'
    } else {
      lookupState.value = 'new'
    }
  } catch (e) {
    if (ctrl.signal.aborted) return
    lookupState.value = 'error'
    lookupError.value = e instanceof ContractApiError ? e.message : 'No se pudo buscar el tercero'
  }
}

// El padre tambien puede marcarla como guardada (conflicto de nombre resuelto)
watch(() => props.person.storedId, (storedId) => {
  if (storedId !== null) {
    lookupState.value = 'found'
    lastKey = documentKey(props.person)
  } else if (lookupState.value === 'found') {
    lookupState.value = 'idle'
  }
})

// Al cambiar el tipo con un numero ya escrito se vuelve a buscar
watch(() => props.person.idType, () => {
  if (!locked.value && props.person.idNumber.trim()) lookup()
})

function setKind(kind: 'natural' | 'legal') {
  if (locked.value) return
  props.person.kind = kind
  if (kind === 'legal') props.person.idType = 'NIT'
}

/** Suelta el tercero guardado para escribir otro documento. */
function changePerson() {
  controller?.abort()
  clearPerson(props.person)
  lookupState.value = 'idle'
  lookupError.value = null
  lastKey = null
}

// --- Editar tercero --------------------------------------------------------
const editOpen = ref(false)
const editTarget = ref<ContractPerson | null>(null)
const editLoading = ref(false)

/** Se pide el tercero guardado al abrir: el formulario pudo cambiar su contacto. */
async function openEdit() {
  if (!locked.value || editLoading.value) return
  editLoading.value = true
  lookupError.value = null
  try {
    const stored = await lookupPerson(props.person.idType, props.person.idNumber)
    if (!stored) {
      lookupError.value = 'El tercero ya no está registrado con este documento.'
      return
    }
    editTarget.value = stored
    editOpen.value = true
  } catch (e) {
    lookupError.value = e instanceof ContractApiError ? e.message : 'No se pudo cargar el tercero'
  } finally {
    editLoading.value = false
  }
}

/** Solo identidad: el contacto que el admin ya escribio en el formulario se respeta. */
function onEdited(updated: ContractPerson) {
  applyStoredIdentity(props.person, updated)
  lastKey = documentKey(props.person)
  lookupState.value = 'found'
}

function err(field: string): string | undefined {
  return props.errors[`${props.errorPrefix}.${field}`]
}
function inputClass(field: string): string {
  return err(field) ? 'border-harbor-error' : ''
}
const id = (field: string) => `${props.idPrefix}-${field}`

/** Errores de la persona sin campo propio (p. ej. reglas de identidad de la API). */
const personError = computed(() => props.errors[props.errorPrefix])
</script>

<template>
  <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">{{ title }}</h2>
      <div class="flex items-center gap-2">
        <div
          class="inline-flex rounded-lg bg-harbor-surface-gray p-0.5"
          role="radiogroup"
          aria-label="Tipo de persona"
          :class="{ 'opacity-60': locked }"
        >
          <button
            v-for="k in (['natural', 'legal'] as const)"
            :key="k"
            type="button"
            role="radio"
            :aria-checked="person.kind === k"
            :disabled="locked || disabled"
            class="rounded-md px-3 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed"
            :class="person.kind === k ? 'bg-harbor-pure-white text-harbor-black shadow-sm' : 'text-harbor-black/60 hover:text-harbor-black'"
            @click="setKind(k)"
          >
            {{ k === 'natural' ? 'Persona natural' : 'Persona jurídica' }}
          </button>
        </div>
        <button
          v-if="removable"
          type="button"
          class="grid h-8 w-8 place-items-center rounded-lg text-harbor-black/50 hover:bg-harbor-error/10 hover:text-harbor-error disabled:opacity-40"
          :disabled="disabled"
          :aria-label="`Quitar ${title}`"
          @click="emit('remove')"
        >
          <Trash2 class="h-4 w-4" />
        </button>
      </div>
    </div>

    <div class="grid grid-cols-6 gap-3">
      <!-- Documento primero: con el se buscan los datos guardados -->
      <div class="col-span-2 space-y-1.5">
        <Label class="text-xs font-semibold text-harbor-black/70">Tipo de documento *</Label>
        <Select v-model="person.idType" :disabled="locked || legal || disabled">
          <SelectTrigger :class="inputClass('id_type')" aria-label="Tipo de documento">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="t in CONTRACT_ID_TYPES" :key="t" :value="t">{{ t }}</SelectItem>
          </SelectContent>
        </Select>
        <p v-if="err('id_type')" class="text-xs text-harbor-error">{{ err('id_type') }}</p>
      </div>
      <div :class="legal ? 'col-span-3' : 'col-span-4'" class="space-y-1.5">
        <Label :for="id('doc')" class="text-xs font-semibold text-harbor-black/70">Número de documento *</Label>
        <div class="relative">
          <Input
            :id="id('doc')"
            v-model="person.idNumber"
            autocomplete="off"
            class="pr-9 font-mono"
            :class="[inputClass('id_number'), duplicate ? 'border-amber-400' : '']"
            :readonly="locked"
            @change="lookup"
          />
          <Loader2 v-if="lookupState === 'loading'" class="absolute right-3 top-3 h-4 w-4 animate-spin text-harbor-black/40" />
          <CheckCircle2 v-else-if="lookupState === 'found'" class="absolute right-3 top-3 h-4 w-4 text-emerald-600" />
        </div>
        <p v-if="err('id_number')" class="text-xs text-harbor-error">{{ err('id_number') }}</p>
        <p v-else-if="duplicate" class="text-xs text-amber-700">Este documento se repite en el contrato.</p>
      </div>
      <div v-if="legal" class="col-span-1 space-y-1.5">
        <Label :for="id('dv')" class="text-xs font-semibold text-harbor-black/70">DV</Label>
        <Input
          :id="id('dv')"
          v-model="person.idCheckDigit"
          autocomplete="off"
          maxlength="1"
          inputmode="numeric"
          class="font-mono"
          :readonly="locked"
          :class="inputClass('id_check_digit')"
        />
        <p v-if="err('id_check_digit')" class="text-xs text-harbor-error">{{ err('id_check_digit') }}</p>
      </div>

      <!-- Estado de la busqueda -->
      <div v-if="lookupState === 'found'" class="col-span-6 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        <span class="font-semibold">Tercero registrado.</span>
        <span>Nombre y documento se corrigen con «Editar tercero».</span>
        <span class="ml-auto flex gap-3">
          <button type="button" class="inline-flex items-center gap-1 font-bold underline disabled:opacity-50" :disabled="disabled || editLoading" @click="openEdit">
            <Loader2 v-if="editLoading" class="h-3 w-3 animate-spin" /><Pencil v-else class="h-3 w-3" /> Editar tercero
          </button>
          <button type="button" class="inline-flex items-center gap-1 font-bold underline disabled:opacity-50" :disabled="disabled" @click="changePerson">
            <X class="h-3 w-3" /> Cambiar persona
          </button>
        </span>
      </div>
      <p v-else-if="lookupState === 'new'" class="col-span-6 flex items-center gap-1.5 text-xs text-harbor-black/50">
        <UserPlus class="h-3.5 w-3.5" /> Tercero nuevo: se registra al guardar el contrato.
      </p>
      <p v-if="lookupError" class="col-span-6 flex items-center gap-2 text-xs text-harbor-error">
        {{ lookupError }}
        <button v-if="lookupState === 'error'" type="button" class="font-bold underline" @click="lookup">Reintentar</button>
      </p>

      <div :class="legal ? 'col-span-6' : 'col-span-3'" class="space-y-1.5">
        <Label :for="id('first')" class="text-xs font-semibold text-harbor-black/70">{{ legal ? 'Razón social *' : 'Nombres *' }}</Label>
        <Input :id="id('first')" v-model="person.firstNames" autocomplete="off" :readonly="locked" :class="[inputClass('first_names'), locked ? 'bg-harbor-surface-gray/60' : '']" />
        <p v-if="err('first_names')" class="text-xs text-harbor-error">{{ err('first_names') }}</p>
      </div>
      <div v-if="!legal" class="col-span-3 space-y-1.5">
        <Label :for="id('last')" class="text-xs font-semibold text-harbor-black/70">Apellidos *</Label>
        <Input :id="id('last')" v-model="person.lastNames" autocomplete="off" :readonly="locked" :class="[inputClass('last_names'), locked ? 'bg-harbor-surface-gray/60' : '']" />
        <p v-if="err('last_names')" class="text-xs text-harbor-error">{{ err('last_names') }}</p>
      </div>

      <div class="col-span-2 space-y-1.5">
        <Label :for="id('phone')" class="text-xs font-semibold text-harbor-black/70">Celular{{ owner ? '' : ' *' }}</Label>
        <Input :id="id('phone')" v-model="person.phone" type="tel" autocomplete="off" class="font-mono" placeholder="3001234567" :class="inputClass('phone')" />
        <p v-if="err('phone')" class="text-xs text-harbor-error">{{ err('phone') }}</p>
      </div>
      <div class="col-span-4 space-y-1.5">
        <Label :for="id('email')" class="text-xs font-semibold text-harbor-black/70">Correo{{ owner ? '' : ' *' }}</Label>
        <Input :id="id('email')" v-model="person.email" type="email" autocomplete="off" :class="inputClass('email')" />
        <p v-if="err('email')" class="text-xs text-harbor-error">{{ err('email') }}</p>
      </div>

      <template v-if="owner">
        <div class="col-span-4 space-y-1.5">
          <Label :for="id('address')" class="text-xs font-semibold text-harbor-black/70">Dirección de notificación</Label>
          <Input :id="id('address')" v-model="person.address" autocomplete="off" maxlength="255" :class="inputClass('address')" />
          <p v-if="err('address')" class="text-xs text-harbor-error">{{ err('address') }}</p>
        </div>
        <div class="col-span-2 space-y-1.5">
          <Label :for="id('city')" class="text-xs font-semibold text-harbor-black/70">Ciudad</Label>
          <Input :id="id('city')" v-model="person.city" autocomplete="off" maxlength="100" :class="inputClass('city')" />
          <p v-if="err('city')" class="text-xs text-harbor-error">{{ err('city') }}</p>
        </div>
        <div v-if="!legal" class="col-span-3 space-y-1.5">
          <Label :for="id('issue')" class="text-xs font-semibold text-harbor-black/70">Lugar de expedición</Label>
          <Input :id="id('issue')" v-model="person.idIssuePlace" autocomplete="off" maxlength="100" placeholder="Medellín" :class="inputClass('id_issue_place')" />
          <p v-if="err('id_issue_place')" class="text-xs text-harbor-error">{{ err('id_issue_place') }}</p>
        </div>
        <p class="text-xs text-harbor-black/50" :class="legal ? 'col-span-6 -mt-1' : 'col-span-3 self-end pb-2'">
          Opcionales: se imprimen en el contrato si están. Vaciarlos aquí no borra lo guardado.
        </p>
      </template>

      <div class="col-span-4 space-y-1.5">
        <Label :for="id('ec-name')" class="text-xs font-semibold text-harbor-black/70">Contacto de emergencia (opcional)</Label>
        <Input :id="id('ec-name')" v-model="person.emergencyContactName" autocomplete="off" :class="inputClass('emergency_contact_name')" />
        <p v-if="err('emergency_contact_name')" class="text-xs text-harbor-error">{{ err('emergency_contact_name') }}</p>
      </div>
      <div class="col-span-2 space-y-1.5">
        <Label :for="id('ec-phone')" class="text-xs font-semibold text-harbor-black/70">Celular de emergencia</Label>
        <Input :id="id('ec-phone')" v-model="person.emergencyContactPhone" type="tel" autocomplete="off" class="font-mono" :class="inputClass('emergency_contact_phone')" />
        <p v-if="err('emergency_contact_phone')" class="text-xs text-harbor-error">{{ err('emergency_contact_phone') }}</p>
      </div>

      <p v-if="personError" class="col-span-6 text-xs text-harbor-error">{{ personError }}</p>
    </div>

    <ContractsPersonEditDialog v-model:open="editOpen" :person="editTarget" @saved="onEdited" />
  </section>
</template>

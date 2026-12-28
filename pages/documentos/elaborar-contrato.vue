<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, Building2, FilePlus2, Link2, Loader2, User } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatDateOnly } from '~/lib/contracts'
import { CONTRACT_SIDE_LABELS, type ContractOverview, type ContractSide, type PropertyRecord, type SelectOption } from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

// Crear un contrato: de que lado es y si es nuevo o completa uno que ya existe.
// Lo elegido va en la URL (?lado=&modo=&completa=): se puede recargar y enlazar.

definePageMeta({ layout: 'default' })

const route = useRoute()
const { getOverview, listPartial } = useContracts()
const { fetchComplexes, fetchPropertyTypes, fetchAdvisors, getProperty } = useContractRecords()

/** Antes se corregia aqui con ?id=: ahora cada seccion se edita en la ficha. */
if (route.query.id) await navigateTo(`/documentos/contratos/${route.query.id}`, { replace: true })

const side = computed<ContractSide | null>(() =>
  route.query.lado === 'propietario' ? 'owner' : route.query.lado === 'arrendatario' ? 'lease' : null)
const completeId = computed(() => {
  const n = Number(route.query.completa)
  return Number.isInteger(n) && n > 0 ? n : null
})
const picking = computed(() => !!side.value && !completeId.value && route.query.modo === 'completar')
const isNew = computed(() => !!side.value && !completeId.value && route.query.modo === 'nuevo')

const other = computed<ContractSide>(() => (side.value === 'owner' ? 'lease' : 'owner'))

function go(query: Record<string, string | number>) {
  return navigateTo({ path: route.path, query })
}
const sideParam = (s: ContractSide) => (s === 'owner' ? 'propietario' : 'arrendatario')

// --- Datos del formulario ----------------------------------------------------
const complexes = ref<ResidentialComplex[]>([])
const propertyTypes = ref<SelectOption[]>([])
const advisors = ref<SelectOption[]>([])
/** Contrato que se completa, con su inmueble. */
const source = ref<ContractOverview | null>(null)
const property = ref<PropertyRecord | null>(null)
/** El contrato del otro lado ya existe, sin conectar. */
const match = ref<ContractOverview | null>(null)
const ignoreMatch = ref(false)
const blocked = ref<string | null>(null)
const ready = ref(false)
/** Cambia para empezar otro formulario en blanco. */
const formKey = ref(0)
const { busy, error, run } = useContractAction()

async function loadCatalogs() {
  if (complexes.value.length) return
  ;[complexes.value, propertyTypes.value, advisors.value] = await Promise.all([fetchComplexes(), fetchPropertyTypes(), fetchAdvisors()])
}

/** Por que ese contrato no se puede completar, o null. */
function whyNot(contract: NonNullable<ContractOverview['lease'] | ContractOverview['owner']>, overview: ContractOverview): string | null {
  if (contract.status === 'terminated') return `El contrato ${contract.cto} ya terminó: no se le puede agregar el otro lado.`
  if (side.value === 'owner' && overview.owner) return `El contrato ${contract.cto} ya tiene contrato de propietario.`
  return null
}

let loadSeq = 0
async function load() {
  const seq = ++loadSeq
  ready.value = false
  source.value = property.value = match.value = null
  ignoreMatch.value = false
  blocked.value = null
  const id = completeId.value
  if (!side.value || (!id && !isNew.value)) return
  const loaded = await run(async () => {
    if (!id) {
      await loadCatalogs()
      return {}
    }
    const [overview] = await Promise.all([getOverview(id), loadCatalogs()])
    const contract = overview[other.value]
    if (!contract || contract.id !== id) return { blocked: `Ese contrato no es de ${CONTRACT_SIDE_LABELS[other.value].toLowerCase()}.` }
    const reason = whyNot(contract, overview)
    if (reason) return { blocked: reason }
    const [record, partials] = await Promise.all([getProperty(contract.propertyId), listPartial(side.value!, contract.cto, 50, 0)])
    const matchId = partials.find(p => p.id === id)?.match?.id
    return { source: overview, property: record, match: matchId ? await getOverview(matchId) : null }
  })
  if (seq !== loadSeq || !loaded) return
  source.value = loaded.source ?? null
  property.value = loaded.property ?? null
  match.value = loaded.match ?? null
  blocked.value = loaded.blocked ?? null
  ready.value = true
}
watch([side, completeId, isNew], load, { immediate: true })

const connect = computed(() => {
  if (!match.value || ignoreMatch.value) return null
  const lease = source.value?.lease && side.value === 'owner' ? source.value.lease : match.value.lease
  const owner = side.value === 'owner' ? match.value.owner : source.value?.owner
  return lease && owner ? { lease, owner } : null
})

/** El contrato que se completa sigue vigente, pero ya tiene fecha de terminacion. */
const ending = computed(() => {
  const c = source.value?.[other.value]
  return c?.terminatedOn ? `El contrato ${c.cto} termina el ${formatDateOnly(c.terminatedOn)}.` : null
})

const title = computed(() => {
  if (!side.value) return 'Elaborar contrato'
  return side.value === 'owner' ? 'Contrato de propietario' : 'Contrato de arrendatario'
})
const subtitle = computed(() => {
  if (!side.value) return 'Cada inmueble tiene dos contratos conectados: el del propietario y el del arrendatario. Se crea un lado a la vez.'
  return side.value === 'owner'
    ? 'Contrato, propietarios, inmueble y cuentas en una sola operación. Si algo falla no se guarda nada.'
    : 'Contrato de arrendamiento y carta de presentación del arrendatario, en Word y PDF.'
})

const SIDES = [
  { side: 'owner' as const, icon: Building2, text: 'Canon, comisión, cuentas de giro' },
  { side: 'lease' as const, icon: User, text: 'Arrendatario, codeudores, contrato y carta' },
]
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
        <h1 class="text-2xl font-bold text-harbor-black">{{ title }}</h1>
        <p class="mt-0.5 text-sm text-harbor-black/50">{{ subtitle }}</p>
      </div>
      <NuxtLink :to="side ? route.path : '/documentos/contratos'" class="inline-flex items-center gap-1 text-sm font-semibold text-harbor-blue-dark hover:underline">
        <ArrowLeft class="h-4 w-4" /> {{ side ? 'Empezar de nuevo' : 'Contratos elaborados' }}
      </NuxtLink>
    </div>

    <!-- 1. De que lado -->
    <section v-if="!side" class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
      <h2 class="mb-3 text-base font-bold text-harbor-black">¿De quién es el contrato?</h2>
      <div class="grid grid-cols-2 gap-3">
        <button v-for="s in SIDES" :key="s.side" type="button" class="flex items-center gap-3 rounded-lg border border-harbor-gray p-4 text-left hover:border-harbor-blue-dark hover:bg-harbor-blue/5" @click="go({ lado: sideParam(s.side) })">
          <component :is="s.icon" class="h-6 w-6 shrink-0 text-harbor-blue-dark" />
          <span>
            <span class="block font-bold text-harbor-black">{{ CONTRACT_SIDE_LABELS[s.side] }}</span>
            <span class="block text-xs text-harbor-black/60">{{ s.text }}</span>
          </span>
        </button>
      </div>
    </section>

    <!-- 2. Nuevo o completa uno -->
    <section v-else-if="!picking && !isNew && !completeId" class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
      <h2 class="mb-3 text-base font-bold text-harbor-black">¿Es nuevo o completa uno que ya existe?</h2>
      <div class="grid grid-cols-2 gap-3">
        <button type="button" class="flex items-center gap-3 rounded-lg border border-harbor-gray p-4 text-left hover:border-harbor-blue-dark hover:bg-harbor-blue/5" @click="go({ lado: sideParam(side!), modo: 'nuevo' })">
          <FilePlus2 class="h-6 w-6 shrink-0 text-harbor-blue-dark" />
          <span>
            <span class="block font-bold text-harbor-black">Es nuevo</span>
            <span class="block text-xs text-harbor-black/60">Aún no existe ninguno de los dos lados</span>
          </span>
        </button>
        <button type="button" class="flex items-center gap-3 rounded-lg border border-harbor-gray p-4 text-left hover:border-harbor-blue-dark hover:bg-harbor-blue/5" @click="go({ lado: sideParam(side!), modo: 'completar' })">
          <Link2 class="h-6 w-6 shrink-0 text-harbor-blue-dark" />
          <span>
            <span class="block font-bold text-harbor-black">Completa uno que ya existe</span>
            <span class="block text-xs text-harbor-black/60">Ya está el contrato de {{ CONTRACT_SIDE_LABELS[other].toLowerCase() }}</span>
          </span>
        </button>
      </div>
    </section>

    <ContractsPartialPicker v-else-if="picking" :key="side!" :missing="side!" @select="id => go({ lado: sideParam(side!), completa: id })" />

    <template v-else>
      <div v-if="busy" class="flex items-center gap-3 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-6 text-sm text-harbor-black/60" role="status">
        <Loader2 class="h-5 w-5 animate-spin" /> Cargando…
      </div>
      <ContractsNotice v-else-if="error" tone="error" :title="error">
        <button type="button" class="font-bold underline" @click="load">Reintentar</button>
      </ContractsNotice>
      <ContractsNotice v-else-if="blocked" tone="warning" :title="blocked">
        <NuxtLink v-if="completeId" :to="`/documentos/contratos/${completeId}`" class="font-bold underline">Ver la ficha</NuxtLink>
      </ContractsNotice>
      <template v-else-if="ready">
        <ContractsNotice v-if="ending" tone="info" :title="ending" />
        <ContractsConnectPanel v-if="connect" :lease="connect.lease" :owner="connect.owner">
          <Button variant="ghost" @click="ignoreMatch = true">Crear otro contrato</Button>
        </ContractsConnectPanel>
        <ContractsOwnerForm
          v-else-if="side === 'owner'"
          :key="`o${formKey}`"
          :lease="source?.lease ?? null"
          :property="property"
          :complexes="complexes"
          :property-types="propertyTypes"
          :advisors="advisors"
        />
        <ContractsLeaseForm
          v-else
          :key="`l${formKey}`"
          :owner="source?.owner ?? null"
          :property="property"
          :complexes="complexes"
          :advisors="advisors"
          @again="completeId ? go({}) : formKey++"
        />
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, Ban, CalendarPlus, CalendarX, Loader2, Pencil, Plus, RefreshCw } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { ContractApiError, unitLabel } from '~/lib/contracts'
import type { ContractOverview, PropertyRecord } from '~/types/contract'

// Ficha del contrato: inmueble, parte propietaria y parte arrendataria. El id
// puede ser el de cualquiera de los dos; el lado que falta se ofrece crear.
// Habeas Data: trae datos personales y cuentas bancarias; vive solo en esta
// pagina (sin store ni almacenamiento del navegador) y no se escribe en consola.

definePageMeta({ layout: 'default' })

const route = useRoute()
const { getOverview } = useContracts()
const { getProperty } = useContractRecords()

const data = ref<ContractOverview | null>(null)
const property = ref<PropertyRecord | null>(null)
const loading = ref(false)
const loadError = ref<string | null>(null)
const notFound = ref(false)
/** Avisos de la ultima operacion. */
const warnings = ref<string[]>([])
let requestSeq = 0

const contractId = computed(() => {
  const n = Number(route.params.id)
  return Number.isInteger(n) && n > 0 ? n : null
})

async function load() {
  const id = contractId.value
  const seq = ++requestSeq
  loadError.value = null
  notFound.value = !id
  if (!id) return
  loading.value = true
  try {
    const overview = await getOverview(id)
    const propertyId = (overview.owner ?? overview.lease)?.propertyId
    const record = propertyId ? await getProperty(propertyId) : null
    if (seq !== requestSeq) return
    data.value = overview
    property.value = record
  } catch (e) {
    if (seq !== requestSeq) return
    if (e instanceof ContractApiError && e.status === 404) notFound.value = true
    else loadError.value = e instanceof ContractApiError ? e.message : 'No se pudo cargar la ficha del contrato'
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(contractId, () => {
  data.value = null
  property.value = null
  warnings.value = []
  load()
}, { immediate: true })

/** Tras guardar algo: se vuelve a pedir la ficha, con los calculos de la API. */
function onChanged(messages: string[] = []) {
  warnings.value = messages
  return load()
}

const lease = computed(() => data.value?.lease ?? null)
const owner = computed(() => data.value?.owner ?? null)
const main = computed(() => lease.value ?? owner.value)

/** Los otros arrendatarios que ha tenido el propietario. */
const otherLeases = computed(() => owner.value?.leases.filter(l => l.id !== lease.value?.id) ?? [])
/** Con fecha de terminacion futura el propietario sigue vigente. */
const canAddLease = computed(() => !!owner.value && owner.value.status !== 'terminated' && owner.value.leases.every(l => l.terminatedOn))

// --- "No pagar" --------------------------------------------------------------
const holdOpen = ref(false)
const holdMode = ref<'save' | 'release'>('save')
function openHold(mode: 'save' | 'release') {
  holdMode.value = mode
  holdOpen.value = true
}

const renewOpen = ref(false)
const canRenew = computed(() => !!lease.value?.nextRenewal || !!owner.value?.nextRenewal)

const terminateOpen = ref(false)
const hasTermination = computed(() => [lease.value, owner.value].some(c => c?.endingNoticeOn || c?.terminatedOn))
const propertyOpen = ref(false)
const generalOpen = ref(false)

const createLink = (side: 'propietario' | 'arrendatario', id: number) => ({ path: '/documentos/elaborar-contrato', query: { lado: side, completa: id } })
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink to="/documentos/contratos" class="inline-flex w-fit items-center gap-1 text-xs font-semibold text-harbor-black/50 hover:text-harbor-black">
      <ArrowLeft class="h-3.5 w-3.5" /> Contratos elaborados
    </NuxtLink>

    <div v-if="notFound" class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-6 py-10 text-center">
      <p class="font-semibold text-harbor-black">Este contrato no existe.</p>
      <Button class="mt-4" size="sm" as-child><NuxtLink to="/documentos/contratos">Volver al listado</NuxtLink></Button>
    </div>
    <div v-else-if="loading && !data" class="flex justify-center py-16 text-harbor-black/50" role="status">
      <Loader2 class="h-6 w-6 animate-spin" />
    </div>
    <ContractsNotice v-else-if="loadError && !data" tone="error" :title="loadError">
      <button type="button" class="font-bold underline" @click="load">Reintentar</button>
    </ContractsNotice>

    <template v-else-if="main">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Ficha del contrato</p>
          <h1 class="font-mono text-2xl font-bold text-harbor-black">CTO {{ main.contractNumber }}</h1>
          <p class="mt-0.5 text-sm text-harbor-black/60">{{ unitLabel(main) }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" :disabled="loading" aria-label="Actualizar" title="Actualizar" @click="load">
            <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          </Button>
          <Button variant="outline" size="sm" @click="terminateOpen = true"><CalendarX class="h-4 w-4" /> {{ hasTermination ? 'Editar terminación' : 'Terminar' }}</Button>
          <Button v-if="canRenew" size="sm" @click="renewOpen = true"><CalendarPlus class="h-4 w-4" /> Renovar</Button>
        </div>
      </div>

      <ContractsNotice v-if="loadError" tone="error" :title="loadError" />
      <ContractsNotice v-if="warnings.length" tone="warning" title="Guardado, con avisos" :items="warnings" />

      <ContractsOverviewHoldBanner v-if="owner?.paymentHold" :hold="owner.paymentHold" :last-payout="owner.lastPayout" @edit="openHold('save')" @release="openHold('release')" />

      <ContractsOverviewPropertyCard v-if="property" :property="property">
        <template #actions>
          <Button variant="outline" size="sm" @click="generalOpen = true"><Pencil class="h-4 w-4" /> Datos comunes</Button>
          <Button variant="outline" size="sm" @click="propertyOpen = true"><Pencil class="h-4 w-4" /> Corregir inmueble</Button>
        </template>
      </ContractsOverviewPropertyCard>

      <ContractsOverviewSideHeader title="Parte propietaria" :contract="owner">
        <Button v-if="owner && !owner.paymentHold" variant="outline" size="sm" @click="openHold('save')"><Ban class="h-4 w-4" /> No pagar</Button>
      </ContractsOverviewSideHeader>
      <ContractsOverviewOwnerSide v-if="owner" :key="owner.id" :owner="owner" @changed="onChanged" />
      <div v-else-if="lease" class="rounded-xl border border-dashed border-harbor-gray bg-harbor-pure-white px-6 py-8 text-center">
        <p class="text-sm text-harbor-black/60">Falta el contrato de propietario.</p>
        <Button v-if="lease.status !== 'terminated'" class="mt-3" size="sm" as-child>
          <NuxtLink :to="createLink('propietario', lease.id)"><Plus class="h-4 w-4" /> Agregar propietario</NuxtLink>
        </Button>
        <p v-else class="mt-1 text-xs text-harbor-black/50">El arrendatario ya terminó: no se puede agregar.</p>
      </div>

      <ContractsOverviewSideHeader title="Parte arrendataria" :contract="lease">
        <Button v-if="canAddLease && owner && lease" variant="outline" size="sm" as-child>
          <NuxtLink :to="createLink('arrendatario', owner.id)"><Plus class="h-4 w-4" /> Nuevo arrendatario</NuxtLink>
        </Button>
      </ContractsOverviewSideHeader>
      <p v-if="otherLeases.length" class="text-sm text-harbor-black/60">
        Otros arrendatarios de este propietario:
        <template v-for="(l, i) in otherLeases" :key="l.id">
          <template v-if="i">, </template>
          <NuxtLink :to="`/documentos/contratos/${l.id}`" class="font-mono font-semibold text-harbor-blue-dark hover:underline">{{ l.cto }}</NuxtLink>
        </template>
      </p>
      <ContractsOverviewLeaseSide v-if="lease" :key="lease.id" :lease="lease" @changed="onChanged" />
      <div v-else-if="owner" class="rounded-xl border border-dashed border-harbor-gray bg-harbor-pure-white px-6 py-8 text-center">
        <p class="text-sm text-harbor-black/60">Falta el contrato de arrendatario.</p>
        <Button v-if="canAddLease" class="mt-3" size="sm" as-child>
          <NuxtLink :to="createLink('arrendatario', owner.id)"><Plus class="h-4 w-4" /> Agregar arrendatario</NuxtLink>
        </Button>
      </div>

      <ContractsPropertyDialog v-model:open="propertyOpen" :property="property" @saved="onChanged()" />
      <ContractsGeneralDialog v-if="property" v-model:open="generalOpen" :contract="main" :property="property" @saved="onChanged()" />
      <ContractsTerminationDialog v-model:open="terminateOpen" :lease="lease" :owner="owner" @saved="onChanged()" />
      <ContractsRenewDialog v-model:open="renewOpen" :lease="lease" :owner="owner" @saved="onChanged" />
      <ContractsHoldDialog v-if="owner" v-model:open="holdOpen" :owner="owner" :mode="holdMode" @saved="onChanged()" />
    </template>
  </div>
</template>

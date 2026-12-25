<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, Download, Loader2, Pencil, RefreshCw } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import {
  CONTRACT_STATUS_CLASSES,
  ContractApiError,
  computeOwnerPayout,
  formatCop,
  formatDateOnly,
  formatDateTime,
  formatDocument,
  formatPct,
  formatPeriod,
  personName,
} from '~/lib/contracts'
import {
  CONTRACT_STATUS_LABELS,
  PAYOUT_STATUS_LABELS,
  type AdjustmentDirection,
  type ContractOverview,
  type ContractPersonFull,
} from '~/types/contract'

// Ficha completa de un contrato, solo lectura (GET /staff/contracts/{id}/overview).
// Para corregir se usa elaborar-contrato?id=. Habeas Data: la respuesta trae
// datos personales y cuentas bancarias; vive solo en esta pagina (sin store
// ni almacenamiento del navegador) y no se escribe en consola.

definePageMeta({ layout: 'default' })

const route = useRoute()
const { getOverview } = useContracts()

const data = ref<ContractOverview | null>(null)
const loading = ref(false)
const loadError = ref<string | null>(null)
const notFound = ref(false)
let requestSeq = 0

const contractId = computed(() => {
  const n = Number(route.params.id)
  return Number.isInteger(n) && n > 0 ? n : null
})

async function load() {
  const id = contractId.value
  const seq = ++requestSeq
  loadError.value = null
  notFound.value = false
  if (!id) {
    data.value = null
    notFound.value = true
    return
  }
  loading.value = true
  try {
    const result = await getOverview(id)
    if (seq === requestSeq) data.value = result
  } catch (e) {
    if (seq !== requestSeq) return
    if (e instanceof ContractApiError && e.status === 404) {
      data.value = null
      notFound.value = true
    } else {
      loadError.value = e instanceof ContractApiError ? e.message : 'No se pudo cargar la ficha del contrato'
    }
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(contractId, () => {
  data.value = null
  load()
}, { immediate: true })

const lease = computed(() => data.value?.lease ?? null)
const owner = computed(() => data.value?.owner ?? null)

// --- Presentacion ------------------------------------------------------------
interface Field {
  label: string
  value: string
  mono?: boolean
  wide?: boolean
}

function text(v: string | number | null | undefined): string {
  return v === null || v === undefined || v === '' ? '—' : String(v)
}

/** Fin del periodo en curso con los dias que faltan. */
function periodEnd(end: string | null, days: number | null): string {
  if (!end) return '—'
  if (days === null) return formatDateOnly(end)
  if (days === 0) return `${formatDateOnly(end)} (hoy)`
  return `${formatDateOnly(end)} (${days > 0 ? `faltan ${days} días` : `hace ${-days} días`})`
}

const unitLabel = computed(() => {
  const l = lease.value
  if (!l) return ''
  return [l.residentialComplexName ?? l.unitName, l.apartment].filter(Boolean).join(' · ')
})

const propertyFields = computed<Field[]>(() => {
  const l = lease.value
  if (!l) return []
  const fields: Field[] = [
    { label: 'Conjunto', value: text(l.residentialComplexName) },
    { label: 'Apartamento', value: text(l.apartment), mono: true },
    { label: 'Dirección', value: text(l.address), wide: true },
    { label: 'Ciudad', value: text(l.city) },
    { label: 'Tipo de inmueble', value: text(l.propertyTypeName) },
    { label: 'Parqueadero', value: text(l.parking), mono: true },
    { label: 'Cuarto útil', value: text(l.storageRoom), mono: true },
    { label: 'Contrato EPM', value: text(l.epmContractNumber), mono: true },
    { label: 'Código Wasi', value: text(l.wasiPropertyId), mono: true },
  ]
  if (l.unitName && l.unitName !== l.residentialComplexName) {
    fields.splice(1, 0, { label: 'Unidad (nombre original)', value: l.unitName })
  }
  return fields
})

const leaseFields = computed<Field[]>(() => {
  const l = lease.value
  if (!l) return []
  return [
    { label: 'Canon', value: formatCop(l.rentAmount) },
    { label: 'Día de pago', value: text(l.cutoffDay) },
    { label: 'Inicio', value: formatDateOnly(l.startDate) },
    { label: 'Plazo', value: `${l.termMonths} ${l.termMonths === 1 ? 'mes' : 'meses'}` },
    { label: 'Fin del plazo inicial', value: formatDateOnly(l.endDate) },
    { label: 'Fin del periodo en curso', value: periodEnd(l.currentPeriodEnd, l.daysToPeriodEnd) },
    { label: 'Inicio de la terminación', value: formatDateOnly(l.endingNoticeOn) },
    { label: 'Terminación', value: formatDateOnly(l.terminatedOn) },
    { label: 'Aseguradora', value: text(l.insurer) },
    { label: 'Número de estudio', value: text(l.insuranceStudyNumber), mono: true },
    {
      label: 'Depósito de seguridad',
      value: l.securityDepositAmount === null
        ? '—'
        : `${formatCop(l.securityDepositAmount)}${l.securityDepositReturnedOn ? ` · devuelto el ${formatDateOnly(l.securityDepositReturnedOn)}` : ''}`,
    },
    { label: 'Asesor', value: text(l.advisorName) },
    { label: 'Código Arrendasoft', value: text(l.arrendasoftCode), mono: true },
    { label: 'Elaborado', value: `${formatDateTime(l.createdAt)}${l.createdByName ? ` · ${l.createdByName}` : ''}` },
  ]
})

const ownerFields = computed<Field[]>(() => {
  const o = owner.value
  if (!o) return []
  return [
    { label: 'Canon del propietario', value: formatCop(o.ownerRentAmount) },
    { label: 'Comisión', value: formatPct(o.commissionPct) },
    { label: 'Día de pago', value: text(o.paymentDay) },
    { label: '4×1000', value: o.gmfExempt ? 'Exento' : 'No exento' },
    { label: 'Inicio', value: formatDateOnly(o.startDate) },
    { label: 'Plazo', value: `${o.termMonths} ${o.termMonths === 1 ? 'mes' : 'meses'}` },
    { label: 'Fin del plazo inicial', value: formatDateOnly(o.endDate) },
    { label: 'Fin del periodo en curso', value: periodEnd(o.currentPeriodEnd, o.daysToPeriodEnd) },
    { label: 'Inicio de la terminación', value: formatDateOnly(o.endingNoticeOn) },
    { label: 'Terminación', value: formatDateOnly(o.terminatedOn) },
    { label: 'Asesor', value: text(o.advisorName) },
    { label: 'Código Arrendasoft', value: text(o.arrendasoftCode), mono: true },
  ]
})

/** Todas las personas de la ficha, para mostrar el representante legal por nombre. */
const peopleById = computed(() => {
  const map = new Map<number, ContractPersonFull>()
  const l = lease.value
  for (const p of [...(l?.tenant ? [l.tenant] : []), ...(l?.coDebtors ?? []), ...(owner.value?.parties ?? [])]) {
    map.set(p.id, p)
  }
  return map
})

function representative(p: ContractPersonFull): string | null {
  const rep = p.legalRepresentativeId ? peopleById.value.get(p.legalRepresentativeId) : undefined
  return rep ? personName(rep) : null
}

const owners = computed(() => owner.value?.parties.filter(p => p.role === 'owner') ?? [])
const attorneys = computed(() => owner.value?.parties.filter(p => p.role === 'attorney') ?? [])
const payeesTotal = computed(() => owner.value?.payees.reduce((sum, p) => sum + p.sharePct, 0) ?? 0)

/** -1 descuenta del giro; 1 suma. */
function signed(amount: number, direction: AdjustmentDirection): string {
  return `${direction === -1 ? '−' : '+'} ${formatCop(amount)}`
}
function directionClass(direction: AdjustmentDirection): string {
  return direction === -1 ? 'text-harbor-error' : 'text-emerald-700'
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = { ahorros: 'Ahorros', corriente: 'Corriente' }

// --- Valor a girar (estimado en Harbor, solo consulta) ------------------------
const payout = computed(() => (owner.value ? computeOwnerPayout(owner.value) : null))

/** Linea con signo, redondeada solo al mostrar. */
function lineAmount(amount: number): string {
  if (amount === 0) return formatCop(0)
  return `${amount < 0 ? '−' : '+'} ${formatCop(Math.abs(amount))}`
}
function lineClass(amount: number): string {
  return amount < 0 ? 'text-harbor-error' : amount > 0 ? 'text-emerald-700' : 'text-harbor-black/50'
}
function totalClass(total: number): string {
  return total < 0 ? 'text-harbor-error' : 'text-harbor-black'
}

// --- Descargas ---------------------------------------------------------------
const docsOpen = ref(false)
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink to="/documentos/contratos" class="inline-flex w-fit items-center gap-1 text-xs font-semibold text-harbor-black/50 hover:text-harbor-black">
      <ArrowLeft class="h-3.5 w-3.5" /> Contratos elaborados
    </NuxtLink>

    <div v-if="loading && !data" class="flex justify-center py-16 text-harbor-black/50" role="status">
      <Loader2 class="h-6 w-6 animate-spin" />
    </div>

    <div v-else-if="notFound" class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-6 py-10 text-center">
      <p class="font-semibold text-harbor-black">Este contrato no existe.</p>
      <Button class="mt-4" size="sm" as-child><NuxtLink to="/documentos/contratos">Volver al listado</NuxtLink></Button>
    </div>

    <div v-else-if="loadError && !data" class="flex flex-col items-start gap-2 rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error" role="alert">
      {{ loadError }}
      <Button size="sm" variant="outline" @click="load">Reintentar</Button>
    </div>

    <template v-else-if="lease">
      <!-- Encabezado -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Ficha del contrato</p>
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="font-mono text-2xl font-bold text-harbor-black">CTO {{ lease.cto }}</h1>
            <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="CONTRACT_STATUS_CLASSES[lease.status]">
              {{ CONTRACT_STATUS_LABELS[lease.status] }}
            </span>
          </div>
          <p class="mt-0.5 text-sm text-harbor-black/60">
            {{ unitLabel }}<template v-if="lease.tenant"> · {{ personName(lease.tenant) }}</template>
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" :disabled="loading" aria-label="Actualizar" title="Actualizar" @click="load">
            <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          </Button>
          <Button variant="outline" size="sm" :disabled="!lease.hasDocuments" :title="lease.hasDocuments ? undefined : 'Sin documentos: se generan desde Corregir'" @click="docsOpen = true">
            <Download class="h-4 w-4" /> Descargar
          </Button>
          <Button size="sm" as-child>
            <NuxtLink :to="{ path: '/documentos/elaborar-contrato', query: { id: lease.id } }"><Pencil class="h-4 w-4" /> Corregir</NuxtLink>
          </Button>
        </div>
      </div>

      <div v-if="loadError" class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error" role="alert">
        {{ loadError }}
      </div>

      <!-- 1. Inmueble y arrendamiento -->
      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inmueble</h2>
        <dl class="grid grid-cols-4 gap-x-6 gap-y-3 text-sm">
          <div v-for="f in propertyFields" :key="f.label" :class="f.wide ? 'col-span-2' : ''">
            <dt class="text-xs text-harbor-black/50">{{ f.label }}</dt>
            <dd class="text-harbor-black" :class="{ 'font-mono': f.mono && f.value !== '—' }">{{ f.value }}</dd>
          </div>
        </dl>

        <h3 class="mb-3 mt-6 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Condiciones del arrendamiento</h3>
        <dl class="grid grid-cols-4 gap-x-6 gap-y-3 text-sm">
          <div v-for="f in leaseFields" :key="f.label">
            <dt class="text-xs text-harbor-black/50">{{ f.label }}</dt>
            <dd class="text-harbor-black" :class="{ 'font-mono': f.mono && f.value !== '—' }">{{ f.value }}</dd>
          </div>
        </dl>
        <div v-if="lease.notes" class="mt-4 rounded-lg bg-harbor-surface-gray/50 px-3 py-2 text-sm">
          <p class="text-xs text-harbor-black/50">Notas</p>
          <p class="whitespace-pre-line text-harbor-black">{{ lease.notes }}</p>
        </div>
      </section>

      <!-- 2. Arrendatario y codeudores -->
      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Arrendatario y codeudores</h2>
        <div class="grid grid-cols-2 gap-3">
          <ContractsOverviewPersonCard v-if="lease.tenant" :person="lease.tenant" role="Arrendatario" :legal-representative="representative(lease.tenant)" />
          <p v-else class="rounded-lg border border-dashed border-harbor-gray px-4 py-6 text-center text-sm text-harbor-black/50">Sin arrendatario registrado.</p>
          <ContractsOverviewPersonCard
            v-for="(p, i) in lease.coDebtors"
            :key="p.id"
            :person="p"
            :role="lease.coDebtors.length > 1 ? `Codeudor ${i + 1}` : 'Codeudor'"
            :legal-representative="representative(p)"
          />
          <p v-if="!lease.coDebtors.length" class="rounded-lg border border-dashed border-harbor-gray px-4 py-6 text-center text-sm text-harbor-black/50">
            Sin codeudores registrados.
          </p>
        </div>
      </section>

      <!-- 3. Propietario, cuentas y condiciones -->
      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <div class="mb-3 flex flex-wrap items-center gap-2">
          <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Propietario, cuentas y condiciones</h2>
          <span v-if="owner" class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="CONTRACT_STATUS_CLASSES[owner.status]">
            {{ CONTRACT_STATUS_LABELS[owner.status] }}
          </span>
        </div>

        <p v-if="!owner" class="rounded-lg border border-dashed border-harbor-gray px-4 py-6 text-center text-sm text-harbor-black/50">
          No hay contrato de propietario con el CTO {{ lease.cto }}.
        </p>

        <template v-else>
          <dl class="grid grid-cols-4 gap-x-6 gap-y-3 text-sm">
            <div v-for="f in ownerFields" :key="f.label">
              <dt class="text-xs text-harbor-black/50">{{ f.label }}</dt>
              <dd class="text-harbor-black" :class="{ 'font-mono': f.mono && f.value !== '—' }">{{ f.value }}</dd>
            </div>
          </dl>
          <div v-if="owner.notes" class="mt-4 rounded-lg bg-harbor-surface-gray/50 px-3 py-2 text-sm">
            <p class="text-xs text-harbor-black/50">Notas</p>
            <p class="whitespace-pre-line text-harbor-black">{{ owner.notes }}</p>
          </div>

          <h3 class="mb-3 mt-6 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Propietarios y apoderados</h3>
          <div v-if="owner.parties.length" class="grid grid-cols-2 gap-3">
            <ContractsOverviewPersonCard
              v-for="(p, i) in owners"
              :key="`o-${p.id}`"
              :person="p"
              :role="owners.length > 1 ? `Propietario ${i + 1}` : 'Propietario'"
              :legal-representative="representative(p)"
              show-withholding
            />
            <ContractsOverviewPersonCard
              v-for="(p, i) in attorneys"
              :key="`a-${p.id}`"
              :person="p"
              :role="attorneys.length > 1 ? `Apoderado ${i + 1}` : 'Apoderado'"
              :legal-representative="representative(p)"
            />
          </div>
          <p v-else class="text-sm text-harbor-black/50">Sin propietarios registrados.</p>

          <h3 class="mb-3 mt-6 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Cuentas de giro</h3>
          <div v-if="owner.payees.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
            <table class="w-full text-sm">
              <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
                <tr>
                  <th class="px-3 py-2">Banco</th>
                  <th class="px-3 py-2">Tipo</th>
                  <th class="px-3 py-2">Número</th>
                  <th class="px-3 py-2">Titular</th>
                  <th class="px-3 py-2 text-right">Porcentaje</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in owner.payees" :key="p.bankAccountId" class="border-t border-harbor-gray/60">
                  <td class="px-3 py-2">{{ p.bank }}</td>
                  <td class="px-3 py-2">{{ ACCOUNT_TYPE_LABELS[p.accountType] ?? p.accountType }}</td>
                  <td class="px-3 py-2 font-mono">{{ p.accountNumber }}</td>
                  <td class="px-3 py-2">
                    <p>{{ p.holderName }}</p>
                    <p class="font-mono text-xs text-harbor-black/50">{{ formatDocument(p.holderIdType, p.holderIdNumber) }}</p>
                  </td>
                  <td class="px-3 py-2 text-right">{{ formatPct(p.sharePct) }}</td>
                </tr>
              </tbody>
            </table>
            <p v-if="Math.abs(payeesTotal - 100) > 0.001" class="border-t border-harbor-gray/60 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Los porcentajes suman {{ formatPct(payeesTotal) }}, no 100 %.
            </p>
          </div>
          <p v-else class="text-sm text-harbor-black/50">Sin cuentas registradas.</p>
        </template>
      </section>

      <!-- Valor a girar al propietario -->
      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <div class="mb-3 flex flex-wrap items-baseline gap-2">
          <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Valor a girar al propietario</h2>
          <span v-if="payout" class="text-xs text-harbor-black/50">· {{ formatPeriod(payout.period) }}</span>
        </div>

        <p v-if="!payout" class="rounded-lg border border-dashed border-harbor-gray px-4 py-6 text-center text-sm text-harbor-black/50">
          Sin contrato de propietario.
        </p>

        <template v-else>
          <div class="overflow-x-auto rounded-lg border border-harbor-gray/70">
            <table class="w-full text-sm">
              <tbody>
                <tr v-for="l in payout.regularLines" :key="l.key" class="border-t border-harbor-gray/60 first:border-t-0">
                  <td class="px-3 py-2">
                    {{ l.label }}
                    <span v-if="l.detail" class="text-xs text-harbor-black/50"> · {{ l.detail }}</span>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="lineClass(l.key === 'rent' ? 0 : l.amount)">
                    {{ l.key === 'rent' ? formatCop(l.amount) : lineAmount(l.amount) }}
                  </td>
                </tr>
                <tr class="border-t border-harbor-gray bg-harbor-surface-gray/50 font-bold">
                  <td class="px-3 py-2">Valor a girar regular</td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="payout.regularTotal === null ? 'text-harbor-black/50' : totalClass(payout.regularTotal)">
                    {{ payout.regularTotal === null ? '—' : formatCop(payout.regularTotal) }}
                  </td>
                </tr>
                <tr v-for="l in payout.monthLines" :key="l.key" class="border-t border-harbor-gray/60">
                  <td class="px-3 py-2">
                    {{ l.label }}
                    <span v-if="l.detail" class="text-xs text-harbor-black/50"> · {{ l.detail }}</span>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="lineClass(l.amount)">{{ lineAmount(l.amount) }}</td>
                </tr>
                <tr v-if="!payout.monthLines.length && !payout.settled" class="border-t border-harbor-gray/60">
                  <td colspan="2" class="px-3 py-2 text-xs text-harbor-black/50">Sin descuentos ni novedades este mes.</td>
                </tr>
                <tr class="border-t border-harbor-gray bg-harbor-blue/10 font-bold">
                  <td class="px-3 py-2">
                    Valor a girar en {{ formatPeriod(payout.period) }}
                    <span v-if="payout.settled" class="ml-1 text-xs font-semibold text-harbor-black/60">· giro {{ PAYOUT_STATUS_LABELS[payout.settled.status].toLowerCase() }}</span>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="payout.settled ? totalClass(payout.settled.netAmount) : payout.monthTotal === null ? 'text-harbor-black/50' : totalClass(payout.monthTotal)">
                    {{ payout.settled ? formatCop(payout.settled.netAmount) : payout.monthTotal === null ? '—' : formatCop(payout.monthTotal) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="payout.monthBlocked" class="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800" role="status">{{ payout.monthBlocked }}</p>
          <p v-if="payout.settled" class="mt-3 text-xs text-harbor-black/50">
            El valor del mes es el neto del giro registrado; el desglose de arriba es el cálculo regular.
          </p>
          <p class="mt-2 text-xs text-harbor-black/40">
            Cálculo de consulta hecho en Harbor; no se guarda. Los valores se redondean al mostrarlos, así que el total puede diferir en 1 peso de la suma de las líneas.
          </p>
        </template>
      </section>

      <!-- 4. Descuentos, novedades, giros e historial del canon -->
      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Descuentos, novedades, giros e historial del canon</h2>

        <template v-if="owner">
          <h3 class="mb-2 text-sm font-bold text-harbor-black">Descuentos fijos mensuales</h3>
          <div v-if="owner.recurringAdjustments.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
            <table class="w-full text-sm">
              <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
                <tr>
                  <th class="px-3 py-2">Concepto</th>
                  <th class="px-3 py-2 text-right">Valor mensual</th>
                  <th class="px-3 py-2">Desde</th>
                  <th class="px-3 py-2">Hasta</th>
                  <th class="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="a in owner.recurringAdjustments" :key="a.id" class="border-t border-harbor-gray/60" :class="{ 'text-harbor-black/40': a.cancelledAt }">
                  <td class="px-3 py-2">
                    <p :class="{ 'line-through': a.cancelledAt }">{{ a.concept }}</p>
                    <p v-if="a.description" class="text-xs text-harbor-black/50">{{ a.description }}</p>
                    <p v-if="a.notes" class="text-xs text-harbor-black/50">{{ a.notes }}</p>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="a.cancelledAt ? '' : directionClass(a.direction)">{{ signed(a.amount, a.direction) }}</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ formatPeriod(a.firstPeriod) }}</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ a.lastPeriod ? formatPeriod(a.lastPeriod) : 'Sin fin' }}</td>
                  <td class="whitespace-nowrap px-3 py-2 text-xs">
                    <span v-if="a.cancelledAt" class="font-semibold">Anulado el {{ formatDateOnly(a.cancelledAt) }}</span>
                    <span v-else class="font-semibold text-emerald-700">Vigente</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="text-sm text-harbor-black/50">Sin descuentos fijos.</p>

          <h3 class="mb-2 mt-6 text-sm font-bold text-harbor-black">Novedades</h3>
          <div v-if="owner.adjustments.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
            <table class="w-full text-sm">
              <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
                <tr>
                  <th class="px-3 py-2">Concepto</th>
                  <th class="px-3 py-2 text-right">Total</th>
                  <th class="px-3 py-2">Cuotas</th>
                  <th class="px-3 py-2">Desde</th>
                  <th class="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="a in owner.adjustments" :key="a.id" class="border-t border-harbor-gray/60" :class="{ 'text-harbor-black/40': a.cancelledAt }">
                  <td class="px-3 py-2">
                    <p :class="{ 'line-through': a.cancelledAt }">{{ a.concept }}</p>
                    <p v-if="a.description" class="text-xs text-harbor-black/50">{{ a.description }}</p>
                    <p v-if="a.notes" class="text-xs text-harbor-black/50">{{ a.notes }}</p>
                  </td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="a.cancelledAt ? '' : directionClass(a.direction)">{{ signed(a.totalAmount, a.direction) }}</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ a.installmentsApplied }} de {{ a.installments }} aplicadas</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ formatPeriod(a.firstPeriod) }}</td>
                  <td class="whitespace-nowrap px-3 py-2 text-xs">
                    <span v-if="a.cancelledAt" class="font-semibold">Anulada el {{ formatDateOnly(a.cancelledAt) }}</span>
                    <span v-else-if="a.installmentsApplied >= a.installments" class="font-semibold text-harbor-black/60">Aplicada</span>
                    <span v-else class="font-semibold text-emerald-700">Vigente</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="text-sm text-harbor-black/50">Sin novedades.</p>

          <h3 class="mb-2 mt-6 text-sm font-bold text-harbor-black">Giros</h3>
          <div v-if="owner.payouts.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
            <table class="w-full text-sm">
              <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
                <tr>
                  <th class="px-3 py-2">Periodo</th>
                  <th class="px-3 py-2">Estado</th>
                  <th class="px-3 py-2 text-right">Neto</th>
                  <th class="px-3 py-2">Cerrado</th>
                  <th class="px-3 py-2">Pagado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in owner.payouts" :key="p.id" class="border-t border-harbor-gray/60">
                  <td class="whitespace-nowrap px-3 py-2">{{ formatPeriod(p.period) }}</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ PAYOUT_STATUS_LABELS[p.status] }}</td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono">{{ p.netAmount === null ? '—' : formatCop(p.netAmount) }}</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ formatDateTime(p.closedAt) }}</td>
                  <td class="whitespace-nowrap px-3 py-2">{{ formatDateTime(p.paidAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="text-sm text-harbor-black/50">Aún no hay giros.</p>
        </template>
        <p v-else class="text-sm text-harbor-black/50">Sin contrato de propietario: no hay descuentos, novedades ni giros.</p>

        <h3 class="mb-2 mt-6 text-sm font-bold text-harbor-black">Historial del canon</h3>
        <div class="grid grid-cols-2 gap-3">
          <div v-for="h in [{ title: 'Arrendatario', rows: lease.rentHistory }, ...(owner ? [{ title: 'Propietario', rows: owner.rentHistory }] : [])]" :key="h.title" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
            <p class="bg-harbor-surface-gray/50 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">{{ h.title }}</p>
            <table v-if="h.rows.length" class="w-full text-sm">
              <tbody>
                <tr v-for="(r, i) in h.rows" :key="`${r.effectiveFrom}-${i}`" class="border-t border-harbor-gray/60">
                  <td class="whitespace-nowrap px-3 py-2">Desde {{ formatDateOnly(r.effectiveFrom) }}</td>
                  <td class="whitespace-nowrap px-3 py-2 text-right font-mono">{{ formatCop(r.amount) }}</td>
                  <td class="px-3 py-2 text-xs text-harbor-black/50">{{ r.notes ?? '' }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="border-t border-harbor-gray/60 px-3 py-2 text-sm text-harbor-black/50">Sin historial.</p>
          </div>
        </div>
      </section>
    </template>

    <ContractsDocumentsDialog v-if="lease" v-model:open="docsOpen" :contract-id="lease.id" :cto="lease.cto" />
  </div>
</template>

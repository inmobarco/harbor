<script setup lang="ts">
import {
  DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle,
} from 'reka-ui'
import { X } from 'lucide-vue-next'
import { daysUntil, formatCOP, formatYmd } from '~/lib/nuby'
import type { NubyContract, NubyParty } from '~/types/nuby'

const props = defineProps<{
  contract: NubyContract | null
  now: number
}>()

const open = defineModel<boolean>('open', { required: true })

function endHint(c: NubyContract): string | null {
  const days = daysUntil(c.endDate, props.now)
  if (days === null) return null
  if (days < 0) return `Fecha fin hace ${-days} dias`
  if (days === 0) return 'Vence hoy'
  return `Faltan ${days} dias`
}

function commissionValue(c: NubyContract): number | null {
  if (c.canonTotal === null || c.commissionPct === null) return null
  return c.canonTotal * c.commissionPct / 100
}

function partyKey(p: NubyParty, i: number) {
  return `${p.documento ?? ''}-${i}`
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-harbor-black/40 drawer-fade" />
      <DialogContent
        class="drawer-slide fixed inset-y-0 right-0 z-50 flex w-[560px] max-w-full flex-col bg-harbor-pure-white shadow-2xl focus:outline-none"
      >
        <template v-if="contract">
          <!-- Encabezado -->
          <div class="flex items-start justify-between gap-3 border-b border-harbor-gray px-5 pt-4 pb-3">
            <div class="min-w-0">
              <p class="text-xs text-harbor-black/50">
                Contrato <span class="font-mono font-semibold text-harbor-black/70">{{ contract.consecutivo }}</span>
                · <span class="font-semibold text-emerald-600">{{ contract.status }}</span>
              </p>
              <DialogTitle class="mt-0.5 text-lg font-bold text-harbor-black">{{ contract.address }}</DialogTitle>
              <DialogDescription class="text-xs text-harbor-black/50">
                Propiedad {{ contract.propertyId }}
                <template v-if="contract.stratum"> · Estrato {{ contract.stratum }}</template>
                <template v-if="contract.use"> · {{ contract.use }}</template>
              </DialogDescription>
            </div>
            <DialogClose
              class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-harbor-black/60 hover:bg-harbor-surface-gray"
              aria-label="Cerrar panel"
            >
              <X class="h-4 w-4" />
            </DialogClose>
          </div>

          <div class="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            <!-- Valores -->
            <section class="grid grid-cols-3 gap-3">
              <div class="rounded-lg bg-harbor-neutral-white px-3 py-2.5">
                <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Canon total</p>
                <p class="mt-0.5 font-bold tabular-nums text-harbor-black">{{ formatCOP(contract.canonTotal) }}</p>
                <p v-if="contract.periodicity" class="text-xs text-harbor-black/50">{{ contract.periodicity }}</p>
              </div>
              <div class="rounded-lg bg-harbor-neutral-white px-3 py-2.5">
                <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Comision</p>
                <p class="mt-0.5 font-bold tabular-nums text-harbor-black">
                  {{ contract.commissionPct === null ? '—' : `${contract.commissionPct}%` }}
                </p>
                <p v-if="commissionValue(contract) !== null" class="text-xs text-harbor-black/50">
                  {{ formatCOP(commissionValue(contract)) }}
                </p>
              </div>
              <div class="rounded-lg bg-harbor-neutral-white px-3 py-2.5">
                <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Vigencia</p>
                <p class="mt-0.5 text-sm font-semibold text-harbor-black">{{ formatYmd(contract.startDate) }}</p>
                <p class="text-sm font-semibold text-harbor-black">al {{ formatYmd(contract.endDate) }}</p>
                <p v-if="endHint(contract)" class="text-xs text-harbor-black/50">{{ endHint(contract) }}</p>
              </div>
            </section>

            <p v-if="contract.canonLines && contract.canonLines.includes(',')" class="text-xs text-harbor-black/60">
              Canon por linea: <span class="tabular-nums">{{ contract.canonLines }}</span>
            </p>

            <!-- Partes -->
            <section class="grid grid-cols-2 gap-4">
              <div>
                <h3 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Propietarios</h3>
                <ul v-if="contract.owners.length" class="mt-1.5 space-y-1.5">
                  <li v-for="(p, i) in contract.owners" :key="partyKey(p, i)">
                    <p class="text-sm font-semibold text-harbor-black">{{ p.nombre }}</p>
                    <p v-if="p.documento" class="font-mono text-xs text-harbor-black/50">{{ p.documento }}</p>
                  </li>
                </ul>
                <p v-else class="mt-1.5 text-sm italic text-harbor-black/40">Sin propietario</p>
              </div>
              <div>
                <h3 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inquilinos</h3>
                <ul v-if="contract.tenants.length" class="mt-1.5 space-y-1.5">
                  <li v-for="(p, i) in contract.tenants" :key="partyKey(p, i)">
                    <p class="text-sm font-semibold text-harbor-black">{{ p.nombre }}</p>
                    <p v-if="p.documento" class="font-mono text-xs text-harbor-black/50">{{ p.documento }}</p>
                  </li>
                </ul>
                <p v-else class="mt-1.5 text-sm italic text-harbor-black/40">Sin inquilino</p>
              </div>
            </section>

            <!-- Detalle -->
            <section v-if="contract.scenario">
              <h3 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Escenario de facturacion</h3>
              <p class="mt-1 whitespace-pre-line text-sm text-harbor-black/80">{{ contract.scenario }}</p>
            </section>

            <section v-if="contract.notes">
              <h3 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Observaciones</h3>
              <p class="mt-1 whitespace-pre-line text-sm text-harbor-black/80">{{ contract.notes }}</p>
            </section>

            <section class="border-t border-harbor-gray pt-3 text-xs text-harbor-black/50">
              ID Nuby {{ contract.id }}
              <template v-if="contract.createdAt"> · Creado {{ formatYmd(contract.createdAt) }}</template>
              <template v-if="contract.createdBy"> por {{ contract.createdBy }}</template>
            </section>
          </div>
        </template>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

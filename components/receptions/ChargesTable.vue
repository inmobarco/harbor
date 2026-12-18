<script setup lang="ts">
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import type { ReceptionCharge, ReceptionDetail, ReceptionSection } from '~/types/reception'

/**
 * Cobros agrupados por seccion, como se imprimen, con subtotales, total y
 * valor en letras. Las flechas mueven el cobro dentro de su seccion: la
 * posicion es global, asi que se envia la del vecino.
 */
const props = defineProps<{
  reception: ReceptionDetail
  editable: boolean
  /** Id del cobro con una operacion en curso. */
  busyId?: number | null
}>()

const emit = defineEmits<{
  (e: 'add'): void
  (e: 'edit', charge: ReceptionCharge): void
  (e: 'remove', charge: ReceptionCharge): void
  (e: 'move', charge: ReceptionCharge, position: number): void
}>()

function neighbor(section: ReceptionSection, index: number, delta: -1 | 1): ReceptionCharge | undefined {
  return section.charges[index + delta]
}

function move(section: ReceptionSection, index: number, delta: -1 | 1) {
  const other = neighbor(section, index, delta)
  if (other) emit('move', section.charges[index]!, other.position)
}

const busy = (c: ReceptionCharge) => props.busyId === c.id
</script>

<template>
  <div>
    <div v-if="!reception.sections.length" class="rounded-xl border border-dashed border-harbor-gray px-4 py-8 text-center">
      <p class="text-sm text-harbor-black/60">Aún no hay cobros.</p>
      <Button v-if="editable" size="sm" class="mt-3" @click="emit('add')"><Plus class="h-4 w-4" /> Agregar el primer cobro</Button>
    </div>

    <div v-else class="flex flex-col gap-4">
      <section v-for="s in reception.sections" :key="s.code" class="overflow-hidden rounded-xl border border-harbor-gray">
        <h3 class="border-b border-harbor-gray bg-harbor-surface-gray/50 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-harbor-black/60">
          {{ s.label }}
        </h3>
        <table class="w-full text-sm">
          <thead class="text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
            <tr>
              <th class="w-10 px-4 py-2">#</th>
              <th class="px-2 py-2">Descripción</th>
              <th class="w-16 px-2 py-2 text-right">Cant.</th>
              <th class="w-32 px-2 py-2 text-right">Unitario</th>
              <th class="w-32 px-2 py-2 text-right">Subtotal</th>
              <th v-if="editable" class="w-40 px-2 py-2"><span class="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(c, i) in s.charges"
              :key="c.id"
              class="border-t border-harbor-gray/60"
              :class="{ 'opacity-50': busy(c) }"
            >
              <td class="px-4 py-2 font-mono text-xs text-harbor-black/40">{{ c.position }}</td>
              <td class="px-2 py-2 text-harbor-black">{{ c.description }}</td>
              <td class="px-2 py-2 text-right tabular-nums">{{ c.quantity }}</td>
              <td class="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                <span v-if="c.kind === 'fijo'" class="rounded bg-harbor-surface-gray px-1.5 py-0.5 text-[11px] font-bold text-harbor-black/60">FIJO</span>
                <template v-else>{{ c.unitPriceLabel }}</template>
              </td>
              <td class="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums text-harbor-black">
                {{ c.subtotalLabel }}<span v-if="c.isEstimate" class="text-amber-600" title="Valor estimado"> *</span>
              </td>
              <td v-if="editable" class="px-2 py-1.5">
                <div class="flex justify-end gap-0.5">
                  <Loader2 v-if="busy(c)" class="m-2 h-4 w-4 animate-spin text-harbor-black/40" />
                  <template v-else>
                    <Button variant="ghost" size="icon-sm" class="h-8 w-8" :disabled="!neighbor(s, i, -1) || !!busyId" aria-label="Subir" title="Subir" @click="move(s, i, -1)">
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon-sm" class="h-8 w-8" :disabled="!neighbor(s, i, 1) || !!busyId" aria-label="Bajar" title="Bajar" @click="move(s, i, 1)">
                      <ArrowDown />
                    </Button>
                    <Button variant="ghost" size="icon-sm" class="h-8 w-8" :disabled="!!busyId" aria-label="Editar cobro" title="Editar" @click="emit('edit', c)">
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" class="h-8 w-8 text-harbor-error hover:text-harbor-error" :disabled="!!busyId" aria-label="Borrar cobro" title="Borrar" @click="emit('remove', c)">
                      <Trash2 />
                    </Button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="border-t border-harbor-gray bg-harbor-neutral-white">
              <td colspan="4" class="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-harbor-black/50">Subtotal</td>
              <td class="whitespace-nowrap px-2 py-2 text-right font-bold tabular-nums text-harbor-black">{{ s.subtotalLabel }}</td>
              <td v-if="editable" />
            </tr>
          </tfoot>
        </table>
      </section>

      <div class="rounded-xl bg-harbor-black px-5 py-4 text-white">
        <div class="flex items-baseline justify-between gap-4">
          <span class="text-xs font-bold uppercase tracking-wide text-harbor-gray">Total a cargo del arrendatario</span>
          <span class="text-2xl font-bold tabular-nums">{{ reception.totalLabel }}</span>
        </div>
        <p v-if="reception.totalInWords" class="mt-1 text-xs text-harbor-gray">{{ reception.totalInWords }}</p>
      </div>
      <p v-if="reception.hasEstimates" class="text-xs text-harbor-black/50">* Valor estimado: se ajusta cuando llegue el valor real.</p>
    </div>
  </div>
</template>

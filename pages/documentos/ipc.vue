<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Loader2, Pencil } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { bogotaDate, formatDateTime, formatPct, parsePct, pctInput, validatePercent } from '~/lib/contracts'
import type { IndexRate } from '~/types/contract'

// IPC de cada año, para las renovaciones del siguiente. El DANE lo publica en
// enero; la API no acepta el de un año que no ha empezado.

definePageMeta({ layout: 'default' })

const { fetchIndexRates, saveIndexRate } = useContractOperations()
const list = useContractAction()
const rates = ref<IndexRate[] | null>(null)

async function load() {
  rates.value = await list.run(fetchIndexRates) ?? rates.value
}
onMounted(load)

const thisYear = Number(bogotaDate().slice(0, 4))
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()
const open = ref(false)
const form = reactive({ year: '', pct: '', notes: '' })
const editing = ref<IndexRate | null>(null)

/** Años sin IPC: los ultimos cinco. */
const yearOptions = computed(() => Array.from({ length: 5 }, (_, i) => thisYear - i)
  .filter(y => editing.value?.year === y || !rates.value?.some(r => r.year === y))
  .map(y => ({ value: String(y), label: `${y} (se aplica en ${y + 1})` })))

function edit(rate: IndexRate | null) {
  reset()
  editing.value = rate
  const year = rate?.year ?? yearOptions.value[0]?.value ?? ''
  Object.assign(form, { year: String(year), pct: pctInput(rate?.pct ?? null), notes: rate?.notes ?? '' })
  open.value = true
}

async function save() {
  const invalid = validatePercent(form.pct)
  if (!check({ ...(invalid ? { pct: invalid } : {}), ...(!form.year ? { year: 'Elige el año' } : {}) })) return
  if (!await run(() => saveIndexRate(Number(form.year), parsePct(form.pct)!, form.notes.trim() || null))) return
  open.value = false
  load()
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-4xl flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
        <h1 class="text-2xl font-bold text-harbor-black">IPC</h1>
        <p class="mt-0.5 text-sm text-harbor-black/50">El de cada año se usa en las renovaciones que empiezan en el siguiente. El DANE lo publica en enero.</p>
      </div>
      <Button size="sm" :disabled="!rates" @click="edit(null)">Registrar IPC</Button>
    </div>

    <ContractsNotice v-if="list.error.value" tone="error" :title="list.error.value">
      <button type="button" class="font-bold underline" @click="load">Reintentar</button>
    </ContractsNotice>

    <div class="overflow-x-auto rounded-xl border border-harbor-gray bg-harbor-pure-white">
      <table class="w-full text-sm">
        <thead class="border-b border-harbor-gray bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-4 py-3">Año del IPC</th>
            <th class="px-4 py-3">Se aplica en</th>
            <th class="px-4 py-3 text-right">IPC</th>
            <th class="px-4 py-3">Notas</th>
            <th class="px-4 py-3">Actualizado</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          <tr v-if="!rates?.length">
            <td colspan="6" class="px-4 py-10 text-center text-harbor-black/50">
              <Loader2 v-if="list.busy.value" class="mx-auto h-5 w-5 animate-spin" />
              <template v-else>Aún no hay IPC registrado.</template>
            </td>
          </tr>
          <tr v-for="r in rates ?? []" :key="r.year" class="border-b border-harbor-gray/60 last:border-0">
            <td class="px-4 py-3 font-bold text-harbor-black">{{ r.year }}</td>
            <td class="px-4 py-3">Renovaciones de {{ r.appliesToYear }}</td>
            <td class="px-4 py-3 text-right font-mono">{{ formatPct(r.pct) }}</td>
            <td class="px-4 py-3 text-harbor-black/60">{{ r.notes ?? '—' }}</td>
            <td class="px-4 py-3">{{ formatDateTime(r.updatedAt) }}<p v-if="r.updatedByName" class="text-xs text-harbor-black/50">{{ r.updatedByName }}</p></td>
            <td class="px-4 py-3 text-right"><Button variant="ghost" size="sm" @click="edit(r)"><Pencil class="h-4 w-4" /> Corregir</Button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <ContractsFormDialog
      v-model:open="open"
      :title="editing ? `Corregir el IPC de ${editing.year}` : 'Registrar IPC'"
      :description="editing ? 'Las renovaciones ya registradas no cambian.' : 'Variación anual del IPC, según el DANE.'"
      confirm-label="Guardar"
      :busy="busy"
      :error="error"
      :error-items="unplaced(k => ['year', 'pct', 'notes'].includes(k))"
      @submit="save"
    >
      <ContractsSelectField v-model="form.year" label="Año" required :options="yearOptions" :current-label="form.year" :disabled="!!editing" :error="fieldErrors.year" />
      <ContractsField label="IPC (%)" for="ipc-pct" required :error="fieldErrors.pct">
        <Input id="ipc-pct" v-model="form.pct" inputmode="decimal" autocomplete="off" placeholder="5,1" class="font-mono" :class="fieldErrors.pct ? 'border-harbor-error' : ''" />
      </ContractsField>
      <ContractsField label="Notas" for="ipc-notes" :error="fieldErrors.notes">
        <Input id="ipc-notes" v-model="form.notes" maxlength="500" autocomplete="off" />
      </ContractsField>
    </ContractsFormDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import {
  CHARGE_SUGGESTIONS,
  ReceptionApiError,
  chargePatch,
  chargePayload,
  draftFromCharge,
  emptyChargeDraft,
  formatCop,
  formatMoneyTyping,
  parseCost,
  parseQuantity,
  validateCharge,
} from '~/lib/receptions'
import { CHARGE_KINDS, CHARGE_KIND_LABELS, type ChargeKind, type ReceptionCharge, type ReceptionDetail } from '~/types/reception'

/** Agregar (sin charge) o editar un cobro. Emite el detalle que devuelve la API. */
const props = defineProps<{
  open: boolean
  receptionId: number
  charge: ReceptionCharge | null
  /** Tipo con que abre al agregar desde una seccion. */
  defaultKind?: ChargeKind
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', detail: ReceptionDetail): void
}>()

const { addCharge, updateCharge } = useReceptions()

const draft = reactive(emptyChargeDraft())
const errors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const saving = ref(false)
const descWrap = ref<HTMLElement | null>(null)

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  Object.assign(draft, props.charge ? draftFromCharge(props.charge) : emptyChargeDraft(props.defaultKind ?? 'fijo'))
  errors.value = {}
  formError.value = null
}, { immediate: true })

const suggestions = computed(() => CHARGE_SUGGESTIONS[draft.kind])

async function useSuggestion(text: string) {
  draft.description = text
  delete errors.value.description
  // Las que terminan en ": " piden completar el periodo o el detalle
  await nextTick()
  const input = descWrap.value?.querySelector('input')
  if (input) {
    input.focus()
    input.setSelectionRange(text.length, text.length)
  }
}

function onPriceInput(v: string | number) {
  draft.unitPrice = formatMoneyTyping(String(v))
}

const subtotal = computed(() => {
  const q = parseQuantity(draft.quantity)
  const p = parseCost(draft.unitPrice)
  return q !== null && p !== undefined && !Number.isNaN(p) ? q * p : null
})

function err(field: string) {
  return errors.value[field]
}

async function submit() {
  if (saving.value) return
  formError.value = null
  errors.value = validateCharge(draft)
  if (Object.keys(errors.value).length) return

  saving.value = true
  try {
    let detail: ReceptionDetail
    if (props.charge) {
      const patch = chargePatch(props.charge, draft)
      if (!Object.keys(patch).length) {
        emit('update:open', false)
        return
      }
      detail = await updateCharge(props.receptionId, props.charge.id, patch)
    } else {
      detail = await addCharge(props.receptionId, chargePayload(draft))
    }
    emit('saved', detail)
    emit('update:open', false)
  } catch (e) {
    if (e instanceof ReceptionApiError) {
      errors.value = e.fieldErrors
      formError.value = e.message
    } else {
      formError.value = 'No se pudo guardar el cobro'
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="v => !saving && emit('update:open', v)">
    <DialogContent class="sm:max-w-[620px]">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">{{ charge ? 'Editar cobro' : 'Agregar cobro' }}</DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">
          La descripción se imprime tal cual en el documento.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <fieldset :disabled="saving" class="grid grid-cols-6 gap-3">
          <div class="col-span-6 space-y-1.5">
            <Label class="text-xs font-semibold text-harbor-black/70">Tipo *</Label>
            <Select :model-value="draft.kind" :disabled="saving" @update:model-value="v => (draft.kind = v as ChargeKind)">
              <SelectTrigger aria-label="Tipo de cobro">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="k in CHARGE_KINDS" :key="k" :value="k">{{ CHARGE_KIND_LABELS[k] }}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="col-span-6 space-y-1.5">
            <Label for="charge-desc" class="text-xs font-semibold text-harbor-black/70">Descripción *</Label>
            <div ref="descWrap">
              <Input
                id="charge-desc"
                v-model="draft.description"
                maxlength="300"
                autocomplete="off"
                :class="err('description') ? 'border-harbor-error' : ''"
              />
            </div>
            <p v-if="err('description')" class="text-xs text-harbor-error">{{ err('description') }}</p>
            <div class="flex flex-wrap gap-1.5 pt-0.5">
              <button
                v-for="s in suggestions"
                :key="s"
                type="button"
                class="rounded-full border border-harbor-gray bg-harbor-neutral-white px-2.5 py-1 text-xs font-medium text-harbor-black/70 transition-colors hover:border-harbor-blue hover:text-harbor-blue-dark"
                @click="useSuggestion(s)"
              >
                {{ s.trim() }}
              </button>
            </div>
          </div>

          <div class="col-span-2 space-y-1.5">
            <Label for="charge-qty" class="text-xs font-semibold text-harbor-black/70">Cantidad</Label>
            <Input
              id="charge-qty"
              v-model="draft.quantity"
              inputmode="numeric"
              maxlength="3"
              class="tabular-nums"
              :class="err('quantity') ? 'border-harbor-error' : ''"
            />
            <p v-if="err('quantity')" class="text-xs text-harbor-error">{{ err('quantity') }}</p>
          </div>
          <div class="col-span-4 space-y-1.5">
            <Label for="charge-price" class="text-xs font-semibold text-harbor-black/70">Valor unitario *</Label>
            <div class="relative">
              <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-harbor-black/40">$</span>
              <Input
                id="charge-price"
                :model-value="draft.unitPrice"
                inputmode="numeric"
                placeholder="0"
                autocomplete="off"
                class="pl-7 tabular-nums"
                :class="err('unit_price') ? 'border-harbor-error' : ''"
                @update:model-value="onPriceInput"
              />
            </div>
            <p v-if="err('unit_price')" class="text-xs text-harbor-error">{{ err('unit_price') }}</p>
          </div>

          <label class="col-span-6 flex items-start gap-2.5 rounded-lg border border-harbor-gray/70 px-3 py-2.5">
            <Checkbox v-model="draft.isEstimate" class="mt-0.5" />
            <span class="text-sm">
              <span class="font-semibold text-harbor-black">Valor estimado</span>
              <span class="block text-xs text-harbor-black/50">Se ajusta cuando llegue el real (p. ej. la factura de EPM). Se imprime con *.</span>
            </span>
          </label>
        </fieldset>

        <div class="flex items-center justify-between rounded-lg bg-harbor-surface-gray/50 px-3 py-2 text-sm">
          <span class="text-harbor-black/60">Subtotal</span>
          <span class="font-bold tabular-nums text-harbor-black">{{ subtotal === null ? '—' : formatCop(subtotal) }}{{ draft.isEstimate ? ' *' : '' }}</span>
        </div>

        <p v-if="formError" class="rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error" role="alert">{{ formError }}</p>

        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="saving" @click="emit('update:open', false)">Cancelar</Button>
          <Button type="submit" :disabled="saving">
            <Loader2 v-if="saving" class="h-4 w-4 animate-spin" />
            {{ charge ? 'Guardar cambios' : 'Agregar cobro' }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>

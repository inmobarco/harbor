<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useNow } from '@vueuse/core'
import { ChevronLeft, ChevronRight, FileSpreadsheet, RefreshCw, Settings2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import { Label } from '~/components/ui/label'
import type { ScheduleDay, ScheduledRoute } from '~/types/route'
import type { WeekBoardRow } from '~/lib/routeWeek'
import {
  addDays, colombiaDate, currentMonday, dayProgress, formatShortDate, percent, sumProgress, weekDatesFrom,
  weekProgress,
} from '~/lib/routeWeek'

definePageMeta({ layout: 'default' })

const {
  weeks, failedAdvisorIds, weekLoadedAt, advisors, advisorsLoading,
  weekLoading, weekError, fetchWeek, getAdvisorById,
} = useRoutes()

// "Hoy" en Colombia se recalcula cada minuto: a medianoche las visitas
// pendientes de ayer pasan a "no visitado" sin recargar
const nowDate = useNow({ interval: 60_000 })
const today = computed(() => colombiaDate(nowDate.value))
const thisMonday = computed(() => currentMonday(nowDate.value))

/** Lunes de la semana que se esta viendo; null = la actual. */
const selectedMonday = ref<string | null>(null)
const isCurrentWeek = computed(() => selectedMonday.value === null)
const monday = computed(() => selectedMonday.value ?? thisMonday.value)
const weekDates = computed(() => weekDatesFrom(monday.value))

function showWeek(start: string | null) {
  // La API no acepta semanas futuras: de ahi en adelante es la actual
  selectedMonday.value = start && start < thisMonday.value ? start : null
  fetchWeek(selectedMonday.value)
}

const goPrevious = () => showWeek(addDays(monday.value, -7))
const goNext = () => showWeek(addDays(monday.value, 7))
const goCurrent = () => showWeek(null)
const refresh = () => fetchWeek(selectedMonday.value)

const onlyWithRoutes = ref(true)

const { loading: reportLoading, error: reportError, downloadReport } = useRouteReport()
const generateReport = () => downloadReport(monday.value, today.value)

onMounted(() => fetchWeek(null))

const allRows = computed<WeekBoardRow[]>(() =>
  advisors.value.map(advisor => {
    const days = weeks.value[advisor.id] ?? []
    const byDay: Record<number, ScheduleDay | undefined> = {}
    for (const day of days) byDay[day.dayOfWeek] = day
    return {
      advisor,
      days: byDay,
      progress: weekProgress(days, today.value),
      failed: failedAdvisorIds.value.includes(advisor.id),
    }
  })
)

const rows = computed(() =>
  onlyWithRoutes.value
    ? allRows.value.filter(r => r.progress.total > 0 || r.failed)
    : allRows.value
)

const hiddenCount = computed(() => allRows.value.length - rows.value.length)

const weekTotals = computed(() => sumProgress(allRows.value.map(r => r.progress)))

const todayTotals = computed(() =>
  sumProgress(
    Object.values(weeks.value)
      .flatMap(days => days.filter(d => d.date === today.value))
      .map(d => dayProgress(d, today.value))
  )
)

/** Semanas anteriores: en vez de los indicadores de hoy. */
const routeCount = computed(() =>
  Object.values(weeks.value).reduce((n, days) => n + days.reduce((m, d) => m + d.routes.length, 0), 0)
)

const advisorsWithRoutes = computed(() => allRows.value.filter(r => r.progress.total > 0).length)

const advisorsToday = computed(() =>
  Object.values(weeks.value).filter(days =>
    days.some(d => d.date === today.value && d.routes.length)
  ).length
)

const weekRange = computed(() => `${formatShortDate(weekDates.value[1])} – ${formatShortDate(weekDates.value[6])}`)

const loadedAtLabel = computed(() =>
  weekLoadedAt.value
    ? weekLoadedAt.value.toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' })
    : null
)

const loading = computed(() => weekLoading.value || advisorsLoading.value)
const firstLoad = computed(() => loading.value && !weekLoadedAt.value)

// Panel de detalle de una ruta
const drawerOpen = ref(false)
const selection = ref<{ advisorId: string, day: ScheduleDay, route: ScheduledRoute } | null>(null)

function openRoute(payload: { advisorId: string, day: ScheduleDay, route: ScheduledRoute }) {
  selection.value = payload
  drawerOpen.value = true
}

// Otra semana: el panel abierto mostraria datos de la anterior
watch(monday, () => { drawerOpen.value = false })

const selectedAdvisor = computed(() =>
  selection.value ? getAdvisorById(selection.value.advisorId) ?? null : null
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- Header -->
    <div class="flex items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-bold text-harbor-black">Rutero</h1>
        <div class="mt-1.5 flex items-center gap-2">
          <div class="flex items-center rounded-lg border border-harbor-gray bg-harbor-pure-white">
            <button
              type="button"
              class="grid h-8 w-8 place-items-center rounded-l-lg text-harbor-black/60 hover:bg-harbor-surface-gray"
              aria-label="Semana anterior"
              title="Semana anterior"
              @click="goPrevious"
            >
              <ChevronLeft class="h-4 w-4" />
            </button>
            <span class="px-2 text-sm font-semibold text-harbor-black tabular-nums">
              {{ weekRange }}
            </span>
            <button
              type="button"
              class="grid h-8 w-8 place-items-center rounded-r-lg text-harbor-black/60 hover:bg-harbor-surface-gray
                     disabled:opacity-30 disabled:hover:bg-transparent"
              aria-label="Semana siguiente"
              title="Semana siguiente"
              :disabled="isCurrentWeek"
              @click="goNext"
            >
              <ChevronRight class="h-4 w-4" />
            </button>
          </div>
          <span
            v-if="isCurrentWeek"
            class="rounded-full bg-harbor-blue/15 px-2 py-0.5 text-xs font-semibold text-harbor-blue-dark"
          >
            Semana actual
          </span>
          <button
            v-else
            type="button"
            class="text-xs font-semibold text-harbor-blue-dark hover:underline"
            @click="goCurrent"
          >
            Ir a la semana actual
          </button>
          <span v-if="loadedAtLabel" class="text-xs text-harbor-black/40">· Actualizado {{ loadedAtLabel }}</span>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          :disabled="loading || reportLoading"
          :class="reportError ? 'border-harbor-warning/60 text-amber-700' : ''"
          title="Excel de la semana en vista: resumen por asesor, grilla por dia y detalle de cada conjunto con su check-in"
          @click="generateReport"
        >
          <FileSpreadsheet class="h-4 w-4" />
          {{ reportLoading ? 'Generando...' : reportError ? 'Error, reintentar' : 'Informe de la semana' }}
        </Button>
        <Button variant="outline" size="sm" :disabled="loading" @click="refresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          Actualizar
        </Button>
        <Button as-child size="sm">
          <NuxtLink to="/rutero/gestionar">
            <Settings2 class="h-4 w-4" />
            Gestionar rutas
          </NuxtLink>
        </Button>
      </div>
    </div>

    <!-- Indicadores -->
    <div class="grid grid-cols-4 gap-3">
      <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
        <p class="text-2xl font-bold tabular-nums text-harbor-black leading-tight">
          {{ percent(weekTotals) }}%
        </p>
        <p class="text-xs font-semibold text-harbor-black/60">
          Avance semana · {{ weekTotals.visited }}/{{ weekTotals.total }} conjuntos
        </p>
      </div>
      <template v-if="isCurrentWeek">
        <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
          <p class="text-2xl font-bold tabular-nums text-harbor-black leading-tight">
            {{ todayTotals.visited }}/{{ todayTotals.total }}
          </p>
          <p class="text-xs font-semibold text-harbor-black/60">Visitados hoy</p>
        </div>
        <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
          <p class="text-2xl font-bold tabular-nums text-harbor-black leading-tight">{{ advisorsToday }}</p>
          <p class="text-xs font-semibold text-harbor-black/60">Asesores en ruta hoy</p>
        </div>
      </template>
      <template v-else>
        <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
          <p class="text-2xl font-bold tabular-nums text-harbor-black leading-tight">{{ routeCount }}</p>
          <p class="text-xs font-semibold text-harbor-black/60">Rutas en la semana</p>
        </div>
        <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
          <p class="text-2xl font-bold tabular-nums text-harbor-black leading-tight">{{ advisorsWithRoutes }}</p>
          <p class="text-xs font-semibold text-harbor-black/60">Asesores con rutas</p>
        </div>
      </template>
      <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
        <p
          class="text-2xl font-bold tabular-nums leading-tight"
          :class="weekTotals.missed ? 'text-harbor-error' : 'text-harbor-black'"
        >
          {{ weekTotals.missed }}
        </p>
        <p class="text-xs font-semibold text-harbor-black/60">
          {{ isCurrentWeek ? 'No visitados (dias pasados)' : 'No visitados' }}
        </p>
      </div>
    </div>

    <p v-if="weekError" class="text-sm text-harbor-warning">{{ weekError }}</p>

    <!-- Filtro -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <Checkbox id="only-with-routes" v-model="onlyWithRoutes" />
        <Label for="only-with-routes" class="text-sm text-harbor-black/70 cursor-pointer">
          Solo asesores con rutas
        </Label>
        <span v-if="onlyWithRoutes && hiddenCount" class="text-xs text-harbor-black/40">
          ({{ hiddenCount }} oculto{{ hiddenCount === 1 ? '' : 's' }})
        </span>
      </div>
      <div class="flex items-center gap-4 text-xs text-harbor-black/50">
        <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-harbor-success" /> Completa</span>
        <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-harbor-blue" /> En curso / pendiente</span>
        <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-harbor-error/70" /> Con conjuntos sin visitar</span>
      </div>
    </div>

    <!-- Tablero -->
    <div
      v-if="firstLoad"
      class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-16 text-center text-sm text-harbor-black/50"
    >
      Cargando rutas de la semana...
    </div>
    <RuteroWeekBoard
      v-else
      :rows="rows"
      :week-dates="weekDates"
      :today="today"
      @select="openRoute"
    />

    <RuteroVisitDrawer
      v-model:open="drawerOpen"
      :advisor="selectedAdvisor"
      :day="selection?.day ?? null"
      :route="selection?.route ?? null"
      :today="today"
    />
  </div>
</template>

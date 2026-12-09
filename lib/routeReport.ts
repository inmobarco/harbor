import type { ReportSheet } from '~/lib/maintenanceReport'
import {
  COLOMBIA_TZ, addDays, dayProgress, routeProgress, sumProgress, visitStatus, weekDatesFrom,
} from '~/lib/routeWeek'
import type { Progress } from '~/lib/routeWeek'
import { DAYS_OF_WEEK, dayLabel } from '~/types/route'
import type { CheckInDetail, ScheduleDay, VisitStatus } from '~/types/route'
import type { Advisor } from '~/types/advisor'

/**
 * Informe Excel de una semana del rutero. Funciones puras (reciben los datos
 * ya cargados) para poder probarlas sin Nuxt.
 *
 * Hojas:
 *   Resumen   totales de la semana y avance por asesor
 *   Semana    la misma grilla del tablero: asesor x dia, rutas con su avance
 *   Detalle   un renglon por conjunto programado o visitado, con su check-in
 */

export interface RouteReportInput {
  advisors: Advisor[]
  /** Agenda de la semana por advisorId, tal como la tiene el tablero. */
  weeks: Record<string, ScheduleDay[]>
  failedAdvisorIds: string[]
  /** Lunes (YYYY-MM-DD) de la semana del informe. */
  monday: string
  /** Hoy (YYYY-MM-DD, hora Colombia): decide pendiente vs no visitado. */
  today: string
  /** Detalle de cada check-in por id. Los que fallaron no estan. */
  checkIns: Map<number, CheckInDetail>
  now: Date
  generatedBy: string
}

// ─── Fechas ─────────────────────────────────────────────────────────────────

const HOUR_MS = 3_600_000
/** Colombia no tiene horario de verano: UTC-5 todo el ano. */
const COLOMBIA_OFFSET_MS = -5 * HOUR_MS

function ymdParts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split('-').map(Number)
  return [y, m, d]
}

/** "30/11/2026" */
export function formatYmd(ymd: string): string {
  const [y, m, d] = ymdParts(ymd)
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
}

/**
 * write-excel-file escribe los componentes UTC del Date. Para que la celda
 * muestre la hora de Colombia se corre el instante a esa "hora de pared".
 */
function excelColombia(ms: number): Date {
  return new Date(ms + COLOMBIA_OFFSET_MS)
}

function excelDay(ymd: string): Date {
  const [y, m, d] = ymdParts(ymd)
  return new Date(Date.UTC(y, m - 1, d))
}

function colombiaDateTime(d: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: COLOMBIA_TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(d)
}

// ─── Agregacion ─────────────────────────────────────────────────────────────

export interface AdvisorWeekStats {
  advisor: Advisor
  /** Rutas asignadas en la semana (una ruta repetida en dos dias cuenta dos). */
  routes: number
  progress: Progress
  pending: number
  failed: boolean
}

function pendingOf(p: Progress): number {
  return p.total - p.visited - p.missed
}

/** Asesores con rutas o con error de carga, por nombre. */
export function advisorStats(input: RouteReportInput): AdvisorWeekStats[] {
  return input.advisors
    .map(advisor => {
      const days = input.weeks[advisor.id] ?? []
      const progress = sumProgress(days.map(d => dayProgress(d, input.today)))
      return {
        advisor,
        routes: days.reduce((n, d) => n + d.routes.length, 0),
        progress,
        pending: pendingOf(progress),
        failed: input.failedAdvisorIds.includes(advisor.id),
      }
    })
    .filter(s => s.routes > 0 || s.failed)
    .sort((a, b) => a.advisor.name.localeCompare(b.advisor.name, 'es'))
}

// ─── Celdas ─────────────────────────────────────────────────────────────────

type Cell = Record<string, unknown> | null
type Row = Cell[]

const BRAND = '#1b99d3'
const HEADER = { backgroundColor: BRAND, textColor: '#ffffff', fontWeight: 'bold', alignVertical: 'center', wrap: true, height: 28 }
const SECTION = { fontWeight: 'bold', backgroundColor: '#e9ecef' }
const TOTAL = { fontWeight: 'bold', backgroundColor: '#f1fafe' }
const DONE_FILL = { backgroundColor: '#d1fae5', textColor: '#065f46' }
const MISSED_FILL = { backgroundColor: '#fde2e2', textColor: '#b91c1c' }
const MUTED = { textColor: '#6b7280' }

const text = (value: string | null | undefined, extra: Record<string, unknown> = {}): Cell =>
  ({ value: value ?? '', type: String, ...extra })
const num = (value: number | null, format?: string, extra: Record<string, unknown> = {}): Cell =>
  value === null ? text('', extra) : { value, type: Number, ...(format ? { format } : {}), ...extra }
const ratio = (p: Progress, extra: Record<string, unknown> = {}): Cell =>
  p.total ? num(p.visited / p.total, '0%', extra) : text('—', { align: 'center', ...extra })
const header = (titles: string[]): Row => titles.map(t => text(t, HEADER))
const section = (titles: string[]): Row => titles.map(t => text(t, SECTION))

const STATUS_LABEL: Record<VisitStatus, string> = {
  visited: 'Visitado',
  pending: 'Pendiente',
  missed: 'No visitado',
}

const STATUS_STYLE: Record<VisitStatus, Record<string, unknown>> = {
  visited: DONE_FILL,
  pending: {},
  missed: MISSED_FILL,
}

// ─── Hojas ──────────────────────────────────────────────────────────────────

function summarySheet(input: RouteReportInput, stats: AdvisorWeekStats[]): ReportSheet {
  const COLS = 7
  const out: Row[] = []
  const blank = () => out.push([])
  const span = (cell: Cell, cols: number): Row => [cell, ...Array(cols - 1).fill(null)]
  const info = (label: string, value: string) => out.push([text(label), ...span(text(value, { columnSpan: COLS - 1 }), COLS - 1)])

  const saturday = addDays(input.monday, 5)
  const loaded = stats.filter(s => !s.failed)
  const total = sumProgress(loaded.map(s => s.progress))
  const pending = pendingOf(total)
  const hasPending = pending > 0

  out.push(span(text('Informe de rutas', { fontWeight: 'bold', fontSize: 14, textColor: BRAND, columnSpan: COLS }), COLS))
  info('Semana', `Lunes ${formatYmd(input.monday)} al sabado ${formatYmd(saturday)}`)
  info('Generado', `${colombiaDateTime(input.now)} (hora Colombia)`)
  info('Generado por', input.generatedBy)
  blank()

  out.push(section(['Totales de la semana', 'Valor', '', '', '', '', '']))
  const line = (label: string, cell: Cell) => out.push([text(label), cell, null, null, null, null, null])
  line('Asesores con rutas', num(loaded.filter(s => s.routes > 0).length))
  line('Rutas asignadas', num(loaded.reduce((n, s) => n + s.routes, 0)))
  line('Conjuntos programados', num(total.total))
  line('Visitados', num(total.visited))
  line('No visitados', num(total.missed, undefined, total.missed ? MISSED_FILL : {}))
  if (hasPending) line('Pendientes', num(pending))
  line('Avance', ratio(total))
  blank()

  out.push(header(['Asesor', 'Rutas', 'Conjuntos', 'Visitados', 'No visitados', 'Pendientes', 'Avance']))
  for (const s of stats) {
    if (s.failed) {
      out.push([text(s.advisor.name), ...span(text('No se pudo cargar su agenda', { ...MISSED_FILL, columnSpan: COLS - 1 }), COLS - 1)])
      continue
    }
    out.push([
      text(s.advisor.name),
      num(s.routes),
      num(s.progress.total),
      num(s.progress.visited),
      num(s.progress.missed, undefined, s.progress.missed ? MISSED_FILL : {}),
      num(s.pending),
      ratio(s.progress, s.progress.total && s.progress.visited === s.progress.total ? DONE_FILL : {}),
    ])
  }
  if (!stats.length) out.push(span(text('Ningun asesor tiene rutas en esta semana.', { columnSpan: COLS }), COLS))
  out.push([
    text('Total', TOTAL),
    num(loaded.reduce((n, s) => n + s.routes, 0), undefined, TOTAL),
    num(total.total, undefined, TOTAL),
    num(total.visited, undefined, TOTAL),
    num(total.missed, undefined, TOTAL),
    num(pending, undefined, TOTAL),
    ratio(total, TOTAL),
  ])
  blank()

  out.push(section(['Notas', '', '', '', '', '', '']))
  const note = (t: string) => out.push(span(text(t, { wrap: true, columnSpan: COLS }), COLS))
  note('Visitado: el conjunto tiene check-in. No visitado: el dia ya paso sin check-in (solo se acepta el mismo dia asignado). Pendiente: el dia es hoy o futuro.')
  if (hasPending) note(`La semana esta en curso: los ${pending} conjuntos pendientes todavia se pueden visitar.`)
  note('Las asignaciones cuentan solo en los dias en que estaban vigentes. Las visitas de asignaciones ya terminadas o de conjuntos que salieron de la ruta se incluyen igual.')
  const failed = stats.filter(s => s.failed).length
  if (failed) note(`No se pudo cargar la agenda de ${failed} asesor(es); no entran en los totales.`)

  return { sheet: 'Resumen', data: out, columns: [32, 12, 12, 12, 14, 12, 12].map(width => ({ width })) }
}

function weekSheet(input: RouteReportInput, stats: AdvisorWeekStats[]): ReportSheet {
  const dates = weekDatesFrom(input.monday)
  const out: Row[] = [header([
    'Asesor',
    ...DAYS_OF_WEEK.map(d => `${d.label} ${formatYmd(dates[d.value]).slice(0, 5)}`),
    'Avance',
  ])]

  for (const s of stats.filter(x => !x.failed)) {
    const days = input.weeks[s.advisor.id] ?? []
    const cells = DAYS_OF_WEEK.map(d => {
      const day = days.find(x => x.dayOfWeek === d.value)
      if (!day?.routes.length) return text('—', { align: 'center', ...MUTED })
      const p = dayProgress(day, input.today)
      const lines = day.routes.map(r => {
        const rp = routeProgress(r, day.date, input.today)
        return `${r.routeName} ${rp.visited}/${rp.total}`
      })
      const style = p.total && p.visited === p.total ? DONE_FILL : p.missed ? MISSED_FILL : {}
      return text(lines.join('\n'), { wrap: true, alignVertical: 'top', ...style })
    })
    out.push([text(s.advisor.name, { alignVertical: 'top' }), ...cells, ratio(s.progress, { alignVertical: 'top' })])
  }
  if (out.length === 1) out.push([text('Ningun asesor tiene rutas en esta semana.', { columnSpan: 8 })])

  return {
    sheet: 'Semana',
    data: out,
    columns: [28, ...DAYS_OF_WEEK.map(() => 24), 10].map(width => ({ width })),
    stickyRowsCount: 1,
  }
}

function detailSheet(input: RouteReportInput, stats: AdvisorWeekStats[]): ReportSheet {
  const titles = [
    'Fecha', 'Dia', 'Asesor', 'Ruta', 'Prioridad', 'Orden', 'Conjunto', 'Direccion', 'Estado',
    'Check-in (hora Colombia)', 'Distancia al conjunto (m)', 'Precision GPS (m)', 'Comentario', 'Observaciones',
  ]
  const out: Row[] = [header(titles)]

  for (const s of stats.filter(x => !x.failed)) {
    for (const day of input.weeks[s.advisor.id] ?? []) {
      for (const route of day.routes) {
        route.complexes.forEach((complex, index) => {
          const status = visitStatus(complex, day.date, input.today)
          const detail = complex.checkInId != null ? input.checkIns.get(complex.checkInId) : undefined
          const notes: string[] = []
          if (!route.assignmentActive) notes.push('Asignacion terminada')
          if (!complex.inRoute) notes.push('Ya no esta en la ruta')
          if (detail && detail.distanceM === null) notes.push('Conjunto sin coordenadas')
          if (complex.checkInId != null && !detail) notes.push('Detalle del check-in no disponible')

          out.push([
            { value: excelDay(day.date), type: Date, format: 'dd/mm/yyyy' },
            text(dayLabel(day.dayOfWeek)),
            text(s.advisor.name),
            text(route.routeName),
            num(route.priority),
            complex.inRoute ? num(complex.visitOrder ?? index + 1) : text(''),
            text(complex.name),
            text(complex.address),
            text(STATUS_LABEL[status], STATUS_STYLE[status]),
            complex.visitedAt
              ? { value: excelColombia(Date.parse(complex.visitedAt)), type: Date, format: 'dd/mm/yyyy hh:mm' }
              : text(''),
            num(detail?.distanceM ?? null),
            num(detail?.accuracyM != null ? Math.round(detail.accuracyM) : null),
            text(detail?.notes, { wrap: true }),
            text(notes.join('. '), notes.length ? MUTED : {}),
          ])
        })
      }
    }
  }
  if (out.length === 1) out.push([text('No hay conjuntos programados en esta semana.', { columnSpan: titles.length })])

  return {
    sheet: 'Detalle',
    data: out,
    columns: [12, 11, 26, 22, 10, 8, 26, 26, 13, 20, 14, 12, 40, 30].map(width => ({ width })),
    stickyRowsCount: 1,
  }
}

export function buildRouteReportSheets(input: RouteReportInput): ReportSheet[] {
  const stats = advisorStats(input)
  return [summarySheet(input, stats), weekSheet(input, stats), detailSheet(input, stats)]
}

/** Ids de check-in de la semana, para pedir su detalle antes de armar el informe. */
export function weekCheckInIds(weeks: Record<string, ScheduleDay[]>): number[] {
  const ids = new Set<number>()
  for (const days of Object.values(weeks)) {
    for (const day of days) {
      for (const route of day.routes) {
        for (const c of route.complexes) if (c.checkInId != null) ids.add(c.checkInId)
      }
    }
  }
  return [...ids]
}

export function routeReportFileName(monday: string): string {
  return `informe-rutas-semana-${monday}.xlsx`
}

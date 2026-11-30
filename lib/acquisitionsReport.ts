import { excelDate, formatDay, type ReportSheet } from '~/lib/maintenanceReport'
import { fullName } from '~/lib/acquisitions'
import { ACQUISITIONS_ROSTER_ROLES } from '~/types/acquisition'
import type { Acquisition, AcquisitionAdvisor, AcquisitionSummaryApiRow } from '~/types/acquisition'

/**
 * Informe Excel de captaciones del mes anterior y del mes en curso. Funciones
 * puras (reciben `now` y los datos ya cargados) para poder probarlas sin Nuxt.
 *
 * Hojas:
 *   Resumen         totales de cada mes y captaciones por asesor lado a lado
 *   <mes en curso>  desglose por asesor: deposito, tipo de negocio y precios
 *   <mes anterior>  igual
 *   Detalle         cada captacion de los dos meses
 */

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre',
  'Octubre', 'Noviembre', 'Diciembre',
]

const pad = (n: number) => String(n).padStart(2, '0')

/** YYYY-MM-DD en hora local */
export function toLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export interface MonthRange {
  /** "YYYY-MM", igual que `month` en el resumen de la API */
  key: string
  label: string
  start: Date
  /** Exclusivo: dia 1 del mes siguiente */
  end: Date
}

/** offset 0 = mes en curso, -1 = mes anterior */
export function monthRange(offset: number, now: Date): MonthRange {
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
  return {
    key: `${start.getFullYear()}-${pad(start.getMonth() + 1)}`,
    label: `${MONTH_NAMES[start.getMonth()]} ${start.getFullYear()}`,
    start,
    end,
  }
}

/** Mes anterior completo + mes en curso hasta hoy (inclusive). */
export function reportPeriod(now: Date) {
  const previous = monthRange(-1, now)
  const current = monthRange(0, now)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  return { previous, current, from: previous.start, to: today, toExclusive: tomorrow }
}

// ─── Agregacion ─────────────────────────────────────────────────────────────

export interface MonthStats {
  total: number
  withStoreroom: number
  byType: Map<string, number>
  saleTotal: number
  rentTotal: number
}

export interface AdvisorReportRow {
  key: string
  name: string
  /** Por llave de mes ("YYYY-MM"). Un mes sin captaciones queda en cero. */
  months: Map<string, MonthStats>
}

function emptyStats(): MonthStats {
  return { total: 0, withStoreroom: 0, byType: new Map(), saleTotal: 0, rentTotal: 0 }
}

function toAmount(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function addStats(into: MonthStats, from: MonthStats) {
  into.total += from.total
  into.withStoreroom += from.withStoreroom
  into.saleTotal += from.saleTotal
  into.rentTotal += from.rentTotal
  for (const [k, v] of from.byType) into.byType.set(k, (into.byType.get(k) ?? 0) + v)
}

/** "sin_tipo" -> "Sin tipo", "venta" -> "Venta" */
export function businessTypeLabel(key: string): string {
  const s = key.replace(/_/g, ' ').trim()
  return s ? s[0].toUpperCase() + s.slice(1) : 'Sin tipo'
}

const NO_ADVISOR = 'Sin asesor'

/**
 * Una fila por asesor con las cifras de cada mes. Incluye a los asesores
 * activos del roster aunque no hayan captado. Orden: mes en curso, mes
 * anterior, nombre; "Sin asesor" al final.
 */
export function buildAdvisorReportRows(
  summary: AcquisitionSummaryApiRow[],
  roster: AcquisitionAdvisor[],
  months: MonthRange[],
): AdvisorReportRow[] {
  const rosterById = new Map(roster.map(a => [a.id, a]))
  const rows = new Map<string, AdvisorReportRow>()

  function rowFor(userId: number | null, name: string): AdvisorReportRow {
    const key = userId === null ? 'none' : `id:${userId}`
    let row = rows.get(key)
    if (!row) {
      row = {
        key,
        name: userId === null ? NO_ADVISOR : rosterById.get(userId)?.name || name || `Usuario ${userId}`,
        months: new Map(months.map(m => [m.key, emptyStats()])),
      }
      rows.set(key, row)
    }
    return row
  }

  for (const a of roster) {
    if (a.isActive && ACQUISITIONS_ROSTER_ROLES.includes(a.role)) rowFor(a.id, a.name)
  }

  for (const r of summary) {
    const stats = rowFor(r.user_id, fullName(r.first_name, r.last_name)).months.get(r.month)
    if (!stats) continue // fuera de los meses del informe
    addStats(stats, {
      total: toAmount(r.total),
      withStoreroom: toAmount(r.with_storeroom),
      byType: new Map(Object.entries(r.by_business_type ?? {}).map(([k, v]) => [k, toAmount(v)])),
      saleTotal: toAmount(r.sale_price_total),
      rentTotal: toAmount(r.rent_price_total),
    })
  }

  const [prev, curr] = [months[0].key, months[months.length - 1].key]
  const totalOf = (r: AdvisorReportRow, k: string) => r.months.get(k)!.total
  return [...rows.values()].sort((a, b) =>
    Number(a.key === 'none') - Number(b.key === 'none') ||
    totalOf(b, curr) - totalOf(a, curr) ||
    totalOf(b, prev) - totalOf(a, prev) ||
    a.name.localeCompare(b.name, 'es'),
  )
}

/** Suma de todos los asesores, por mes */
export function monthTotals(rows: AdvisorReportRow[], months: MonthRange[]): Map<string, MonthStats> {
  const totals = new Map(months.map(m => [m.key, emptyStats()]))
  for (const r of rows) {
    for (const m of months) addStats(totals.get(m.key)!, r.months.get(m.key)!)
  }
  return totals
}

/**
 * Tipos de negocio presentes en los datos, de mas a menos captaciones. Las
 * llaves vienen de la base, no de una lista fija.
 */
export function businessTypes(totals: Map<string, MonthStats>): string[] {
  const counts = new Map<string, number>()
  for (const s of totals.values()) {
    for (const [k, v] of s.byType) counts.set(k, (counts.get(k) ?? 0) + v)
  }
  return [...counts.entries()]
    .sort((a, b) => Number(a[0] === 'sin_tipo') - Number(b[0] === 'sin_tipo') || b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .map(([k]) => k)
}

// ─── Hojas ──────────────────────────────────────────────────────────────────

type Cell = Record<string, unknown> | null
type Row = Cell[]

const BRAND = '#1b99d3'
const HEADER = { backgroundColor: BRAND, textColor: '#ffffff', fontWeight: 'bold', alignVertical: 'center', wrap: true, height: 28 }
const SECTION = { fontWeight: 'bold', backgroundColor: '#e9ecef' }
const TOTAL = { fontWeight: 'bold', backgroundColor: '#f1fafe' }
const UP = { textColor: '#047857' }
const DOWN = { textColor: '#b91c1c' }
const MONEY = '"$"#,##0'
const DATE_FORMAT = 'dd/mm/yyyy'

const text = (value: string | null | undefined, extra: Record<string, unknown> = {}): Cell =>
  ({ value: value ?? '', type: String, ...extra })
const num = (value: number | null, format?: string, extra: Record<string, unknown> = {}): Cell =>
  value === null ? text('', extra) : { value, type: Number, ...(format ? { format } : {}), ...extra }
const diff = (a: number, b: number, format?: string, extra: Record<string, unknown> = {}): Cell =>
  num(b - a, format, { ...(b > a ? UP : b < a ? DOWN : {}), ...extra })
const header = (titles: string[]): Row => titles.map(t => text(t, HEADER))
const section = (titles: string[]): Row => titles.map(t => text(t, SECTION))

export interface AcquisitionsReportInput {
  summary: AcquisitionSummaryApiRow[]
  detail: Acquisition[]
  roster: AcquisitionAdvisor[]
  now: Date
  generatedBy: string
}

function summarySheet(
  input: AcquisitionsReportInput,
  period: ReturnType<typeof reportPeriod>,
  rows: AdvisorReportRow[],
  totals: Map<string, MonthStats>,
  types: string[],
): ReportSheet {
  const { previous: prev, current: curr } = period
  const p = totals.get(prev.key)!
  const c = totals.get(curr.key)!
  const out: Row[] = []
  const blank = () => out.push([])
  const info = (label: string, value: string) => out.push([text(label), text(value, { columnSpan: 3 }), null, null])

  out.push([text('Informe de captaciones', { fontWeight: 'bold', fontSize: 14, textColor: BRAND, columnSpan: 4 }), null, null, null])
  info('Generado', `${formatDay(input.now)} ${pad(input.now.getHours())}:${pad(input.now.getMinutes())}`)
  info('Generado por', input.generatedBy)
  info('Mes anterior', `${prev.label} (completo)`)
  info('Mes en curso', `${curr.label}, del ${formatDay(curr.start)} al ${formatDay(period.to)}`)
  blank()

  out.push(section(['Totales del mes', prev.label, curr.label, 'Diferencia']))
  const line = (label: string, a: number, b: number, format?: string) =>
    out.push([text(label), num(a, format), num(b, format), diff(a, b, format)])
  line('Captaciones', p.total, c.total)
  line('Con deposito', p.withStoreroom, c.withStoreroom)
  for (const t of types) line(`Tipo: ${businessTypeLabel(t)}`, p.byType.get(t) ?? 0, c.byType.get(t) ?? 0)
  line('Suma de precios de venta', p.saleTotal, c.saleTotal, MONEY)
  line('Suma de canones de arriendo', p.rentTotal, c.rentTotal, MONEY)
  blank()

  out.push(section(['Captaciones por asesor', prev.label, curr.label, 'Diferencia']))
  for (const r of rows) {
    const a = r.months.get(prev.key)!.total
    const b = r.months.get(curr.key)!.total
    out.push([text(r.name), num(a), num(b), diff(a, b)])
  }
  out.push([text('Total', TOTAL), num(p.total, undefined, TOTAL), num(c.total, undefined, TOTAL), diff(p.total, c.total, undefined, TOTAL)])
  blank()

  out.push(section(['Notas', '', '', '']))
  const note = (t: string) => out.push([text(t, { wrap: true, columnSpan: 4 }), null, null, null])
  if (period.toExclusive < curr.end) {
    note(`El mes en curso va hasta el ${formatDay(period.to)}: no es un mes completo y la diferencia contra el mes anterior lo refleja.`)
  }
  note('Se listan los asesores activos aunque no tengan captaciones. "Sin asesor" agrupa las captaciones que no tienen asesor asignado.')
  note('Las sumas de precios incluyen solo las captaciones con ese valor registrado.')

  return { sheet: 'Resumen', data: out, columns: [{ width: 40 }, { width: 18 }, { width: 18 }, { width: 16 }] }
}

/** Nombre de hoja valido para Excel: maximo 31 caracteres, sin : \ / ? * [ ] */
function sheetName(label: string): string {
  return label.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31)
}

function monthSheet(month: MonthRange, rows: AdvisorReportRow[], total: MonthStats, types: string[]): ReportSheet {
  const titles = ['Asesor', 'Captaciones', 'Con deposito', ...types.map(businessTypeLabel), 'Suma precios de venta', 'Suma canones de arriendo']
  const out: Row[] = [header(titles)]
  const line = (name: string, s: MonthStats, extra: Record<string, unknown> = {}) => out.push([
    text(name, extra),
    num(s.total, undefined, extra),
    num(s.withStoreroom, undefined, extra),
    ...types.map(t => num(s.byType.get(t) ?? 0, undefined, extra)),
    num(s.saleTotal, MONEY, extra),
    num(s.rentTotal, MONEY, extra),
  ])
  for (const r of rows) line(r.name, r.months.get(month.key)!)
  line('Total', total, TOTAL)
  return {
    sheet: sheetName(month.label),
    data: out,
    columns: [32, 13, 13, ...types.map(() => 12), 22, 22].map(width => ({ width })),
    stickyRowsCount: 1,
  }
}

function detailSheet(detail: Acquisition[], months: MonthRange[]): ReportSheet {
  const titles = ['Fecha', 'Mes', 'Asesor', 'Codigo Wasi', 'Unidad', 'Apartamento', 'Ciudad', 'Tipo de negocio', 'Precio de venta', 'Canon de arriendo', 'Deposito']
  const out: Row[] = [header(titles)]
  const monthOf = (d: Date) => months.find(m => d >= m.start && d < m.end)?.label ?? ''
  const sorted = [...detail].sort((a, b) =>
    a.date.getTime() - b.date.getTime() || a.advisorName.localeCompare(b.advisorName, 'es'))
  for (const a of sorted) {
    out.push([
      { value: excelDate(a.date.getTime()), type: Date, format: DATE_FORMAT },
      text(monthOf(a.date)),
      text(a.advisorName),
      text(a.wasiCode),
      text(a.unitName),
      text(a.apartmentNumber),
      text(a.city),
      text(businessTypeLabel(a.businessType?.trim() || 'sin_tipo')),
      num(a.salePrice, MONEY),
      num(a.rentPrice, MONEY),
      text(a.hasStoreroom === null ? '' : a.hasStoreroom ? 'Si' : 'No'),
    ])
  }
  if (out.length === 1) out.push([text('No hay captaciones en el periodo.', { columnSpan: titles.length })])
  return {
    sheet: 'Detalle',
    data: out,
    columns: [12, 16, 26, 13, 28, 13, 16, 16, 18, 18, 10].map(width => ({ width })),
    stickyRowsCount: 1,
  }
}

export function buildAcquisitionsReportSheets(input: AcquisitionsReportInput): ReportSheet[] {
  const period = reportPeriod(input.now)
  const months = [period.previous, period.current]
  const rows = buildAdvisorReportRows(input.summary, input.roster, months)
  const totals = monthTotals(rows, months)
  const types = businessTypes(totals)
  return [
    summarySheet(input, period, rows, totals, types),
    monthSheet(period.current, rows, totals.get(period.current.key)!, types),
    monthSheet(period.previous, rows, totals.get(period.previous.key)!, types),
    detailSheet(input.detail, months),
  ]
}

export function acquisitionsReportFileName(now: Date): string {
  return `informe-captaciones-${toLocalDate(now)}.xlsx`
}

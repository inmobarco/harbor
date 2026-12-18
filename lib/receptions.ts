import { formatCostInput, parseCost } from '~/lib/maintenanceCreate'
import {
  CHARGE_KINDS,
  CHARGE_KIND_LABELS,
  OPEN_STATUSES,
  QUANTITY_MAX,
  QUANTITY_MIN,
  RECEPTION_STATUSES,
  RECEPTION_STATUS_LABELS,
  STATEMENT_KIND_LABELS,
  UNIT_PRICE_MAX,
} from '~/types/reception'
import type {
  ChargeDraft,
  ChargeKind,
  ChargePayload,
  IssuedStatement,
  PrefillContract,
  PrefillInspection,
  ReceptionCharge,
  ReceptionDetail,
  ReceptionEvent,
  ReceptionHeaderDraft,
  ReceptionListItem,
  ReceptionPrefill,
  ReceptionRef,
  ReceptionSection,
  ReceptionStatement,
  ReceptionStatus,
  StatementKind,
} from '~/types/reception'

// Reglas copiadas de la guia de la API (/staff/receptions). La API sigue
// siendo la fuente de verdad: aqui solo se adelanta el error junto al campo.

export { formatCostInput, parseCost }

// ---------------------------------------------------------------------------
// Estados: que se puede hacer en cada uno
// ---------------------------------------------------------------------------

export function isOpen(status: ReceptionStatus): boolean {
  return OPEN_STATUSES.includes(status)
}

export function canIssuePre(status: ReceptionStatus): boolean {
  return status === 'borrador' || status === 'pre_liquidacion'
}

export function canIssueFinal(status: ReceptionStatus): boolean {
  return isOpen(status)
}

export function canClose(status: ReceptionStatus): boolean {
  return status === 'liquidacion_final'
}

/** La referencia de Nuby se cambia incluso con la recepcion cerrada. */
export function canEditBilling(status: ReceptionStatus): boolean {
  return status !== 'cancelada'
}

export function statusLabel(status: string): string {
  return RECEPTION_STATUS_LABELS[status as ReceptionStatus] ?? status
}

export function statementLabel(kind: StatementKind, version: number): string {
  return `${STATEMENT_KIND_LABELS[kind]} v${version}`
}

// ---------------------------------------------------------------------------
// Formatos
// ---------------------------------------------------------------------------

const copFormat = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
/** 975000 → "$ 975.000". */
export function formatCop(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : copFormat.format(value)
}

/** CTO como lo guarda la API: sin espacios y en mayusculas ("450 a" → "450A"). */
export function normalizeCto(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase()
}

export const CTO_PATTERN = /^[0-9A-Z-]{1,20}$/

/** Lo que el usuario escribe en un campo de pesos, con separador de miles. */
export function formatMoneyTyping(text: string): string {
  // Con coma (decimales) se deja como esta: la validacion lo marca
  if (text.includes(',')) return text
  const digits = text.replace(/\D/g, '')
  if (!digits) return ''
  const n = Number(digits)
  return Number.isSafeInteger(n) ? formatCostInput(n) : text
}

// ---------------------------------------------------------------------------
// Descripciones sugeridas por tipo (formato en Excel del Area de Entregas)
// ---------------------------------------------------------------------------

export const CHARGE_SUGGESTIONS: Record<ChargeKind, string[]> = {
  fijo: ['Resane y pintura', 'Mantenimiento de cubierta y campana', 'Aseo profundo'],
  canon: ['Canon de arrendamiento — mes: '],
  servicio: ['Factura EPM pendiente — periodo: ', 'Garantía EPM — periodo de consumo: ', 'Tasa de seguridad y convivencia'],
  reparacion: ['Reparación: '],
  otro: ['Llaves faltantes del inventario', 'Sanciones de la administración (manual de convivencia)', 'Otro concepto: '],
}

// ---------------------------------------------------------------------------
// Encabezado
// ---------------------------------------------------------------------------

export function emptyHeaderDraft(): ReceptionHeaderDraft {
  return {
    contractNumber: '',
    contractEndDate: '',
    tenantName: '',
    tenantDocument: '',
    tenantEmail: '',
    tenantPhone: '',
    unitName: '',
    apartment: '',
    city: '',
    address: '',
    moveOutDate: '',
  }
}

export function draftFromPrefill(cto: string, c: PrefillContract | null): ReceptionHeaderDraft {
  const d = emptyHeaderDraft()
  d.contractNumber = cto
  if (!c) return d
  return {
    ...d,
    contractEndDate: c.contractEndDate ?? '',
    tenantName: c.tenantName ?? '',
    tenantDocument: c.tenantDocument ?? '',
    tenantEmail: c.tenantEmail ?? '',
    tenantPhone: c.tenantPhone ?? '',
    unitName: c.unitName ?? '',
    apartment: c.apartment ?? '',
    city: c.city ?? '',
    address: c.address ?? '',
  }
}

export function draftFromDetail(r: ReceptionDetail): ReceptionHeaderDraft {
  return {
    contractNumber: r.contractNumber,
    contractEndDate: r.contractEndDate ?? '',
    tenantName: r.tenantName,
    tenantDocument: r.tenantDocument ?? '',
    tenantEmail: r.tenantEmail ?? '',
    tenantPhone: r.tenantPhone ?? '',
    unitName: r.unitName,
    apartment: r.apartment,
    city: r.city,
    address: r.address ?? '',
    moveOutDate: r.moveOutDate ?? '',
  }
}

/** Llave del borrador → nombre del campo en la API. */
export const HEADER_API_FIELDS: Record<keyof ReceptionHeaderDraft, string> = {
  contractNumber: 'contract_number',
  contractEndDate: 'contract_end_date',
  tenantName: 'tenant_name',
  tenantDocument: 'tenant_document',
  tenantEmail: 'tenant_email',
  tenantPhone: 'tenant_phone',
  unitName: 'unit_name',
  apartment: 'apartment',
  city: 'city',
  address: 'address',
  moveOutDate: 'move_out_date',
}

const REQUIRED_HEADER: (keyof ReceptionHeaderDraft)[] = ['contractNumber', 'contractEndDate', 'tenantName', 'unitName', 'apartment', 'city']

/** Texto vacio o con solo espacios cuenta como null, igual que en la API. */
function clean(v: string): string | null {
  const t = v.trim()
  return t ? t : null
}

/** Cuerpo del encabezado para POST (todo) o la parte de PATCH (solo cambios). */
export function headerPayload(d: ReceptionHeaderDraft): Record<string, string | null> {
  const out: Record<string, string | null> = {}
  for (const key of Object.keys(HEADER_API_FIELDS) as (keyof ReceptionHeaderDraft)[]) {
    out[HEADER_API_FIELDS[key]] = key === 'contractNumber' ? normalizeCto(d[key]) || null : clean(d[key])
  }
  return out
}

export function headerPatch(before: ReceptionHeaderDraft, after: ReceptionHeaderDraft): Record<string, string | null> {
  const a = headerPayload(before)
  const b = headerPayload(after)
  const out: Record<string, string | null> = {}
  for (const k of Object.keys(b)) if (a[k] !== b[k]) out[k] = b[k]
  return out
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Errores por nombre de campo de la API (para casarlos con los del 422). */
export function validateHeader(d: ReceptionHeaderDraft): Record<string, string> {
  const e: Record<string, string> = {}
  for (const key of REQUIRED_HEADER) {
    if (!d[key].trim()) e[HEADER_API_FIELDS[key]] = 'Obligatorio'
  }
  const cto = normalizeCto(d.contractNumber)
  if (cto && !CTO_PATTERN.test(cto)) e.contract_number = 'Hasta 20 caracteres: números, letras y guion'
  const name = d.tenantName.trim()
  if (name && (name.length < 2 || name.length > 150)) e.tenant_name = 'De 2 a 150 caracteres'
  const max: [keyof ReceptionHeaderDraft, number][] = [
    ['unitName', 150], ['apartment', 20], ['city', 100], ['tenantDocument', 20], ['tenantPhone', 20],
    ['tenantEmail', 160], ['address', 255],
  ]
  for (const [key, n] of max) {
    if (d[key].trim().length > n) e[HEADER_API_FIELDS[key]] = `Máximo ${n} caracteres`
  }
  const email = d.tenantEmail.trim()
  if (email && !EMAIL_RE.test(email)) e.tenant_email = 'Correo no válido'
  for (const key of ['contractEndDate', 'moveOutDate'] as const) {
    const v = d[key].trim()
    if (v && !DATE_RE.test(v)) e[HEADER_API_FIELDS[key]] = 'Fecha no válida'
  }
  return e
}

// ---------------------------------------------------------------------------
// Cobros
// ---------------------------------------------------------------------------

export function emptyChargeDraft(kind: ChargeKind = 'fijo'): ChargeDraft {
  return { kind, description: '', quantity: '1', unitPrice: '', isEstimate: false }
}

export function draftFromCharge(c: ReceptionCharge): ChargeDraft {
  return {
    kind: c.kind,
    description: c.description,
    quantity: String(c.quantity),
    unitPrice: formatCostInput(c.unitPrice),
    isEstimate: c.isEstimate,
  }
}

export function parseQuantity(text: string): number | null {
  const t = text.trim()
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return n >= QUANTITY_MIN && n <= QUANTITY_MAX ? n : null
}

/** Errores por campo de la API. */
export function validateCharge(d: ChargeDraft): Record<string, string> {
  const e: Record<string, string> = {}
  const desc = d.description.trim()
  if (!desc) e.description = 'Obligatoria'
  else if (desc.length > 300) e.description = 'Máximo 300 caracteres'
  if (parseQuantity(d.quantity) === null) e.quantity = `Entero de ${QUANTITY_MIN} a ${QUANTITY_MAX}`
  const price = parseCost(d.unitPrice)
  if (price === undefined) e.unit_price = 'Obligatorio'
  else if (Number.isNaN(price)) e.unit_price = 'En pesos, sin decimales'
  else if (price > UNIT_PRICE_MAX) e.unit_price = 'Máximo $ 10.000.000.000'
  return e
}

/** Solo despues de validateCharge sin errores. */
export function chargePayload(d: ChargeDraft): ChargePayload {
  return {
    kind: d.kind,
    description: d.description.trim(),
    quantity: parseQuantity(d.quantity) ?? 1,
    unit_price: parseCost(d.unitPrice) ?? 0,
    is_estimate: d.isEstimate,
  }
}

/** PATCH de un cobro: solo lo que cambio (ninguno acepta null). */
export function chargePatch(before: ReceptionCharge, d: ChargeDraft): Partial<ChargePayload> {
  const p = chargePayload(d)
  const out: Partial<ChargePayload> = {}
  if (p.kind !== before.kind) out.kind = p.kind
  if (p.description !== before.description) out.description = p.description
  if (p.quantity !== before.quantity) out.quantity = p.quantity
  if (p.unit_price !== before.unitPrice) out.unit_price = p.unit_price
  if (p.is_estimate !== before.isEstimate) out.is_estimate = p.is_estimate
  return out
}

// ---------------------------------------------------------------------------
// Descarga
// ---------------------------------------------------------------------------

/**
 * Mismo nombre que el Content-Disposition de la API (que no se expone por
 * CORS): "PRE-LIQUIDACION REC-000001 v1 - CTO 512.pdf".
 */
export function statementFilename(kind: StatementKind, code: string, version: number, cto: string, format: 'pdf' | 'docx'): string {
  const title = kind === 'pre_liquidacion' ? 'PRE-LIQUIDACION' : 'LIQUIDACION DEFINITIVA'
  return `${title} ${code} v${version} - CTO ${cto}.${format}`
}

// ---------------------------------------------------------------------------
// Bitacora
// ---------------------------------------------------------------------------

const FIELD_LABELS: Record<string, string> = {
  contract_number: 'CTO',
  contract_id: 'Contrato vinculado',
  contract_end_date: 'Fin de contrato',
  inspection_report_id: 'Inventario de recepción',
  tenant_name: 'Arrendatario',
  tenant_document: 'Documento',
  tenant_email: 'Correo',
  tenant_phone: 'Celular',
  unit_name: 'Unidad',
  apartment: 'Apartamento',
  city: 'Municipio',
  address: 'Dirección',
  move_out_date: 'Fecha de entrega',
  notes: 'Notas internas',
  billing_reference: 'Referencia de Nuby',
  kind: 'Tipo',
  description: 'Descripción',
  quantity: 'Cantidad',
  unit_price: 'Valor unitario',
  is_estimate: 'Valor estimado',
  position: 'Posición',
}

export function fieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? key.replace(/_/g, ' ')
}

function displayValue(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'vacío'
  if (field === 'unit_price' || field === 'total' || field === 'subtotal') {
    const n = Number(v)
    return Number.isFinite(n) ? formatCop(n) : String(v)
  }
  if (field === 'kind') return CHARGE_KIND_LABELS[v as ChargeKind] ?? String(v)
  if (typeof v === 'boolean') return v ? 'sí' : 'no'
  return String(v)
}

function chargeLine(m: Record<string, any>): string {
  const desc = m.description ? `«${m.description}»` : 'Cobro'
  const qty = Number(m.quantity) > 1 ? ` × ${m.quantity}` : ''
  const price = m.unit_price !== undefined ? ` · ${formatCop(Number(m.unit_price))}${qty}` : ''
  return `${desc}${price}${m.is_estimate ? ' (estimado)' : ''}`
}

/** Titulo y detalle legibles de un evento. */
export function describeEvent(e: ReceptionEvent): { title: string, lines: string[] } {
  const m = e.metadata ?? {}
  switch (e.eventType) {
    case 'creada': {
      const n = Number(m.charge_count) || 0
      return { title: 'creó la recepción', lines: n ? [`Con ${n} cobro${n === 1 ? '' : 's'} inicial${n === 1 ? '' : 'es'}`] : [] }
    }
    case 'actualizacion':
      return {
        title: `cambió ${fieldLabel(String(m.field ?? 'un campo')).toLowerCase()}`,
        lines: m.field ? [`${displayValue(m.field, m.from)} → ${displayValue(m.field, m.to)}`] : [],
      }
    case 'cambio_estado':
      return { title: 'cambió el estado', lines: [] }
    case 'cobro_agregado':
      return { title: 'agregó un cobro', lines: [chargeLine(m)] }
    case 'cobro_eliminado':
      return { title: 'borró un cobro', lines: [chargeLine(m)] }
    case 'cobro_modificado': {
      const changes = m.changes && typeof m.changes === 'object' ? m.changes as Record<string, any> : {}
      const lines = Object.entries(changes).map(([f, c]) =>
        `${fieldLabel(f)}: ${displayValue(f, c?.from)} → ${displayValue(f, c?.to)}`)
      const desc = m.description ? ` «${m.description}»` : ''
      return { title: `editó el cobro${desc}`, lines }
    }
    case 'emision': {
      const kind = m.kind === 'liquidacion_final' ? 'liquidacion_final' : 'pre_liquidacion'
      const total = m.total !== undefined ? ` · ${formatCop(Number(m.total))}` : ''
      return { title: `emitió ${statementLabel(kind, Number(m.version) || 1)}${total}`, lines: [] }
    }
    case 'nota':
      return { title: 'agregó una nota', lines: [] }
    default:
      return { title: String(e.eventType).replace(/_/g, ' '), lines: [] }
  }
}

// ---------------------------------------------------------------------------
// Normalizacion de respuestas
// ---------------------------------------------------------------------------

function str(v: unknown): string | null {
  return v === null || v === undefined || v === '' ? null : String(v)
}

function num(v: unknown): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function toStatus(v: unknown): ReceptionStatus {
  return (RECEPTION_STATUSES as readonly string[]).includes(String(v)) ? v as ReceptionStatus : 'borrador'
}

function toKind(v: unknown): ChargeKind {
  return (CHARGE_KINDS as readonly string[]).includes(String(v)) ? v as ChargeKind : 'otro'
}

function toStatementKind(v: unknown): StatementKind {
  return v === 'liquidacion_final' ? 'liquidacion_final' : 'pre_liquidacion'
}

function normalizeRef(raw: any): ReceptionRef | null {
  if (!raw || raw.id === undefined) return null
  return { id: num(raw.id), code: String(raw.code ?? ''), status: toStatus(raw.status) }
}

function normalizeContract(raw: any): PrefillContract | null {
  if (!raw) return null
  return {
    contractId: num(raw.contract_id),
    contractNumber: String(raw.contract_number ?? ''),
    contractEndDate: str(raw.contract_end_date),
    tenantName: str(raw.tenant_name),
    tenantDocument: str(raw.tenant_document),
    tenantEmail: str(raw.tenant_email),
    tenantPhone: str(raw.tenant_phone),
    unitName: str(raw.unit_name),
    apartment: str(raw.apartment),
    city: str(raw.city),
    address: str(raw.address),
  }
}

function normalizeInspection(raw: any): PrefillInspection {
  return {
    id: String(raw.id),
    propertyLabel: str(raw.property_label),
    unitLabel: str(raw.unit_label),
    status: String(raw.status ?? ''),
    submittedAt: str(raw.submitted_at),
    createdAt: str(raw.created_at),
  }
}

export function normalizePrefill(raw: any): ReceptionPrefill {
  return {
    contractNumber: String(raw.contract_number ?? ''),
    contract: normalizeContract(raw.contract),
    inspections: Array.isArray(raw.inspections) ? raw.inspections.map(normalizeInspection) : [],
    existingReception: normalizeRef(raw.existing_reception),
  }
}

function normalizeCharge(raw: any): ReceptionCharge {
  const kind = toKind(raw.kind)
  const unitPrice = num(raw.unit_price)
  const subtotal = raw.subtotal !== undefined ? num(raw.subtotal) : unitPrice * num(raw.quantity || 1)
  return {
    id: num(raw.id),
    position: num(raw.position),
    kind,
    kindLabel: str(raw.kind_label) ?? CHARGE_KIND_LABELS[kind],
    description: String(raw.description ?? ''),
    quantity: num(raw.quantity) || 1,
    unitPrice,
    subtotal,
    isEstimate: !!raw.is_estimate,
    unitPriceLabel: str(raw.unit_price_label) ?? formatCop(unitPrice),
    subtotalLabel: str(raw.subtotal_label) ?? formatCop(subtotal),
  }
}

function normalizeSection(raw: any, byId: Map<number, ReceptionCharge>): ReceptionSection {
  const charges: ReceptionCharge[] = Array.isArray(raw.charges)
    ? raw.charges.map((c: any) => {
      // Las filas de sections traen las etiquetas; las de charges, los datos completos
      const base = byId.get(num(c.id))
      return normalizeCharge(base ? { ...rawCharge(base), ...c } : c)
    })
    : []
  const subtotal = num(raw.subtotal)
  return {
    code: String(raw.code ?? ''),
    label: String(raw.label ?? ''),
    charges,
    subtotal,
    subtotalLabel: str(raw.subtotal_label) ?? formatCop(subtotal),
  }
}

function rawCharge(c: ReceptionCharge): Record<string, unknown> {
  return {
    id: c.id, position: c.position, kind: c.kind, description: c.description,
    quantity: c.quantity, unit_price: c.unitPrice, subtotal: c.subtotal, is_estimate: c.isEstimate,
  }
}

function normalizeStatement(raw: any): ReceptionStatement {
  return {
    id: num(raw.id),
    kind: toStatementKind(raw.kind),
    version: num(raw.version) || 1,
    total: num(raw.total),
    issuedByUserId: numOrNull(raw.issued_by_user_id),
    issuedByName: str(raw.issued_by_name),
    issuedAt: String(raw.issued_at ?? ''),
  }
}

export function normalizeDetail(raw: any): ReceptionDetail {
  const charges: ReceptionCharge[] = Array.isArray(raw.charges)
    ? raw.charges.map(normalizeCharge).sort((a: ReceptionCharge, b: ReceptionCharge) => a.position - b.position)
    : []
  const byId = new Map(charges.map(c => [c.id, c]))
  const status = toStatus(raw.status)
  const total = num(raw.total)
  return {
    id: num(raw.id),
    code: String(raw.code ?? ''),
    status,
    statusLabel: str(raw.status_label) ?? RECEPTION_STATUS_LABELS[status],
    contractNumber: String(raw.contract_number ?? ''),
    contractId: numOrNull(raw.contract_id),
    contractEndDate: String(raw.contract_end_date ?? ''),
    inspectionReportId: str(raw.inspection_report_id),
    tenantName: String(raw.tenant_name ?? ''),
    tenantDocument: str(raw.tenant_document),
    tenantEmail: str(raw.tenant_email),
    tenantPhone: str(raw.tenant_phone),
    unitName: String(raw.unit_name ?? ''),
    apartment: String(raw.apartment ?? ''),
    city: String(raw.city ?? ''),
    address: str(raw.address),
    moveOutDate: str(raw.move_out_date),
    notes: str(raw.notes),
    billingReference: str(raw.billing_reference),
    createdByUserId: numOrNull(raw.created_by_user_id),
    createdByName: str(raw.created_by_name),
    createdAt: String(raw.created_at ?? ''),
    updatedAt: String(raw.updated_at ?? ''),
    closedAt: str(raw.closed_at),
    contentChangedAt: str(raw.content_changed_at),
    charges,
    sections: Array.isArray(raw.sections) ? raw.sections.map((s: any) => normalizeSection(s, byId)) : [],
    total,
    totalLabel: str(raw.total_label) ?? formatCop(total),
    totalInWords: String(raw.total_in_words ?? ''),
    hasEstimates: !!raw.has_estimates,
    statements: Array.isArray(raw.statements) ? raw.statements.map(normalizeStatement) : [],
    hasUnissuedChanges: !!raw.has_unissued_changes,
  }
}

export function normalizeListItem(raw: any): ReceptionListItem {
  const status = toStatus(raw.status)
  return {
    id: num(raw.id),
    code: String(raw.code ?? ''),
    status,
    statusLabel: str(raw.status_label) ?? RECEPTION_STATUS_LABELS[status],
    contractNumber: String(raw.contract_number ?? ''),
    tenantName: String(raw.tenant_name ?? ''),
    unitName: String(raw.unit_name ?? ''),
    apartment: String(raw.apartment ?? ''),
    city: String(raw.city ?? ''),
    contractEndDate: str(raw.contract_end_date),
    moveOutDate: str(raw.move_out_date),
    total: num(raw.total),
    chargeCount: num(raw.charge_count),
    lastStatementKind: raw.last_statement_kind ? toStatementKind(raw.last_statement_kind) : null,
    lastStatementVersion: numOrNull(raw.last_statement_version),
    lastStatementIssuedAt: str(raw.last_statement_issued_at),
    hasUnissuedChanges: !!raw.has_unissued_changes,
    createdByName: str(raw.created_by_name),
    createdAt: String(raw.created_at ?? ''),
    updatedAt: String(raw.updated_at ?? ''),
    closedAt: str(raw.closed_at),
  }
}

export function normalizeIssued(raw: any): IssuedStatement {
  return {
    id: num(raw.id),
    receptionId: num(raw.reception_id),
    kind: toStatementKind(raw.kind),
    version: num(raw.version) || 1,
    total: num(raw.total),
  }
}

export function normalizeEvent(raw: any): ReceptionEvent {
  return {
    id: num(raw.id),
    eventType: String(raw.event_type ?? ''),
    fromStatus: str(raw.from_status),
    toStatus: str(raw.to_status),
    note: str(raw.note),
    metadata: raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : {},
    actorUserId: numOrNull(raw.actor_user_id),
    actorName: str(raw.actor_name),
    createdAt: String(raw.created_at ?? ''),
  }
}

// ---------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------

export class ReceptionApiError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
    /** Errores por campo de la API (ultimo tramo del loc), para mostrarlos junto al input. */
    readonly fieldErrors: Record<string, string> = {},
    /** 409 reception_exists: la recepcion que ya tiene ese CTO. */
    readonly existing: ReceptionRef | null = null,
  ) {
    super(message)
    this.name = 'ReceptionApiError'
  }
}

function cleanMsg(msg: unknown): string {
  return typeof msg === 'string' ? msg.replace(/^\s*Value error,\s*/, '').trim() : ''
}

/** ["body", "charges", 0, "unit_price"] → "unit_price"; ["body"] → "_". */
function fieldFromLoc(loc: unknown): string {
  if (!Array.isArray(loc)) return '_'
  const path = loc.filter(p => p !== 'body' && p !== 'query' && typeof p === 'string')
  return path.length ? String(path[path.length - 1]) : '_'
}

/**
 * Traduce el error de la API al mensaje que ve el usuario. `detail` viene como
 * texto (reglas del modulo, listo para mostrar), arreglo (validacion de
 * FastAPI) u objeto (409 de recepcion duplicada).
 */
export function toReceptionApiError(status: number | undefined, detail: unknown, fallback: string): ReceptionApiError {
  if (status === undefined) {
    return new ReceptionApiError('No hubo respuesta del servidor. Revisa la conexión e intenta de nuevo.', undefined)
  }

  if (Array.isArray(detail)) {
    const fieldErrors: Record<string, string> = {}
    for (const d of detail) {
      const key = fieldFromLoc(d?.loc)
      const msg = cleanMsg(d?.msg)
      if (!msg) continue
      fieldErrors[key] = fieldErrors[key] ? `${fieldErrors[key]} ${msg}` : msg
    }
    const keys = Object.keys(fieldErrors)
    const message = keys.length === 1 && keys[0] !== '_'
      ? `${fieldLabel(keys[0])}: ${fieldErrors[keys[0]]}`
      : keys.length === 1 ? fieldErrors._! : 'Revisa los campos marcados.'
    return new ReceptionApiError(message, status, fieldErrors)
  }

  if (detail && typeof detail === 'object') {
    const d = detail as Record<string, any>
    return new ReceptionApiError(
      String(d.message || 'Ese contrato ya tiene una recepción.'),
      status,
      {},
      d.code === 'reception_exists' ? normalizeRef(d.reception) : null,
    )
  }

  const text = typeof detail === 'string' ? detail.trim() : ''
  if (text && status !== 401) return new ReceptionApiError(text, status)

  switch (status) {
    case 401:
      return new ReceptionApiError('Tu sesión venció. Vuelve a iniciar sesión.', status)
    case 403:
      return new ReceptionApiError('Solo un administrador o gerente puede gestionar recepciones.', status)
    case 404:
      return new ReceptionApiError('La recepción o el elemento ya no existe.', status)
    case 409:
      return new ReceptionApiError('El estado de la recepción no permite esta acción. Actualiza e intenta de nuevo.', status)
    case 502:
      return new ReceptionApiError('Falló la generación del archivo. Reintenta; si falla el PDF, el Word sí se descarga.', status)
    case 503:
      return new ReceptionApiError('La generación de documentos no está disponible. Avisa a sistemas.', status)
    default:
      return new ReceptionApiError(fallback, status)
  }
}

/** Desde el error de $fetch. No se escribe en consola: trae datos de terceros. */
export function fromFetchError(err: any, fallback: string): ReceptionApiError {
  const status: number | undefined = err?.response?.status ?? err?.statusCode ?? err?.status
  return toReceptionApiError(status, err?.data?.detail, fallback)
}

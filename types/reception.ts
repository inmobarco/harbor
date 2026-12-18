// Recepcion de inmueble (inmobarco-api, /staff/receptions). El Area de
// Entregas arma el caso del inmueble que el arrendatario entrega, registra los
// cobros a su cargo y emite la pre-liquidacion y la liquidacion definitiva.
// La API guarda, numera y genera los documentos; Harbor captura y muestra.

/** Admin y manager. La API responde 403 a cualquier otro rol. */
export const RECEPTION_ROLES = ['admin', 'manager']

export const RECEPTION_STATUSES = ['borrador', 'pre_liquidacion', 'liquidacion_final', 'cerrada', 'cancelada'] as const
export type ReceptionStatus = typeof RECEPTION_STATUSES[number]

/** Estados en que el encabezado y los cobros se editan. */
export const OPEN_STATUSES: readonly ReceptionStatus[] = ['borrador', 'pre_liquidacion', 'liquidacion_final']

export const RECEPTION_STATUS_LABELS: Record<ReceptionStatus, string> = {
  borrador: 'Borrador',
  pre_liquidacion: 'Pre-liquidación emitida',
  liquidacion_final: 'Liquidación definitiva emitida',
  cerrada: 'Cerrada',
  cancelada: 'Cancelada',
}

export const CHARGE_KINDS = ['fijo', 'canon', 'servicio', 'reparacion', 'otro'] as const
export type ChargeKind = typeof CHARGE_KINDS[number]

export const CHARGE_KIND_LABELS: Record<ChargeKind, string> = {
  fijo: 'Cobro fijo',
  canon: 'Canon en mora',
  servicio: 'Servicio público o tasa',
  reparacion: 'Reparación',
  otro: 'Otro cobro',
}

export type StatementKind = 'pre_liquidacion' | 'liquidacion_final'

export const STATEMENT_KIND_LABELS: Record<StatementKind, string> = {
  pre_liquidacion: 'Pre-liquidación',
  liquidacion_final: 'Liquidación definitiva',
}

/** Límites de la API. */
export const MAX_CHARGES = 100
export const QUANTITY_MIN = 1
export const QUANTITY_MAX = 999
export const UNIT_PRICE_MAX = 10_000_000_000
export const RECEPTIONS_PAGE_SIZE = 50

// ---------------------------------------------------------------------------
// Respuestas (normalizadas a camelCase en lib/receptions.ts)
// ---------------------------------------------------------------------------

export interface ReceptionRef {
  id: number
  code: string
  status: ReceptionStatus
}

export interface PrefillContract {
  contractId: number
  contractNumber: string
  contractEndDate: string | null
  tenantName: string | null
  tenantDocument: string | null
  tenantEmail: string | null
  tenantPhone: string | null
  unitName: string | null
  apartment: string | null
  city: string | null
  address: string | null
}

export interface PrefillInspection {
  id: string
  propertyLabel: string | null
  unitLabel: string | null
  status: string
  submittedAt: string | null
  createdAt: string | null
}

export interface ReceptionPrefill {
  contractNumber: string
  contract: PrefillContract | null
  inspections: PrefillInspection[]
  existingReception: ReceptionRef | null
}

export interface ReceptionCharge {
  id: number
  position: number
  kind: ChargeKind
  kindLabel: string
  description: string
  quantity: number
  unitPrice: number
  subtotal: number
  isEstimate: boolean
  unitPriceLabel: string
  subtotalLabel: string
}

export interface ReceptionSection {
  code: string
  label: string
  charges: ReceptionCharge[]
  subtotal: number
  subtotalLabel: string
}

export interface ReceptionStatement {
  id: number
  kind: StatementKind
  version: number
  total: number
  issuedByUserId: number | null
  issuedByName: string | null
  issuedAt: string
}

/** Campos del encabezado: los mismos al crear y al editar. */
export interface ReceptionHeader {
  contractNumber: string
  contractId: number | null
  contractEndDate: string
  inspectionReportId: string | null
  tenantName: string
  tenantDocument: string | null
  tenantEmail: string | null
  tenantPhone: string | null
  unitName: string
  apartment: string
  city: string
  address: string | null
  moveOutDate: string | null
}

export interface ReceptionDetail extends ReceptionHeader {
  id: number
  code: string
  status: ReceptionStatus
  statusLabel: string
  notes: string | null
  billingReference: string | null
  createdByUserId: number | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
  closedAt: string | null
  contentChangedAt: string | null
  charges: ReceptionCharge[]
  sections: ReceptionSection[]
  total: number
  totalLabel: string
  totalInWords: string
  hasEstimates: boolean
  statements: ReceptionStatement[]
  hasUnissuedChanges: boolean
}

export interface ReceptionListItem {
  id: number
  code: string
  status: ReceptionStatus
  statusLabel: string
  contractNumber: string
  tenantName: string
  unitName: string
  apartment: string
  city: string
  contractEndDate: string | null
  moveOutDate: string | null
  total: number
  chargeCount: number
  lastStatementKind: StatementKind | null
  lastStatementVersion: number | null
  lastStatementIssuedAt: string | null
  hasUnissuedChanges: boolean
  createdByName: string | null
  createdAt: string
  updatedAt: string
  closedAt: string | null
}

export interface ReceptionListFilters {
  q: string
  statuses: ReceptionStatus[]
}

export interface IssuedStatement {
  id: number
  receptionId: number
  kind: StatementKind
  version: number
  total: number
}

export type ReceptionEventType =
  | 'creada' | 'actualizacion' | 'cambio_estado' | 'cobro_agregado'
  | 'cobro_modificado' | 'cobro_eliminado' | 'emision' | 'nota'

export interface ReceptionEvent {
  id: number
  eventType: ReceptionEventType | string
  fromStatus: string | null
  toStatus: string | null
  note: string | null
  metadata: Record<string, any>
  actorUserId: number | null
  actorName: string | null
  createdAt: string
}

// ---------------------------------------------------------------------------
// Formularios
// ---------------------------------------------------------------------------

/** Encabezado como lo escribe el usuario: todo texto, vacio = null. */
export interface ReceptionHeaderDraft {
  contractNumber: string
  contractEndDate: string
  tenantName: string
  tenantDocument: string
  tenantEmail: string
  tenantPhone: string
  unitName: string
  apartment: string
  city: string
  address: string
  moveOutDate: string
}

export interface ChargeDraft {
  kind: ChargeKind
  description: string
  quantity: string
  unitPrice: string
  isEstimate: boolean
}

export interface ChargePayload {
  kind: ChargeKind
  description: string
  quantity: number
  unit_price: number
  is_estimate: boolean
}

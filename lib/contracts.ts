import {
  CONTRACT_CUTOFF_DAYS,
  CONTRACT_ID_TYPES,
  CUTOFF_DAY_MAX,
  CUTOFF_DAY_MIN,
  MAX_CO_DEBTORS,
  MIN_CO_DEBTORS_NEW,
  RENT_MAX,
  RENT_MIN,
  START_WARN_DAYS,
  TERM_MAX,
  TERM_MIN,
} from '~/types/contract'
import type {
  AdjustmentDirection,
  ContractDetail,
  ContractIdType,
  ContractOverview,
  ContractPersonFull,
  ContractListItem,
  ContractPerson,
  ContractProperty,
  ContractStatus,
  LeaseContractDraft,
  LeaseContractPayload,
  LeaseContractUpdatePayload,
  LeaseDocument,
  LeaseDocumentsResult,
  LeasePersonDraft,
  LeasePersonPayload,
  LeasePreservedFields,
  NameConflict,
  OverviewLease,
  OverviewOwner,
  OwnerAdjustment,
  OwnerParty,
  OwnerPayee,
  OwnerPayout,
  PayoutStatus,
  PersonKind,
  RecurringAdjustment,
  RentChange,
} from '~/types/contract'

// Reglas copiadas de inmobarco-api/app/contracts/schemas.py. La API sigue
// siendo la fuente de verdad: aqui solo se adelanta el error junto al campo.

// ---------------------------------------------------------------------------
// Borradores
// ---------------------------------------------------------------------------

let localSeq = 0
function newLocalId(): string {
  localSeq += 1
  return `p${Date.now().toString(36)}${localSeq}`
}

export function emptyPersonDraft(): LeasePersonDraft {
  return {
    localId: newLocalId(),
    kind: 'natural',
    firstNames: '',
    lastNames: '',
    idType: 'CC',
    idNumber: '',
    idCheckDigit: '',
    phone: '',
    email: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    storedId: null,
  }
}

export function emptyLeaseDraft(): LeaseContractDraft {
  return {
    contractNumber: '',
    contractSuffix: '',
    residentialComplexId: '',
    apartment: '',
    address: '',
    parking: '',
    storageRoom: '',
    rentAmount: '',
    insurer: '',
    insuranceStudyNumber: '',
    startDate: '',
    termMonths: '12',
    cutoffDay: '',
    tenant: emptyPersonDraft(),
    coDebtors: [emptyPersonDraft()],
    preserved: null,
    storedPeriod: null,
  }
}

/**
 * Copia un tercero guardado al borrador y lo marca como guardado: nombre y
 * documento quedan de solo lectura (se cambian con "Editar tercero"). El
 * contacto se puede ajustar: el contrato lo actualiza al guardar.
 */
export function applyStoredPerson(draft: LeasePersonDraft, p: ContractPerson): void {
  draft.storedId = p.id
  draft.kind = p.kind
  draft.firstNames = p.firstNames
  draft.lastNames = p.lastNames ?? ''
  draft.idType = p.idType
  draft.idNumber = p.idNumber
  draft.idCheckDigit = p.idCheckDigit ?? ''
  draft.phone = p.phone ?? ''
  draft.email = p.email ?? ''
  draft.emergencyContactName = p.emergencyContactName ?? ''
  draft.emergencyContactPhone = p.emergencyContactPhone ?? ''
}

/** Deja la persona en blanco conservando su llave y, si se pide, el documento. */
export function clearPerson(draft: LeasePersonDraft, keepDocument = false): void {
  const { localId, idType, idNumber } = draft
  Object.assign(draft, emptyPersonDraft(), { localId })
  if (keepDocument) {
    draft.idType = idType
    draft.idNumber = idNumber
  }
}

function personDraftFrom(p: ContractPerson): LeasePersonDraft {
  const draft = emptyPersonDraft()
  applyStoredPerson(draft, p)
  return draft
}

/**
 * Borrador para corregir un contrato (PUT) a partir de su detalle. Los
 * codeudores quedan como estan guardados (pueden ser 0 en un importado).
 */
export function draftFromDetail(d: ContractDetail, complexAddress: string | null): LeaseContractDraft {
  return {
    contractNumber: d.contractNumber,
    contractSuffix: d.contractSuffix,
    residentialComplexId: d.residentialComplexId ? String(d.residentialComplexId) : '',
    apartment: d.apartment,
    address: d.addressOverride ?? complexAddress ?? d.address ?? '',
    parking: d.parking ?? '',
    storageRoom: d.storageRoom ?? '',
    rentAmount: String(d.rentAmount),
    insurer: d.insurer,
    insuranceStudyNumber: d.insuranceStudyNumber ?? '',
    startDate: d.startDate,
    termMonths: String(d.termMonths),
    cutoffDay: String(d.cutoffDay),
    tenant: d.tenant ? personDraftFrom(d.tenant) : emptyPersonDraft(),
    coDebtors: d.coDebtors.map(personDraftFrom),
    preserved: { ...d.preserved },
    storedPeriod: { startDate: d.startDate, termMonths: d.termMonths, endDate: d.endDate },
  }
}

// ---------------------------------------------------------------------------
// Normalizacion (igual que la API)
// ---------------------------------------------------------------------------

/** Solo los digitos: "2.300.000" y "$ 2300000" dan 2300000. Vacio da null. */
export function parseDigits(value: string): number | null {
  const digits = value.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

/** String() porque un <input type="number"> con v-model entrega numero. */
function parseInteger(value: string | number): number | null {
  const text = String(value ?? '').trim()
  const n = Number(text)
  return text && Number.isInteger(n) ? n : null
}

function cleanSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** Celular: 10 digitos que empiezan por 3. Acepta espacios, guiones y +57. null si no cumple. */
export function normalizePhone(value: string): string | null {
  let digits = value.replace(/[\s\-().]/g, '')
  if (digits.startsWith('+57')) digits = digits.slice(3)
  else if (digits.startsWith('57') && digits.length === 12) digits = digits.slice(2)
  return /^3\d{9}$/.test(digits) ? digits : null
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/**
 * Documento como lo guarda la API: sin espacios ni puntos, en mayusculas. CC,
 * CE, TI y NIT solo digitos; en NIT el digito de verificacion puede venir
 * despues de "-". Devuelve null si no cumple la regla de su tipo.
 */
export function normalizeIdNumber(idType: ContractIdType, raw: string): { number: string, checkDigit: string | null } | null {
  let value = raw.replace(/[\s.]/g, '').toUpperCase()
  let checkDigit: string | null = null
  if (idType === 'CC' || idType === 'CE' || idType === 'TI' || idType === 'NIT') {
    if (idType === 'NIT' && value.includes('-')) {
      const [num, dv] = value.split('-', 2)
      value = num
      checkDigit = dv || null
    }
    return /^\d{3,15}$/.test(value) ? { number: value, checkDigit } : null
  }
  return /^[A-Z0-9]{3,20}$/.test(value) ? { number: value, checkDigit: null } : null
}

/** Llave para comparar documentos entre personas. null si aun no es valido. */
export function documentKey(p: Pick<LeasePersonDraft, 'idType' | 'idNumber'>): string | null {
  const n = normalizeIdNumber(p.idType, p.idNumber)
  return n ? `${p.idType}:${n.number}` : null
}

/** localId de las personas cuyo documento se repite con otra del formulario. */
export function duplicatedPersons(draft: LeaseContractDraft): Set<string> {
  const byKey = new Map<string, string[]>()
  for (const p of [draft.tenant, ...draft.coDebtors]) {
    const key = documentKey(p)
    if (!key) continue
    byKey.set(key, [...(byKey.get(key) ?? []), p.localId])
  }
  const dup = new Set<string>()
  for (const ids of byKey.values()) if (ids.length > 1) ids.forEach(id => dup.add(id))
  return dup
}

// ---------------------------------------------------------------------------
// Validacion en el cliente
// ---------------------------------------------------------------------------

function validatePerson(p: LeasePersonDraft, prefix: string, errors: Record<string, string>): void {
  const set = (field: string, msg: string) => { errors[`${prefix}.${field}`] = msg }

  if (!cleanSpaces(p.firstNames)) set('first_names', p.kind === 'legal' ? 'La razón social es obligatoria' : 'Los nombres son obligatorios')
  if (p.kind === 'natural' && !cleanSpaces(p.lastNames)) set('last_names', 'Los apellidos son obligatorios')
  if (p.kind === 'legal' && p.idType !== 'NIT') set('id_type', 'Una persona jurídica se identifica con NIT')

  if (!p.idNumber.trim()) {
    set('id_number', 'El documento es obligatorio')
  } else if (!normalizeIdNumber(p.idType, p.idNumber)) {
    set('id_number', p.idType === 'PA' || p.idType === 'PPT'
      ? `El documento ${p.idType} debe tener solo letras y números (3 a 20)`
      : `El documento ${p.idType} debe tener solo dígitos (3 a 15)`)
  }
  if (p.kind === 'legal' && p.idCheckDigit.trim() && !/^\d$/.test(p.idCheckDigit.trim())) {
    set('id_check_digit', 'Un solo dígito')
  }

  if (!p.phone.trim()) set('phone', 'El celular es obligatorio')
  else if (!normalizePhone(p.phone)) set('phone', 'Debe ser un celular de 10 dígitos que empiece por 3')

  if (!p.email.trim()) set('email', 'El correo es obligatorio')
  else if (!EMAIL_RE.test(p.email.trim())) set('email', 'Correo inválido')

  if (p.emergencyContactPhone.trim() && !normalizePhone(p.emergencyContactPhone)) {
    set('emergency_contact_phone', 'Debe ser un celular de 10 dígitos que empiece por 3')
  }
}

/** create: POST (contrato nuevo). update: PUT, que acepta lo de los importados. */
export type LeaseFormMode = 'create' | 'update'

/**
 * Errores por campo con las mismas llaves que el 422 de la API ("tenant.phone"…).
 * Un contrato nuevo exige dia de pago 10, 20 o 30 y al menos un codeudor; al
 * corregir se acepta dia de 1 a 31 y de 0 a 3 codeudores.
 */
export function validateLease(d: LeaseContractDraft, mode: LeaseFormMode = 'create'): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!d.contractNumber.trim()) errors.contract_number = 'El número es obligatorio'
  else if (!/^\d{1,20}$/.test(d.contractNumber.trim())) errors.contract_number = 'Solo dígitos'
  if (!/^[A-Za-z]{0,3}$/.test(d.contractSuffix.trim())) errors.contract_suffix = 'Vacío o letras'

  if (!d.residentialComplexId) errors.residential_complex_id = 'Elige el conjunto'
  if (!cleanSpaces(d.apartment)) errors.apartment = 'El apartamento es obligatorio'
  else if (cleanSpaces(d.apartment).length > 20) errors.apartment = 'Máximo 20 caracteres'
  if (d.address.trim().length > 255) errors.address_override = 'Máximo 255 caracteres'
  if (d.parking.trim().length > 20) errors.parking = 'Máximo 20 caracteres'
  if (d.storageRoom.trim().length > 20) errors.storage_room = 'Máximo 20 caracteres'

  const rent = parseDigits(d.rentAmount)
  if (rent === null) errors.rent_amount = 'El canon es obligatorio'
  else if (rent < RENT_MIN || rent > RENT_MAX) errors.rent_amount = `Entre ${formatCop(RENT_MIN)} y ${formatCop(RENT_MAX)}`

  if (!cleanSpaces(d.insurer)) errors.insurer = 'La aseguradora es obligatoria'
  if (d.insuranceStudyNumber.trim().length > 30) errors.insurance_study_number = 'Máximo 30 caracteres'

  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.startDate)) errors.start_date = 'La fecha de inicio es obligatoria'
  const term = parseInteger(d.termMonths)
  if (term === null || term < TERM_MIN || term > TERM_MAX) errors.term_months = `De ${TERM_MIN} a ${TERM_MAX} meses`
  const cutoff = parseInteger(d.cutoffDay)
  if (mode === 'create') {
    if (!CONTRACT_CUTOFF_DAYS.includes(cutoff as 10 | 20 | 30)) errors.cutoff_day = 'Elige 10, 20 o 30'
  } else if (cutoff === null || cutoff < CUTOFF_DAY_MIN || cutoff > CUTOFF_DAY_MAX) {
    errors.cutoff_day = `Elige un día de ${CUTOFF_DAY_MIN} a ${CUTOFF_DAY_MAX}`
  }

  const minCoDebtors = mode === 'create' ? MIN_CO_DEBTORS_NEW : 0
  if (d.coDebtors.length < minCoDebtors) errors.co_debtors = 'Un contrato nuevo lleva al menos un codeudor'
  else if (d.coDebtors.length > MAX_CO_DEBTORS) errors.co_debtors = `Máximo ${MAX_CO_DEBTORS} codeudores`

  validatePerson(d.tenant, 'tenant', errors)
  d.coDebtors.forEach((p, i) => validatePerson(p, `co_debtors.${i}`, errors))

  const dup = duplicatedPersons(d)
  const people: [LeasePersonDraft, string][] = [[d.tenant, 'tenant'], ...d.coDebtors.map((p, i) => [p, `co_debtors.${i}`] as [LeasePersonDraft, string])]
  for (const [p, prefix] of people) {
    if (dup.has(p.localId)) errors[`${prefix}.id_number`] = 'Este documento se repite en el contrato'
  }

  return errors
}

// ---------------------------------------------------------------------------
// Cuerpo del envio
// ---------------------------------------------------------------------------

function personPayload(p: LeasePersonDraft): LeasePersonPayload {
  const legal = p.kind === 'legal'
  const payload: LeasePersonPayload = {
    kind: p.kind,
    first_names: cleanSpaces(p.firstNames),
    last_names: legal ? null : cleanSpaces(p.lastNames),
    id_type: legal ? 'NIT' : p.idType,
    id_number: p.idNumber.trim(),
    id_check_digit: legal && p.idCheckDigit.trim() ? p.idCheckDigit.trim() : null,
    phone: p.phone.trim(),
    email: p.email.trim(),
  }
  // Opcionales: vacios no se envian (en un tercero guardado, la API conserva los suyos)
  if (p.emergencyContactName.trim()) payload.emergency_contact_name = cleanSpaces(p.emergencyContactName)
  if (p.emergencyContactPhone.trim()) payload.emergency_contact_phone = p.emergencyContactPhone.trim()
  return payload
}

/**
 * Cuerpo de POST /staff/contracts/lease y PUT /staff/contracts/{id}/lease.
 * address_override va solo si la direccion difiere de la del conjunto: la API
 * guarda en el inmueble lo que se imprime, asi que mandar null con un
 * inmueble que tenia otra direccion la devolveria a la del conjunto.
 */
export function buildLeasePayload(d: LeaseContractDraft, complexAddress: string | null): LeaseContractPayload {
  const address = cleanSpaces(d.address)
  return {
    contract_number: d.contractNumber.trim(),
    contract_suffix: d.contractSuffix.trim().toUpperCase(),
    residential_complex_id: parseInteger(d.residentialComplexId),
    apartment: cleanSpaces(d.apartment),
    address_override: address && address !== cleanSpaces(complexAddress ?? '') ? address : null,
    parking: d.parking.trim(),
    storage_room: d.storageRoom.trim(),
    rent_amount: parseDigits(d.rentAmount),
    insurer: cleanSpaces(d.insurer),
    insurance_study_number: d.insuranceStudyNumber.trim(),
    start_date: d.startDate,
    term_months: parseInteger(d.termMonths),
    cutoff_day: parseInteger(d.cutoffDay),
    tenant: personPayload(d.tenant),
    co_debtors: d.coDebtors.map(personPayload),
  }
}

/**
 * Fin que se conserva al corregir: el guardado, si no sigue la regla de inicio
 * + plazo (importados) y el admin no cambio inicio ni plazo. null: la API lo
 * calcula.
 */
export function preservedEndDate(d: LeaseContractDraft): string | null {
  const p = d.storedPeriod
  if (!p?.endDate) return null
  if (d.startDate !== p.startDate || parseInteger(d.termMonths) !== p.termMonths) return null
  return p.endDate !== leaseEnd(p.startDate, p.termMonths) ? p.endDate : null
}

/**
 * Cuerpo de PUT /staff/contracts/{id}/lease. Lleva ademas lo que el formulario
 * no muestra (asesor, notas, deposito, terminacion…), tal como vino del
 * detalle: el PUT reescribe esos campos y omitirlos los borraria.
 */
export function buildLeaseUpdatePayload(d: LeaseContractDraft, complexAddress: string | null): LeaseContractUpdatePayload {
  const preserved: LeasePreservedFields = d.preserved ?? {
    property_type_id: null,
    advisor_user_id: null,
    arrendasoft_code: null,
    notes: null,
    security_deposit_amount: null,
    security_deposit_returned_on: null,
    ending_notice_on: null,
    terminated_on: null,
  }
  return {
    ...buildLeasePayload(d, complexAddress),
    ...preserved,
    end_date: preservedEndDate(d),
  }
}

/** Cuerpo del PATCH de un tercero: solo los campos que cambiaron. */
export function personPatch(before: ContractPerson, after: LeasePersonDraft): Record<string, string | null> {
  const legal = after.kind === 'legal'
  const next: Record<string, string | null> = {
    kind: after.kind,
    first_names: cleanSpaces(after.firstNames),
    last_names: legal ? null : cleanSpaces(after.lastNames) || null,
    id_type: legal ? 'NIT' : after.idType,
    id_number: after.idNumber.replace(/[\s.]/g, '').toUpperCase(),
    id_check_digit: legal ? after.idCheckDigit.trim() || null : null,
    phone: after.phone.trim() || null,
    email: after.email.trim().toLowerCase() || null,
    emergency_contact_name: cleanSpaces(after.emergencyContactName) || null,
    emergency_contact_phone: after.emergencyContactPhone.trim() || null,
  }
  const prev: Record<string, string | null> = {
    kind: before.kind,
    first_names: before.firstNames,
    last_names: before.lastNames,
    id_type: before.idType,
    id_number: before.idNumber,
    id_check_digit: before.idCheckDigit,
    phone: before.phone,
    email: before.email,
    emergency_contact_name: before.emergencyContactName,
    emergency_contact_phone: before.emergencyContactPhone,
  }
  const changes: Record<string, string | null> = {}
  for (const [k, v] of Object.entries(next)) if (v !== (prev[k] ?? null)) changes[k] = v
  return changes
}

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

function parseIsoDate(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * Ultimo dia del contrato: inicio + plazo − 1 dia (20/12/2026 a 12 meses →
 * 19/12/2027). Si el dia de inicio no existe en el mes final (31/01 a 1 mes),
 * termina el ultimo dia de ese mes (28/02). Igual que formatting.lease_end.
 */
export function leaseEnd(startIso: string, months: number): string | null {
  const parts = parseIsoDate(startIso)
  if (!parts || !Number.isInteger(months) || months < 1) return null
  const [y, m, d] = parts
  const monthIndex = m - 1 + months
  const ty = y + Math.floor(monthIndex / 12)
  const tm = (monthIndex % 12) + 1
  const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate()
  if (d > lastDay) return toIso(ty, tm, lastDay)
  const end = new Date(Date.UTC(ty, tm - 1, d - 1))
  return toIso(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate())
}

export function todayIso(): string {
  const now = new Date()
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/** Dias entre hoy y la fecha (positivo si es futura). */
export function daysFromToday(iso: string): number | null {
  const a = parseIsoDate(iso)
  const b = parseIsoDate(todayIso())
  if (!a || !b) return null
  return Math.round((Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 86_400_000)
}

/** Igual que la API: avisa si el inicio esta a mas de 60 dias de hoy, antes o despues. */
export function startDateWarning(iso: string): string | null {
  const days = daysFromToday(iso)
  if (days === null || Math.abs(days) <= START_WARN_DAYS) return null
  return days > 0
    ? `La fecha de inicio está a ${days} días de hoy (más de ${START_WARN_DAYS}). Revísala antes de elaborar.`
    : `La fecha de inicio fue hace ${-days} días (más de ${START_WARN_DAYS}). Revísala antes de elaborar.`
}

const dateFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const dateTimeFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** "2026-12-20" → "20 dic 2026", sin correrse un dia por la zona horaria. */
export function formatDateOnly(iso: string | null): string {
  const p = iso ? parseIsoDate(iso.slice(0, 10)) : null
  return p ? dateFormat.format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))) : '—'
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateTimeFormat.format(d)
}

const copFormat = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export function formatCop(value: number): string {
  return copFormat.format(value)
}

const pctFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })
/** Porcentaje que la API manda en puntos: 8.5 → "8,5 %". */
export function formatPct(points: number | null): string {
  return points === null ? '—' : `${pctFormat.format(points)} %`
}

const periodFormat = new Intl.DateTimeFormat('es-CO', { month: 'short', year: 'numeric', timeZone: 'UTC' })
/** Periodo (dia 1 del mes): "2026-12-01" → "dic 2026". */
export function formatPeriod(iso: string | null): string {
  const p = iso ? parseIsoDate(iso.slice(0, 10)) : null
  return p ? periodFormat.format(new Date(Date.UTC(p[0], p[1] - 1, 1))) : '—'
}

/** Nombre impreso: nombres y apellidos, o la razon social de una juridica. */
export function personName(p: Pick<ContractPerson, 'firstNames' | 'lastNames'>): string {
  return [p.firstNames, p.lastNames].filter(Boolean).join(' ')
}

/** "CC 1.036.123.456" o "NIT 901.559.457-0". Los documentos de letras van tal cual. */
export function formatDocument(idType: string | null, idNumber: string | null, checkDigit?: string | null): string {
  if (!idNumber) return '—'
  const grouped = /^\d+$/.test(idNumber) ? idNumber.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : idNumber
  return [idType, grouped + (checkDigit ? `-${checkDigit}` : '')].filter(Boolean).join(' ')
}

// ---------------------------------------------------------------------------
// Respuestas
// ---------------------------------------------------------------------------

function str(v: unknown): string | null {
  return v === null || v === undefined || v === '' ? null : String(v)
}

function normalizeDocument(raw: any): LeaseDocument {
  return {
    kind: raw.kind === 'cover_letter' ? 'cover_letter' : 'contract',
    format: raw.format === 'pdf' ? 'pdf' : 'docx',
    filename: String(raw.filename ?? ''),
    url: String(raw.url ?? ''),
    urlExpiresAt: raw.url_expires_at ?? null,
  }
}

const DOCUMENT_ORDER = ['contract:pdf', 'contract:docx', 'cover_letter:pdf', 'cover_letter:docx']

export function normalizeDocumentsResult(raw: any): LeaseDocumentsResult {
  const documents: LeaseDocument[] = Array.isArray(raw.documents) ? raw.documents.map(normalizeDocument) : []
  documents.sort((a, b) => DOCUMENT_ORDER.indexOf(`${a.kind}:${a.format}`) - DOCUMENT_ORDER.indexOf(`${b.kind}:${b.format}`))
  return {
    contractId: Number(raw.contract_id),
    generationId: Number(raw.generation_id),
    expiresAt: raw.expires_at ?? null,
    documents,
    warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((w: unknown) => typeof w === 'string' && w) : [],
    regenerated: raw.regenerated === true,
  }
}

function toIdType(v: unknown): ContractIdType {
  return (CONTRACT_ID_TYPES as readonly string[]).includes(String(v)) ? String(v) as ContractIdType : 'CC'
}

export function normalizePerson(raw: any): ContractPerson {
  return {
    id: Number(raw.id),
    kind: (raw.kind === 'legal' ? 'legal' : 'natural') as PersonKind,
    firstNames: String(raw.first_names ?? ''),
    lastNames: str(raw.last_names),
    idType: toIdType(raw.id_type),
    idNumber: String(raw.id_number ?? ''),
    idCheckDigit: str(raw.id_check_digit),
    phone: str(raw.phone),
    email: str(raw.email),
    emergencyContactName: str(raw.emergency_contact_name),
    emergencyContactPhone: str(raw.emergency_contact_phone),
  }
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function normalizePersonFull(raw: any): ContractPersonFull {
  return {
    ...normalizePerson(raw),
    legalRepresentativeId: numOrNull(raw.legal_representative_id),
    withholdingPct: numOrNull(raw.withholding_pct),
    address: str(raw.address),
    city: str(raw.city),
    notes: str(raw.notes),
    isActive: raw.is_active !== false,
  }
}

export function normalizeProperty(raw: any): ContractProperty {
  return {
    id: Number(raw.id),
    residentialComplexId: Number(raw.residential_complex_id),
    apartment: String(raw.apartment ?? ''),
    address: str(raw.address),
    addressOverride: str(raw.address_override),
    parking: str(raw.parking),
    storageRoom: str(raw.storage_room),
  }
}

function toStatus(v: unknown): ContractStatus {
  return v === 'pending' || v === 'auto_renewal' || v === 'ending' || v === 'terminated' ? v : 'active'
}

function intOrNull(v: unknown): number | null {
  const n = Number(v)
  return v === null || v === undefined || v === '' || !Number.isFinite(n) ? null : n
}

export function normalizeListItem(raw: any): ContractListItem {
  return {
    id: Number(raw.id),
    cto: String(raw.cto ?? `${raw.contract_number ?? ''}${raw.contract_suffix ?? ''}`),
    residentialComplexName: str(raw.residential_complex_name),
    apartment: String(raw.apartment ?? ''),
    startDate: String(raw.start_date ?? ''),
    endDate: str(raw.end_date),
    status: toStatus(raw.status),
    tenantName: str(raw.tenant_name),
    createdByName: str(raw.created_by_name),
    createdAt: String(raw.created_at ?? ''),
    hasDocuments: raw.generation_id !== null && raw.generation_id !== undefined,
    filesAvailable: raw.files_available === true,
  }
}

export function normalizeDetail(raw: any): ContractDetail {
  return {
    id: Number(raw.id),
    cto: String(raw.cto ?? ''),
    contractNumber: String(raw.contract_number ?? ''),
    contractSuffix: String(raw.contract_suffix ?? ''),
    residentialComplexId: intOrNull(raw.residential_complex_id),
    residentialComplexName: str(raw.residential_complex_name),
    unitName: str(raw.unit_name),
    apartment: String(raw.apartment ?? ''),
    address: str(raw.address),
    addressOverride: str(raw.address_override),
    parking: str(raw.parking),
    storageRoom: str(raw.storage_room),
    rentAmount: Number(raw.rent_amount),
    insurer: String(raw.insurer ?? ''),
    insuranceStudyNumber: str(raw.insurance_study_number),
    startDate: String(raw.start_date ?? ''),
    endDate: str(raw.end_date),
    termMonths: Number(raw.term_months),
    cutoffDay: Number(raw.cutoff_day),
    status: toStatus(raw.status),
    tenant: raw.tenant ? normalizePerson(raw.tenant) : null,
    coDebtors: Array.isArray(raw.co_debtors) ? raw.co_debtors.map(normalizePerson) : [],
    preserved: {
      property_type_id: intOrNull(raw.property_type_id),
      advisor_user_id: intOrNull(raw.advisor_user_id),
      arrendasoft_code: str(raw.arrendasoft_code),
      notes: str(raw.notes),
      security_deposit_amount: intOrNull(raw.security_deposit_amount),
      security_deposit_returned_on: str(raw.security_deposit_returned_on),
      ending_notice_on: str(raw.ending_notice_on),
      terminated_on: str(raw.terminated_on),
    },
    latestGeneration: raw.latest_generation
      ? {
          id: Number(raw.latest_generation.id),
          createdAt: String(raw.latest_generation.created_at ?? ''),
          filesAvailable: raw.latest_generation.files_available === true,
        }
      : null,
  }
}

/** Colores del estado (listado y corregir). */
export const CONTRACT_STATUS_CLASSES: Record<ContractStatus, string> = {
  pending: 'bg-harbor-blue/15 text-harbor-blue-dark',
  active: 'bg-emerald-100 text-emerald-800',
  auto_renewal: 'bg-amber-100 text-amber-800',
  ending: 'bg-orange-100 text-orange-800',
  terminated: 'bg-harbor-surface-gray text-harbor-black/60',
}

function list<T>(raw: unknown, map: (r: any) => T): T[] {
  return Array.isArray(raw) ? raw.filter(Boolean).map(map) : []
}

function toDirection(v: unknown): AdjustmentDirection {
  return Number(v) === 1 ? 1 : -1
}

function normalizeRentChange(r: any): RentChange {
  return { effectiveFrom: String(r.effective_from ?? ''), amount: Number(r.amount) || 0, notes: str(r.notes) }
}

function overviewBase(raw: any) {
  return {
    id: Number(raw.id),
    cto: String(raw.cto ?? ''),
    arrendasoftCode: str(raw.arrendasoft_code),
    startDate: String(raw.start_date ?? ''),
    endDate: str(raw.end_date),
    termMonths: Number(raw.term_months) || 0,
    status: toStatus(raw.status),
    currentPeriodEnd: str(raw.current_period_end),
    daysToPeriodEnd: numOrNull(raw.days_to_period_end),
    endingNoticeOn: str(raw.ending_notice_on),
    terminatedOn: str(raw.terminated_on),
    advisorName: str(raw.advisor_name),
    notes: str(raw.notes),
    createdAt: String(raw.created_at ?? ''),
    updatedAt: str(raw.updated_at),
    rentHistory: list(raw.rent_history, normalizeRentChange),
  }
}

function normalizeOverviewLease(raw: any): OverviewLease {
  return {
    ...overviewBase(raw),
    residentialComplexName: str(raw.residential_complex_name),
    unitName: str(raw.unit_name),
    apartment: String(raw.apartment ?? ''),
    address: str(raw.address),
    city: str(raw.city),
    parking: str(raw.parking),
    storageRoom: str(raw.storage_room),
    propertyTypeName: str(raw.property_type_name),
    wasiPropertyId: numOrNull(raw.wasi_property_id),
    epmContractNumber: str(raw.epm_contract_number),
    rentAmount: Number(raw.rent_amount) || 0,
    cutoffDay: Number(raw.cutoff_day) || 0,
    insurer: String(raw.insurer ?? ''),
    insuranceStudyNumber: str(raw.insurance_study_number),
    securityDepositAmount: numOrNull(raw.security_deposit_amount),
    securityDepositReturnedOn: str(raw.security_deposit_returned_on),
    createdByName: str(raw.created_by_name),
    hasDocuments: !!raw.latest_generation,
    tenant: raw.tenant ? normalizePersonFull(raw.tenant) : null,
    coDebtors: list(raw.co_debtors, normalizePersonFull),
  }
}

function normalizeOwnerParty(r: any): OwnerParty {
  return { ...normalizePersonFull(r), role: r.role === 'attorney' ? 'attorney' : 'owner' }
}

function normalizePayee(r: any): OwnerPayee {
  return {
    bankAccountId: Number(r.bank_account_id),
    bank: String(r.bank ?? ''),
    accountType: String(r.account_type ?? ''),
    // Texto: puede empezar por cero
    accountNumber: String(r.account_number ?? ''),
    sharePct: Number(r.share_pct) || 0,
    holderName: String(r.holder_name ?? ''),
    holderIdType: str(r.holder_id_type),
    holderIdNumber: str(r.holder_id_number),
  }
}

function normalizeRecurring(r: any): RecurringAdjustment {
  return {
    id: Number(r.id),
    concept: String(r.concept ?? ''),
    direction: toDirection(r.direction),
    description: str(r.description),
    amount: Number(r.amount) || 0,
    firstPeriod: String(r.first_period ?? ''),
    lastPeriod: str(r.last_period),
    notes: str(r.notes),
    cancelledAt: str(r.cancelled_at),
  }
}

function normalizeAdjustment(r: any): OwnerAdjustment {
  return {
    id: Number(r.id),
    concept: String(r.concept ?? ''),
    direction: toDirection(r.direction),
    description: str(r.description),
    totalAmount: Number(r.total_amount) || 0,
    installments: Number(r.installments) || 1,
    installmentsApplied: Number(r.installments_applied) || 0,
    firstPeriod: String(r.first_period ?? ''),
    notes: str(r.notes),
    cancelledAt: str(r.cancelled_at),
  }
}

function toPayoutStatus(v: unknown): PayoutStatus {
  return v === 'closed' || v === 'paid' ? v : 'draft'
}

function normalizePayout(r: any): OwnerPayout {
  return {
    id: Number(r.id),
    period: String(r.period ?? ''),
    status: toPayoutStatus(r.status),
    netAmount: numOrNull(r.net_amount),
    closedAt: str(r.closed_at),
    paidAt: str(r.paid_at),
  }
}

function normalizeOverviewOwner(raw: any): OverviewOwner {
  return {
    ...overviewBase(raw),
    ownerRentAmount: Number(raw.owner_rent_amount) || 0,
    commissionPct: Number(raw.commission_pct) || 0,
    paymentDay: numOrNull(raw.payment_day),
    gmfExempt: raw.gmf_exempt === true,
    parties: list(raw.parties, normalizeOwnerParty),
    payees: list(raw.payees, normalizePayee),
    recurringAdjustments: list(raw.recurring_adjustments, normalizeRecurring),
    adjustments: list(raw.adjustments, normalizeAdjustment),
    payouts: list(raw.payouts, normalizePayout),
  }
}

export function normalizeOverview(raw: any): ContractOverview {
  return {
    lease: normalizeOverviewLease(raw?.lease ?? {}),
    owner: raw?.owner ? normalizeOverviewOwner(raw.owner) : null,
  }
}

// ---------------------------------------------------------------------------
// Valor a girar al propietario (estimado en Harbor, solo consulta)
// ---------------------------------------------------------------------------
// Toda la cuenta vive en computeOwnerPayout: cuando la API entregue el valor,
// se reemplaza esta funcion y la pagina no cambia.

export const PAYOUT_IVA_RATE = 0.19
export const PAYOUT_GMF_RATE = 0.004

/** Linea del desglose con signo: negativa descuenta, positiva suma. Sin redondear. */
export interface PayoutLine {
  key: string
  label: string
  detail: string | null
  amount: number
}

export interface OwnerPayoutEstimate {
  /** Periodo calculado: dia 1 del mes, "2026-12-01". */
  period: string
  regularLines: PayoutLine[]
  /** null si no se puede calcular (ver regularBlocked). */
  regularTotal: number | null
  regularBlocked: string | null
  /** Descuentos fijos y novedades que aplican al periodo. */
  monthLines: PayoutLine[]
  /** null si no se puede calcular (ver monthBlocked) o si ya hay giro cerrado. */
  monthTotal: number | null
  monthBlocked: string | null
  /** Giro del periodo cerrado o pagado: su neto reemplaza el calculo. */
  settled: { status: PayoutStatus, netAmount: number } | null
}

/** Periodo del mes en curso en Colombia: "2026-12-01". */
export function currentPeriodBogota(now: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now)
  return `${ymd.slice(0, 7)}-01`
}

/** Compara periodos por año y mes ("2026-12-01" o "2026-12-01T00:00:00"). */
function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

/**
 * Valor a girar regular y del periodo. Regular = canon − comision − IVA de la
 * comision − 4×1000 + retefuente (la retencion que el propietario le practica
 * a Inmobarco sobre la comision: aumenta el giro). Este mes = regular ±
 * descuentos fijos vigentes y novedades que empiezan en el periodo.
 */
export function computeOwnerPayout(owner: OverviewOwner, period: string = currentPeriodBogota()): OwnerPayoutEstimate {
  const p = monthKey(period)
  const rent = owner.ownerRentAmount
  const commission = rent * owner.commissionPct / 100
  const iva = commission * PAYOUT_IVA_RATE
  const gmf = owner.gmfExempt ? 0 : rent * PAYOUT_GMF_RATE

  // Retefuente: la del propietario (role owner). Varios con porcentajes
  // distintos no tienen una regla definida: no se calcula.
  const rates = [...new Set(owner.parties.filter(x => x.role === 'owner').map(x => x.withholdingPct ?? 0))]
  const withholdingPct = rates.length === 1 ? rates[0]! : rates.length === 0 ? 0 : null
  const regularBlocked = withholdingPct === null
    ? 'Los propietarios tienen porcentajes de retefuente distintos: no se puede calcular el giro.'
    : null

  const regularLines: PayoutLine[] = [
    { key: 'rent', label: 'Canon del propietario', detail: null, amount: rent },
    { key: 'commission', label: `Comisión ${formatPct(owner.commissionPct)}`, detail: null, amount: -commission },
    { key: 'iva', label: `IVA de la comisión ${formatPct(PAYOUT_IVA_RATE * 100)}`, detail: null, amount: -iva },
    { key: 'gmf', label: '4×1000', detail: owner.gmfExempt ? 'Exento' : null, amount: -gmf },
  ]
  if (withholdingPct !== null) {
    regularLines.push({
      key: 'withholding',
      label: `Retefuente ${formatPct(withholdingPct)}`,
      detail: 'Sobre la comisión',
      amount: commission * withholdingPct / 100,
    })
  }
  const regularTotal = regularBlocked ? null : regularLines.reduce((s, l) => s + l.amount, 0)

  const monthLines: PayoutLine[] = []
  for (const a of owner.recurringAdjustments) {
    if (a.cancelledAt) continue
    if (monthKey(a.firstPeriod) > p) continue
    if (a.lastPeriod && monthKey(a.lastPeriod) < p) continue
    monthLines.push({ key: `r-${a.id}`, label: a.concept, detail: a.description, amount: a.direction * a.amount })
  }
  // Novedad en cuotas vigente: la API aun no entrega el valor de cada cuota.
  const multiInstallment = owner.adjustments.some(a =>
    !a.cancelledAt && a.installments > 1 && monthKey(a.firstPeriod) <= p && a.installmentsApplied < a.installments,
  )
  for (const a of owner.adjustments) {
    if (a.cancelledAt || monthKey(a.firstPeriod) !== p) continue
    monthLines.push({ key: `a-${a.id}`, label: a.concept, detail: a.description, amount: a.direction * a.totalAmount })
  }

  const payout = owner.payouts.find(x =>
    monthKey(x.period) === p && (x.status === 'closed' || x.status === 'paid') && x.netAmount !== null,
  )
  const settled = payout ? { status: payout.status, netAmount: payout.netAmount! } : null

  let monthBlocked: string | null = null
  if (!settled) {
    if (regularBlocked) monthBlocked = regularBlocked
    else if (multiInstallment) monthBlocked = 'Hay una novedad en varias cuotas: la API todavía no entrega el valor de cada cuota, así que no se calcula el valor de este mes.'
  }
  const monthTotal = settled || monthBlocked || regularTotal === null
    ? null
    : regularTotal + monthLines.reduce((s, l) => s + l.amount, 0)

  return { period, regularLines, regularTotal, regularBlocked, monthLines, monthTotal, monthBlocked, settled }
}

export const DOCUMENT_KIND_LABELS: Record<LeaseDocument['kind'], string> = {
  contract: 'Contrato de arrendamiento',
  cover_letter: 'Carta de presentación',
}

// ---------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------

const CONTRACT_FIELD_LABELS: Record<string, string> = {
  contract_number: 'Número de contrato',
  contract_suffix: 'Sufijo',
  residential_complex_id: 'Conjunto',
  apartment: 'Apartamento',
  address_override: 'Dirección',
  parking: 'Parqueadero',
  storage_room: 'Cuarto útil',
  rent_amount: 'Canon',
  insurer: 'Aseguradora',
  insurance_study_number: 'Número de estudio',
  start_date: 'Fecha de inicio',
  term_months: 'Plazo',
  cutoff_day: 'Día de corte',
}

const PERSON_FIELD_LABELS: Record<string, string> = {
  kind: 'Tipo de persona',
  first_names: 'Nombres',
  last_names: 'Apellidos',
  id_type: 'Tipo de documento',
  id_number: 'Número de documento',
  id_check_digit: 'Dígito de verificación',
  phone: 'Celular',
  email: 'Correo',
  emergency_contact_name: 'Contacto de emergencia',
  emergency_contact_phone: 'Celular de emergencia',
}

/** Campos del PUT que el formulario no muestra: sus errores van en la lista general. */
const HIDDEN_FIELD_LABELS: Record<string, string> = {
  co_debtors: 'Codeudores',
  end_date: 'Fecha de fin',
  property_type_id: 'Tipo de inmueble',
  advisor_user_id: 'Asesor',
  arrendasoft_code: 'Código de Arrendasoft',
  notes: 'Notas',
  security_deposit_amount: 'Depósito de seguridad',
  security_deposit_returned_on: 'Devolución del depósito',
  ending_notice_on: 'Inicio de la terminación',
  terminated_on: 'Terminación',
}

export const CONTRACT_FIELD_KEYS = Object.keys(CONTRACT_FIELD_LABELS)
export const PERSON_FIELD_KEYS = Object.keys(PERSON_FIELD_LABELS)

/**
 * Llave de campo a partir del loc de FastAPI: ["body", "tenant", "phone"] da
 * "tenant.phone"; ["body", "co_debtors", 0, "phone"] da "co_debtors.0.phone".
 */
export function fieldKey(loc: unknown): string {
  if (!Array.isArray(loc)) return ''
  const path = loc[0] === 'body' ? loc.slice(1) : loc
  return path.map(String).join('.')
}

/** Nombre legible del campo para mostrarlo fuera del formulario. */
export function describeFieldKey(key: string): string {
  const parts = key.split('.')
  if (parts[0] === 'tenant') {
    return ['Arrendatario', PERSON_FIELD_LABELS[parts[1]] ?? parts.slice(1).join(' ')].filter(Boolean).join(' · ')
  }
  if (parts[0] === 'co_debtors') {
    const n = Number(parts[1])
    const who = parts[1] !== undefined && Number.isInteger(n) ? `Codeudor ${n + 1}` : 'Codeudores'
    const rest = parts[1] !== undefined && Number.isInteger(n) ? parts.slice(2) : parts.slice(1)
    return [who, PERSON_FIELD_LABELS[rest[0]] ?? rest.join(' ')].filter(Boolean).join(' · ')
  }
  return CONTRACT_FIELD_LABELS[parts[0]] ?? HIDDEN_FIELD_LABELS[parts[0]] ?? key
}

export class ContractApiError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
    /** Errores por campo (llave de fieldKey), para mostrarlos junto al input. */
    readonly fieldErrors: Record<string, string> = {},
    /** 409 person_name_mismatch: un documento ya existe con otro nombre. */
    readonly conflicts: NameConflict[] = [],
    /** 422 contract_incomplete al generar: lo que le falta al contrato guardado. */
    readonly missing: string[] = [],
  ) {
    super(message)
    this.name = 'ContractApiError'
  }
}

function cleanMsg(msg: unknown): string {
  return typeof msg === 'string' ? msg.replace(/^\s*Value error,\s*/, '').trim() : ''
}

function normalizeConflicts(raw: unknown): NameConflict[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(c => c && c.stored).map((c: any) => ({
    role: c.role === 'co_debtor' ? 'co_debtor' : 'tenant',
    position: Number(c.position) || 1,
    submitted: { firstNames: String(c.submitted?.first_names ?? ''), lastNames: str(c.submitted?.last_names) },
    stored: normalizePerson(c.stored),
  }))
}

/**
 * Traduce el error de la API al mensaje que ve el admin. detail casi siempre
 * es texto listo; el 422 de validacion trae una lista, el 409 de conflicto de
 * nombre un objeto con los datos guardados y el 422 de generar un contrato
 * incompleto un objeto con la lista de lo que falta.
 *
 * generate: el error viene de generar documentos de un contrato ya guardado
 * (el contrato sigue guardado; lo que no queda es la generacion).
 */
export function toContractApiError(err: any, fallback: string, generate = false): ContractApiError {
  const status: number | undefined = err?.response?.status ?? err?.statusCode ?? err?.status
  if (status === undefined) {
    return new ContractApiError(generate
      ? 'No hubo respuesta del servidor. Revisa la conexión e intenta de nuevo.'
      : 'No hubo respuesta del servidor. Revisa la conexión e intenta de nuevo: no se guardó nada.', undefined)
  }

  const detail = err?.data?.detail

  if (status === 422 && detail && typeof detail === 'object' && !Array.isArray(detail) && detail.code === 'contract_incomplete') {
    const missing = Array.isArray(detail.missing) ? detail.missing.filter((m: unknown) => typeof m === 'string' && m) : []
    return new ContractApiError(String(detail.message || 'Faltan datos para generar el contrato'), status, {}, [], missing)
  }

  if (status === 422 && Array.isArray(detail)) {
    const fieldErrors: Record<string, string> = {}
    for (const d of detail) {
      const key = fieldKey(d?.loc)
      const msg = cleanMsg(d?.msg)
      if (!msg) continue
      const k = key || '_'
      fieldErrors[k] = fieldErrors[k] ? `${fieldErrors[k]} ${msg}` : msg
    }
    return new ContractApiError('Revisa los campos marcados.', status, fieldErrors)
  }

  if (status === 409 && detail && typeof detail === 'object' && !Array.isArray(detail)) {
    return new ContractApiError(
      String(detail.message || 'Un documento ya existe con otro nombre.'),
      status,
      {},
      detail.code === 'person_name_mismatch' ? normalizeConflicts(detail.persons) : [],
    )
  }

  const text = typeof detail === 'string' && detail ? detail : ''

  // El CTO repetido se muestra junto al numero de contrato
  if (status === 409 && /^Ya existe un contrato/i.test(text)) {
    return new ContractApiError(text, status, { contract_number: text })
  }

  switch (status) {
    case 401:
      return new ContractApiError('Tu sesión venció. Vuelve a iniciar sesión.', status)
    case 403:
      return new ContractApiError('Solo un administrador o gerente puede gestionar contratos.', status)
    case 409:
      return new ContractApiError(text ? `${text}` : 'Hubo un conflicto al guardar. Intenta de nuevo.', status)
    case 500:
      return new ContractApiError(`${text || 'Error interno al generar el contrato.'} Avisa a Tecnología: no se arregla reintentando.`, status)
    case 502:
      return new ContractApiError(generate
        ? `${text || 'No se pudo generar el PDF.'} Puedes reintentar.`
        : `${text || 'No se pudo generar el PDF.'} Puedes reintentar: no se guardó nada.`, status)
    case 503:
      return new ContractApiError(`${text || 'Falta configuración en el servidor.'} Avisa a Tecnología.`, status)
    default:
      return new ContractApiError(text || fallback, status)
  }
}

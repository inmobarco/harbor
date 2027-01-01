import type { NameConflict } from '~/types/contract'
import { normalizePerson } from './people'
import { str } from './raw'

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
  id_issue_place: 'Lugar de expedición',
  address: 'Dirección de notificación',
  city: 'Ciudad',
}

/** Los demas campos, para nombrarlos en la lista general de errores. */
const OTHER_FIELD_LABELS: Record<string, string> = {
  co_debtors: 'Codeudores',
  owners: 'Propietarios',
  attorney: 'Apoderado',
  payees: 'Cuentas',
  owner_rent_amount: 'Canon del propietario',
  commission_pct: 'Comisión',
  payment_day: 'Día de pago',
  gmf_exempt: '4×1000',
  withholding_pct: 'Retención',
  unit_name: 'Nombre de la unidad',
  address: 'Dirección',
  city: 'Ciudad',
  epm_contract_number: 'Contrato EPM',
  wasi_property_id: 'Código Wasi',
  bank: 'Banco',
  account_type: 'Tipo de cuenta',
  account_number: 'Número de cuenta',
  share_pct: 'Porcentaje',
  concept_id: 'Concepto',
  description: 'Razón',
  amount: 'Valor',
  first_period: 'Primer mes',
  last_period: 'Último mes',
  months: 'Meses',
  reason: 'Motivo',
  period: 'Mes',
  paid_on: 'Fecha del pago',
  pct: 'IPC',
  increase_pct: 'Porcentaje',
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

const LIST_LABELS: Record<string, { one: string, many: string }> = {
  co_debtors: { one: 'Codeudor', many: 'Codeudores' },
  owners: { one: 'Propietario', many: 'Propietarios' },
  payees: { one: 'Cuenta', many: 'Cuentas' },
}

function fieldLabel(field: string): string {
  return CONTRACT_FIELD_LABELS[field] ?? OTHER_FIELD_LABELS[field] ?? PERSON_FIELD_LABELS[field] ?? field
}

const SINGLE_PERSON_LABELS: Record<string, string> = { tenant: 'Arrendatario', attorney: 'Apoderado' }

/** Nombre legible del campo para mostrarlo fuera del formulario. */
export function describeFieldKey(key: string): string {
  const parts = key.split('.')
  const single = SINGLE_PERSON_LABELS[parts[0]]
  if (single) {
    return [single, PERSON_FIELD_LABELS[parts[1]] ?? parts.slice(1).join(' ')].filter(Boolean).join(' · ')
  }
  const list = LIST_LABELS[parts[0]]
  if (list) {
    const n = Number(parts[1])
    const indexed = parts[1] !== undefined && Number.isInteger(n)
    const field = (indexed ? parts.slice(2) : parts.slice(1)).at(-1)
    // En una persona, la direccion es la de notificacion
    const label = field ? (parts[0] === 'payees' ? fieldLabel(field) : PERSON_FIELD_LABELS[field] ?? fieldLabel(field)) : ''
    return [indexed ? `${list.one} ${n + 1}` : list.many, label].filter(Boolean).join(' · ')
  }
  // Los objetos anidados (property, lease, owner) se nombran por su campo
  return fieldLabel(parts.at(-1) ?? key)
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
    /** detail.code de la API (rent_mismatch, note_required, property_exists…). */
    readonly code: string | null = null,
    /** El detail completo cuando trae code. Puede tener datos personales: no escribirlo en consola. */
    readonly detail: Record<string, any> = {},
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
    // Un rol desconocido no puede caer en otra persona: se descarta abajo
    role: c.role === 'co_debtor' || c.role === 'owner' || c.role === 'attorney' || c.role === 'tenant' ? c.role : null,
    position: Number(c.position) || 1,
    submitted: { firstNames: String(c.submitted?.first_names ?? ''), lastNames: str(c.submitted?.last_names) },
    stored: normalizePerson(c.stored),
  })).filter((c): c is NameConflict => c.role !== null)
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

  // Reglas del negocio: detail es { code, message, … }
  if (detail && typeof detail === 'object' && !Array.isArray(detail) && (status === 409 || status === 422)) {
    const code = typeof detail.code === 'string' ? detail.code : null
    return new ContractApiError(
      String(detail.message || fallback),
      status,
      {},
      code === 'person_name_mismatch' ? normalizeConflicts(detail.persons) : [],
      [],
      code,
      detail,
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

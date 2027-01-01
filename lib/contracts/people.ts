import { CONTRACT_ID_TYPES } from '~/types/contract'
import type {
  ContractIdType,
  ContractPerson,
  ContractPersonFull,
  LeasePersonDraft,
  LeasePersonPayload,
  PersonKind,
} from '~/types/contract'
import { cleanSpaces, parsePct, pctInput } from './format'
import { numOrNull, str } from './raw'

// Terceros: borrador, reglas y lectura. Las reglas copian
// inmobarco-api/app/contracts/schemas.py; la API es la fuente de verdad y aqui
// solo se adelanta el error junto al campo.

let localSeq = 0

/** Llave unica en la pagina, para v-for. */
export function newLocalId(): string {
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
    idIssuePlace: '',
    address: '',
    city: '',
    storedId: null,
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
  draft.idIssuePlace = p.idIssuePlace ?? ''
  draft.address = p.address ?? ''
  draft.city = p.city ?? ''
}

/** Deja la persona en blanco conservando su llave. */
export function clearPerson(draft: LeasePersonDraft): void {
  Object.assign(draft, emptyPersonDraft(), { localId: draft.localId })
}

/**
 * Toma la identidad guardada y conserva lo demas escrito en el formulario:
 * contacto, expedicion y direccion (al corregir el tercero o resolver un
 * conflicto de nombre).
 */
export function applyStoredIdentity(draft: LeasePersonDraft, p: ContractPerson): void {
  const { phone, email, emergencyContactName, emergencyContactPhone, idIssuePlace, address, city } = draft
  applyStoredPerson(draft, p)
  Object.assign(draft, { phone, email, emergencyContactName, emergencyContactPhone, idIssuePlace, address, city })
}

export function personDraftFrom(p: ContractPerson): LeasePersonDraft {
  const draft = emptyPersonDraft()
  applyStoredPerson(draft, p)
  return draft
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

/** localId de las personas con el documento repetido en la lista. */
export function repeatedDocuments(people: LeasePersonDraft[]): Set<string> {
  const keys = people.map(documentKey)
  return new Set(people.filter((_, i) => keys[i] && keys.indexOf(keys[i]) !== keys.lastIndexOf(keys[i])).map(p => p.localId))
}

/** Largos maximos de los datos de propietario y apoderado (OwnerPersonIn). */
export const OWNER_PERSON_MAX = { id_issue_place: 100, address: 255, city: 100 } as const

/**
 * contactRequired: arrendatario y codeudores. El contacto de un propietario o
 * apoderado es opcional; a ellos se les revisan expedicion y direccion.
 */
export function validatePerson(p: LeasePersonDraft, prefix: string, errors: Record<string, string>, contactRequired = true): void {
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

  if (!p.phone.trim()) {
    if (contactRequired) set('phone', 'El celular es obligatorio')
  } else if (!normalizePhone(p.phone)) set('phone', 'Debe ser un celular de 10 dígitos que empiece por 3')

  if (!p.email.trim()) {
    if (contactRequired) set('email', 'El correo es obligatorio')
  } else if (!EMAIL_RE.test(p.email.trim())) set('email', 'Correo inválido')

  if (p.emergencyContactPhone.trim() && !normalizePhone(p.emergencyContactPhone)) {
    set('emergency_contact_phone', 'Debe ser un celular de 10 dígitos que empiece por 3')
  }

  if (!contactRequired) {
    const values = { id_issue_place: p.kind === 'legal' ? '' : p.idIssuePlace, address: p.address, city: p.city }
    for (const [field, max] of Object.entries(OWNER_PERSON_MAX)) {
      if (cleanSpaces(values[field as keyof typeof values]).length > max) set(field, `Máximo ${max} caracteres`)
    }
  }
}

/** owner: propietario o apoderado, que llevan expedicion y direccion de notificacion. */
export function personPayload(p: LeasePersonDraft, owner = false): LeasePersonPayload {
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
  if (owner) {
    // La expedicion no aplica a una persona juridica
    if (!legal && cleanSpaces(p.idIssuePlace)) payload.id_issue_place = cleanSpaces(p.idIssuePlace)
    if (cleanSpaces(p.address)) payload.address = cleanSpaces(p.address)
    if (cleanSpaces(p.city)) payload.city = cleanSpaces(p.city)
  }
  return payload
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
    id_issue_place: legal ? before.idIssuePlace : cleanSpaces(after.idIssuePlace) || null,
    address: cleanSpaces(after.address) || null,
    city: cleanSpaces(after.city) || null,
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
    id_issue_place: before.idIssuePlace,
    address: before.address,
    city: before.city,
  }
  const changes: Record<string, string | null> = {}
  for (const [k, v] of Object.entries(next)) if (v !== (prev[k] ?? null)) changes[k] = v
  return changes
}

/**
 * Lo que solo se edita en el registro del tercero, no en el contrato. La
 * direccion y la ciudad van en el borrador de la persona (personPatch).
 */
export interface PersonExtrasDraft {
  withholdingPct: string
  notes: string
}

export function personExtrasDraft(p: ContractPersonFull | null): PersonExtrasDraft {
  return { withholdingPct: pctInput(p?.withholdingPct ?? 0), notes: p?.notes ?? '' }
}

export function personExtrasPatch(before: ContractPersonFull, d: PersonExtrasDraft): Record<string, string | number | null> {
  const next: Record<string, string | number | null> = {
    withholding_pct: parsePct(d.withholdingPct),
    notes: d.notes.trim() || null,
  }
  const prev: Record<string, string | number | null> = {
    withholding_pct: before.withholdingPct ?? 0,
    notes: before.notes,
  }
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== prev[k]))
}

export function toIdType(v: unknown): ContractIdType {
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
    idIssuePlace: str(raw.id_issue_place),
    address: str(raw.address),
    city: str(raw.city),
  }
}

export function normalizePersonFull(raw: any): ContractPersonFull {
  return {
    ...normalizePerson(raw),
    legalRepresentativeId: numOrNull(raw.legal_representative_id),
    withholdingPct: numOrNull(raw.withholding_pct),
    notes: str(raw.notes),
    isActive: raw.is_active !== false,
  }
}

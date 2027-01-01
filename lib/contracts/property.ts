import type { BankAccount, ContractRef, OverviewContractBase, PersonContractRef, PropertyDraft, PropertyRecord } from '~/types/contract'
import { bogotaDate, cleanSpaces, parseDigits, parseInteger } from './format'
import { list, numOrNull, str } from './raw'

// Inmuebles y cuentas: registros unicos. Corregir uno cambia todos los
// contratos que lo usan.

export function normalizeContractRef(raw: any): ContractRef {
  return {
    id: Number(raw.id ?? raw.contract_id),
    cto: String(raw.cto ?? ''),
    side: raw.contract_type === 'owner' ? 'owner' : 'lease',
    terminatedOn: str(raw.terminated_on),
  }
}

export function normalizePropertyRecord(raw: any): PropertyRecord {
  return {
    id: Number(raw.id),
    residentialComplexId: numOrNull(raw.residential_complex_id),
    residentialComplexName: str(raw.residential_complex_name),
    unitName: str(raw.unit_name),
    apartment: String(raw.apartment ?? ''),
    address: str(raw.address),
    city: str(raw.city),
    parking: str(raw.parking),
    storageRoom: str(raw.storage_room),
    epmContractNumber: str(raw.epm_contract_number),
    propertyTypeId: numOrNull(raw.property_type_id),
    propertyTypeName: str(raw.property_type_name),
    wasiPropertyId: numOrNull(raw.wasi_property_id),
    contracts: list(raw.contracts, normalizeContractRef),
  }
}

/**
 * Vigente: sin fecha de terminacion o con una futura. El vencimiento no cuenta:
 * los contratos se renuevan solos.
 */
export function contractInForce(c: Pick<ContractRef, 'terminatedOn'>, today: string = bogotaDate()): boolean {
  return !c.terminatedOn || c.terminatedOn.slice(0, 10) > today
}

/** Que hacer con un inmueble registrado al crear un contrato de propietario. */
export type OwnerPropertyCheck =
  /** Sin contratos vigentes: se usa con property_id. */
  | { kind: 'free' }
  /** Ya tiene propietario vigente sin fecha de terminacion: no se puede. */
  | { kind: 'blocked', contract: ContractRef }
  /** Su propietario termina en una fecha futura: el nuevo empieza ese dia o despues. */
  | { kind: 'owner_ending', contract: ContractRef }
  /** Arrendatario vigente que nunca ha tenido propietario: se completa ese contrato. */
  | { kind: 'complete_lease', contract: ContractRef }
  /** Arrendatario vigente conectado a un propietario que ya termino. */
  | { kind: 'previous_owner', contract: ContractRef }

/** Misma regla que la API (409 property_has_owner_contract), para avisar antes de guardar. */
export function ownerPropertyCheck(p: PropertyRecord, today: string = bogotaDate()): OwnerPropertyCheck {
  const inForce = p.contracts.filter(c => contractInForce(c, today))
  const owners = inForce.filter(c => c.side === 'owner')
  const open = owners.find(c => !c.terminatedOn)
  if (open) return { kind: 'blocked', contract: open }
  if (owners.length) {
    const last = owners.reduce((a, b) => (a.terminatedOn! >= b.terminatedOn! ? a : b))
    return { kind: 'owner_ending', contract: last }
  }
  const lease = inForce.find(c => c.side === 'lease')
  if (!lease) return { kind: 'free' }
  return p.contracts.some(c => c.side === 'owner')
    ? { kind: 'previous_owner', contract: lease }
    : { kind: 'complete_lease', contract: lease }
}

const PARTY_ROLES = ['tenant', 'co_debtor', 'owner', 'attorney']

export function normalizePersonContract(raw: any): PersonContractRef {
  return { ...normalizeContractRef(raw), role: PARTY_ROLES.includes(raw.role) ? raw.role : 'tenant' }
}

/** Los CTO distintos de una lista: "1030, 1031A". */
export function ctoList(contracts: { cto: string }[]): string {
  return [...new Set(contracts.map(c => c.cto))].join(', ')
}

/** "Fidelena Park · 2308". */
export function unitLabel(p: Pick<OverviewContractBase, 'residentialComplexName' | 'unitName' | 'apartment'>): string {
  return [p.residentialComplexName ?? p.unitName, p.apartment].filter(Boolean).join(' · ')
}

export function normalizeBankAccount(raw: any): BankAccount {
  return {
    id: Number(raw.id),
    personId: Number(raw.person_id),
    bank: String(raw.bank ?? ''),
    accountType: String(raw.account_type ?? ''),
    accountNumber: String(raw.account_number ?? ''),
    contracts: list(raw.contracts, c => ({
      id: Number(c.contract_id),
      cto: String(c.cto ?? ''),
      sharePct: Number(c.share_pct) || 0,
    })),
  }
}

/** Numero de cuenta como lo guarda la API: solo digitos (3 a 30). null si no cumple. */
export function normalizeAccountNumber(value: string): string | null {
  const digits = value.replace(/[\s\-.]/g, '')
  return /^\d{3,30}$/.test(digits) ? digits : null
}

export function validateAccount(a: { bank: string, accountNumber: string }, prefix: string, errors: Record<string, string>): void {
  if (!cleanSpaces(a.bank)) errors[`${prefix}bank`] = 'El banco es obligatorio'
  if (!normalizeAccountNumber(a.accountNumber)) errors[`${prefix}account_number`] = 'Solo dígitos (3 a 30)'
}

export function emptyPropertyDraft(): PropertyDraft {
  return {
    hasComplex: true,
    residentialComplexId: '',
    unitName: '',
    address: '',
    city: '',
    apartment: '',
    parking: '',
    storageRoom: '',
    epmContractNumber: '',
    propertyTypeId: '',
    wasiPropertyId: '',
  }
}

export function propertyDraftFrom(p: PropertyRecord): PropertyDraft {
  return {
    hasComplex: p.residentialComplexId !== null,
    residentialComplexId: p.residentialComplexId === null ? '' : String(p.residentialComplexId),
    unitName: p.unitName ?? '',
    address: p.address ?? '',
    city: p.city ?? '',
    apartment: p.apartment,
    parking: p.parking ?? '',
    storageRoom: p.storageRoom ?? '',
    epmContractNumber: p.epmContractNumber ?? '',
    propertyTypeId: p.propertyTypeId === null ? '' : String(p.propertyTypeId),
    wasiPropertyId: p.wasiPropertyId === null ? '' : String(p.wasiPropertyId),
  }
}

/** prefix: "property." en el contrato de propietario; vacio al editar el inmueble. */
export function validateProperty(d: PropertyDraft, prefix: string, errors: Record<string, string>): void {
  const set = (field: string, msg: string) => { errors[prefix + field] = msg }
  if (d.hasComplex) {
    if (!d.residentialComplexId) set('residential_complex_id', 'Elige el conjunto')
  } else {
    if (!cleanSpaces(d.unitName)) set('unit_name', 'El nombre es obligatorio')
    if (!cleanSpaces(d.address)) set('address', 'La dirección es obligatoria')
    if (!cleanSpaces(d.city)) set('city', 'La ciudad es obligatoria')
  }
  if (!cleanSpaces(d.apartment)) set('apartment', 'El apartamento es obligatorio')
  if (d.wasiPropertyId.trim() && !/^\d{1,9}$/.test(d.wasiPropertyId.trim())) set('wasi_property_id', 'Solo dígitos')
}

/**
 * Cuerpo completo de un inmueble. Con conjunto, la direccion y la ciudad son
 * las del conjunto: la API responde 422 si se envian.
 */
export function propertyPayload(d: PropertyDraft): Record<string, string | number | null> {
  const place: Record<string, string | number | null> = d.hasComplex
    ? { residential_complex_id: parseInteger(d.residentialComplexId) }
    : {
        residential_complex_id: null,
        unit_name: cleanSpaces(d.unitName).toUpperCase(),
        address: cleanSpaces(d.address),
        city: cleanSpaces(d.city),
      }
  return {
    ...place,
    apartment: cleanSpaces(d.apartment).toUpperCase(),
    parking: cleanSpaces(d.parking) || null,
    storage_room: cleanSpaces(d.storageRoom) || null,
    epm_contract_number: cleanSpaces(d.epmContractNumber) || null,
    property_type_id: parseInteger(d.propertyTypeId),
    wasi_property_id: parseDigits(d.wasiPropertyId),
  }
}

/** Solo lo que cambio, para los PATCH: los que quedan iguales no se envian. */
export function changedFields<T extends Record<string, unknown>>(before: T, after: T): Partial<T> {
  return Object.fromEntries(Object.entries(after)
    .filter(([k, v]) => JSON.stringify(v ?? null) !== JSON.stringify(before[k] ?? null))) as Partial<T>
}

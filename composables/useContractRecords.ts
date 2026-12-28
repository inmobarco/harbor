import { normalizeComplex } from '~/lib/routeMappers'
import { normalizeBankAccount, normalizePerson, normalizeProperty, normalizePropertyRecord } from '~/lib/contracts'
import type { ResidentialComplex } from '~/types/route'
import type {
  BankAccount,
  ContractIdType,
  ContractPerson,
  ContractProperty,
  PropertyRecord,
  SelectOption,
} from '~/types/contract'

/**
 * Registros unicos que usan los contratos: terceros, cuentas, inmuebles y
 * catalogos. Corregir uno cambia todos los contratos que lo usan.
 */
export function useContractRecords() {
  // --- Catalogos ---------------------------------------------------------------
  /** Conjuntos activos para el selector, por nombre. */
  async function fetchComplexes(): Promise<ResidentialComplex[]> {
    const data = await contractRequest<any[]>('/inventory/residential-complexes', 'No se pudieron cargar los conjuntos')
    return data
      .filter(c => c.is_active !== false)
      .map(normalizeComplex)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }

  async function fetchPropertyTypes(): Promise<SelectOption[]> {
    const data = await contractRequest<any[]>('/staff/property-types', 'No se pudieron cargar los tipos de inmueble')
    return data.map(t => ({ value: String(t.id), label: String(t.name) }))
  }

  /** Usuarios activos que pueden ser asesores de un contrato. */
  async function fetchAdvisors(): Promise<SelectOption[]> {
    const data = await contractRequest<any[]>('/staff/users', 'No se pudieron cargar los asesores', {
      query: { roles: 'sales_agent,listing_agent,admin,manager' },
    })
    return data
      .map(u => ({ value: String(u.id), label: [u.first_name, u.last_name].filter(Boolean).join(' ') || `Usuario ${u.id}` }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'))
  }

  // --- Terceros ----------------------------------------------------------------
  /**
   * Tercero guardado por documento, o null si es nuevo. Es POST a proposito: la
   * cedula no debe quedar en la URL ni en los logs.
   */
  async function lookupPerson(idType: ContractIdType, idNumber: string, signal?: AbortSignal): Promise<ContractPerson | null> {
    const data = await contractRequestOrNull('/staff/persons/lookup', 'No se pudo buscar el tercero', {
      method: 'POST',
      body: { id_type: idType, id_number: idNumber },
      signal,
    })
    return data && normalizePerson(data)
  }

  /** Corrige un tercero. Solo los campos que cambian; null borra un opcional. */
  async function updatePerson(id: number, changes: Record<string, unknown>): Promise<ContractPerson> {
    return normalizePerson(await contractRequest(`/staff/persons/${id}`, 'No se pudo actualizar el tercero', { method: 'PATCH', body: changes }))
  }

  // --- Cuentas -----------------------------------------------------------------
  async function listAccounts(personId: number): Promise<BankAccount[]> {
    const data = await contractRequest<any[]>(`/staff/persons/${personId}/bank-accounts`, 'No se pudieron cargar las cuentas')
    return data.map(normalizeBankAccount)
  }

  // --- Inmuebles ---------------------------------------------------------------
  /** Inmueble guardado por conjunto y apartamento, o null si es nuevo. */
  async function lookupProperty(complexId: number, apartment: string, signal?: AbortSignal): Promise<ContractProperty | null> {
    const data = await contractRequestOrNull('/staff/properties/lookup', 'No se pudo buscar el inmueble', {
      query: { residential_complex_id: complexId, apartment },
      signal,
    })
    return data && normalizeProperty(data)
  }

  /** Por conjunto, apartamento o CTO, en cualquier orden: "fidelena 2308". */
  async function searchProperties(q: string, limit = 20, signal?: AbortSignal): Promise<PropertyRecord[]> {
    const data = await contractRequest<any[]>('/staff/properties', 'No se pudieron buscar los inmuebles', {
      query: { ...(q.trim() ? { q: q.trim() } : {}), limit },
      signal,
    })
    return data.map(normalizePropertyRecord)
  }

  async function getProperty(id: number): Promise<PropertyRecord> {
    return normalizePropertyRecord(await contractRequest(`/staff/properties/${id}`, 'No se pudo cargar el inmueble'))
  }

  return {
    fetchComplexes,
    fetchPropertyTypes,
    fetchAdvisors,
    lookupPerson,
    updatePerson,
    listAccounts,
    lookupProperty,
    searchProperties,
    getProperty,
  }
}

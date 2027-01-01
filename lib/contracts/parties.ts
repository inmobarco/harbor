import type { ContractPerson, ContractSide, LeasePersonDraft, OwnerPayee } from '~/types/contract'
import { personPatch, personPayload, repeatedDocuments, validatePerson } from './people'

// Personas de un lado en edicion (PATCH …/lease y …/owner). Las listas
// reemplazan a la guardada, asi que solo se envia la que cambio. El apoderado
// igual: sin enviar no cambia, un objeto lo agrega o reemplaza y null lo quita.

export interface PartiesDraft {
  /** null en el lado del propietario. */
  tenant: LeasePersonDraft | null
  /** Codeudores o propietarios. */
  others: LeasePersonDraft[]
  /** Solo en el lado del propietario; null: sin apoderado. */
  attorney: LeasePersonDraft | null
}

export interface PartiesBefore {
  tenant: ContractPerson | null
  others: ContractPerson[]
  attorney: ContractPerson | null
}

function personChanged(before: ContractPerson | null | undefined, after: LeasePersonDraft): boolean {
  return !before || before.id !== after.storedId || Object.keys(personPatch(before, after)).length > 0
}

function changed(before: PartiesBefore, after: PartiesDraft) {
  return {
    tenant: !!after.tenant && personChanged(before.tenant, after.tenant),
    others: before.others.length !== after.others.length || after.others.some((p, i) => personChanged(before.others[i], p)),
    attorney: after.attorney ? personChanged(before.attorney, after.attorney) : !!before.attorney,
  }
}

const listKey = (side: ContractSide) => (side === 'owner' ? 'owners' : 'co_debtors')

export function partiesChanges(before: PartiesBefore, after: PartiesDraft, side: ContractSide): Record<string, unknown> {
  const { tenant, others, attorney } = changed(before, after)
  const owner = side === 'owner'
  return {
    ...(tenant && after.tenant ? { tenant: personPayload(after.tenant) } : {}),
    ...(others ? { [listKey(side)]: after.others.map(p => personPayload(p, owner)) } : {}),
    ...(owner && attorney ? { attorney: after.attorney ? personPayload(after.attorney, true) : null } : {}),
  }
}

/** Solo revisa lo que se va a enviar. */
export function validateParties(before: PartiesBefore, after: PartiesDraft, side: ContractSide): Record<string, string> {
  const errors: Record<string, string> = {}
  const { tenant, others, attorney } = changed(before, after)
  if (tenant && after.tenant) validatePerson(after.tenant, 'tenant', errors)
  const key = listKey(side)
  if (others) after.others.forEach((p, i) => validatePerson(p, `${key}.${i}`, errors, side === 'lease'))
  if (side === 'owner' && !after.others.length) errors.owners = 'Agrega al menos un propietario'
  if (attorney && after.attorney) validatePerson(after.attorney, 'attorney', errors, false)
  const repeated = repeatedDocuments([...(after.tenant ? [after.tenant] : []), ...after.others, ...(after.attorney ? [after.attorney] : [])])
  if (after.tenant && repeated.has(after.tenant.localId)) errors['tenant.id_number'] = 'Este documento se repite en el contrato'
  after.others.forEach((p, i) => {
    if (repeated.has(p.localId)) errors[`${key}.${i}.id_number`] = 'Este documento se repite en el contrato'
  })
  if (after.attorney && repeated.has(after.attorney.localId)) errors['attorney.id_number'] = 'El apoderado no puede ser también propietario'
  return errors
}

/** Titulares de cuentas de giro que ya no son propietarios del contrato. */
export function payeeWarnings(payees: OwnerPayee[], owners: LeasePersonDraft[]): string[] {
  const ids = new Set(owners.map(o => o.storedId))
  return [...new Set(payees.filter(p => !ids.has(p.holderId)).map(p => p.holderName))]
    .map(name => `El giro sigue yendo a una cuenta de ${name}, que ya no es propietario. Revisa las cuentas de giro.`)
}

import type { ContractPerson, ContractSide, LeasePersonDraft, OwnerPayee } from '~/types/contract'
import { personPatch, personPayload, repeatedDocuments, validatePerson } from './people'

// Personas de un lado en edicion (PATCH …/lease y …/owner). Las listas
// reemplazan a la guardada, asi que solo se envia la que cambio.

export interface PartiesDraft {
  /** null en el lado del propietario. */
  tenant: LeasePersonDraft | null
  /** Codeudores o propietarios. */
  others: LeasePersonDraft[]
}

export interface PartiesBefore {
  tenant: ContractPerson | null
  others: ContractPerson[]
}

function personChanged(before: ContractPerson | null | undefined, after: LeasePersonDraft): boolean {
  return !before || before.id !== after.storedId || Object.keys(personPatch(before, after)).length > 0
}

function changed(before: PartiesBefore, after: PartiesDraft) {
  return {
    tenant: !!after.tenant && personChanged(before.tenant, after.tenant),
    others: before.others.length !== after.others.length || after.others.some((p, i) => personChanged(before.others[i], p)),
  }
}

const listKey = (side: ContractSide) => (side === 'owner' ? 'owners' : 'co_debtors')

export function partiesChanges(before: PartiesBefore, after: PartiesDraft, side: ContractSide): Record<string, unknown> {
  const { tenant, others } = changed(before, after)
  return {
    ...(tenant && after.tenant ? { tenant: personPayload(after.tenant) } : {}),
    ...(others ? { [listKey(side)]: after.others.map(personPayload) } : {}),
  }
}

/** Solo revisa lo que se va a enviar. */
export function validateParties(before: PartiesBefore, after: PartiesDraft, side: ContractSide): Record<string, string> {
  const errors: Record<string, string> = {}
  const { tenant, others } = changed(before, after)
  if (tenant && after.tenant) validatePerson(after.tenant, 'tenant', errors)
  const key = listKey(side)
  if (others) after.others.forEach((p, i) => validatePerson(p, `${key}.${i}`, errors, side === 'lease'))
  if (side === 'owner' && !after.others.length) errors.owners = 'Agrega al menos un propietario'
  const repeated = repeatedDocuments([...(after.tenant ? [after.tenant] : []), ...after.others])
  if (after.tenant && repeated.has(after.tenant.localId)) errors['tenant.id_number'] = 'Este documento se repite en el contrato'
  after.others.forEach((p, i) => {
    if (repeated.has(p.localId)) errors[`${key}.${i}.id_number`] = 'Este documento se repite en el contrato'
  })
  return errors
}

/** Titulares de cuentas de giro que ya no son propietarios del contrato. */
export function payeeWarnings(payees: OwnerPayee[], owners: LeasePersonDraft[]): string[] {
  const ids = new Set(owners.map(o => o.storedId))
  return [...new Set(payees.filter(p => !ids.has(p.holderId)).map(p => p.holderName))]
    .map(name => `El giro sigue yendo a una cuenta de ${name}, que ya no es propietario. Revisa las cuentas de giro.`)
}

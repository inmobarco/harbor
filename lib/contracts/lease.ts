import { CONTRACT_CUTOFF_DAYS, MAX_CO_DEBTORS, MIN_CO_DEBTORS_NEW } from '~/types/contract'
import type { LeaseContractDraft } from '~/types/contract'
import { cleanSpaces, parseDigits, parseInteger, parsePct } from './format'
import { emptyPersonDraft, personPayload, repeatedDocuments, validatePerson } from './people'
import { isIsoDate, validatePercent, validateRent, validateSuffix, validateTerm } from './rules'

// Contrato de arrendatario nuevo (POST /staff/contracts/lease).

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
    withholdingPct: '',
    advisorUserId: '',
    arrendasoftCode: '',
    notes: '',
  }
}

/**
 * Errores por campo con las mismas llaves que el 422 de la API ("tenant.phone"…).
 * linked: completa un propietario, del que salen el numero y el inmueble.
 */
export function validateLease(d: LeaseContractDraft, linked: boolean): Record<string, string> {
  const errors: Record<string, string> = {}
  const check = (key: string, msg: string | null) => { if (msg) errors[key] = msg }

  if (!linked) {
    if (!d.contractNumber.trim()) errors.contract_number = 'El número es obligatorio'
    else if (!/^\d{1,20}$/.test(d.contractNumber.trim())) errors.contract_number = 'Solo dígitos'
    if (!d.residentialComplexId) errors.residential_complex_id = 'Elige el conjunto'
    if (!cleanSpaces(d.apartment)) errors.apartment = 'El apartamento es obligatorio'
    else if (cleanSpaces(d.apartment).length > 20) errors.apartment = 'Máximo 20 caracteres'
    if (d.address.trim().length > 255) errors.address_override = 'Máximo 255 caracteres'
    if (d.parking.trim().length > 20) errors.parking = 'Máximo 20 caracteres'
    if (d.storageRoom.trim().length > 20) errors.storage_room = 'Máximo 20 caracteres'
  }
  check('contract_suffix', validateSuffix(d.contractSuffix))
  check('rent_amount', validateRent(d.rentAmount))
  if (!cleanSpaces(d.insurer)) errors.insurer = 'La aseguradora es obligatoria'
  if (d.insuranceStudyNumber.trim().length > 30) errors.insurance_study_number = 'Máximo 30 caracteres'
  if (!isIsoDate(d.startDate)) errors.start_date = 'La fecha de inicio es obligatoria'
  check('term_months', validateTerm(d.termMonths))
  if (!(CONTRACT_CUTOFF_DAYS as readonly (number | null)[]).includes(parseInteger(d.cutoffDay))) errors.cutoff_day = 'Elige 10, 20 o 30'
  if (d.withholdingPct.trim()) check('withholding_pct', validatePercent(d.withholdingPct))

  if (d.coDebtors.length < MIN_CO_DEBTORS_NEW) errors.co_debtors = 'Un contrato nuevo lleva al menos un codeudor'
  else if (d.coDebtors.length > MAX_CO_DEBTORS) errors.co_debtors = `Máximo ${MAX_CO_DEBTORS} codeudores`

  const people = [d.tenant, ...d.coDebtors]
  const repeated = repeatedDocuments(people)
  people.forEach((p, i) => {
    const prefix = i ? `co_debtors.${i - 1}` : 'tenant'
    validatePerson(p, prefix, errors)
    if (repeated.has(p.localId)) errors[`${prefix}.id_number`] = 'Este documento se repite en el contrato'
  })
  return errors
}

/**
 * Cuerpo del POST. Con ownerContractId no se envian numero ni inmueble: salen
 * del propietario y la API responde 422 si llegan distintos. Sin el,
 * address_override va solo si la direccion difiere de la del conjunto: con null
 * un inmueble que tenia otra direccion vuelve a la del conjunto.
 */
export function buildLeasePayload(d: LeaseContractDraft, complexAddress: string | null, ownerContractId: number | null): Record<string, unknown> {
  const address = cleanSpaces(d.address)
  const place = ownerContractId
    ? { owner_contract_id: ownerContractId }
    : {
        contract_number: d.contractNumber.trim(),
        residential_complex_id: parseInteger(d.residentialComplexId),
        apartment: cleanSpaces(d.apartment),
        address_override: address && address !== cleanSpaces(complexAddress ?? '') ? address : null,
        parking: d.parking.trim(),
        storage_room: d.storageRoom.trim(),
      }
  return {
    ...place,
    contract_suffix: d.contractSuffix.trim().toUpperCase(),
    rent_amount: parseDigits(d.rentAmount),
    insurer: cleanSpaces(d.insurer),
    insurance_study_number: d.insuranceStudyNumber.trim(),
    start_date: d.startDate,
    term_months: parseInteger(d.termMonths),
    cutoff_day: parseInteger(d.cutoffDay),
    tenant: personPayload(d.tenant),
    co_debtors: d.coDebtors.map(p => personPayload(p)),
    // Es del tercero: sin escribirla, conserva la que tenga guardada
    ...(d.withholdingPct.trim() ? { withholding_pct: parsePct(d.withholdingPct) } : {}),
    advisor_user_id: parseInteger(d.advisorUserId),
    arrendasoft_code: cleanSpaces(d.arrendasoftCode) || null,
    notes: d.notes.trim() || null,
  }
}

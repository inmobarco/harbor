import { MAX_OWNERS } from '~/types/contract'
import type { OwnerContractDraft, PayeeDraft } from '~/types/contract'
import { cleanSpaces, parseDigits, parseInteger, parsePct } from './format'
import { emptyPersonDraft, newLocalId, personPayload, repeatedDocuments, validatePerson } from './people'
import { emptyPropertyDraft, normalizeAccountNumber, propertyPayload, validateAccount, validateProperty } from './property'
import { isIsoDate, validateMonthDay, validatePercent, validateRent, validateSuffix, validateTerm } from './rules'

// Contrato de propietario (POST /staff/contracts/owner): contrato,
// propietarios, cuentas e inmueble en una sola peticion, todo o nada.

export function emptyPayeeDraft(ownerLocalId: string, sharePct = ''): PayeeDraft {
  return {
    localId: newLocalId(),
    ownerLocalId,
    bankAccountId: '',
    bank: '',
    accountType: 'ahorros',
    accountNumber: '',
    sharePct,
  }
}

export function emptyOwnerDraft(): OwnerContractDraft {
  return {
    contractNumber: '',
    contractSuffix: '',
    source: 'new',
    propertyId: null,
    property: emptyPropertyDraft(),
    owners: [emptyPersonDraft()],
    attorney: null,
    ownerRentAmount: '',
    commissionPct: '',
    paymentDay: '',
    gmfExempt: false,
    withholdingPct: '0',
    startDate: '',
    termMonths: '12',
    advisorUserId: '',
    arrendasoftCode: '',
    notes: '',
    payees: [],
  }
}

/** Suma en centesimas: 33,33 + 33,33 + 33,34 da 100 exacto. */
export function sharesTotal(shares: (string | number)[]): number {
  return shares.reduce<number>((sum, s) => sum + Math.round((parsePct(s) ?? 0) * 100), 0) / 100
}

/** Cuentas: datos de cada una y porcentajes que suman 100. */
export function validatePayees(payees: PayeeDraft[], errors: Record<string, string>): void {
  payees.forEach((p, i) => {
    if (!p.bankAccountId) validateAccount(p, `payees.${i}.account.`, errors)
    const share = parsePct(p.sharePct)
    if (share === null || share <= 0 || share > 100) errors[`payees.${i}.share_pct`] = 'Mayor que 0 y hasta 100'
  })
  if (!payees.length) return
  const total = sharesTotal(payees.map(p => p.sharePct))
  if (total !== 100) errors.payees = `Los porcentajes deben sumar 100; suman ${String(total).replace('.', ',')}.`
  const keys = payees.map(p => p.bankAccountId
    || [p.ownerLocalId, cleanSpaces(p.bank).toLowerCase(), p.accountType, normalizeAccountNumber(p.accountNumber)].join('|'))
  if (new Set(keys).size !== keys.length) errors.payees = 'Una cuenta no puede repetirse.'
}

/** Errores por campo con las mismas llaves que el 422 de la API ("owners.0.phone"…). */
export function validateOwnerContract(d: OwnerContractDraft): Record<string, string> {
  const errors: Record<string, string> = {}
  const check = (key: string, msg: string | null) => { if (msg) errors[key] = msg }

  if (d.source !== 'lease') {
    if (!/^\d{1,20}$/.test(d.contractNumber.trim())) errors.contract_number = 'Solo dígitos'
    if (d.source === 'existing' && !d.propertyId) errors.property_id = 'Elige el inmueble'
    if (d.source === 'new') validateProperty(d.property, 'property.', errors)
  }
  check('contract_suffix', validateSuffix(d.contractSuffix))
  check('owner_rent_amount', validateRent(d.ownerRentAmount))
  check('commission_pct', validatePercent(d.commissionPct))
  check('payment_day', validateMonthDay(d.paymentDay))
  check('withholding_pct', validatePercent(d.withholdingPct))
  if (!isIsoDate(d.startDate)) errors.start_date = 'La fecha de inicio es obligatoria'
  check('term_months', validateTerm(d.termMonths))

  if (!d.owners.length) errors.owners = 'Agrega al menos un propietario'
  else if (d.owners.length > MAX_OWNERS) errors.owners = `Máximo ${MAX_OWNERS} propietarios`
  // El apoderado no puede ser tambien propietario
  const repeated = repeatedDocuments([...d.owners, ...(d.attorney ? [d.attorney] : [])])
  d.owners.forEach((p, i) => {
    validatePerson(p, `owners.${i}`, errors, false)
    if (repeated.has(p.localId)) errors[`owners.${i}.id_number`] = 'Este documento se repite en el contrato'
  })
  if (d.attorney) {
    validatePerson(d.attorney, 'attorney', errors, false)
    if (repeated.has(d.attorney.localId)) errors['attorney.id_number'] = 'El apoderado no puede ser también propietario'
  }
  validatePayees(d.payees, errors)
  return errors
}

/** leaseContractId: el arrendatario que completa; de el salen el numero y el inmueble. */
export function buildOwnerPayload(d: OwnerContractDraft, leaseContractId: number | null): Record<string, unknown> {
  const place = d.source === 'lease'
    ? { lease_contract_id: leaseContractId }
    : {
        contract_number: d.contractNumber.trim(),
        ...(d.source === 'existing' ? { property_id: d.propertyId } : { property: propertyPayload(d.property) }),
      }
  return {
    ...place,
    contract_suffix: d.contractSuffix.trim().toUpperCase(),
    owners: d.owners.map(p => personPayload(p, true)),
    ...(d.attorney ? { attorney: personPayload(d.attorney, true) } : {}),
    owner_rent_amount: parseDigits(d.ownerRentAmount),
    commission_pct: parsePct(d.commissionPct),
    payment_day: parseInteger(d.paymentDay),
    gmf_exempt: d.gmfExempt,
    withholding_pct: parsePct(d.withholdingPct),
    start_date: d.startDate,
    term_months: parseInteger(d.termMonths),
    advisor_user_id: parseInteger(d.advisorUserId),
    arrendasoft_code: cleanSpaces(d.arrendasoftCode) || null,
    notes: d.notes.trim() || null,
    payees: d.payees.map(p => ({
      ...(p.bankAccountId
        ? { bank_account_id: Number(p.bankAccountId) }
        : {
            account: {
              bank: cleanSpaces(p.bank),
              account_type: p.accountType,
              account_number: normalizeAccountNumber(p.accountNumber),
            },
            owner_position: Math.max(0, d.owners.findIndex(o => o.localId === p.ownerLocalId)) + 1,
          }),
      share_pct: parsePct(p.sharePct),
    })),
  }
}

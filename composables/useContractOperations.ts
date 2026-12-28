import { normalizeIndexRate, normalizeOverview, normalizePayoutCalculation, normalizeStringList } from '~/lib/contracts'
import type { AdjustmentConcept, ContractOverview, ContractSide, IndexRate, PayoutCalculation } from '~/types/contract'

/**
 * Operaciones sobre un contrato que ya existe. Despues de cada una la ficha se
 * vuelve a pedir: los calculos son de la API. Las que avisan devuelven sus avisos.
 */
export function useContractOperations() {
  const send = (method: 'POST' | 'PUT' | 'PATCH', path: string, fallback: string, body?: Record<string, unknown>) =>
    contractRequest(`/staff/contracts/${path}`, fallback, { method, body })

  // --- "No pagar" (owner.id) ---------------------------------------------------
  const saveHold = (ownerId: number, reason: string) =>
    send('PUT', `${ownerId}/payment-hold`, 'No se pudo marcar «No pagar»', { reason })
  const releaseHold = (ownerId: number, notes: string | null) =>
    send('POST', `${ownerId}/payment-hold/release`, 'No se pudo quitar «No pagar»', { notes })

  // --- Giros (owner.id) --------------------------------------------------------
  /** period: dia 1 del mes; null: el mes en curso. */
  async function getPayout(ownerId: number, period: string | null): Promise<PayoutCalculation> {
    return normalizePayoutCalculation(await contractRequest(`/staff/contracts/${ownerId}/payout`, 'No se pudo calcular el giro', {
      query: period ? { period } : {},
    }))
  }
  async function recordPayout(ownerId: number, body: { period: string, amount: number, paid_on: string, notes: string | null }): Promise<string[]> {
    return normalizeStringList((await send('POST', `${ownerId}/payouts`, 'No se pudo registrar el giro', body)).warnings)
  }
  const cancelPayout = (ownerId: number, payoutId: number) =>
    send('POST', `${ownerId}/payouts/${payoutId}/cancel`, 'No se pudo deshacer el giro')

  // --- Descuentos y cobros (id del lado al que aplican) ------------------------
  async function fetchConcepts(side: ContractSide): Promise<AdjustmentConcept[]> {
    const data = await contractRequest<any[]>('/staff/adjustment-concepts', 'No se pudieron cargar los conceptos', { query: { side } })
    return data.map(c => ({ id: Number(c.id), name: String(c.name ?? ''), direction: Number(c.direction) === 1 ? 1 : -1 }))
  }
  /** Crea, o edita si recibe id. */
  const saveAdjustment = (contractId: number, id: number | null, body: Record<string, unknown>) =>
    send(id ? 'PATCH' : 'POST', `${contractId}/recurring-adjustments${id ? `/${id}` : ''}`, 'No se pudo guardar', body)
  const cancelAdjustment = (contractId: number, id: number) =>
    send('POST', `${contractId}/recurring-adjustments/${id}/cancel`, 'No se pudo anular')

  // --- IPC y renovaciones ------------------------------------------------------
  async function fetchIndexRates(): Promise<IndexRate[]> {
    return (await contractRequest<any[]>('/staff/rent-index-rates', 'No se pudo cargar el IPC')).map(normalizeIndexRate)
  }
  const saveIndexRate = (year: number, pct: number, notes: string | null) =>
    contractRequest(`/staff/rent-index-rates/${year}`, 'No se pudo guardar el IPC', { method: 'PUT', body: { pct, notes } })

  /** Uno o los dos lados: se guardan los dos o ninguno. */
  async function renew(contractId: number, body: Partial<Record<ContractSide, Record<string, unknown>>>): Promise<string[]> {
    return normalizeStringList((await send('POST', `${contractId}/renewals`, 'No se pudo renovar', body)).warnings)
  }
  const cancelRenewal = (contractId: number, renewalId: number) =>
    send('POST', `${contractId}/renewals/${renewalId}/cancel`, 'No se pudo deshacer la renovación')

  // --- Terminar ----------------------------------------------------------------
  async function setTermination(contractId: number, body: Record<string, unknown>): Promise<ContractOverview> {
    return normalizeOverview(await send('PATCH', `${contractId}/termination`, 'No se pudo guardar la terminación', body))
  }

  return {
    saveHold,
    releaseHold,
    getPayout,
    recordPayout,
    cancelPayout,
    fetchConcepts,
    saveAdjustment,
    cancelAdjustment,
    fetchIndexRates,
    saveIndexRate,
    renew,
    cancelRenewal,
    setTermination,
  }
}

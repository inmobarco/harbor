import type { OverviewContractBase, OverviewLease, OverviewOwner } from '~/types/contract'

// Terminar (PATCH /staff/contracts/{id}/termination). El propietario no se
// termina solo: "lease" es el arrendatario y "both", los dos.

export type TerminationScope = 'lease' | 'both'

export interface TerminationDraft {
  endingNoticeOn: string
  terminatedOn: string
}

/**
 * A que contrato se envia y a cuales cambia. Con "both" la API conserva la fecha
 * de los arrendatarios ya terminados, salvo la del contrato al que se envia:
 * si solo falta terminar el propietario, se envia al suyo.
 */
export function terminationTarget(scope: TerminationScope, lease: OverviewLease | null, owner: OverviewOwner | null): { id: number, contracts: OverviewContractBase[] } | null {
  if (scope === 'lease') return lease && { id: lease.id, contracts: [lease] }
  if (!owner) return null
  if (!lease || (lease.terminatedOn && !owner.terminatedOn)) return { id: owner.id, contracts: [owner] }
  return { id: lease.id, contracts: [lease, owner] }
}

export function terminationDraft(contracts: OverviewContractBase[]): TerminationDraft {
  const first = (field: 'endingNoticeOn' | 'terminatedOn') => contracts.find(c => c[field])?.[field] ?? ''
  return { endingNoticeOn: first('endingNoticeOn'), terminatedOn: first('terminatedOn') }
}

/** Solo las fechas que cambian en alguno de los contratos. Vacia la quita. */
export function terminationChanges(d: TerminationDraft, contracts: OverviewContractBase[]): Record<string, string | null> {
  const changes: Record<string, string | null> = {}
  if (contracts.some(c => (c.endingNoticeOn ?? '') !== d.endingNoticeOn)) changes.ending_notice_on = d.endingNoticeOn || null
  if (contracts.some(c => (c.terminatedOn ?? '') !== d.terminatedOn)) changes.terminated_on = d.terminatedOn || null
  return changes
}

export function validateTermination(d: TerminationDraft, contracts: OverviewContractBase[]): Record<string, string> {
  if (!d.terminatedOn) return {}
  if (contracts.some(c => d.terminatedOn < c.startDate)) return { terminated_on: 'No puede ser anterior al inicio del contrato' }
  if (d.endingNoticeOn > d.terminatedOn) return { ending_notice_on: 'No puede ser posterior a la terminación' }
  return {}
}

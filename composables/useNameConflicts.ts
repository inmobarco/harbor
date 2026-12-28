import { ref } from 'vue'
import { type ContractApiError, applyStoredIdentity } from '~/lib/contracts'
import type { ContractPerson, LeasePersonDraft, NameConflict } from '~/types/contract'

/**
 * 409 person_name_mismatch: el documento ya existe con otro nombre y no se
 * guardo nada. Al resolver la ultima persona se reenvia.
 */
export function useNameConflicts(personFor: (c: NameConflict) => LeasePersonDraft | undefined, retry: () => void) {
  const conflicts = ref<NameConflict[]>([])
  const open = ref(false)

  /** true si el error era un conflicto de nombre y se abrio el dialogo. */
  function receive(failure: ContractApiError | null): boolean {
    if (!failure?.conflicts.length) return false
    conflicts.value = failure.conflicts
    open.value = true
    return true
  }

  function resolve(c: NameConflict, person: ContractPerson) {
    const target = personFor(c)
    if (target) applyStoredIdentity(target, person)
    conflicts.value = conflicts.value.filter(x => x !== c)
    if (!conflicts.value.length) {
      open.value = false
      retry()
    }
  }

  return { conflicts, open, receive, resolve }
}

import { nextTick } from 'vue'

/** Lleva la vista al primer campo con error (borde rojo) o al mensaje. */
export async function scrollToFirstError(root: HTMLElement | null): Promise<void> {
  await nextTick()
  root?.querySelector('.border-harbor-error, [role="alert"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

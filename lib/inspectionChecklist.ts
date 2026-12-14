// Copia del catalogo de la app (inmobarco_app/lib/core/constants/inspection_checklist.dart).
// La API solo envia item_slug: los nombres salen de aqui. Si la app sube
// kChecklistVersion o agrega elementos, hay que actualizar esta copia.
// Un slug que no este aqui se muestra tal cual.

const puerta = { slug: 'puerta', name: 'Puerta y cerradura' }
const pisos = { slug: 'pisos', name: 'Pisos y zócalos' }
const paredes = { slug: 'paredes', name: 'Paredes y pintura' }
const techo = { slug: 'techo', name: 'Techo y cielo falso' }
const ventanas = { slug: 'ventanas', name: 'Ventanas, vidrios y persianas' }
const electrico = { slug: 'electrico', name: 'Interruptores, tomas y lámparas' }
const desague = { slug: 'desague', name: 'Rejilla y desagües' }

const base = [puerta, pisos, paredes, techo, ventanas, electrico]

type CatalogItem = { slug: string; name: string }

/** Catalogo v1, por tipo de seccion. El mismo slug puede cambiar de nombre segun la seccion. */
const CHECKLIST_V1: Record<string, CatalogItem[]> = {
  general: [
    { slug: 'puerta_principal', name: 'Puerta principal, cerradura y marco' },
    { slug: 'citofono', name: 'Citófono o timbre' },
  ],
  sala: [...base, { slug: 'muebles_fijos', name: 'Muebles fijos (centro de TV, repisas, panel)' }],
  cocina: [
    ...base,
    { slug: 'meson', name: 'Mesón y cubierta' },
    { slug: 'muebles_cocina', name: 'Muebles superiores e inferiores' },
    { slug: 'estufa', name: 'Estufa, horno y campana' },
    { slug: 'lavaplatos', name: 'Lavaplatos y grifería' },
  ],
  bano: [
    puerta, pisos, paredes, techo, electrico,
    { slug: 'sanitario', name: 'Sanitario' },
    { slug: 'lavamanos', name: 'Lavamanos y mueble' },
    { slug: 'ducha', name: 'Ducha, cabina y división' },
    { slug: 'griferia', name: 'Grifería' },
    { slug: 'accesorios', name: 'Accesorios (espejo, toalleros, jaboneras, porta papel)' },
    desague,
  ],
  habitacion: [...base, { slug: 'closet', name: 'Closet y vestier' }],
  estudio: base,
  lavadero: [
    puerta, pisos, paredes, electrico,
    { slug: 'lavadero', name: 'Lavadero y tendedero' },
    { slug: 'inst_lavadora', name: 'Instalación de lavadora' },
    { slug: 'calentador', name: 'Calentador' },
    { slug: 'breakers', name: 'Caja de breakers' },
  ],
  balcon: [
    puerta, pisos, paredes, electrico,
    { slug: 'baranda', name: 'Pasamanos y vidrieras' },
    desague,
  ],
  util: [puerta, pisos, electrico],
  parqueadero: [{ slug: 'puerta', name: 'Puerta o cerramiento' }, pisos, electrico],
}

/** Nombre en pantalla de un elemento dentro de una seccion; el slug si no esta en el catalogo. */
export function itemName(areaType: string, itemSlug: string): string {
  return CHECKLIST_V1[areaType]?.find(i => i.slug === itemSlug)?.name ?? itemSlug
}

const SHOT_SLOTS: Record<string, string> = {
  pano_door: 'Panorámica desde la puerta',
  pano_opposite: 'Panorámica opuesta',
}

export function shotSlotLabel(slot: string): string {
  return SHOT_SLOTS[slot] ?? slot
}

/** Orden de las tomas guiadas dentro de una seccion. */
export function shotSlotOrder(slot: string): number {
  const i = Object.keys(SHOT_SLOTS).indexOf(slot)
  return i === -1 ? 99 : i
}

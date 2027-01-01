# CLAUDE.md — Harbor by Inmobarco

## Qué es este proyecto
Harbor es la plataforma interna de operaciones inmobiliarias de Inmobarco. Es un frontend SPA construido con Nuxt 3 que consume APIs externas. No tiene backend propio.

## Stack
- **Framework:** Nuxt 3 + Vue 3 + TypeScript
- **Estado:** Pinia (`pinia` + `@pinia/nuxt`)
- **Estilos:** Tailwind CSS v3 (`@nuxtjs/tailwindcss`) + shadcn-vue (manual: `radix-vue`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-vue-next`)
- **Utilidades:** VueUse (`@vueuse/core`)
- **Tipografía:** Quicksand (font-sans), JetBrains Mono (font-mono)
- **Calendario:** FullCalendar Vue 3 (`@fullcalendar/vue3` + core, daygrid, timegrid, interaction)
- **Gráficas:** ApexCharts (`vue3-apexcharts` + `apexcharts`)
- **Tablas:** TanStack Table (pendiente de integrar)
- **HTTP:** $fetch nativo de Nuxt
- **Cache:** TanStack Query (`@tanstack/vue-query`)
- **Deploy:** Netlify

## Paleta de colores (Manual de Identidad Inmobarco)
| Color         | Hex       | Uso                  |
|---------------|-----------|----------------------|
| Blanco        | #f1fafe   | Background principal |
| Gris          | #d2d9e0   | Borders, muted       |
| Negro         | #141f21   | Texto, sidebar       |
| Azul          | #48bff7   | Primario, acciones   |
| Azul oscuro   | #1b99d3   | Hover, secundario    |

Los colores están en `tailwind.config.ts` como `harbor-white`, `harbor-gray`, `harbor-black`, `harbor-blue`, `harbor-blue-dark`. También como CSS variables en `assets/css/main.css`.

## Fuentes de datos

### Wasi API
- **URL base:** env `NUXT_PUBLIC_WASI_API_URL`
- **Qué trae:** Propiedades (listado, filtros)
- **Composable:** `useWasi.ts`
- **Store:** `stores/properties.ts`

### API Propia (VPS + PostgreSQL)
- **URL base:** env `NUXT_PUBLIC_API_BASE_URL`
- **Qué trae:** Citas de asesores, métricas de desempeño, autenticación, inventarios de inspección
- **Composables:** `useAgenda.ts`, `useAuth.ts`, `useInspections.ts`
- **Stores:** `stores/agenda.ts`, `stores/auth.ts`, `stores/inspections.ts`
- **Inventarios:** `GET /staff/inspections` y `/staff/inspections/{id}`, solo lectura (admin/manager, `INSPECTION_ROLES`). La API envía `item_slug` sin nombre: los nombres están en `lib/inspectionChecklist.ts`, copia de `inmobarco_app/lib/core/constants/inspection_checklist.dart` (actualizarla si la app cambia el catálogo). Las URL de las fotos vencen a los 15 min: se vuelve a pedir el detalle, no se guardan. PDF: `GET /staff/inspections/{id}/pdf` (URL al hacer clic, la pestaña se abre antes del `await` para que no la bloqueen) y `POST .../pdf/retry` solo con `failed`. Mientras está en `pending`/`generating` el panel sondea `/pdf` cada 10 s (no el detalle, que regenera todas las URL de las fotos). La firma y la foto del firmante solo existen dentro del PDF. Eliminar: `POST /staff/inspections/{id}/delete` con `reason` (5 a 500, la API colapsa espacios); sin entregar lo eliminan admin y manager, entregado solo admin (`canDeleteInspection`). Borra todo en R2 y no se deshace.
- **Mantenimiento › Nueva solicitud** (`components/maintenance/CreateRequestDrawer.vue`, `useMaintenanceCreate.ts`, `lib/maintenanceCreate.ts`): `GET /staff/maintenance/categories`, `POST /staff/maintenance/upload-url` y `POST /staff/maintenance/requests` (admin/manager). Los archivos suben del navegador directo a R2 (PUT con las cabeceras firmadas): el bucket `inmobarco-maintenance` debe tener el dominio de Harbor (y el puerto local) en su regla CORS. El `submission_id` se conserva hasta crear o descartar: reintentar tras un 502 o caida de red con el mismo id no duplica. Cada daño es un ticket. Costos en pesos enteros (`estimated_cost`, `final_cost`), editables por PATCH desde el panel.
- **Documentos › Contratos** (`pages/documentos/**`, `components/contracts/**`, `useContracts.ts`, `useContractRecords.ts`, `useContractOperations.ts`, `useContractAction.ts`, `lib/contracts/*`, `types/contract.ts`): solo admin/manager (`CONTRACT_ROLES`). Guía de la API: `inmobarco-api/docs/contracts/`.
  - **Dos contratos por CTO:** el del arrendatario (`lease`) y el del propietario (`owner`), cada uno con su id. La ficha (`GET /staff/contracts/{id}/overview`, `{ lease, owner }`) acepta cualquiera de los dos ids; cada operación se envía con el id del lado que cambia. Un lado `null` es un contrato **parcial**: se completa desde la ficha (`elaborar-contrato?lado=…&completa=<id>`). Con fecha de terminación futura sigue vigente y se puede completar; ya terminado (`status` `terminated`), no.
  - **Listado:** `GET /staff/contracts` trae una fila por arrendatario (con su propietario) y una por cada propietario que hoy no tiene arrendatario (`contract_type: owner`); `id` abre la ficha en los dos casos. Todos los filtros los aplica la API, menos “Solo parciales”: `contractFeed` recorre la lista de a 200 y deja los que tienen `missing`. Si el arrendatario terminó y el propietario sigue, salen dos filas con el mismo CTO.
  - **Los cálculos son de la API** (`payout`, `payment`, `next_renewal`, estado): Harbor no los repite, y después de cada cambio vuelve a pedir la ficha (`onChanged`). Porcentajes en puntos (8.5 = 8,5 %), periodos como día 1 del mes, `account_number` es texto.
  - **Edición por secciones:** `PATCH …/lease` y `…/owner` (condiciones, personas y cuentas), `…/general` (Arrendasoft e inmueble), `/staff/persons/{id}`, `/staff/bank-accounts/{id}`, `/staff/properties/{id}`. Se envía **solo lo que cambió**; `co_debtors`, `owners` y `payees` reemplazan la lista completa. Tercero, cuenta e inmueble son registros únicos: corregirlos cambia todos sus contratos, y el diálogo dice cuáles. El canon que viene de una renovación no se corrige: se deshace la renovación. No hay PUT de contrato ni formulario de corregir: `elaborar-contrato?id=` lleva a la ficha.
  - **Operaciones:** “No pagar”, “Marcar pagado” (registra un giro ya hecho; no factura ni mueve dinero), descuentos y cobros mensuales por lado, renovar (IPC o manual; solo se deshace la última), terminar (`scope: lease | both`; a qué id se envía lo decide `terminationTarget`). Los `warnings` de la API se muestran en la ficha.
  - **Documentos:** `POST /staff/contracts/{id}/documents` con el id de cada lado (2 a 5 s; 422 `contract_incomplete` con `missing`). El arrendatario lleva contrato y carta; el propietario solo el contrato de administración (Word y PDF). Crear un contrato de propietario no genera el documento: se genera desde la ficha. Sin carta de incremento ni anular contrato.
  - **Contrato de propietario nuevo:** el inmueble se busca por conjunto y apartamento (`lookupProperty` y luego `getProperty` por sus contratos). `ownerPropertyCheck` aplica la regla de la API (409 `property_has_owner_contract`): vigente es sin terminación o con terminación futura (el vencimiento no cuenta); con propietario vigente no se deja crear; si termina en fecha futura, el nuevo empieza ese día o después; un arrendatario vigente que nunca tuvo propietario se completa. Un inmueble registrado se envía con `property_id` y no se edita en el formulario. Cambiar conjunto, unidad o apartamento suelta el inmueble elegido.
  - **Propietarios y apoderado:** lugar de expedición (`id_issue_place`, no aplica a jurídicas), dirección de notificación y ciudad; se imprimen en su contrato y no se muestran en arrendatario ni codeudores. Vaciarlos desde el contrato no los borra: se borran con “Editar tercero”. Apoderado opcional (`attorney`): en el PATCH sin enviar no cambia y `null` lo quita; no puede ser también propietario. El 409 `person_name_mismatch` puede traer `role: attorney`.
  - **Reglas:** `lib/contracts/*` copia las de `inmobarco-api/app/contracts/schemas.py`; actualizarlas si la API cambia. Al editar solo se valida lo que cambió: los importados pueden traer datos fuera de las reglas.
  - **Terceros:** `POST /staff/persons/search` y `/lookup` son POST a propósito: la cédula y el nombre no van en la URL. Sin `q` la búsqueda lista todos y `role` filtra por papel en la API: no filtrar en el navegador, solo se vería la página recibida.
  - **Habeas Data:** los datos de terceros y cuentas viven solo en la página (sin store ni almacenamiento del navegador), no se escriben en consola los cuerpos ni los errores de `$fetch`, y las URL de descarga (vencen a los 15 min) se piden al hacer clic y no se guardan.
- **Recepciones de inmueble** (`pages/recepciones/{index,nueva,[id]}.vue`, `components/receptions/*`, `useReceptions.ts`, `lib/receptions.ts`, `types/reception.ts`): Área de Entregas. Endpoints `/staff/receptions*` (precarga por CTO, listado, detalle, cobros, emisión de pre-liquidación y definitiva, bitácora). Solo admin/manager (`RECEPTION_ROLES`). Cada cambio devuelve el detalle completo: la página se repinta con él. El estado cambia solo al emitir; cerrar y cancelar van por `PATCH status`. Cerrar no termina el contrato: eso se hace en su ficha. Las descargas (PDF o Word con `?format=docx`) piden el Bearer: se hacen con `fetch` + `Blob` y el nombre se arma en Harbor (`statementFilename`), porque la API no expone `Content-Disposition` por CORS. Mismo trato Habeas Data que Contratos (sin store ni consola).

### Nuby API v2 (contratos, facturas, contabilidad)
- **Docs:** https://docs.nuby.ai/books/api-nuby-v2
- **Solo desde `server/`**: el login de Nuby usa client ID + secret. Variables **privadas** (`runtimeConfig`, sin `public`): `NUXT_NUBY_INSTANCE`, `NUXT_NUBY_CLIENT_ID`, `NUXT_NUBY_CLIENT_SECRET`.
- **Roles:** `NUBY_ROLES` (admin, manager) en `types/nuby.ts`. Cada ruta `server/api/nuby/*` llama `requireHarborRole(event, NUBY_ROLES)`, que verifica la firma del JWT de Harbor con `NUXT_JWT_SECRET`.
- **Cliente:** `server/utils/nuby.ts` → `nubyGet(path, query)` (token de 1 h en memoria, reintento ante 401).
- **Front:** `useNuby.ts`, `stores/nuby.ts`, `pages/nuby/*`, `components/nuby/*`.

### n8n Webhooks
- **Webhook crear cita:** env `NUXT_PUBLIC_N8N_WEBHOOK_CREATE_APPOINTMENT`
- **Flujo:** Al crear una cita en Agenda, se envía POST al webhook de n8n

## Secciones del MVP
1. **Login** (`pages/login.vue`) — Layout `auth.vue` (sin sidebar). Auth contra API propia.
2. **Dashboard** (`pages/index.vue`) — KPIs, citas próximas, propiedades recientes.
3. **Propiedades** (`pages/propiedades.vue`) — Lista/grid desde Wasi. Filtros. Sin ficha individual aún.
4. **Agenda** (`pages/agenda.vue`) — FullCalendar con citas. Modal para crear → webhook n8n.
5. **Nuby › Contratos** (`pages/nuby/contratos.vue`) — Contratos activos desde Nuby. Solo admin/manager.
6. **Inventarios de inspección** (`pages/inventarios.vue`) — Listado paginado en servidor y panel con secciones, elementos, fotos e historial. Solo lectura. Solo admin/manager.
7. **Documentos** (`pages/documentos/`) — Solo admin/manager.
   - `contratos/index.vue`: lista continua con propietario y arrendatario en columnas; filtros por CTO, unidad, apartamento, día de pago, día de recaudo, fecha de inicio, fecha de elaboración, “Solo parciales” y “Solo «No pagar»”; “Cargar más”; descarga (regenera si R2 borró los archivos).
   - `contratos/[id].vue`: ficha con inmueble, parte propietaria y parte arrendataria; edición por secciones, giros, descuentos, renovaciones, terminación y documentos.
   - `elaborar-contrato.vue`: contrato nuevo de arrendatario o de propietario (con apoderado), desde cero o completando un parcial, con precarga de terceros e inmueble, un solo propietario vigente por inmueble y resolución del conflicto de nombre.
   - `terceros.vue`, `inmuebles.vue`, `ipc.vue`: registros únicos y el IPC de cada año.
8. **Recepciones** (`pages/recepciones/index.vue`, `nueva.vue`, `[id].vue`) — Listado con filtro por estados, búsqueda y “Cargar más”; creación desde el CTO con precarga e inventario de recepción; detalle con cobros por sección (agregar, editar, borrar, reordenar), emisión de pre-liquidación y definitiva, descargas, cierre con referencia de Nuby, cancelación con motivo y bitácora. Solo admin/manager.

## Secciones v2 (no implementar aún)
- CRM Pipeline (requiere mapear Wasi CRM primero)
- Nuby: facturas/cartera, terceros, notas débito/crédito, auxiliar contable, propiedades

## Arquitectura

### Composables (capa de datos)
Cada composable encapsula la comunicación con una fuente de datos:
- `useWasi()` → propiedades, filtros, coordenadas
- `useAgenda()` → GET/POST citas, webhook n8n
- `useNuby()` → contratos de Nuby (vía `server/api/nuby`), `canViewNuby`
- `useAuth()` → login, logout, estado sesión

### Stores (estado global con Pinia)
- `properties` → lista, filtros activos, paginación
- `agenda` → citas cargadas, cita seleccionada
- `nuby` → contratos activos (cache 5 min)
- `auth` → user, token, isAuthenticated

### Middleware
- `middleware/auth.global.ts` → verifica sesión, redirige a `/login` si no autenticado. Restringe por rol rutas exactas (`ROLE_RESTRICTED`) y secciones completas por prefijo (`ROLE_RESTRICTED_PREFIXES`, p. ej. `/nuby`, `/documentos`, `/recepciones`). Es solo UX: los datos sensibles se protegen en `server/`.

### Layout
- `layouts/default.vue` → AppShell con sidebar fija a la izquierda + topbar
- `components/layout/AppSidebar.vue` → secciones en `allSections`; las subsecciones van en `children` y se pliegan (una sola abierta a la vez, la de la ruta actual al navegar)
- `layouts/auth.vue` → Layout limpio centrado para login

## Convenciones de código
- Composables: `use[Nombre].ts` en `composables/`
- Stores: nombre en minúscula singular en `stores/`
- Componentes: PascalCase, agrupados por sección en `components/[seccion]/`
- Types: interfaces en `types/[entidad].ts`
- Variables de entorno: usar `useRuntimeConfig().public.nombreVariable`
- HTTP: usar `$fetch` nativo de Nuxt, no instalar axios

## Diseño
- **Desktop-first.** No es mobile-first. El uso principal es en oficina.
- **Sidebar fija** a la izquierda con navegación.
- **Topbar** con nombre de usuario y acciones.
- **Fuente Quicksand** para todo el UI.

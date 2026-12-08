# TODO — CAVLA Gestión

Lista viva de pendientes. Se va agregando acá en lugar de dejarlo en el chat.
Convención: `[ ]` pendiente · `[~]` empezado · `[x]` hecho (y en qué commit).

---

## Próximos pasos (en orden)

1. **Amarras del Náutico** (sección 10): importar la planilla y extender el gestor de boyas
   con amarra colectiva, "en agua" y "verificado". Es lo que está pedido y tiene los datos listos.
2. **Cargar las 120 boyas** y acomodarlas en el mapa (sección 11), que es la otra mitad de lo mismo.
3. **Publicar la reconstrucción** (sección 8): completar la fecha del incendio y tildar "Publicada".
4. **Revisión de IDOR / BOLA / BFLA**: quedó a mitad. Está hecho el relevamiento de las 87
   acciones del servidor y las que no piden login; falta el repaso objeto por objeto.
5. **Avisos por mail**: inscripciones confirmadas o rechazadas, becas resueltas, profesores
   asignados a un grupo. Hoy todo se entera entrando al sistema.
6. **Cobros por Mercado Pago**: merch y reservas (el enganche a la caja ya está reservado).
7. **Reserva del velero BONITA** (sección 12), cuando las amarras estén andando.

---

## 1. Firma digital de los acuerdos (escuela de ski)

**Estado:** investigación hecha, nada implementado. Los dos modelos están subidos en
Áreas → Escuela de Ski/Snowboard → Documentación (`APS CAVLA.docx`, `APS CON FINANCIAMIENTO.docx`).

### ¿Es viable firmar todo virtual? Sí, pero con una distinción importante

La Ley 25.506 (reglamentada por el Decreto 182/2019) distingue dos cosas:

| | Firma **digital** | Firma **electrónica** |
|---|---|---|
| Qué es | certificado emitido por un **certificador licenciado** | cualquier otro medio electrónico (click + OTP + log) |
| Valor | presunción de autoría e integridad; equivale a la firma de puño (CCyC art. 288) | válida, pero si el firmante la desconoce **la prueba la tiene que aportar el club** |
| Costo | por certificado / por firma | casi cero si lo hacemos nosotros |

Consecuencia práctica para estos dos acuerdos:

- **APS CAVLA** (prestación de servicios + deslinde de responsabilidad + uso de imagen):
  alcanza una **firma electrónica bien evidenciada**. Es un documento que se usa para
  acreditar consentimiento, no para ejecutar una deuda.
- **APS CON FINANCIAMIENTO**: la cláusula Cuarta le da **carácter de título ejecutivo**
  (art. 523 CPCyC Neuquén) y habilita la vía ejecutiva. Para ejecutar hay que poder
  probar la autenticidad de la firma, así que acá conviene **firma digital de
  certificador licenciado** o seguir en papel. Hay que preguntarlo al abogado del club
  antes de digitalizar este modelo. Ojo también con la cláusula Quinta: el impuesto de
  sellos se devenga igual en formato digital.

### Opciones de API

- [~] **SignuDoc** (https://github.com/NYLLON-SOFTWARE/SignuDoc) — **la opción a probar
  primero.** Plataforma de firma open source (MIT, 3.4k estrellas, creada en marzo 2026 y
  con commits de hoy), hecha en **Next.js 16.4.6, la misma versión que este sistema**.
  Hace todo el circuito: se sube un PDF, se ubican los campos, cada firmante recibe un
  enlace, firma desde el celular sin crear cuenta, y al final queda el **PDF sellado
  (PAdES, con validación a largo plazo) más un certificado de auditoría**, con cadena de
  hashes y una página pública de verificación. Tiene **API propia** (`/api/v1`:
  envelopes, send, uploads, templates, embed-link, webhooks firmados, `openapi.json`), así
  que el acuerdo se podría enviar **desde el backoffice del club** y guardar el PDF
  firmado en la ficha del socio. Verificado en el repo, no sólo en el README.
  - **Lo que hay que mirar antes de adoptarlo:**
    - **Las pantallas de firma están sólo en inglés** (no hay nada de i18n en el código).
      Para las familias de Villa La Angostura es el problema más concreto: o se traducen
      los textos (y después hay que mantener ese cambio en cada actualización) o se
      aporta la traducción al proyecto.
    - El plan gratis de **Resend manda 100 mails por día** y cada acuerdo de dos firmantes
      usa unos 5, así que son ~20 acuerdos por día: el arranque de temporada hay que
      espaciarlo o pagar USD 20/mes.
    - Está pensado para Vercel, y **Vercel gratis no admite uso comercial**: un club va a
      Pro (USD 20/mes) o lo autohospeda. Para autohospedarlo la buena noticia es que el
      almacenamiento está abstraído (`StorageService` con put/get/head/delete, igual que
      nuestro `src/lib/s3.ts`) y ya trae un driver `local`; un driver S3 para nuestro
      SeaweedFS son unas 100 líneas, pero hoy `STORAGE_DRIVER` sólo acepta `blob` o
      `local`, así que sería un fork.
    - Pide **Node 24** (este sistema está en 22) y **un PDF por documento**: los anexos
      tienen que ir en el mismo archivo.
    - Da **firma electrónica**, no firma digital de certificador licenciado: sirve para el
      APS simple, no resuelve el de financiación. Su camino a AdES/QES va por proveedores
      eIDAS europeos (eID Easy / CSC) y el propio proyecto aclara que ese flujo todavía no
      se probó contra los servicios reales.
  - **Próximo paso barato:** levantarlo aparte, sin integrarlo, y hacer firmar 5 acuerdos
    reales esta temporada. Cero código, y si funciona después lo enchufamos a la API.
- [ ] **DocuSign eSignature REST API** — es lo más completo: *envelopes*, *templates* con
  campos anclados al texto, **embedded signing** (firmar dentro de nuestra web, sin salir
  al mail), webhooks (DocuSign Connect) para recibir el documento firmado, y OAuth
  **JWT grant** para server-to-server sin usuario. La cuenta de developer es gratis pero
  vive en el entorno demo y **los sobres del demo no tienen validez legal**; pasar a
  producción requiere plan pago (los planes de developer arrancan en USD 50/mes) y el
  *go-live* de DocuSign. Varias guías indican que el embedded signing requiere planes
  altos — hay que confirmarlo con ventas antes de presupuestar. Precios en USD.
- [ ] **Proveedores locales con API (ZapSign, Signatura y similares)** — a evaluar: más
  baratos y en pesos. No pude confirmar precios ni detalles de su API, hay que pedirles
  cotización. **Filtro clave:** si queremos firma *digital* (no sólo electrónica), el
  proveedor tiene que ser **certificador licenciado** — está el listado oficial en
  argentina.gob.ar. Si sólo es firma electrónica, no hace falta.
- [ ] **Hacerlo en el sistema (recomendado para arrancar, costo cero)** — el portal del
  socio ya autentica y ya tiene los datos. El flujo sería:
  1. generar el PDF del acuerdo desde el sistema con los datos del socio y del menor
     (hoy se completa a mano en Word, con riesgo de error de tipeo);
  2. el responsable lo lee logueado en el portal y acepta con una clave de un solo uso
     al mail/celular;
  3. guardamos **hash SHA-256 del PDF, fecha y hora, IP, user-agent, versión del anexo
     aceptado y el nº de socio**, más el PDF firmado en el storage;
  4. queda en la ficha del socio y en el área, descargable.
  Eso es firma electrónica con buena evidencia y sirve para el APS simple. El de
  financiación se deja en papel hasta decidir el proveedor.

**Próximo paso concreto:** decidir 1) si el APS con financiación va a ser digital o sigue
en papel, y 2) si arrancamos con el flujo propio o se paga un proveedor desde el día uno.

---

## 2. Colonias y escuelas: lista de alumnos y presentismo

- [x] **Alta masiva de socios** (Socios → Alta masiva, también enlazada desde Usuarios):
  se pega la planilla de inscriptos, se revisa fila por fila y recién después se cargan
  las fichas. Opcionalmente **inscribe a todos en un grupo**, así la lista de la colonia
  queda armada de una vez. Los chicos que no son socios se cargan con categoría
  "No socio" (nueva) y nº de socio asignado automáticamente.
- [x] Listas de alumnos a la vista en el tablero de cada área, con el botón de asistencia.
- [x] Inscribir a uno suelto ahora acepta **nº de socio o DNI** y avisa si ya estaba.
- [ ] **Cargar las listas reales**: Colonia Verano tiene 4 grupos (Pequeños Exploradores,
  Escuela de Vida en la Naturaleza mañana y tarde, Escuela de Montaña) **sin inscriptos**,
  y Colonia Invierno todavía no tiene grupos creados.
- [x] **Inscripción desde el portal del socio** (Socios → Actividades): el socio se anota
  o anota a su grupo familiar; si el chico no tiene ficha, se crea como adherente y queda
  marcada para que secretaría la revise. Pide contacto de emergencia y datos de salud.
  Todo queda **PENDIENTE** hasta que secretaría confirma, y recién ahí entra en la lista
  y en la asistencia. Los grupos se abren uno por uno con la casilla "Inscripción desde
  el portal"; hoy están abiertos 14 de 18 (quedaron cerrados competencia, federados,
  freeride y el combo pre-federados).
- [ ] Avisarle al socio por mail cuando secretaría confirma o rechaza (hoy lo ve en el portal).
- [ ] Enganchar la firma del acuerdo de la escuela con la inscripción.
- [ ] Imprimir la planilla del grupo para el día (hoja de asistencia en papel).

## 3. Merch

- [x] Vitrina en el portal del socio + backoffice con pedidos (sin commit todavía).
- [ ] Cobro por Mercado Pago. Hoy el pedido se marca "Entregado" con importe y **no toca
  la caja**; `MerchOrder.cashMovementId` está reservado para cuando se integre.
- [ ] Precios: los dos artículos cargados (Buzo y Campera) quedaron **sin precio**
  ("a consultar") a propósito; los carga el club desde el backoffice.

---

## 4. Portal del socio

- [x] Credencial con foto y QR de verificación (sin commit todavía).
- [ ] "¡Sé parte de nosotros!": los campos están en la base (`ClubInfo.joinIntro`,
  `joinFormUrl`, `joinWays`) pero **no hay pantalla** ni en el backoffice ni en la web.
- [ ] Revisar los textos de dos novedades que escribí a partir del nombre de las fotos:
  "Arreglo del desagüe" y "El CAVLA en la Legislatura de Neuquén"
  (`prisma/seed-fotos.ts`, al final del archivo).
- [ ] Ampliar fotos con click: ya funciona en "Lo que venimos haciendo"; falta aplicarlo a
  la galería de "El club" y a las fotos del merch.

---

## 5. Roles y permisos

- [ ] Rol de **secretaría**: ya existe "Administración / Secretaría" (`ADMINISTRATIVO`) y
  da de alta socios. Falta decidir si se renombra a "Secretaría" y si le falta algún
  permiso puntual. Se edita desde Usuarios y roles, sin tocar código.
- [ ] Permiso nuevo `activities.files` (documentos del área): quedó asignado por defecto a
  Coordinador de área y a Administración / Secretaría, pero los roles ya creados en la
  base lo toman recién al correr `pnpm db:seed` (el seed suma permisos nuevos a los roles
  de sistema sin quitar los que se hayan agregado a mano).

---

## 6. Plan del club y línea de tiempo — EN PAUSA, listo para activar

Decisión del 27/11/2026: **sacar el plan de la vista** hasta que la comisión lo trate.
Los 17 objetivos que había cargados se borraron de la base; los avances, los eventos y los
hitos quedaron intactos (el vínculo al objetivo es opcional y quedó en null).

**Nada de esto hay que programarlo de nuevo.** Lo que quedó hecho y en pausa:

- La pantalla **Plan del club** vive en `/admin/objetivos` y funciona; sólo está fuera del
  menú lateral. Para volver a mostrarla: en `src/app/admin/layout.tsx`, agregar
  `{ href: "/admin/objetivos", label: "Plan del club" }` al primer grupo del menú.
- **La propuesta de objetivos está escrita** en `prisma/seed-objetivos.ts`: los generales
  del club `C1`–`C5` y 12 de área colgando de ellos, todos como PROPUESTO. Se cargan con
  `pnpm db:seed:objetivos`, que además engancha los avances y eventos ya cargados al
  objetivo que empujan.
- La **línea de tiempo por área** sigue viva en el tablero de cada área, y los socios ven
  los hitos en "Lo que venimos haciendo": eso no dependía del plan.
- Las secciones de objetivos (tablero del área, selector en novedades) **se esconden solas**
  mientras no haya objetivos cargados, así que no queda nada dando vueltas en la UI.

Cuando se retome: aprobar o corregir los objetivos en la comisión, correr el seed, volver a
poner la entrada en el menú, y recién después cargar los hitos históricos del club.

## 7. Sección del profesor

- [x] **Mis clases** (`/profesor`): el profesor ve sus clases de hoy y sus grupos, y toma el
  presente desde ahí. Entra con su usuario, vinculado a la ficha de profesor desde
  Usuarios y roles. En desarrollo quedó vinculado `profesor@cavla.com.ar`.
- [x] Un profesor **sólo toma asistencia de los grupos que le asignaron** (por horario).
  Secretaría y coordinación siguen pudiendo desde el backoffice, como pediste.
- [ ] Que el profesor vea también los teléfonos de contacto y datos de salud de sus alumnos
  (hoy ve la lista con la edad).
- [ ] Avisarle por mail cuando lo asignan a un grupo nuevo.

## 8. Reconstrucción de la Sede Náutica

- [x] Sección propia en el backoffice (**Reconstrucción**) y en el portal del socio, con el
  plan agrupado por etapas, el estado de cada línea, el avance en porcentaje y el costo
  estimado del plan contra lo que falta resolver.
- [x] El socio puede **ofrecerse** para cubrir una línea (material, una mano, equipamiento
  o un aporte) y el club confirma / marca como recibido desde el backoffice.
- [x] Plan inicial cargado: **45 líneas en 7 etapas** (`pnpm db:seed:nautico`).
- [ ] **Completar el relato y publicarlo**: la obra quedó SIN PUBLICAR y el texto tiene un
  hueco marcado con la fecha del incendio. Backoffice → Reconstrucción → último bloque.
- [ ] Cargar la lista propia del club (la que tiene la comisión) y asignar responsables,
  fechas y costos cuando lleguen los presupuestos.
- [ ] Enganchar las jornadas de trabajo (Eventos) y los avances con fotos (Lo que hacemos)
  a la página de la reconstrucción.
- [ ] Si hay campaña de dinero: definir si se cobra por Mercado Pago o sólo transferencia.

## 9. Becas

- [x] **Backoffice → Becas**: convocatorias (política, requisitos, período, cupo, área) y
  resolución de cada solicitud (otorgar con %, pasar a evaluación o rechazar). Permiso
  nuevo `scholarships.manage`, asignado a Administración / Secretaría.
- [x] **Portal del socio → Becas**: la política completa, los requisitos y, si la
  convocatoria está abierta, el formulario para postularse (para sí o para el grupo
  familiar). Mismo mecanismo de período que las inscripciones.
- [ ] **Revisar y publicar la política**: dejé redactada "Becas CAVLA · temporada 2027"
  **como borrador**, con período 27/11 al 31/12/2026 y cupo 20. Está en Becas: corregir el
  texto y tildar "Publicada en el portal" para que los socios la vean.
- [ ] Avisar por mail al socio cuando se resuelve su solicitud.
- [ ] Que la beca otorgada se refleje en la cuota del grupo (hoy queda registrada y
  secretaría la aplica a mano).

## 10. Náutica: las 120 boyas

- [x] Mapa de boyas con foto aérea, colores por estado y asignación por temporada; alta
  **en serie** (de la 1 a la 120) y cada boya se **arrastra** a su lugar en el mapa.
- [ ] **Crear las 120 y acomodarlas**: Reservas → Boyas → "Crear boyas en serie". Hoy hay 0.
- [ ] Las coordenadas de la Sede Náutica están copiadas de Barlovento
  (-40.8088755, -71.5844179): corregirlas en Reservas → Configuración.
- [ ] Definir la numeración definitiva: hoy quedaría 1 a 120 corridas, con el sector en la
  etiqueta de cada boya.

## 11. Amarras del Náutico (la planilla que hoy vive en Google)

Hoy la lleva una planilla de Google con un Apps Script encima ("Consulta de amarras"), que
sólo muestra el estado; la planilla es la base de datos real. **Lo que hay que hacer es
traer eso adentro del sistema**, dentro del gestor de boyas que ya existe.

**Lo que dice la planilla (49 filas, leída el 07/12/2026):**

- **41 con amarra asignada**: 29 numeradas y 12 colectivas. **8 pendientes**, ninguna vacía.
- Numeradas del **5 al 33**. Sin usar dentro del rango: 1, 2, 3, 4 y 19 (¿no existen, o están
  libres?). **La amarra 8 figura dos veces** — hay que resolver cuál es cuál.
- **En agua**: 33 sí, 9 no, 7 sin dato (el script los cuenta como "sin verificar").
- **Categoría** 1 a 4 (26 en la 2, 14 en la 1, 4 en la 3, 1 en la 4, 4 sin categoría).
  Hay que confirmar qué define la categoría: probablemente la eslora, y de ahí el arancel.
- Faltantes: 5 sin nº de socio, 1 sin DNI, 10 sin matrícula, 9 sin eslora, 7 sin nombre de
  embarcación, 2 sin email. No hay DNI ni nº de socio repetidos.
- **36 filas tienen foto de la matrícula** subida a Google Drive (enlaces en la columna
  "Matricula"; la columna "Matrícula de la embarcación" es la que tiene el número).

**Qué falta hacer:**

- [ ] Extender `MooringAssignment`: **amarra colectiva** (hoy toda asignación exige un lugar
  numerado), **en agua / fuera del agua**, **verificado**, **categoría** y **foto de la matrícula**.
- [ ] Importador de la planilla, con vista previa, igual que el alta masiva de socios:
  cruzar por DNI contra el padrón, avisar de los que no están, y no pisar lo ya cargado.
- [ ] Definir qué pasa con los 5 titulares sin nº de socio y con la amarra 8 duplicada.
- [ ] Bajar las 36 fotos de matrícula de Drive al storage del club, para no depender de Google.
- [ ] Tarifario por categoría, para que el arancel salga solo.
- [ ] La planilla tiene datos personales (DNI, mail, teléfono): **no va al repositorio**;
  entra por el importador y queda en la base.

## 12. Reserva del velero BONITA (J24)

Está el reglamento aprobado (mayo 2026, "Normas para Uso del Velero BONITA — J24"). Es una
reserva de embarcación del club, con reglas propias que el sistema podría hacer cumplir solo:

- [ ] Habilitación del socio: mayor de 18, socio activo y **dos carnets de Timonel (PNA)**,
  o uno con autorización expresa de la Subcomisión Náutica. Formulario de primer uso.
- [ ] Reservas: uso diario con **2 días** de anticipación; cruceros y regatas con **7 días**,
  y formulario de crucero con 72 h. **Sorteo** si hay más pedidos que disponibilidad.
  Crucero de hasta 2 días. Prioridad de la Escuela de Vela sobre el uso particular.
- [ ] Salida y regreso dentro de la luz del día, radio de 6 millas náuticas, y suspensión
  por viento mayor a 25 nudos o alerta de la PNA.
- [ ] **Reasignación automática** si la embarcación no salió dentro de la primera hora del turno.
- [ ] Rol de zarpe (hasta 5 tripulantes), inventario antes y después de cada salida, y
  cargos por roturas, faltantes o remolque.
- [ ] Arancel según tarifario vigente.

## 13. Deuda técnica / varios

- [ ] Los acuerdos se subieron en `.docx`. El validador ahora acepta DOCX además de PDF,
  JPG, PNG y WEBP (rechaza los `.docm` con macros). Si se prefiere PDF para lo que se
  firma, hay que convertirlos.
- [ ] `APS CAVLA.docx` está **completado con datos reales** de un socio (nombre y DNI del
  responsable y del menor). Para que sea un modelo del área conviene subir la versión en
  blanco y, si se quiere conservar el firmado, que vaya a la ficha de ese socio.

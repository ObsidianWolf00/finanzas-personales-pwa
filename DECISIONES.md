# DECISIONES.md

Registro de decisiones técnicas de la implementación v0.2.0.

## 2026-12-01 — Inicio de la etapa A

- Se trabaja en la rama `feature/v0.2.0-etapa-a-datos-migracion`, creada desde `main`. La rama principal no se modifica directamente.
- El repositorio contiene una aplicación estática v0.1.4: `app.js`, `index.html`, `styles.css`, Capacitor 7 y almacenamiento en `localStorage`.
- La clave heredada de almacenamiento es `finanzas-personales-v1`; el objeto usa `version: 1`, `opening`, `transactions`, `goals` y `planInputs`.
- Para la etapa A se conserva temporalmente la interfaz v0.1.4 mediante un adaptador de compatibilidad, mientras el modelo v2 pasa a ser la fuente canónica.
- Se desactiva temporalmente la distribución antigua basada en ingresos previstos y porcentajes fijos: contradecía los principios v2.0. La pantalla muestra únicamente estadísticas reales en CUP hasta que la etapa E implemente el nuevo planificador.
- Los importes del modelo v2 se almacenan como enteros en centavos. Los importes heredados se convierten multiplicando por 100 y redondeando a la unidad menor.
- Los movimientos heredados `temporary` y `reversal` no tienen equivalencia completa en el modelo v2: se conservan como `ajuste_legacy`, manteniendo tipo original, signo, identificador y objeto original. No se inventa una relación de reversión inexistente.
- El campo manual `saved` de objetivos v0.1.4 no demuestra que el dinero esté realmente reservado en una cuenta. Se conserva como importe pendiente de confirmación; no se crea una aportación ficticia durante la migración.
- Los campos de ingreso y obligaciones previstos del planificador v0.1.4 se conservan solo como información heredada. Nunca se incorporan a saldos ni a dinero disponible.
- El período inicial requiere confirmación del usuario; se conserva una fecha candidata derivada del último ingreso heredado, sin cerrar ni crear períodos automáticamente.
- Se mantiene `localStorage` en esta etapa, detrás de una capa única de almacenamiento, porque el volumen y la estructura actuales son pequeños. Se implementan escritura temporal/verificada y snapshots internos limitados a tres. Se reconsiderará IndexedDB si las pruebas de volumen lo justifican.
- No se implementan PIN ni cifrado en v0.2.0, conforme al alcance explícito de la especificación. La aplicación no debe afirmar que los datos están cifrados.
- Se conserva el `appId`, el esquema Android `https` y la configuración de Capacitor para no cambiar el origen del WebView ni romper el acceso a los datos instalados.
- La CI actual genera el proyecto Android durante la compilación y usa una clave debug persistente. No se sustituye la clave ni se desinstala la aplicación como parte de una actualización.
- La clave de firma actualmente está versionada en el repositorio público. Se conserva temporalmente para no romper la actualización de la APK personal existente, pero no se considera una clave de distribución segura. Antes de una distribución más amplia habrá que trasladar la misma clave a un secreto de CI y evaluar la exposición histórica; no se rota en esta etapa porque impediría actualizar la instalación actual.

## Pendiente de verificar en pruebas de dispositivo

- Que el WebView Android de la APK instalada permita `crypto.subtle` para SHA-256 bajo el origen HTTPS de Capacitor.
- Que la instalación de la APK de etapa A sobre la v0.1.4 conserve el mismo almacenamiento y firma.
- Que los snapshots quepan dentro de la cuota de almacenamiento para los tamaños reales de datos.

## 2026-12-01 — Inicio de la etapa B

- Se añade `finance-engine.js` como módulo puro de dominio, separado de la interfaz y del almacenamiento. Trabaja con importes enteros en unidades menores y devuelve saldos derivados sin persistirlos.
- El motor calcula saldos por cuenta y moneda, asignaciones, reservas, dinero operativo CUP, cuentas por cobrar y patrimonio neto separado en CUP, EUR y USD. No consolida monedas ni convierte divisas.
- Se implementan los efectos de ingresos, gastos, transferencias, cambios de divisa, aportaciones, retiradas, pagos de deuda, adelantos, recuperaciones, ajustes de conciliación, reversiones y ajustes heredados.
- Se implementan operaciones puras para validar y añadir movimientos, anularlos sin borrarlos, revertirlos con vínculo al original, editarlos guardando historial y previsualizar/confirmar ajustes de conciliación.
- Las reversiones se calculan como el efecto opuesto del movimiento original. Los saldos pendientes de deudas y adelantos consideran también las reversiones. Para evitar incoherencias, no se permite anular o revertir un adelanto mientras existan recuperaciones vigentes vinculadas, ni editar un movimiento que ya tenga una reversión vigente.
- El motor se carga en la aplicación y se incluye en la preparación web y en la caché offline. La interfaz todavía usa el adaptador heredado; la integración visual de cuentas y movimientos forma parte del trabajo pendiente de esta etapa B.
- Se agregan pruebas automatizadas del motor. La etapa B no se considera terminada hasta integrar los flujos en la interfaz, validar los datos existentes y superar las pruebas de aceptación y de dispositivo.

## 2026-12-01 — Integración inicial de la etapa B

- Se añade la pantalla «Cuentas y reservas», que muestra saldos derivados por cuenta, dinero operativo CUP, reservas y patrimonio neto separado por moneda.
- Se añade un flujo inicial para registrar gastos, ingresos, transferencias, cambios de divisa, aportaciones, retiradas, pagos de deuda, adelantos, recuperaciones y ajustes de conciliación.
- Las retiradas de asignaciones y el gasto directo desde cuentas no operativas requieren confirmación explícita. El motor bloquea retiradas superiores al saldo de la asignación.
- El historial nuevo permite editar campos admitidos con registro de cambios, anular movimientos sin borrarlos y crear reversiones vinculadas.
- Se incorpora una función de persistencia v2 que escribe el estado completo mediante el mecanismo atómico existente. La interfaz heredada se refresca después de las operaciones v2 y conserva sus datos mediante el adaptador de compatibilidad.
- La interfaz actual de la etapa B es una integración inicial: no se considera terminada hasta probar en dispositivo todos los tipos de movimiento, los flujos de edición/anulación/reversión y los casos de conciliación, cambio de moneda y reservas.

- El adaptador de compatibilidad se ajustó para que, al guardar desde pantallas antiguas, restaure los movimientos y asignaciones v2 originales en lugar de conservar sus representaciones heredadas genéricas. Se añadió una prueba de regresión.
- Los movimientos nuevos validan fecha de calendario, categoría y naturaleza del gasto, subtipo de ingreso, persona del adelanto, monedas y límites de asignaciones. Los pagos de deuda solo pueden vincularse a deudas reales u obligaciones confirmadas.
- Los gastos pueden registrar precio original y descuento sin alterar el importe realmente pagado. El adelanto nuevo genera una cuenta por cobrar igual al importe entregado; las recuperaciones se vinculan al adelanto original.
- La pantalla Inicio ahora deriva dinero operativo, reservado, saldo total y patrimonio neto desde el motor v2, y muestra por separado CUP, EUR y USD.
- La versión de prueba para instalación sobre v0.2.0-alpha.1 se prepara como v0.2.0-alpha.2, con versionCode Android 9. No instalar hasta que la compilación más reciente termine correctamente.

- La cuenta USD admite saldo inicial desde la pantalla de datos. Las copias v0.1.4 sin campo USD se migran con cero; el adaptador heredado ya conserva el saldo USD cuando existe.
- Los saldos iniciales quedan bloqueados después del primer movimiento. Las diferencias posteriores deben registrarse mediante conciliación, no alterando el punto de partida.
- La pantalla Inicio presenta una alerta crítica cuando el dinero operativo CUP queda negativo por reservas descubiertas.

- Los objetivos migrados con ahorro manual muestran ese importe como pendiente de confirmación; no se incluye en el saldo de la asignación hasta que el usuario confirme que el dinero existe. La confirmación registra una aportación inicial trazable y solo se permite si el saldo disponible de la moneda puede respaldarla.
- Al editar o anular movimientos migrados, el motor los convierte en registros v2 autoritativos conservando su origen histórico. Esto impide que el adaptador heredado restaure su estado anterior o pierda el historial de edición al guardar desde otra pantalla.
- El historial v2 se presenta en la pestaña Movimientos; Cuentas y reservas queda dedicada a saldos derivados y asignaciones.

- El cambio de divisa muestra y conserva la tasa implícita informativa (importe recibido / (importe entregado − comisión)); no crea una conversión consolidada ni una ganancia/pérdida artificial.
- Si una escritura v2 falla, la interfaz recarga el último estado persistido antes de continuar, evitando que la memoria de la pantalla conserve movimientos no guardados.


## 2026-12-01 — Navegación principal para uso diario

- Se adopta una navegación inferior de cinco destinos permanentes: Inicio, Movimientos, Planificador, Cuentas y Más. Esto conserva las áreas funcionales de la sección 12 de la especificación 2.0 y reduce la cantidad de elementos que compiten por espacio en pantalla.
- La sección Más agrupa Deudas, Recurrentes, Objetivos, Calendario laboral, Informes y Datos/seguridad. Las alertas permanecen visibles en Inicio, en lugar de duplicarse en otra pantalla.
- Los destinos Deudas, Recurrentes, Calendario laboral e Informes se muestran como secciones identificadas, pero con contenido pendiente. No se simula funcionalidad que todavía no está implementada.
- Los objetivos y las copias/configuración existentes se conservan y pasan a ser accesibles desde Más; no se eliminan datos ni se modifica el modelo financiero.
- La navegación inferior contempla el área segura de Android y mantiene accesos rápidos al registro desde Inicio, Movimientos y Planificador.
- Esta reorganización es de interfaz y navegación. No altera los cálculos, movimientos, asignaciones, cuentas ni formato de copias.
- Se incrementa la versión a v0.2.0-alpha.3 y el versionCode Android a 10 para permitir instalar la prueba sobre alpha.2 sin desinstalarla.


## 2026-12-01 — Ajustes de usabilidad tras la prueba alpha.3

- Se eleva el botón flotante de alta para que quede por encima de la navegación inferior, respetando el área segura de Android.
- Se añade el acceso «Volver a Más» en las pantallas Objetivos y Datos y seguridad, manteniendo los controles y datos existentes.
- Se incrementa la versión a v0.2.0-alpha.4 y el versionCode Android a 11 para permitir actualizar alpha.3 sin desinstalarla.
- Se invalida la caché offline anterior para que la nueva interfaz se cargue correctamente.


## 2026-12-01 — Etapa C: cobro, período financiero y calendario laboral

- Se incorpora un módulo puro `stage-c-engine.js` para validar configuración, operar con fechas locales, sugerir el mes de cobro, calcular fecha máxima y horizonte, activar el modo prudente y evaluar días laborables con excepciones.
- El primer período se inicializa mediante confirmación explícita de la fecha y mes del último cobro ya existente. Esta inicialización no crea un movimiento ni modifica saldos.
- El cobro principal se registra únicamente cuando el usuario confirma que el dinero fue recibido. Se exige cuenta activa en CUP, importe positivo, fecha y mes de cobro; el movimiento se marca como ingreso habitual y cobro principal.
- Al registrar un nuevo cobro principal, el período anterior se cierra con un resumen derivado de sus movimientos vigentes y se abre el siguiente. El cierre no incluye el nuevo cobro ni modifica movimientos anteriores.
- La ventana de cobro usa el día máximo conservador del mes siguiente. Si se supera sin registrar el cobro, el horizonte pasa a una prórroga móvil de `dias_prorroga` días y se aplica el margen prudente. El motor devuelve estos datos para las etapas posteriores del planificador.
- El calendario laboral permite seleccionar días habituales y añadir/quitar excepciones por fecha o rango, con tipo trabajado/no trabajado y motivo opcional. Los días habituales se numeran de lunes=1 a domingo=7, coherente con la configuración base. Las excepciones se evalúan en orden de registro; la última que cubre una fecha prevalece.
- Se añade la pantalla «Cobro y calendario» dentro de Más. La configuración, los períodos y las excepciones se guardan en el estado v2 existente; no se cambia el esquema ni se realiza una migración destructiva.
- Se agregan pruebas automáticas de límites de fechas, prórroga, año nuevo, febrero, calendario, inicialización sin ingreso ficticio y cierre/apertura de períodos.
- Se prepara la versión instalable `0.2.0-alpha.5` con Android `versionCode 12`. La instalación de prueba debe realizarse encima de alpha.4, sin desinstalar ni borrar datos.

- El módulo de cobro/calendario y el service worker se incluyen explícitamente en `www/` durante `prepare-web.mjs`; de lo contrario, el HTML podría referenciar archivos ausentes en el APK. La caché offline se invalida con `finanzas-pwa-v8`.


## 2026-12-01 — Calendario laboral mensual (continuación de la etapa C)

- Se incorpora una vista mensual navegable, de lunes a domingo, que distingue jornadas habituales, días no laborales y excepciones trabajadas/no trabajadas.
- Al seleccionar una fecha se muestra si se considera laborable y, cuando corresponda, el motivo de la excepción efectiva. Si varias excepciones cubren una fecha, se mantiene la regla ya definida: prevalece la última registrada.
- El resumen mensual cuenta las jornadas laborables resultantes de combinar los días habituales y las excepciones; no presupone que todos los días de lunes a viernes se trabajen.
- Se aclaran las etiquetas del campo `mes_cobro`: indican el mes natural en que se recibió el cobro, no el mes de trabajo al que corresponde el salario.
- Esta vista no crea movimientos, no modifica saldos y todavía no calcula importes de gastos. Su utilidad funcional completa se integra en la etapa D, cuando las ocurrencias de los gastos recurrentes con frecuencia laboral se calculen usando `isWorkingDay`, según las secciones 7.2 y 7.5 de la especificación v2.0.
- Se agregan pruebas del calendario mensual, conteo de jornadas y aplicación de excepciones.
- Se prepara `0.2.0-alpha.6`, Android `versionCode 13`, y se invalida la caché offline con `finanzas-pwa-v9`.


## 2026-12-01 — Etapa D1: gastos recurrentes

- Se implementa el motor de gastos recurrentes y el cálculo puro de ocurrencias derivadas, sin persistirlas ni convertirlas automáticamente en movimientos.
- Se admiten frecuencias diaria, laboral, semanal, mensual, anual y cada N días; variabilidad porcentual y estados previsto, activo, pausado y finalizado.
- Las ocurrencias laborales consultan los días habituales y las excepciones del calendario laboral de la etapa C.
- Las ocurrencias activas calculan su compromiso con la variabilidad. Las vencidas se muestran como advertencia trasladadas a hoy, sin crear gastos.
- La vista permite crear, editar, pausar, reactivar, finalizar y consultar recurrentes; permite registrar pagos reales vinculados y omitir una ocurrencia vencida sin movimiento.
- Los recurrentes EUR/USD se mantienen separados del cálculo CUP. Se incluye la mensualización para cálculos posteriores del fondo de emergencia y evaluación de gastos.
- Al anular un pago vinculado, el motor restaura la próxima fecha previa del recurrente.
- Se agregan pruebas de calendario laboral, excepciones, variabilidad, frecuencias, mensualización, vencidos, pagos, omisiones y restauración de fechas al anular pagos vinculados.
- Se verifica que los pagos posteriores mantengan su programación si se anula un pago anterior.
- Se prepara alpha.7 con Android versionCode 14 y caché offline v10. La gestión de deudas queda como subetapa D2.


## 2026-12-01 — Corrección de carga de Cobro y calendario

- Se corrige el orden de inicialización en `stage-c-ui.js`: la función de fecha local se declara antes de calcular el mes y día seleccionados al cargar el módulo. El orden anterior provocaba un `ReferenceError` durante la evaluación del script y dejaba vacía la pantalla completa.
- Se incrementa la versión a `0.2.0-alpha.8`, Android `versionCode 15`, y se invalida la caché offline con `finanzas-pwa-v11` para asegurar que la APK use los recursos corregidos.
- El cambio no modifica el esquema, movimientos, períodos, cuentas, saldos ni copias existentes.


## 2026-12-02 — Auditoría y correcciones de recurrentes (D1)

- La revisión de la implementación D1 encontró que el formulario guardaba y validaba `dia_semana`, pero el cálculo semanal avanzaba únicamente siete días desde `proxima_fecha`. Ahora las ocurrencias semanales se alinean con el día configurado, a partir de la fecha inicial; los pagos avanzan desde la ocurrencia calculada.
- Se incorpora la operación `linkExistingPayment` para vincular a un recurrente un gasto vigente ya registrado, sin duplicar el movimiento. Se exige que sea un gasto no anulado, no vinculado previamente y de la misma moneda. En frecuencias no diarias se conserva la fecha previa y la ocurrencia cubierta para que la anulación restaure la programación.
- La pantalla de recurrentes incorpora filtros por estado y una sección explícita «Vencidos sin confirmar», con las acciones registrar pago, vincular gasto existente, omitir esta vez y pausar. Las ocurrencias siguen siendo derivadas y no crean gastos automáticamente.
- La navegación inferior adopta las etiquetas «Inicio», «Movimientos», «Plan», «Dinero» y «Más», de acuerdo con el diseño de interfaz v1.0. Los identificadores internos de vistas se conservan para no alterar rutas ni datos.
- Se agregan pruebas para la alineación semanal, el avance de fecha y la vinculación/anulación de gastos existentes. D1 quedó validada por pruebas automatizadas y por la comprobación funcional del usuario en Android con alpha.8.


## 2026-12-02 — Etapa D2: deudas y obligaciones

- Se añade `stage-d-debt-engine.js` como motor puro. Los saldos y estados pendiente/parcial/saldada se derivan del importe original y los movimientos `pago_deuda`; no se guarda un saldo mutable ni se crean pagos ficticios.
- Se admiten deuda real, obligación confirmada y compromiso condicionado, con moneda obligatoria, acreedor, importe original, fecha de registro, vencimiento opcional, prioridad, notas y cuota opcional mensual o cada N días.
- Los compromisos condicionados son informativos: no admiten pagos, no se muestran vencidos y no se incluyen en presupuesto ni patrimonio.
- Las deudas urgentes (vencidas o con vencimiento dentro del horizonte) comprometen el saldo pendiente completo. Las no urgentes con cuota comprometen únicamente las cuotas que vencen dentro del horizonte. Solo las deudas CUP participan en el planificador CUP; EUR y USD permanecen separados.
- Los pagos son movimientos reales `pago_deuda`, validados contra saldo pendiente, fecha no futura y cuenta activa de la misma moneda. Los pagos recurrentes también rechazan fechas futuras. Si el pago es inferior a la cuota, se pregunta expresamente si cuenta como cuota pagada. Los pagos que avanzan la cuota guardan fecha anterior y siguiente; anularlos restaura la fecha. Para proteger esa programación, no se permite editar ni revertir directamente esos pagos: se deben anular y registrar de nuevo.
- La cancelación de una deuda exige motivo y representa una condonación. Se conserva el historial de pagos y el importe condonado se distingue del saldo pendiente; la deuda cancelada deja de restar patrimonio.
- Se añade la pantalla de deudas con filtros, estados derivados, vencimientos, cuotas, detalle e historial de pagos. La navegación actualiza las secciones a «Plan» y «Dinero», según el diseño v1.0.
- Se añaden pruebas automatizadas para validación, pagos parciales, avance/restauración de cuotas, vencimientos, compromisos, condonación y coherencia patrimonial.
- Se incorpora el módulo D2 al empaquetado web y a la caché offline. La versión de desarrollo es `0.2.0-alpha.9` y el versionCode Android se incrementa a 16. La rama de trabajo es `feature/v0.2.0-etapa-d-recurrentes-deudas`; el PR #1 permanece sin fusionar respecto a la rama validada de etapa C.
- La suite completa y la compilación APK alpha.9 finalizaron correctamente. El usuario instaló alpha.9 sobre alpha.8, comprobó las pantallas de recurrentes y deudas y confirmó que todo funciona correctamente; D2 queda validada el 2026-12-02.


## 2026-12-02 — Verificación de compilación alpha.9

- GitHub Actions ejecutó la suite completa y compiló la APK alpha.9 correctamente (run 46911255583). El certificado de firma coincide con las versiones anteriores, por lo que se conserva la posibilidad de actualizar sin desinstalar.



## 2026-12-02 — Etapa E: motor del planificador e Inicio (implementación inicial)

- Se crea la rama `feature/v0.2.0-etapa-e-planificador-inicio` a partir de la rama D2 validada, sin modificar `main` ni fusionar el PR #1 de D2.
- Se añade `stage-e-engine.js` como motor puro. Calcula dinero operativo CUP, ocurrencias recurrentes, cuotas/deudas comprometidas, margen, dinero flexible, déficit, límite diario, disponible de hoy y presupuesto de siete días. Los ingresos previstos no participan y las reservas no se consideran dinero operativo.
- El modo prudente usa horizonte móvil de siete días, margen prudente, excluye recurrentes discrecionales y cuotas de deuda de prioridad baja no vencidas. Las cuotas vencidas se mantienen comprometidas.
- Se implementa la distribución determinista con topes, pesos configurables, ajuste de urgencia del fondo de emergencia, redondeo de recomendaciones a CUP entero y reparto por prioridad de deudas/objetivos. Las aportaciones requieren confirmación y los pagos de deuda se registran individualmente; no se ejecutan pagos automáticos.
- Se implementan los hitos del fondo de emergencia (1, 3 y 6 meses), capacidad mensual basada en el menor de los últimos tres cobros habituales principales o el valor manual, y evaluación de sostenibilidad de nuevos gastos recurrentes con simulación de retraso.
- Inicio y Plan consumen el mismo resultado del motor por actualización. Plan incorpora Presupuesto, Recurrentes y Reparto; Deudas pasa a Dinero. La simulación y las evaluaciones son informativas y no modifican datos.
- Se actualiza la caché offline y la versión prevista a `0.2.0-alpha.10`. La suite de etapa E cubre los casos numéricos C1–C8, modo prudente, simulación, capacidad mensual, evaluación y separación de monedas.
- La etapa E aún no se considera validada hasta que la ejecución CI de la rama actual termine correctamente, se genere y verifique la APK alpha.10 y el usuario compruebe la actualización en Android.

## 2026-12-14 — Criterio definitivo para cuentas operativas en cualquier moneda

- Decisión expresa del usuario: cualquier cuenta puede marcarse como **operativa**, independientemente de que su moneda sea CUP, EUR o USD. La moneda no debe bloquear ni ocultar el selector «Operativa / Reserva» en el formulario de cuenta.
- Esta decisión prevalece sobre la restricción de la especificación v2.1, sección 3.2, que limita las cuentas operativas a CUP. Los valores iniciales sugeridos del documento no cambian: las cuentas de divisas pueden seguir naciendo como reservas, pero el usuario puede cambiar su clasificación.
- Se mantiene la separación estricta de monedas: una cuenta operativa EUR o USD sigue siendo una cuenta en su moneda; nunca se convierte ni se suma al presupuesto CUP.
- El presupuesto cotidiano y el dinero operativo que alimenta el planificador principal continúan calculándose exclusivamente en CUP. La clasificación operativa de cuentas EUR/USD se utiliza para distinguir fondos de uso habitual de fondos reservados dentro de esa misma moneda, sin mezclarlos con CUP.
- Al revisar cálculos, reservas en divisas, alertas, formularios y pantallas de cuentas, comprobar que respeten esta distinción y no vuelvan a imponer la restricción por moneda.

## 2026-12-15 — Correcciones acordadas tras auditoría funcional

- En modo prudente se excluyen las cuotas de prioridad baja únicamente cuando no están vencidas ni son urgentes. Una deuda urgente por vencimiento dentro del horizonte o ya vencida sigue siendo compromiso, independientemente de su prioridad.
- Las fechas de calendario de toda la aplicación se derivan de la hora local del dispositivo. No se usa la fecha UTC de `toISOString()` para generar fechas de movimientos, conciliaciones, objetivos, reservas o nombres de copias. Los timestamps de auditoría (`creado_en`, `actualizado_en`, etc.) siguen siendo instantes ISO 8601.
- El límite diario del planificador se redondea hacia abajo al CUP entero (múltiplos de 100 unidades menores); el presupuesto de siete días se deriva de ese límite ya redondeado.
- Se mantiene temporalmente la firma Android actual para no interrumpir las instalaciones de prueba. La migración a una firma privada y el control de distribución por personas autorizadas quedan para después de completar y validar la aplicación.
- Android no debe realizar copias automáticas en la nube ni transferencias automáticas de los datos de la aplicación. Las copias manuales exportadas por el usuario siguen disponibles.
- Las deudas EUR/USD pueden recibir una partida de financiación en CUP para adquirir posteriormente la divisa y pagar la deuda. Esa financiación no convierte monedas ni reduce el saldo de la deuda; el pago solo se registra con un movimiento real en la moneda de la deuda.


## 2026-12-17 — Decisiones complementarias para la puesta en uso

- Las cuentas de cualquier moneda (CUP, EUR, USD u otra admitida) pueden marcarse como operativas o reservas. La clasificación solo afecta a la disponibilidad dentro de su propia moneda; no mezcla saldos ni convierte divisas.
- Los objetivos y las deudas denominados en EUR/USD pueden recibir asignaciones de financiación en CUP. Estas asignaciones representan dinero apartado para comprar la divisa, no un saldo en EUR/USD ni un pago de deuda. El saldo del objetivo/deuda solo cambia cuando se registra la operación real en la moneda correspondiente.
- Antes de importar, restaurar una copia interna o restablecer los datos, la aplicación conserva un snapshot interno recuperable. El historial de recuperación permite seleccionar una copia y conserva el estado actual mediante otro snapshot antes de sustituirlo. Las copias internas no sustituyen las exportaciones manuales fuera del dispositivo.
- Las conciliaciones conservan un historial asociado a la cuenta, con fecha y resultado de cada conciliación; la conciliación no se confunde con ingresos ni gastos ordinarios.
- `fecha_inicio_real` se fija al completar el asistente de primer uso. No debe adelantarse por la fecha de instalación ni modificarse en posteriores aperturas del asistente.
- El calendario laboral parte de lunes a viernes como días laborables. No se presume ningún feriado nacional o local: el usuario añade excepciones cuando confirma que no trabaja esos días. Esta base es conservadora porque puede reservar más compromisos, pero evita asumir días libres no confirmados.
- En el asistente de primer uso, los importes se introducen con separador decimal español (coma). La fecha del último cobro no se propone automáticamente en una instalación nueva: debe elegirse explícitamente antes de crear el período inicial.


## alpha.102 — correcciones iniciales sobre alpha.101

- **Esp. v2.2 §2.2 / Prueba integral A3:** el campo manual de gasto esencial queda vacío mientras no exista un valor introducido por el usuario. El valor calculado se presenta por separado y se redondea hacia arriba a múltiplos de 5 CUP; el motor usa el mismo cálculo para los hitos.
- **Esp. v2.2 §2.8 / Prueba integral A12:** el mes propuesto al registrar un cobro considera también el mes del período abierto. Si este ya corresponde al mes de recepción o a uno posterior, se propone el mes siguiente al período.
- **Prueba integral A7:** en modo prudente Inicio presenta el horizonte real del cálculo (hoy + 6), no la fecha máxima conservadora de cobro.
- **Esp. v2.2 §2.6 / Prueba integral A8:** la lista de comprometido utiliza la fecha de la próxima cuota cuando la deuda tiene cuotas; si no, utiliza su fecha límite.
- Se añadieron pruebas numéricas para C17 y C20.


## 2026-12-30 — Cierre de correcciones alpha.102 sobre v2.2 y diseño v1.2

- **Reparto v2.2:** los seis pesos antiguos dejan de intervenir en el cálculo. La propuesta utiliza la cascada automática: protección para gastar, fondo de emergencia, aporte al hogar y distribución entre deudas no urgentes, objetivos y ahorro a largo plazo; los importes de CUP se mantienen enteros y el remanente no asignado queda flexible.
- **Aporte al hogar:** se incorpora la sugerencia basada en capacidad real, importe fijo y tope por período. Cuando el usuario fija la base segura como recurrente, se crea «Aporte al hogar» como gasto importante de categoría «Familia y relaciones», una vez por cada nuevo período de cobro. La propuesta posterior solo distribuye el excedente sobre esa base ya reservada.
- **Reservas:** el fondo de emergencia es único por moneda; las reservas predefinidas se inicializan desde el asistente y el formulario de creación queda reservado para objetivos. Se conservan las contribuciones iniciales y su historial al migrar duplicados.
- **Movimientos neutrales:** aportaciones, retiradas y ajustes de reservas no se tratan como ingresos/gastos ni como neto del día; su acción es anular, no revertir.
- **Adelantos:** la anulación se realiza sobre la cadena completa: adelanto, recuperaciones y reversiones asociadas. La confirmación enumera los movimientos y presenta los saldos anteriores y posteriores de las cuentas afectadas.
- **Recurrentes:** las plantillas son genéricas y editables, sin importes personalizados ni selección predeterminada. Se añade la frecuencia «Cada período de cobro» para la base recurrente del hogar. Registrar pago abre el formulario común de gasto, precargado con el recurrente y la ocurrencia seleccionada; la tarjeta elige la ocurrencia pendiente más antigua.
- **Ingresos:** el formulario ordinario solo registra ingresos habituales o extraordinarios. El cobro principal se registra desde el formulario único de Período y calendario. Tras guardar un ingreso extraordinario en CUP de al menos 10 CUP se ofrece abrir el reparto usando el importe recibido como base y guardando el origen extraordinario.
- **Formato y presentación:** los importes editables admiten coma decimal; las cifras visibles agrupan miles y usan coma decimal. Se corrigen fechas y saltos de línea en la confirmación de importación, y se refuerza el contraste de superficies y estados pulsados en tema oscuro.
- **Validación:** se añaden pruebas para C11–C20 y regresiones A1–A12, incluidas las recurrencias por período y la no duplicación de la base del hogar. La suite automatizada final de alpha.102, incluida la sincronización de versión, caché y versionCode 110, finalizó correctamente en GitHub Actions (run 52774783486, commit 00b574ce44a9cbbb9d0dbb1a347e954787d0e7d3).
- Se retira del repositorio el ZIP público obsoleto Finanzas_PWA_Codigo_Publico_v0.1_sanitizado.zip.
- No se genera APK en este cierre: queda pendiente la comprobación visual/manual de la interfaz en Android, en claro y oscuro, antes de preparar el instalador alpha.102. Se conserva el appId y la firma Android existente.


## 2026-12-30 — Corrección adicional A9: deshacer gasto e ingreso

- La auditoría posterior detectó que el flujo de guardado aún no ofrecía la acción «Deshacer» exigida por v2.2 §2.9. Se añade una notificación accionable durante seis segundos exclusivamente para gastos e ingresos nuevos (no ediciones ni otros tipos de movimiento).
- «Deshacer» anula el movimiento con el motivo exacto «Deshecho al instante», reutilizando el motor de cancelación para conservar la trazabilidad y recalcular saldos. Si el movimiento ya no está vigente, la acción no lo altera.
- Se añade prueba de regresión A9 y estilos accesibles para la acción.

## 2026-12-30 — Restauración de ocurrencias recurrentes por período

- La auditoría de A9 encontró un caso límite: al anular un pago recurrente de frecuencia `cada_periodo`, un pago posterior vigente podía impedir restaurar la ocurrencia anulada, porque la lógica general conservaba el cursor más reciente.
- Se separa esta frecuencia de la regla temporal de los demás recurrentes: al anular, se restaura el cursor anterior más temprano. Las ocurrencias posteriores que sigan pagadas continúan suprimidas por su vínculo al movimiento vigente, por lo que no se duplican.
- Se añade una prueba de regresión con dos períodos, ambos pagados, y anulación del primero. Debe reaparecer solo el primer período como pendiente y conservar vigente el segundo pago.
- La creación de «Aporte al hogar» sigue limitada en la interfaz a una base activa con ese nombre; al crearla, su fecha inicial se fija después del período en curso. El motor deriva una ocurrencia por cada período posterior y omite los períodos ya pagados.

## 2026-12-30 — Aporte al hogar pendiente de confirmación

- La aceptación de una propuesta no debe reservar ni descontar el importe del aporte al hogar. Solo abre el formulario común de gasto prellenado.
- Antes, el snapshot del reparto descontaba ese importe de la línea flexible y guardaba la línea de hogar como aceptada antes de que el usuario confirmara el gasto. Si cancelaba el formulario, el saldo real no cambiaba, pero el snapshot histórico mostraba menos dinero flexible.
- Ahora el importe de hogar no se resta del flexible ni se guarda como línea ejecutada del reparto. El gasto real, si se confirma, queda registrado por el formulario común con `origen_reparto: 'hogar'`; si se cancela, el importe permanece flexible.
- Se añade regresión estática para impedir que el flujo vuelva a reservarlo anticipadamente.


## 2026-12-30 — Pagos de deuda desde el reparto e historial

- La acción «Registrar pago» de una propuesta aceptada ya no utiliza ventanas emergentes ni registra un pago directamente. Abre el formulario común de deuda, donde se introduce el importe realmente pagado, se selecciona la cuenta y la fecha, y se confirma expresamente si un pago inferior a la cuota cuenta como cuota pagada.
- El pago solo modifica el historial del reparto después de que el formulario común lo registra correctamente. La propuesta aceptada por sí sola no crea pagos ni reduce el saldo de la deuda.
- El historial identifica cada importe de deuda como sugerido y pendiente de registrar, o muestra el importe confirmado cuando existe un pago real. Las aportaciones se siguen identificando por sus movimientos vinculados.
- Se añaden pruebas de regresión para impedir el registro directo desde el reparto y evitar presentar recomendaciones como ejecuciones.


## 2026-12-30 — Mensualización de recurrentes por período de cobro

- La auditoría detectó que cada_periodo se mensualizaba con factor 2, aunque el período financiero de la especificación va de un cobro principal al siguiente. Los ingresos por resultados no abren un período adicional.
- Se corrige el equivalente mensual a una ocurrencia por período financiero (factor 1). Esto evita duplicar el gasto mensual esencial y la base recurrente de aporte al hogar.
- Se añade una prueba específica con importe de 125 CUP: su equivalente mensual debe seguir siendo 125 CUP.


## 2026-12-30 — Las sugerencias de deuda no reservan dinero

- La auditoría detectó que aceptar el reparto descontaba del dinero flexible los importes sugeridos para pagar deudas, aunque no se hubiera confirmado ningún pago.
- Ahora solo se descuenta lo que se registra como aportación real al aceptar. Las sugerencias de deuda y hogar siguen dentro del dinero flexible hasta que el usuario confirma el pago o gasto en su formulario común.
- El historial conserva las líneas de deuda como recomendaciones pendientes, diferenciadas de los pagos confirmados.


## 2026-12-30 — Recuperación del asistente tras cierre inesperado

- Al iniciar la aplicación, cualquier asistente incompleto que no tenga marcada una salida voluntaria se reanuda automáticamente en el último paso persistido, incluido el resumen final pendiente.
- «Salir y continuar después» marca explícitamente `salida_pendiente`, regresa a Inicio y deja disponible el aviso para continuar; así evita la reapertura automática.
- Al reanudar manualmente, se elimina la marca de salida voluntaria. Completar el asistente sigue siendo definitivo y no se ofrece repetirlo.
- Se añaden pruebas para distinguir el cierre inesperado de la salida voluntaria.


## 2026-12-31 — Diálogos propios para el restablecimiento

- El flujo de restablecer datos ya exigía una copia externa confirmada y escribir exactamente `RESTABLECER), además del snapshot interno previo. Se sustituyeron los cuadros nativos de confirmación y texto de ese flujo por un diálogo propio en español, con botones Cancelar/Aceptar y validación visible del texto requerido.
- La confirmación de que la copia JSON descargada quedó guardada fuera del dispositivo también usa el diálogo propio. Cancelar o cerrar no autoriza el borrado; el proceso se detiene sin modificar los datos.
- Se añadieron pruebas para impedir que el flujo de restablecimiento vuelva a depender de `confirm()` o `prompt()` nativos.


## 2026-12-31 — M19: revisión de ocurrencias vencidas al abrir un período

- Después de registrar un cobro que cierra un período y abre el siguiente, se consultan las ocurrencias derivadas de los recurrentes activos que siguen sin pago ni omisión y cuya fecha ya venció.
- Antes del resumen del nuevo período se muestra una pantalla de decisión obligatoria, agrupada por recurrente y moneda, con cantidad, rango de fechas e importe agregado.
- «Confirmar y mantener» guarda una marca de confirmación por ocurrencia en `ocurrencias_confirmadas`: conserva las ocurrencias como comprometidas, no crea pagos ni movimientos y evita volver a preguntar por las mismas fechas en períodos posteriores.
- «Omitir vencidas» registra cada ocurrencia en el historial mediante el motor de recurrentes, sin borrar ni pausar el recurrente y sin crear gastos. Se persiste el resultado antes de mostrar el resumen del nuevo período.
- La pantalla no se cierra con Atrás mientras no se elija una de las dos acciones. La decisión cubre todas las ocurrencias vencidas detectadas en ese momento.
- Las ocurrencias confirmadas siguen visibles como vencidas y comprometidas en el plan, pero ya no se vuelven a presentar en la pantalla de decisión. Todavía pueden pagarse o excluirse después desde la gestión habitual de recurrentes.
- Se añadieron pruebas del motor para varias ocurrencias de frecuencia «cada período», confirmación persistente y pruebas de la integración UI, persistencia y bloqueo de cierre accidental.


## 2026-12-31 — Sustitución de cuadros nativos en operaciones financieras

- Se centralizaron los diálogos de confirmación, entrada de texto y aviso en los componentes propios de la aplicación, accesibles desde los módulos funcionales.
- Migrados: restaurar e importar copias; operaciones del formulario de movimientos (fecha anterior, gasto/pago desde reserva, retirada y doble confirmación del fondo de emergencia, cuota parcial y ajuste de conciliación); confirmación de saldo anterior migrado; uso/cancelación/pausa/archivo de objetivos; archivar/restaurar cuentas y conciliaciones; anulación con motivo opcional y reversión de movimientos; omitir ocurrencias y confirmar operaciones del reparto.
- Los avisos de validación que no requieren decisión se muestran como toast o dentro del formulario, no como alertas bloqueantes.
- Se conserva el aviso de instalación del navegador (beforeinstallprompt): es el flujo propio del sistema para instalar la PWA, no un cuadro de confirmación financiera.
- Se añadieron pruebas estáticas para verificar el uso de diálogos propios en las operaciones migradas y evitar reintroducir llamadas nativas en estos módulos.


## 2026-12-31 — M20: diagnóstico del déficit asociado a recurrentes esenciales

- El planificador agrupa las ocurrencias esenciales activas en CUP que están realmente incluidas en el horizonte del plan. No mezcla monedas ni atribuye al déficit recurrentes excluidos.
- Cuando existe déficit y esos compromisos están presentes, calcula un escenario contrafactual que elimina las ocurrencias esenciales y recalcula el margen sobre los compromisos restantes.
- El diagnóstico distingue si, sin esos recurrentes, el déficit desaparecería o si seguiría existiendo. Así evita afirmar que son la causa única cuando todavía quedarían obligaciones y margen sin cubrir.
- La interfaz identifica cada recurrente, el importe agregado y el número de ocurrencias del horizonte, y permite abrir su ficha para revisarlo. Sugiere comprobar importe, frecuencia y próxima fecha; no pausa ni modifica nada automáticamente.
- Se añadieron pruebas para un recurrente esencial, varios recurrentes esenciales, recurrentes no esenciales, déficit ajeno a recurrentes y déficit que persiste al excluir los esenciales.


## 2026-12-31 — M21: copia externa obligatoria antes de restablecer

- El restablecimiento exige una confirmación explícita mediante la casilla «Ya tengo una copia guardada fuera de este dispositivo». Sin marcarla, no se puede continuar.
- La confirmación queda válida solo durante la sesión actual; después del restablecimiento se reinicia.
- Se conserva la confirmación final escribiendo exactamente RESTABLECER y la copia interna automática previa al borrado.
- Las fechas de copias exportadas e internas se muestran con fecha y hora legibles, sin segundos.
- El texto dirigido al usuario habla de «copia interna de recuperación» y no del término técnico «snapshot».
- Se añadieron pruebas de regresión para la casilla obligatoria, el formato de fecha y el texto visible.


## 2026-12-31 — M22: recuperación del asistente y aviso único en Inicio

- Se conserva la distinción entre cierre inesperado y salida voluntaria: un cierre inesperado reabre el asistente en el último paso persistido; solo «Salir y continuar después» deja al usuario en Inicio.
- La tarjeta visible tras esa salida se denomina «Período y calendario» y retoma el asistente desde el paso guardado.
- Cuando no existe período configurado, Inicio deja de renderizar los avisos redundantes «Próximo cobro» y «Completa tu configuración». La tarjeta pendiente es la única llamada a completar el proceso.
- Se añadió una prueba de regresión para verificar que Inicio no vuelve a mostrar los tres avisos simultáneamente.


## 2026-12-31 — Auditoría visual: contraste de textos secundarios

- Se oscureció el token de texto secundario del tema claro para alcanzar WCAG AA sobre superficies blancas; las pestañas principales y de Presupuesto lo reutilizan.
- Se corrigió el contraste del texto de privacidad, la versión, los días no laborables y la advertencia de evaluación.
- En tema oscuro explícito y automático, los selectores activos usan superficie azul grisácea oscura y texto claro, en lugar del fondo casi blanco del tema claro.
- Se añadió `tests/theme-contrast.test.cjs`, que calcula contraste relativo WCAG y verifica los estados activos de ambos modos.


## 2026-12-31 — Auditoría responsive: viewports estrechos

- Se detectó que el encabezado superior podía intentar mantener el título y el grupo de acciones en una sola fila en anchos de 320–420 dp. Se permite que las acciones pasen a una segunda fila completa, alineadas a la derecha, evitando competir por el ancho del título.
- En diálogos estándar, los botones de acción ahora pueden envolver a una segunda fila cuando sus etiquetas no caben juntas; cada botón conserva un ancho flexible y no impone un ancho mínimo intrínseco que fuerce desbordamiento.
- En 360 dp o menos se reducen márgenes laterales del encabezado y de los formularios para recuperar espacio útil sin reducir los objetivos táctiles de 48 dp.
- Se conserva el formulario de movimientos en una sola columna en anchos de 360 dp o menos.
- Se añadió `tests/responsive-narrow-viewports.test.cjs` para proteger el comportamiento en 320–420 dp y verificar que los objetivos táctiles siguen siendo de 48 dp.


## 2026-12-31 — Auditoría responsive: reparto y navegación inferior

- En pantallas de hasta 380 dp, cada línea editable de la propuesta de reparto permite que el campo de importe pase a una segunda fila. Se evita que la etiqueta de moneda y el campo mantengan una fila rígida que pueda exceder el ancho disponible.
- Los totales de la propuesta pueden partir cifras largas y mantienen el importe alineado a la derecha.
- En 360 dp o menos, la navegación inferior reduce ligeramente el espacio entre destinos, el tamaño de las etiquetas y el de los iconos, manteniendo los cinco destinos existentes.
- El resumen del dinero operativo permite que una cifra larga se ajuste dentro de la tarjeta en lugar de ampliar el contenedor.
- Se ampliaron las pruebas de `tests/responsive-narrow-viewports.test.cjs` para cubrir reparto, navegación y cifras largas.

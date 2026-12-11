# Cierre del Sprint 6

## Producción y repositorios

| Evidencia | Enlace |
| --- | --- |
| Frontend | [Salón de Estudio](https://salon-colaborativo-front.vercel.app/) |
| API REST | [Estado de la API](https://salon-coloborativo-back-3kd5.onrender.com/api/v1/health) |
| Socket.IO | [Estado del servicio de tiempo real](https://salon-colaborativo-realtime.onrender.com/health) |
| API documentada | [Swagger](https://salon-coloborativo-back-3kd5.onrender.com/api-docs/) |
| Frontend en GitHub | [PR #18 de sprint-6 a main](https://github.com/MiniProyecto2/salon_colaborativo_front/pull/18) |
| Backend en GitHub | [PR #11, fusionado a Main](https://github.com/MiniProyecto2/salon_coloborativo_back/pull/11) |
| Evaluación de accesibilidad | [Declaración pública](https://salon-colaborativo-front.vercel.app/accesibilidad) |

Render desplegó la API tras la fusión del commit `f6af133`. En producción se verificaron la respuesta HTTP 200, las cabeceras `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`, Swagger y la disponibilidad de Socket.IO. El endpoint de Socket.IO no identifica el commit en ejecución.

## Usabilidad

Realizar sesiones individuales con cuatro participantes externos al equipo y al curso. Usar cuentas y salas de prueba, pedir que piensen en voz alta y registrar las ayudas que soliciten. Guardar consentimientos y grabaciones con acceso restringido en el DUE. Usar los códigos P1–P4 en el informe.

| Tarea | Consigna | Éxito observable |
| --- | --- | --- |
| T1 | Ingresa, cambia tu nombre visible y vuelve al panel. | El nombre nuevo se guarda y aparece al regresar. |
| T2 | Crea una sala o entra con el ID indicado y envía un mensaje. | El mensaje aparece también para la otra persona. |
| T3 | Identifica a otra persona conectada, activa cámara y micrófono, silencia el micrófono y sal. | Verifica los estados desde el segundo cliente y que al salir se liberan los dispositivos. |
| T4 | Vuelve a entrar, activa la cámara, comparte una ventana y detén la presentación. | La ventana aparece en el segundo cliente y al detenerla se recupera la cámara. |

Tras cada tarea, registrar duración, éxito autónomo, éxito con ayuda o fallo, errores y facilidad percibida de 1 a 7 (SEQ). Al terminar, aplicar el cuestionario SUS de diez ítems y calcular cada puntaje sumando las respuestas impares menos 1 y 5 menos cada respuesta par, y multiplicando el total por 2,5.

| Participante | Consentimiento y video en el DUE | Registro T1–T4 | SUS |
| --- | --- | --- | --- |
| P1 | Pendiente | Pendiente | Pendiente |
| P2 | Pendiente | Pendiente | Pendiente |
| P3 | Pendiente | Pendiente | Pendiente |
| P4 | Pendiente | Pendiente | Pendiente |

Con los datos de las sesiones, reportar éxito por tarea, tiempos, errores, SEQ y SUS. Registrar cada hallazgo con tarea, evidencia, severidad, corrección y resultado de la reprueba. Priorizar severidades 3 y 4.

## Accesibilidad e integración

### Resultados de los flujos

| Flujo | Resultado verificado en producción |
| --- | --- |
| T1 · Acceso y perfil | El formulario de registro sin datos llevó el foco al primer campo inválido y asoció los errores con sus campos. El panel sin sesión redirigió al inicio de sesión. Queda por registrar el cambio de nombre y la vuelta al panel en el recorrido documentado. |
| T2 · Sala y chat | Se creó y abrió una sala con teclado. Dos cuentas distintas entraron, recibieron mensajes en ambos sentidos y recuperaron el historial. Cerrar el chat con el botón devolvió el foco a «Chat». |
| T3 · Presencia y cámara | NVDA anunció la entrada y salida de la segunda cuenta. La segunda cuenta reprodujo la cámara a 640 × 480. Se comprobó el estado inicial apagado. Queda por registrar la prueba completa del micrófono y la liberación de dispositivos al salir. |
| T4 · Presentación | La segunda cuenta reprodujo la pantalla compartida a 952 × 678. La pista desapareció al detener la presentación. Queda por registrar en el mismo recorrido la vuelta a cámara después de presentar con la cámara activa. |

Las cuentas, salas y mensajes temporales de las pruebas se eliminaron después de cada ejecución.

### Matriz de accesibilidad

| Criterio WCAG 2.2 | Resultado y alcance |
| --- | --- |
| 1.3.1 · Información y relaciones, 2.4.2 · Titulado de páginas, 2.4.6 · Encabezados y etiquetas | Se verificaron el título y el encabezado de la sala, el nombre de la región de videollamada, el panel de chat y la etiqueta de escritura. Verificación parcial del conjunto de páginas. |
| 2.1.1 · Teclado, 2.1.2 · Sin trampas de teclado, 2.4.1 · Evitar bloques y 2.4.3 · Orden del foco | Se verificaron el enlace «Saltar al contenido», la creación e ingreso a una sala, el envío y el retorno del foco al disparador del chat. A 320 px, Enter abrió el menú móvil, el foco llegó a «Cerrar menú» y Escape devolvió el foco a «Abrir menú». El chat de escritorio quedaba abierto con Escape. El PR #18 incorpora el cierre desde el panel, pendiente de repetir en producción tras integrar el PR. |
| 3.3.1 · Identificación de errores y 3.3.2 · Etiquetas o instrucciones | El registro vacío identificó cuatro campos inválidos y asoció los mensajes de error. Falta ampliar las verificaciones a otros formularios y errores del producto. |
| 4.1.2 · Nombre, función y valor | NVDA leyó «Cámara» y «Compartir pantalla» como botones conmutadores y expuso sus estados. El control de audio de la demostración móvil usa el mismo texto visible y nombre accesible. |
| 4.1.3 · Mensajes de estado | NVDA con Brave en Windows anunció la entrada y salida de la otra persona, el inicio y el fin de la presentación y, con el chat abierto, remitente, hora y texto del mensaje entrante. |
| 1.4.3 · Contraste mínimo, 1.4.11 · Contraste no textual y 2.5.8 · Tamaño del objetivo | La auditoría automatizada no reportó fallos en las cinco rutas públicas medidas. Sigue pendiente revisar ambos temas, estados interactivos y pantallas autenticadas. |
| 1.4.4 · Cambio de tamaño del texto, 1.4.10 · Reflujo, 2.4.7 · Foco visible y 2.4.11 · Foco no oculto | En producción se midió un viewport de 320 px en Bienvenida, Inicio de sesión, Registro, Ayuda, Accesibilidad y Diagnóstico. Las seis rutas mostraron su encabezado principal sin desplazamiento horizontal del documento. Se observó el foco en el recorrido de teclado. Falta cubrir el zoom de 200 % y el reflujo en la sala y el resto de pantallas autenticadas. |

Referencia normativa: [WCAG 2.2 del W3C](https://www.w3.org/TR/WCAG22/). La conformidad AA del producto completo sigue en evaluación. Pizarra y Recursos muestran pantallas informativas y no formaron parte de las pruebas de colaboración. Quedan por adjuntar grabaciones de la revisión con teclado y lector de pantalla. La evidencia disponible es el registro escrito de los resultados.

### Evidencia de NVDA

Prueba con NVDA 2026.3.2, su Visualizador de voz y Brave en Windows. Se autorizó el uso de cámara y se eligió la pestaña compartida desde el selector de Brave.

- Entrada a la sala: NVDA leyó el título como encabezado de nivel 1 y el número de participantes. La llegada de la segunda cuenta generó el aviso «entró a la sala».
- Cámara: «Cámara, botón conmutador», con los estados «procesando», «pulsado» y «sin pulsar» durante la activación y desactivación.
- Presentación: «Estás compartiendo pantalla». El lector también leyó la instrucción para detenerla y el aviso cuando terminó la captura desde el navegador.
- Chat abierto: el mensaje entrante se anunció automáticamente con el nombre del remitente, la hora y el texto completo.

### Lighthouse

Lighthouse 13.8.0, categoría Accesibilidad y emulación móvil. Las URL finales auditadas en producción el 11 de diciembre de 2026 superaron la meta de 95.

| Ruta final | Puntuación |
| --- | --- |
| `/` | 100 |
| `/iniciar-sesion` | 100 |
| `/registro` | 100 |
| `/ayuda` | 100 |
| `/accesibilidad` | 100 |

## Demo final

1. Abrir el frontend publicado en dos sesiones. Iniciar sesión, cambiar el nombre visible del perfil y volver al panel.
2. Crear una sala desde la primera sesión. Entrar con el ID desde la segunda y mostrar el mensaje recibido en ambas pantallas.
3. Activar cámara y micrófono, silenciar el micrófono y confirmar desde la segunda sesión que cambia el estado.
4. Compartir una pestaña de demostración, comprobar el vídeo en la segunda sesión, detener la presentación y comprobar la vuelta a cámara.
5. Mostrar el enlace «Saltar al contenido», el aviso de un mensaje con NVDA, la declaración de accesibilidad y Swagger. Presentar los resultados de usabilidad una vez registrados.

## Nota de cierre

La integración, las pruebas técnicas y la revisión de accesibilidad de este documento corresponden al trabajo de cierre registrado en el repositorio. Los resultados de las cuatro sesiones externas y las correcciones que surjan de ellas se incorporan al DUE cuando estén disponibles.

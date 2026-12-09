# Sprints 4 y 5 del salón colaborativo

## Alcance técnico

| Historia | Flujo implementado | Evidencia de aceptación pendiente |
| --- | --- | --- |
| TS-03 | Socket.IO intercambia ofertas, respuestas y candidatos ICE entre participantes admitidos de una misma sala. El navegador establece las conexiones de medios. | Videollamada desde redes distintas con STUN/TURN configurado. |
| US-09 | Cuadrícula adaptable con nombres, avatares de iniciales, estados AV y anuncios de entrada y salida. | Capturas en computador y móvil, recorrido con NVDA. |
| US-12 | Activación de audio/video por separado. Al negar permisos, la sala y el chat siguen disponibles. Al salir se cierran conexiones y se detienen pistas. | Audio y video simultáneos en dispositivos distintos, permiso denegado y salida. |
| US-13 | Cámara y micrófono apagados al entrar. Los cambios se reflejan en la cuadrícula y el servidor entrega el estado a quienes llegan después. | Validación de pistas y estados en tres dispositivos. |
| US-14 | Presentaciones simultáneas por sala. La pantalla y su audio, si el navegador lo permite, van por pistas separadas de la cámara y el micrófono. | Capturar inicio, cancelación y parada desde el navegador y desde la app. Verificar recepción móvil. |

La versión navegable de referencia está en [el prototipo](Prototipo-Sprints-4-y-5.html). Las pruebas con hardware deben realizarse sobre la app integrada. El alcance de integración de estos sprints usa WebRTC P2P. La ruta de LiveKit que ya estaba en la rama remota del backend se conserva por compatibilidad.

### Resultados del 8 de diciembre

La compilación y ESLint del frontend pasaron. El backend compiló y pasó la suite con Firebase Auth y Firestore emulados, que cubre la regresión de perfiles, salas y chat, además del reenvío de ofertas, el aislamiento entre salas, el estado recibido al llegar tarde y el turno de presentación. La prueba de interfaz quedó pendiente: el navegador de trabajo agotó el tiempo de conexión a localhost. Quedan por verificar la captura y reproducción de pistas, los permisos reales y la accesibilidad en el despliegue.

## Casos de QA

| Caso | Dado / Cuando / Entonces | Resultado o evidencia |
| --- | --- | --- |
| QA-01 | Dadas dos personas con sesión en la misma sala, cuando activan cámara y micrófono, entonces ambas se ven y escuchan. | Video con ambos dispositivos. Repetir desde distintas redes. |
| QA-02 | Dadas dos salas, cuando una envía señalización, entonces los participantes de la otra no reciben esa señal. | Aprobado con emuladores. |
| QA-03 | Dada una sala con participantes, cuando llega o sale otra persona, entonces la cuadrícula se reajusta y se anuncia el nombre. | Presencia aprobada con emuladores. Repetir en móvil y con NVDA. |
| QA-04 | Dado un navegador sin permiso de cámara o micrófono, cuando se intenta activarlo, entonces se explica cómo recuperar el permiso y se puede enviar un mensaje. | Captura del aviso y entrega del mensaje. |
| QA-05 | Dada una llamada, cuando alguien apaga un dispositivo y una tercera persona entra, entonces su pista se detiene y la nueva persona ve el estado correcto. | Estado tardío aprobado con emuladores. Falta evidencia de pistas en dispositivos. |
| QA-06 | Dada una cámara activa, cuando su usuario comparte pantalla, entonces se ve el escritorio. Al parar desde ambos controles vuelve la cámara. | Video en tres dispositivos y sesión de 10 minutos. |
| QA-07 | Dado un selector de pantalla abierto, cuando se cancela, entonces la cámara y la sala siguen igual. Si la función es incompatible, se explica y el botón está deshabilitado. | Capturas de ambos escenarios. |
| QA-08 | Dado un presentador activo, cuando otro comparte, entonces se ven ambas pantallas. Al detener una, la otra sigue activa. | Estado y simultaneidad comprobados con emuladores. Falta video entre dispositivos. |
| QA-09 | Dada la sala publicada, cuando se navega solo con teclado y NVDA, entonces se puede entrar, reconocer participantes y estados, silenciar audio recibido, presentar y salir. | Video con foco y anuncios. Adjuntar Lighthouse ≥ 90 y revisar contraste de textos, foco e íconos. |

## Evaluación heurística independiente

Tres personas deben recorrer el producto por separado y registrar sus observaciones antes de consolidarlas. Recorrido común: Bienvenida y navegación pública, registro e inicio de sesión, panel, perfil, crear y unirse a salas, chat, medios, presentación, recuperación ante errores y cierre de sesión.

Cada persona aplica las diez heurísticas de Nielsen: visibilidad del estado, lenguaje familiar, control del usuario, consistencia, prevención de errores, reconocimiento, flexibilidad, diseño sobrio, recuperación ante errores y ayuda.

| Evaluador | Ruta y entorno | Heurística | Problema observado | Severidad 0–4 | Evidencia | Corrección y reprueba |
| --- | --- | --- | --- | --- | --- | --- |
| E1, E2 o E3 | URL, dispositivo y fecha | Nombre | Pasos y resultado | 0 sin problema, 1 cosmético, 2 menor, 3 grave, 4 crítico | Captura o video | Issue, PR y evidencia posterior |

Consolidar duplicados al final. Para cada hallazgo de severidad 4, registrar responsable, corrección, evidencia antes/después y resultado de la reprueba. La evaluación independiente y su consolidado quedan pendientes hasta que participen los tres evaluadores.

## Plan de pruebas de usabilidad para el Sprint 6

Reclutar cuatro personas del perfil objetivo, externas al equipo y al curso. Antes de una sesión, confirmar autorización para grabar pantalla y voz, modalidad y cita. Usar códigos P1–P4 en los informes y conservar los datos de contacto en el medio autorizado por el equipo.

| Sesión | Participante | Modalidad | Fecha y hora | Confirmación |
| --- | --- | --- | --- | --- |
| P1 | Por reclutar | Por acordar | Inicio del Sprint 6 | Pendiente |
| P2 | Por reclutar | Por acordar | Inicio del Sprint 6 | Pendiente |
| P3 | Por reclutar | Por acordar | Inicio del Sprint 6 | Pendiente |
| P4 | Por reclutar | Por acordar | Inicio del Sprint 6 | Pendiente |

### Guion de sesión

1. Presentar el objetivo, confirmar consentimiento y empezar la grabación únicamente después de recibirlo. Pedir que piense en voz alta. El observador registra eventos sin intervenir.
2. T1: ingresar con la cuenta de prueba, actualizar el nombre visible y ubicar el panel. T2: crear o entrar a una sala y enviar un mensaje al compañero de prueba.
3. T3: identificar quién está conectado, activar audio y video, apagar el micrófono y salir liberando los dispositivos. T4: compartir una ventana y regresar a la cámara al terminar.
4. Después de cada tarea, preguntar por su facilidad percibida (SEQ, de 1 muy difícil a 7 muy fácil). Tras el recorrido, aplicar los diez ítems SUS en escala de 1 a 5. Agradecer y confirmar el tratamiento acordado de la grabación.

| Participante | Tarea | Éxito autónomo / con ayuda / falló | Inicio y fin | Errores y minuto | SEQ 1–7 | Observación |
| --- | --- | --- | --- | --- | --- | --- |
| P1–P4 | T1–T4 | | | | | |

Para SUS, registrar S1–S10 de forma individual. El puntaje se obtiene sumando las respuestas impares menos 1 y 5 menos las respuestas pares, y multiplicando por 2,5. Reportar éxito, tiempo, errores, SEQ y SUS agregados. Mantener la agenda y el consentimiento firmado en el DUE con el acceso acordado.

## Cierre y coordinación

El frontend y el backend se trabajan en sus propias ramas `sprint-4-5`, con base en los cambios remotos del 8 de diciembre. El árbol aislado del backend conserva además los cambios locales de salas y chat. Para la entrega del equipo se deben publicar los cambios, abrir los PR correspondientes y relacionar historias, pruebas y evidencias en el tablero. Quedan pendientes las asignaciones del equipo, la integración remota, el despliegue y las evidencias en producción.

# MAI Desklet

[English](../../README.md) · [简体中文](zh-CN.md) · [日本語](ja.md) · **Español**

MAI Desklet reúne tus tareas, el temporizador de concentración y el repaso del día en un pequeño panel en la parte superior del escritorio de Windows. Por la mañana decides el orden de trabajo. Durante el día puedes cronometrar cada tarea y, al terminar, consultar cuándo la completaste. También puedes dejar que una pequeña mascota gelatinosa recorra el borde de la pantalla y abrir el panel allí donde se detenga.

**[Descargar la beta para Windows x64](https://github.com/hasumai/mai-desklet-community/releases/tag/v0.3.0-beta.203)** · [Todas las versiones](https://github.com/hasumai/mai-desklet-community/releases) · [Comentarios y problemas](https://github.com/hasumai/mai-desklet-community/issues)

![Panel diario con los intervalos de concentración y las tareas completadas a la izquierda y el detalle por hora a la derecha](../media/today.png)

*Un día de ejemplo: 3 tareas completadas, 75 minutos de concentración y 1.000 ml de agua. Las dos capturas usan datos ficticios.*

La aplicación ofrece español, inglés, japonés y chino simplificado. Al abrirla por primera vez, usa un idioma compatible del sistema. Puedes cambiarlo en la pantalla de bienvenida o con el icono del globo del panel desplegado. Las capturas muestran la interfaz en chino simplificado.

[Primeros pasos](#primeros-pasos) · [Planificar y repasar](#planificar-y-repasar) · [Controles de escritorio](#controles-de-escritorio) · [Copias de seguridad](#copias-de-seguridad) · [Preguntas frecuentes](#preguntas-frecuentes) · [Ejecutar desde el código fuente](#ejecutar-desde-el-código-fuente)

Crea tareas recurrentes con expresiones como «cada lunes Escribir informe». Windows puede avisarte de vencimientos, citas, sesiones de concentración y descansos. Recupera tareas en la papelera y compara el tiempo estimado con la concentración acumulada en la revisión semanal. Puedes cifrar copias con contraseña, buscar actualizaciones y exportar diagnósticos opcionales desde la bandeja.

La mascota muestra una gota para beber agua, una bandera para los vencimientos y un calendario para las citas. Haz clic en el distintivo para leer o aplazar el recordatorio. Con el foco en la mascota, pulsa B para abrirlo.

Cuando la mascota se aleja, una flecha en el reloj indica dónde está. Pulsa la flecha para ver un breve rastro junto a la mascota y pulsa la mascota para iluminar el reloj. Si la forma se deforma de manera inesperada, selecciona «Grabar el contorno del próximo arrastre» en su menú. Puedes guardar la reproducción en un archivo HTML local que solo contiene las coordenadas del contorno y los tiempos relativos.

## Primeros pasos

El inicio de la semana y los formatos de fecha y hora siguen la configuración regional. En Ajustes puedes elegir domingo o lunes, reloj de 12 o 24 horas y ml u onzas líquidas de EE. UU. Los TXT y los nuevos informes semanales de IA usan el idioma de la interfaz.

1. En la página de descarga, despliega **Assets** y elige `MAI-Desklet-0.3.0-beta.203-Setup-x64.exe`. Es compatible con Windows 10/11 x64. Una vez instalado, abre **MAI Desklet** desde Inicio. La aplicación instalada funciona sin Node.js y sin mantener abierta una terminal.
2. Puedes posponer la configuración inicial con **Configurar más tarde**. Pasa el puntero sobre el panel superior o haz clic para desplegarlo. El nombre de la función, en la esquina superior izquierda, permite cambiar de tarjeta.
3. Pulsa `Ctrl + Alt + Q` y prueba `mañana a las 3 de la tarde Revisar diapositivas` o `próximo viernes Enviar gastos`. Sin «de la tarde», `a las 3` indica las 03:00. Comprueba la vista previa antes de guardar. Sin fecha se usa hoy.
4. Busca la tarea en la lista **Tareas**. Abre el tablero con el icono de la esquina superior derecha y selecciona **Prioridades** para asignarle prioridad. Cuando la marques como completada, verás la hora de finalización en **Cronología de hoy**.

<details>
<summary>Comprobar la descarga con PowerShell</summary>

El instalador de esta beta está sin firmar. Descarga el archivo `.sha256` correspondiente desde la misma página. Ejecuta estos comandos en la carpeta donde guardaste ambos archivos y comprueba que las dos huellas coincidan. Las mayúsculas y minúsculas son equivalentes.

```powershell
(Get-FileHash .\MAI-Desklet-0.3.0-beta.203-Setup-x64.exe -Algorithm SHA256).Hash
Get-Content .\MAI-Desklet-0.3.0-beta.203-Setup-x64.exe.sha256
```

</details>

## Planificar y repasar

Arrastra las tareas pendientes de clasificar (**Sin clasificar**) a uno de los cuatro cuadrantes. La importancia aumenta hacia arriba y la urgencia hacia la derecha. Añade una tarea a la cola con **Añadir a la cola** y arrástrala en la columna derecha para cambiar su turno. También puedes utilizar las flechas. Por ejemplo, coloca primero «Corregir el botón de la demo» y después «Bocetar la portada de la próxima semana». Al reordenar una tarea, se conservan su cuadrante y su fecha.

![Tablero con las tareas sin clasificar a la izquierda, cuatro cuadrantes en el centro y una cola de dos tareas a la derecha](../media/priority.png)

En la tarjeta de concentración **Concentración**, elige una tarea e inicia la cuenta atrás o el cronómetro. El tiempo en pausa queda fuera del cómputo. Puedes dedicar varias sesiones a una tarea y marcarla como completada cuando termines el trabajo. Para reservarle un horario, selecciona **Añadir a la agenda** en la cola. También puedes arrastrar hacia abajo el borde inferior del panel desplegado y abrir la agenda **Agenda** en el espacio de trabajo.

| Pestaña del tablero | Qué puedes consultar |
| --- | --- |
| Actividad de hoy (今日轨迹) | Cuándo te concentraste, a qué hora terminaste tus tareas y cuánta agua bebiste. Para registrar un vaso, pulsa **Registrar un vaso** en la tarjeta de agua. |
| Prioridades (待办优先级) | Qué tarea conviene abordar ahora. Cuando la completas, sale de los cuadrantes y de la cola. Podrás ver el registro en el repaso. |
| Repaso semanal (每周回顾) | Cambia de semana y consulta el detalle por día. Copia el resumen con **Resumen** o expórtalo con **Exportar TXT**. El repaso usa el primer día de semana elegido y la fecha local de finalización. |
| Uso de aplicaciones (软件使用) | Consulta la cronología y la clasificación por tiempo en primer plano. En **Ajustes del registro** puedes ajustar el umbral de inactividad, excluir programas o exportar registros. **Ver ejemplo** muestra datos de ejemplo. |

### Uso de aplicaciones y privacidad

En un perfil nuevo de Windows, el registro comienza al abrir la aplicación. Aproximadamente cada dos segundos se comprueba el proceso en primer plano. Se guardan su nombre y las horas de inicio y fin de cada intervalo. Los intervalos de inactividad se guardan sin nombre de aplicación. El recopilador no captura títulos de ventanas, sitios visitados, teclas pulsadas ni imágenes de pantalla.

Los registros se conservan en este equipo, en `%APPDATA%\IslandDesktopBeta\usage\usage.sqlite`. Si eliges otro perfil, se guardan en su carpeta `usage\`. Deja la retención en blanco para conservar el historial o elige entre 1 y 3650 días. Los registros antiguos se eliminan al aplicar el límite y cada hora, incluso en pausa. En **Uso de aplicaciones → Ajustes del registro** puedes cambiar el umbral de inactividad (5 minutos de forma predeterminada) y excluir procesos. Las exclusiones solo afectan a registros futuros. Los registros anteriores siguen presentes al exportar el CSV completo. Para borrar el historial y detener la recopilación, pausa el registro, borra el historial y confirma. Los CSV ya exportados permanecen donde los guardaste.

## Controles de escritorio

Al arrastrar la mascota, mantén pulsada **Mayús** al soltarla para colocarla con precisión en el borde. Con **Alt**, se quedará donde aterrice. Haz clic con el botón derecho para reanudar el recorrido o deshacer un movimiento.

Haz clic con el botón derecho en la mascota para guardar una posición con nombre o dejar libre un tramo del borde de la pantalla. Al arrastrarla, el contorno discontinuo indica dónde se posará. En los ajustes de gestos puedes probar la tolerancia al temblor y asignar las caricias a un botón lateral del ratón.

| Para… | Qué hacer |
| --- | --- |
| Alternar entre el panel y la mascota | Haz clic derecho en el icono del área de notificación. En **Modo de visualización**, elige **Solo el panel superior** para usar solo el panel o **Mascota itinerante** para activar la mascota. **Guía de movimientos sin conexión** abre la guía de movimientos sin conexión. |
| Recuperar la ventana | Pulsa `Ctrl + Shift + Space` para mostrarla u ocultarla. Si otra aplicación usa el atajo, elige **Mostrar MAI Desklet** en el menú del área de notificación. |
| Cambiar de monitor o de escala | Selecciona un monitor en **Monitor**. En **Escala de interfaz** puedes elegir entre el 100%, el 125% y el 150%. |
| Reunir archivos e imágenes fijadas | Arrastra archivos al estante temporal **Estante de archivos**. Usa **Collapse Drag Out** para ordenar un lote antes de arrastrarlo fuera, o **Recuperar las pegatinas.** para encontrar imágenes fijadas guardadas en el equipo. |
| Cerrar la aplicación | Elige **Salir** en el menú del área de notificación. Puedes volver a abrirla desde Inicio. |

## Copias de seguridad

Las tareas, las sesiones de concentración y el agua registrada se guardan en el equipo con tu perfil de Windows. Para cambiar de PC, usa la aplicación de escritorio en ambos equipos.

1. Despliega el panel y arrastra su borde inferior hacia abajo. Entra en **Configuración (设置) → Copia y restauración (备份与恢复)**.
2. En **Rango de exportación**, selecciona lo que deseas llevarte. Marca **Proyectos y apartamentos** para los proyectos y las tareas, y **Focus, acabado y final del día** para las sesiones, las tareas completadas y el repaso diario. Marca **Adjuntos de tareas** para incluir los archivos adjuntos. Los datos financieros y el progreso de la mascota se eligen por separado. Pulsa **Guardar el respaldo** y copia el archivo al nuevo PC.
3. En el nuevo PC, abre la misma página y elige **Seleccione Backup → Previsualizar la restauración**. Con **Incorpore a la corriente** puedes combinar la copia con los datos locales. Para los conflictos, elige **Mantén la máquina.** para conservar el registro local o **Use Backup** para usar el de la copia. **Reemplazar la información seleccionada** sobrescribe las categorías seleccionadas. Revisa las cantidades en la vista previa antes de confirmar.

Las tareas, los temporizadores y el repaso semanal local funcionan de forma independiente. La tarjeta de cuota consulta la cuenta de Codex que tiene la sesión iniciada en el equipo. Si activas **AI Autoweek Summary**, al abrir el repaso semanal se enviarán los títulos de las tareas, las notas, el contexto de los proyectos y las sesiones de esa semana al proveedor de modelos que hayas configurado. Para preparar el informe de forma local, usa **Resumen**.

## Preguntas frecuentes

**¿Por qué hoy aparece un cero si tengo tareas pendientes?** El contador **Pendientes hoy** muestra las pendientes programadas para hoy. **Tareas completadas hoy** cuenta las que marcaste como completadas hoy. Consulta **Tareas → Todo** para comprobar fechas y estados. Puedes asignar a hoy las tareas sin fecha con **未安排任务 → Hoy**. El calendario local también usa la fecha programada.

**Uso Codex de escritorio. ¿Cómo consulto mi cuota?** Inicia sesión en Codex en Windows. En MAI Desklet, abre **Cuota de IA → Conectar cuota**. Se busca primero el componente nativo incluido en Codex de escritorio. También se admite una CLI nativa ya instalada. La lectura se actualiza cada 60 segundos de forma predeterminada. Cada barra indica el porcentaje restante para su grupo de cuota y su intervalo. Si la lectura ha caducado, se muestra el último valor conocido. Comprueba la conexión y la cuenta antes de pulsar **Reintentar** para reintentar o **Actualizar** para actualizar.

**¿Por qué en el navegador no veo el icono de notificación ni la cuota?** La vista previa permite probar las tareas y el tablero, y almacena los datos en ese navegador. El icono de notificación, los atajos globales, la cuota local y la mascota requieren la aplicación de Windows. Las tareas creadas en el navegador no se transfieren automáticamente a la aplicación instalada.

## Ejecutar desde el código fuente

En Windows x64, instala Node.js 24.x a partir de la versión 24.15. Descarga y descomprime el código fuente. Ejecuta estos comandos desde la carpeta que contiene `package.json`.

```powershell
npm ci
npm start
```

El inicio y el empaquetado usan el compilador de C# de .NET Framework y los metadatos de Windows Media para compilar los componentes auxiliares. `npm run preview` abre la vista previa en el puerto local 4173. `npm run check` comprueba la sintaxis de JavaScript. `npm run dist:win` genera el instalador x64 en `dist/`.

Autor: **hasumai**. [Licencia MIT](../../LICENSE)

Si MAI Desklet te resulta útil, puedes darle una estrella en GitHub. Al informar de un problema, incluye la versión de la aplicación y de Windows, los pasos para reproducirlo y el resultado esperado. Utiliza tareas de ejemplo en las capturas y oculta los datos de tu cuenta. [Abrir una incidencia](https://github.com/hasumai/mai-desklet-community/issues)

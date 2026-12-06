# MB Studio · Agenda — app de citas para extensiones de pestañas

App web instalable en iPhone (PWA). Código abierto, sin suscripción, sin servidor.
Todo se guarda en el propio teléfono.

## Qué hace

- **Agenda** con vista de día, semana y mes. Avisa si dos citas se empalman.
- **Clientas** con teléfono, frecuencia de retoque (cada 1, 2, 3… semanas), notas e historial.
  Estados: *Al día*, *Le toca*, *Atrasada*, *Inactiva*, *Con cita*.
- **WhatsApp con mensaje ya escrito** (un toque para enviar):
  | Mensaje | Cuándo |
  |---|---|
  | Confirmación (la clienta responde SÍ) | Al agendar ("Confirmar cita y avisar por WhatsApp") |
  | Un día antes | Desde las 10 a.m. del día anterior |
  | Buenos días | 8 a.m., si la cita es a las 2 p.m. o más tarde (o entre 9:30 y 11:59) |
  | 4 horas antes | Si la cita es a las 12 p.m. o más tarde |
  | 1 hora antes | Siempre (ej. cita 7 a.m. → 6 a.m.) |
  | 20 minutos antes | Siempre, pidiendo puntualidad |
  | Cancelación | Primero pide llamar a la clienta, después manda el aviso |
  | Le toca retoque | Para clientas cuya fecha de retoque llegó |
  Si un recordatorio no se envió y ya le tocó al siguiente, se descarta solo.
- **Elegir el mensaje antes de enviar**: cada envío abre una ventana con todas las opciones (incluido el mensaje de
  Melanne con la política de cancelación de 6 horas y los que ella agregue en Ajustes → Mis mensajes extra). El texto
  se puede corregir antes de mandarlo.
- **Clima de Los Cabos** (Open-Meteo, gratis y sin clave). Si hay lluvia, tormenta o viento fuerte a la hora
  de la cita, el mensaje lo dice. Los mensajes de recordatorio piden considerar el tráfico y llevan el enlace a
  Google Maps con tráfico en vivo (configura la dirección en Ajustes).
- **Resumen semanal**: ingresos, clientas atendidas, clientas activas, nuevas, cancelaciones, comparación con la
  semana anterior, últimas 8 semanas, total del mes y servicios más vendidos.
- **Pasar clientas desde notas**: pega el texto y la app detecta nombres y teléfonos.
- **Respaldo**: descarga/restaura un archivo `.json` con todo.
- **Logotipo de MB Studio** incluido (`logo.png` e íconos). Se puede cambiar en Ajustes.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Estructura de la pantalla y barra de pestañas |
| `styles.css` | Colores, letras y diseño (cambia los colores en `:root` al inicio) |
| `app.js` | Toda la lógica, dividida en 8 secciones comentadas |
| `sw.js` | Hace que la app abra sin internet (sube `V` cuando cambies archivos) |
| `manifest.webmanifest`, `icon-*.png` | Nombre e ícono al instalarla |

Lugares fáciles de modificar en `app.js`:
- `TPL` — textos de los mensajes de WhatsApp (también se editan desde Ajustes).
- `DEF().services` — servicios y precios iniciales (de ejemplo; se editan en Ajustes).
- `plan(a)` — a qué hora se programa cada recordatorio.
- `LUGARES` — coordenadas para el clima.
- `info(c)` — cuándo una clienta está "Le toca", "Atrasada" o "Inactiva".

## Cómo instalarla en el iPhone (gratis)

La app necesita estar publicada en una dirección `https://`. La opción gratuita más sencilla:

**GitHub Pages**
1. Crea una cuenta en github.com y un repositorio nuevo, por ejemplo `agenda`.
2. Sube todos los archivos de esta carpeta (Add file → Upload files).
3. Settings → Pages → Branch: `main` → Save. En un minuto queda en `https://TU-USUARIO.github.io/agenda/`.

(Alternativa: arrastra la carpeta a https://app.netlify.com/drop.)

Después, en el iPhone de Melanne:
1. Abre la dirección en **Safari**.
2. Botón Compartir → **Agregar a pantalla de inicio**.
3. Ábrela desde el ícono. Ya funciona como app y sin internet (el clima necesita internet).

> Importante: los datos viven en ese iPhone. Descarga un respaldo cada semana (Ajustes → Descargar respaldo).

## Fase 2: envío automático (pendiente)

Para que los mensajes salgan solos hace falta:
1. **WhatsApp Business Platform (API oficial de Meta)**: registrar el negocio, un número y plantillas de
   mensaje aprobadas. Meta cobra una cantidad pequeña por cada mensaje de plantilla.
2. **Un servidor pequeño** (por ejemplo, Cloudflare Workers o Supabase en plan gratuito) que guarde las citas
   y revise cada minuto qué mensajes tocan.
3. **Aprobación de Melanne con espera de 10 minutos**: antes de cada recordatorio, el servidor le manda a Melanne una notificación
   "¿Envío el recordatorio a Ana?" con botones *Enviar* / *No enviar*. Si no contesta en 10 minutos,
   se envía solo. Ya existe la opción `settings.auto.esperaMin = 10` para esto.
4. Botones de respuesta en el mensaje de confirmación ("Confirmo" / "Necesito cancelar") que actualizan la
   cita en la agenda automáticamente.

La estructura de datos (`appts[].sent`, `plan()`, `texto()`) ya está pensada para mover esa lógica al servidor.

## Datos (localStorage, clave `agendaMelanne.v1`)

```
settings: negocio, duena, direccion, mapa, lugar, pais, activaDias, logo, tpl{...}, auto{...}
services: [{id, name, price, dur, freq}]
clients:  [{id, name, phone, freq, ultima, notes, created}]
appts:    [{id, clientId, serviceId, date 'AAAA-MM-DD', time 'HH:MM', price, dur, notes,
            status: agendada|confirmada|completada|cancelada|noasistio, created, sent{tipo: fecha|'omitido'}}]
```

Licencia: MIT — úsala y modifícala libremente.

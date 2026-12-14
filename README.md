# EcoWatt TI

Dashboard web para **medir, proyectar y reducir el consumo eléctrico** de los equipos computacionales de una sede (16 salas, 448 PC).
Proyecto académico de Funciones y Matrices (MTFM01), INACAP, Evaluación Sumativa 04.

**Tecnologías:** Python · FastAPI · PostgreSQL · JavaScript · Chart.js · HTML/CSS · PWA (app móvil) · Excel

### Qué hace
- Calcula el consumo por sala y por equipo con un modelo matemático (vectores, sumatorias y sucesiones).
- Simula cuánto se ahorra reduciendo horas de encendido.
- Un **agente en Python** instalado en cada PC envía lecturas cada 60 s a un **servidor FastAPI**, que las guarda en **PostgreSQL**.
- Panel en vivo, inventario, gráficos y app móvil con inicio de sesión (contraseñas con hash + sal, tokens firmados con HMAC).

| Panel de ahorro | Equipos en vivo |
|---|---|
| ![Panel](docs/capturas/02_web_panel_ahorro.png) | ![En vivo](docs/capturas/08_equipos_en_vivo.png) |

> Abre esta carpeta directamente en VS Code (Archivo > Abrir carpeta): `index.html` debe verse en la raíz del explorador, no dentro de otra carpeta.

## Cómo abrirlo en Visual Studio Code

1. En VS Code: **Archivo > Abrir carpeta** y elige `ecowatt-ti`.
2. Instala la extensión **Live Server** (Ritwick Dey).
3. Click derecho en `index.html` > **Open with Live Server**.

También funciona haciendo doble click en `index.html` (necesita internet solo para cargar Chart.js).

## Estructura

```
ecowatt-ti/
├── index.html      Estructura de la página
├── css/
│   └── styles.css  Estilos (tema claro y oscuro)
├── js/
│   └── app.js      Modelo matemático, tablas y gráficos
├── data/
│   └── prueba_16_salas.csv   Datos de prueba (16 salas, 28 PC)
├── excel/
│   └── EcoWatt_TI.xlsx       Versión en Excel del mismo modelo
└── README.md
```

## Dónde está la matemática (js/app.js)

| Noción | Dónde | Fórmula |
|---|---|---|
| Vectores (producto punto) | `compute()` | Ediario = Σ cantidad · P · H (por tipo de día) |
| Sumatorias | `compute()` | Emes = d_semana · Σ cant·P·H_LV + d_finde · Σ cant·P·H_SD; total sede = suma de salas |
| Sucesión geométrica | `compute()` | an = a1 · r^(n−1); Sn = a1(1 − r^n)/(1 − r) |
| Sucesión aritmética | `compute()` | an = a1 + (n−1) · d |
| Ahorro | `compute()` y `update()` | Consumo actual − consumo con menos horas |

## Cómo modificarlo

- **Datos de ejemplo:** constante `DEF` al inicio de `js/app.js`.
- **Colores:** variables CSS al inicio de `css/styles.css`.
- **Gráficos:** función `build()` en `js/app.js` (usa Chart.js 4.4.1).
- Los datos se guardan en el navegador (localStorage). El botón "Restablecer ejemplo" vuelve a los valores originales.

## Datos de prueba

`data/prueba_16_salas.csv` trae 16 salas con 28 PC cada una (448 puestos, 0,15 kW c/u), encendidas 14 h de lunes a viernes (8:00 a 22:00) y 24 h sábado y domingo. Se carga con el botón **Importar inventario (CSV)**.
Formato del CSV: `sala;equipo;cantidad;potencia_kw;horas_semana;horas_finde` (acepta `;` o `,` como separador y coma o punto decimal).

## Medición real con agente + PostgreSQL

```
PC con agente  ──(HTTP cada 60 s)──►  Servidor (FastAPI)  ──►  PostgreSQL
 (watts estimados)                         │
                                           └──► Dashboard (index.html) y /vivo
```

**1. Base de datos (una vez):** en pgAdmin o psql, crea la base `ecowatt` y ejecuta `servidor/schema.sql`.

**2. Servidor (en el PC o servidor central):**
```
cd servidor
pip install -r requirements.txt
set DATABASE_URL=postgresql://postgres:TU_CLAVE@localhost:5432/ecowatt
set API_KEY=pon-una-clave-larga-aqui
uvicorn main:app --host 0.0.0.0 --port 8000
```
Abre `http://localhost:8000` (dashboard) y `http://localhost:8000/vivo` (equipos en vivo).

**3. Agente (en cada PC a medir):** edita `agente/config.json` (IP del servidor, misma `api_key`, nombre de la `sala`, watts) y ejecuta `agente/instalar_windows.bat` como administrador. Queda corriendo al encender el PC; si no hay red, guarda las lecturas y las envía después.

**4. Usar lo medido:** en el dashboard, botón **Cargar datos medidos (BD)**. Reemplaza el inventario por lo que midieron los agentes: puestos, kW promedio y horas reales de lunes a viernes y de fin de semana (promedio de los últimos 14 días completos).

**Qué mide y qué estima:** las horas de encendido se miden de verdad (cada lectura es un minuto con el PC prendido). Los watts se estiman con un modelo lineal: `W = W_reposo + (W_max − W_reposo) × CPU% + W_monitor`. Para calibrarlo, mide un PC con un wattímetro enchufable en reposo y a plena carga, y pon esos valores en `config.json`. Si usas enchufes inteligentes con medidor, pueden enviar `"fuente": "enchufe"` al mismo endpoint `/api/lectura`.

SQL útil: `SELECT * FROM consumo_diario ORDER BY dia DESC;` (kWh y horas encendido por día, sala y equipo).

## Si Live Server dice "Windows no puede encontrar el archivo chrome"

Live Server intenta abrir Chrome y no lo encuentra. Esta carpeta trae `.vscode/settings.json` con `"liveServer.settings.NoBrowser": true`, que evita ese intento. Después de iniciar Live Server, abre tu navegador (Opera, Edge, etc.) y entra a `http://127.0.0.1:5500/index.html`. También sirve abrir `index.html` con doble click.

## App móvil con registro de usuarios

Es una app web instalable (PWA) que guarda las cuentas en PostgreSQL.

1. Vuelve a ejecutar `servidor/schema.sql` (es seguro repetirlo): crea la tabla `usuarios`.
2. Define, además de `DATABASE_URL` y `API_KEY`, dos variables antes de lanzar el servidor:
   `set INVITACION=el-codigo-que-quieras` (sin ella, el código es `ecowatt`) y `set SECRET=una-frase-larga-y-secreta`.
3. Lanza `uvicorn main:app --host 0.0.0.0 --port 8000`.
4. En el teléfono (mismo Wi-Fi que el PC), abre `http://IP_DEL_PC:8000/movil` (la IP con `ipconfig`; la primera vez Windows pide permitir el acceso en redes privadas).
5. Toca **Crear cuenta**: nombre, correo, contraseña (mínimo 8) y el código de invitación. La sesión queda guardada 30 días; **Salir** la cierra.
6. Menú del navegador > **Agregar a pantalla de inicio** para tenerla como app.

La app muestra equipos encendidos, kW ahora, kWh y costo de hoy, detalle por sala, últimos 7 días y una alerta si hay equipos encendidos fuera del horario de clases. Las contraseñas se guardan con hash (scrypt), nunca en texto plano. Sin HTTPS los datos viajan sin cifrar por la red local: para usarla fuera del Wi-Fi, expón el servidor con un túnel seguro (Tailscale o Cloudflare Tunnel).

Nota: `/vivo` y el dashboard de escritorio siguen sin contraseña, pensados para la demostración en la red local.

## Abrir en Opera

Doble click en `abrir_en_opera.bat`: busca Opera en las rutas habituales y abre `index.html`. Si no la encuentra, abre `index.html` con click derecho > Abrir con > Opera.

## Medición real: agente, PostgreSQL y app móvil

El agente (`agente/agente.py`) mide el uso de CPU de cada PC y estima los watts con
`W = W_reposo + (W_máx − W_reposo) · CPU/100 + W_monitor`. Envía cada lectura al servidor
(`servidor/main.py`, FastAPI), que la valida con una clave y la guarda en PostgreSQL
(`servidor/schema.sql`). La página `/vivo` y la app móvil `/movil` (con registro de usuarios)
muestran los equipos en tiempo real.

Las variables `DATABASE_URL`, `API_KEY` y `SECRET` se definen en el entorno; no se guardan en el repositorio
(ver `servidor/.env.example`).

## Documentación y evidencia

- `docs/EcoWatt_TI_Presentacion_Etapa_III.pptx`: presentación de la Etapa III.
- `docs/capturas/`: capturas del Excel, el dashboard web, la app móvil, el servidor, el agente y PostgreSQL.

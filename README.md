# WrapAnything

**Un Wrapped de cualquier link.** Pegas tu GitHub, tu Letterboxd, tu canal de YouTube, tu blog o casi cualquier página, y te devuelve tu año en formato de historias.

> Proyecto hermano de [Spotless](../spotless). Independiente: no está afiliado a Spotify ni a ninguna de las plataformas que lee.

---

## Cómo funciona

```
link
 │
 ▼
POST /api/digest ── adaptador específico (GitHub, Letterboxd, YouTube, RSS/Atom)
 │                  o scraper genérico (metadatos, JSON-LD, Readability, headless opcional)
 ▼
SourceDigest ── datos normalizados: stats, rankings, timelines, highlights, facts
 │
 ▼
Planner en cascada (elige historias y escribe los textos; nunca escribe números)
 │   1. Gemini Nano en el navegador (Prompt API de Chrome)        → $0, privado
 │   2. POST /api/plan → modelos de pesos abiertos (Groq, Workers AI, Ollama…)
 │   3. Plantillas deterministas                                  → siempre funciona
 ▼
WrappedPlan ── sanitizePlan() lo valida contra el digest
 │
 ▼
compileWrapped() ── mensajes A2UI v1.0: una superficie, raíz StoryDeck
 │
 ▼
Angular + @a2ui/angular ── catálogo «Wrapped» (propio) + catálogo básico de A2UI
 │
 ▼
POST /api/wraps ── el servidor recompila y guarda los mensajes → /w/:slug, /s/:slug (Open Graph)
```

### Decisiones clave

| Decisión | Por qué |
| --- | --- |
| **El modelo nunca escribe números.** Las historias apuntan a una clave del digest (`ref: "commits"`) y el componente se enlaza al data model de A2UI con `@path`. | Los modelos chicos alucinan cifras. Así, en el peor caso, el texto queda flojo, pero los datos siempre son reales. |
| **Plan plano, no A2UI crudo.** El modelo devuelve un `WrappedPlan` (un mismo objeto para todas las historias, con enums) y `compileWrapped()` lo traduce a A2UI. | Gemini Nano y los modelos de 3 a 8B siguen esquemas JSON planos con decodificación restringida mucho mejor que árboles de componentes con ids e hijos. Con modelos grandes, el siguiente paso es dejarlos emitir A2UI directo. |
| **Catálogo mixto.** `BasicCatalog` de A2UI más `StoryDeck`, `StoryCover`, `BigNumber`, `TopList`, `BarTimeline`, `Highlight`, `Persona` y `SummaryCard`. Las historias `freeform` usan los componentes básicos (`Column` y `Text`). | Los componentes propios hacen que se vea como un Wrapped; los básicos dejan lugar a contenido que no encaja en una plantilla. |
| **Una sola superficie A2UI** cuya raíz es `StoryDeck`, un contenedor que muestra un hijo a la vez. | El Wrapped entero es un documento A2UI serializable: lo guardamos tal cual y el link compartido lo reproduce. |
| **El servidor compila lo que se guarda.** El cliente manda el plan (que pudo venir de Nano), nunca A2UI. | Un link compartido solo puede contener UI que produjo nuestro compilador. |
| **`/api/plan` recibe el link, no el digest.** | Nadie puede usar nuestros modelos como un chat gratis mandando texto arbitrario. |
| **Feeds antes que scraping.** Si una página publica un RSS/Atom con entradas del año, se usa el feed. | Las fechas estructuradas valen más que el texto adivinado. |
| **SSRF cerrado.** `safeFetch` valida la IP resuelta *dentro* del lookup del socket (undici), así que no hay ventana de DNS rebinding. También revisa cada redirect, limita el tamaño y el tiempo y solo acepta los puertos 80 y 443. | El servicio descarga URLs que manda cualquiera. |

### Costo de los modelos

La meta es que el uso de los usuarios no cueste nada:

1. **Gemini Nano** corre en la máquina del usuario: Chrome 148+ de escritorio (Windows, macOS, Linux, Chromebook Plus). No está en Android ni en iOS. La primera vez descarga el modelo, por eso hay un botón «Activar» y no se descarga solo.
2. **Free tiers de modelos abiertos**, todos con la misma API compatible con OpenAI, en el orden de `LLM_ORDER`. Cada proveedor tiene un tope diario (`*_DAILY_LIMIT`) para no salir del free tier; cuando se agota, la cascada pasa al siguiente.
3. **Plantillas.** Sin IA, a $0.

Para un costo fijo y predecible, `LLM_BASE_URL` acepta cualquier servidor propio: Ollama, vLLM o llama.cpp con Qwen 2.5 3B/7B en un VPS.

### Historias que se juegan

Cada fuente tiene su **guion** (`packages/core/src/lib/recipes.ts`): GitHub abre con un juego de adivinar y un calendario de contribuciones; Letterboxd, con una cuenta regresiva de pósters y cómo repartiste las estrellas; una página cualquiera, con una cita y una nube de palabras clave. Los slots sin datos se saltan, y el modelo recibe el guion como borrador para reescribirlo con más gracia.

| Historia | Componente | Interacción |
| --- | --- | --- |
| Portada | `StoryCover` | Sticker giratorio con el avatar y el título palabra por palabra |
| Adivina | `GuessNumber` | Eliges entre tres números (los señuelos se calculan del dato real) |
| Número | `BigNumber` | Cuenta hacia arriba, con un eco detrás |
| Versus | `Versus` | Tocas el lado que crees que ganó |
| Cuenta regresiva | `Countdown` | Cartas boca abajo del #5 al #1, con redoble |
| Burbujas | `Bubbles` | Física simple: se arrastran y se revientan |
| Barras | `BarTimeline` | Pasas el dedo para leer cada valor; el pico lleva corona |
| Calendario | `Heatmap` | 12 mini calendarios; tocas un día |
| Destacado | `Highlight` | Carta holográfica que se inclina y se da vuelta |
| Cita | `PullQuote` | Frase textual de la fuente, revelada palabra por palabra |
| Personaje | `Persona` | Raspadita (o botón «Revelar») |
| Resumen | `SummaryCard` | Tarjeta coleccionable con cinco estilos |

El `StoryDeck` las reproduce como historias de Instagram: autoplay con barras de progreso, mantener presionado para pausar, tocar a la izquierda o a la derecha para moverte, y teclado (←, →, espacio, M). Las historias interactivas esperan a que juegues. Cada historia toma uno de los cinco tonos del tema (hay ocho temas) y un fondo animado distinto.

- **Música original y generativa** (`apps/web/src/app/audio/soundtrack.ts`): un secuenciador en Web Audio con pad, bajo, batería y arpegio. Cada tema tiene progresión y tempo propios, y la canción gana capas a medida que avanzas. No usa samples ni grabaciones, así que no hay nada que licenciar. También genera los efectos de las interacciones.
- **Exportar como imagen:** cualquier historia se guarda como PNG de 1080×1920 (`html-to-image`), con vista previa para compartir o descargar. Las imágenes remotas pasan por `/api/img` (proxy same-origin, solo formatos raster) para que el canvas no se contamine.
- **Demo sin red:** `/demo` y `/demo/cine` arman dos Wrapped con datos ficticios en el navegador.

### Fuentes

| Fuente | Cómo | Precisión |
| --- | --- | --- |
| GitHub | GraphQL (`contributionsCollection`) con `GITHUB_TOKEN`; sin token, la API REST | Exacta con token; parcial sin él |
| Letterboxd | RSS del diario (`/usuario/rss/`): película, nota, fecha, rewatch | Parcial (últimas ~50) |
| YouTube | Feed Atom del canal: últimos 15 videos con vistas | Parcial |
| Blogs, podcasts, cualquier sitio con feed | RSS/Atom descubierto en la página | Parcial |
| Cualquier otra página | Open Graph, JSON-LD, títulos, fechas, tarjetas, Readability y el modelo | Inferida |
| Goodreads | ⚠️ Ya no expone RSS ni estanterías sin login. Por ahora cae al scraper genérico del perfil. | Inferida |

---

## Desarrollo

Requisitos: Node 26, npm 11, Docker.

```bash
npm install
cp .env.example .env          # opcional: GITHUB_TOKEN, GROQ_API_KEY, CF_*, LLM_*
npm run db:up                 # Postgres 17 en el puerto 5433 (5432 queda para spotless)
npm run db:migrate
npm run dev                   # web en :4200 + API en :3000 (proxy /api y /s)
```

Sin ninguna clave funciona igual: GitHub va con datos parciales y el planner usa plantillas (o Gemini Nano si tu Chrome lo tiene).

```bash
npx nx run-many -t lint test typecheck build
```

### Estructura

```
apps/web        Angular 22 (zoneless, signals, signal forms) + renderer A2UI
  src/app/a2ui      catálogo Wrapped: esquemas zod + componentes de historia
  src/app/planner   cascada: NanoPlanner (Prompt API) → API → plantillas
apps/api        NestJS 12
  src/scrape        safeFetch, adaptadores, scraper genérico, headless opcional
  src/llm           cascada de proveedores compatibles con OpenAI
  src/wraps         guardado (Prisma 7 + Postgres) y /s/:slug con Open Graph
packages/core   compartido: SourceDigest, WrappedPlan (+ JSON Schema), prompt,
                plan determinista, sanitizePlan, compileWrapped (→ A2UI v1.0)
```

### Deploy

Producción: https://wrapanything.combinatoria.club, en **Railway** con infraestructura como código (`.railway/railway.ts`): un servicio Docker y un Postgres administrado, con deploy automático en cada push a `main`. Una sola imagen (`Dockerfile`) sirve la API y la web en el mismo dominio, como spotless. Las claves de modelos y de GitHub (`GROQ_API_KEY`, `CF_*`, `GITHUB_TOKEN`) son opcionales y se cargan en el panel de Railway, nunca en el repo. Antes de cada deploy, `npx prisma migrate deploy --config prisma.config.ts`. Para páginas que solo renderizan con JavaScript: `HEADLESS_ENABLED=true` y build con `--build-arg WITH_CHROMIUM=true`.

---

## Pendientes

- [ ] Goodreads y Letterboxd completos subiendo su exportación CSV (procesada en el navegador, como spotless).
- [ ] Más adaptadores: Strava, Spotify público, Last.fm, Mastodon/Bluesky, Steam, Duolingo, Stack Overflow.
- [ ] Dejar que los modelos grandes emitan A2UI directo (validado con `PayloadValidator` de `@a2ui/web_core`), con el plan plano como red de seguridad.
- [ ] Caché persistente de digests en Postgres y respeto a `robots.txt`.
- [ ] Imagen más liviana (hoy ~970 MB).

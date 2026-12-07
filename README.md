# RETAIL AI — Intelligent Fashion Management

**The future of intelligent retail.**

[Demo pública / Live demo](https://retail-ai-fashion-cristofer.vercel.app) · [Caso de estudio](https://developer-portfolio-plum-mu.vercel.app/proyectos/retail-ai) · [Case study](https://developer-portfolio-plum-mu.vercel.app/en/projects/retail-ai) · [GitHub Actions](https://github.com/cristoferdiazalvarez/RETAIL-AI/actions/workflows/ci.yml) · [English](#english)

![Captura real del panel ejecutivo de RETAIL AI / Actual RETAIL AI executive dashboard](public/dashboard.png)

[Captura en móvil / Mobile screenshot](public/dashboard-mobile.png)

## Español

RETAIL AI centraliza catálogo, existencias y ventas de tiendas de moda. La demo genera un espacio aislado de 24 horas con 100 artículos, cuatro tiendas ficticias en España y 190 días de ventas simuladas. La interfaz incluye español e inglés, tema claro y oscuro y navegación adaptable.

### Qué puedes probar

- Panel con facturación neta, beneficio bruto, margen, ticket medio, unidades y comparativas por fecha, tienda y categoría.
- Catálogo por SKU, talla y color. Altas, edición, archivado, ajustes, transferencias y CSV.
- Punto de venta simulado, descuentos, impuestos por tienda, justificantes PDF, devoluciones completas y exportación de ventas.
- Tiendas, objetivos comerciales y alertas de inventario y ventas.
- Personal Shopper con propuestas filtradas por presupuesto antes de impuestos, talla y stock de la tienda.
- Asistente con ocho consultas de negocio y previsiones a 7, 15 y 30 días. Compara media móvil y suavizado exponencial con 28 observaciones de backtesting. Los rangos son orientativos.

### Inicio local

Requiere Node.js 22 o posterior y npm.

```sh
npm ci
npm run api
```

En otra terminal, ejecuta `npm run dev`, abre [el sitio local](http://127.0.0.1:5173) y selecciona **Explorar la demo**. La API aplica la migración inicial y PostgreSQL embebido conserva los datos en `.data/postgres`. Usa `PGDATA_LOCAL=memory://` para una instancia efímera. Para aprovisionar una cuenta privada usa `npm run provision` con `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `USER_ROLE` y, si añades una cuenta a un espacio existente, `WORKSPACE_ID` en el entorno.

### Arquitectura y despliegue

**Navegador → React/Vite en Vercel → pasarela del mismo origen → Express en Render → PostgreSQL 17 en Neon.**

TypeScript y Zod describen los contratos. La API obtiene el espacio desde la sesión y aplica los roles en los endpoints de escritura. Usa scrypt para las contraseñas y almacena los hashes de los tokens de sesión. Las cookies son HttpOnly y SameSite, con Secure en producción. PostgreSQL guarda los datos de cada espacio en JSONB. Un bloqueo de fila serializa cada ajuste, venta, devolución o transferencia. Para un volumen elevado, conviene separar las entidades operativas en tablas.

GitHub Actions ejecuta lint, TypeScript, build, Vitest y Playwright. Vercel despliega la rama `main` al dominio público. Render usa `DATABASE_URL` y `APP_ORIGINS`. Vercel conserva `RETAIL_API_ORIGIN` y `VITE_REPO_URL`. Consulta [las variables de ejemplo](.env.example). La infraestructura de la demo utiliza Vercel Hobby, Render Free y Neon Free.

### IA y límites

La demo pública usa el motor local, sin clave ni llamadas a modelos. El proveedor opcional de Chat Completions clasifica la intención. La API valida esa clasificación, calcula todas las cifras desde el espacio activo y usa el motor local si el proveedor falla o contradice una consulta reconocida. El modelo no recibe inventario, ventas ni credenciales.

Para probar un proveedor gratuito en tu ordenador, ejecuta [Ollama](https://ollama.com/blog/openai-compatibility) con `qwen2.5:0.5b` y configura `AI_BASE_URL=http://127.0.0.1:11434/v1`, `AI_MODEL=qwen2.5:0.5b` y `AI_API_KEY=ollama` al iniciar la API local. En esta configuración, `ollama` es un valor de compatibilidad sin credencial asociada. La prueba local verificó la clasificación de facturación y el respaldo para previsiones que el modelo pequeño clasificó mal. El funcionamiento público es independiente de Ollama.

Render Free puede suspender el servicio tras un periodo de inactividad. Al entrar en la demo, la portada se muestra mientras la API despierta. Si el primer intento tarda, se indica el estado de arranque y se puede reintentar tras un error. Los datos son ficticios, el punto de venta no procesa pagos y los recibos son de demostración.

### Pruebas

```sh
npm run lint
npm run typecheck
npm run build
npm test
npx playwright install chromium
npm run test:e2e
DEMO_URL=https://retail-ai-fashion-cristofer.vercel.app npm run test:e2e
```

Vitest cubre permisos privados, aislamiento y transacciones con PostgreSQL efímero. Playwright verifica el contrato público y los flujos principales en escritorio, tablet y móvil mediante sesiones de demostración separadas.

---

## English

RETAIL AI brings fashion retail inventory, sales and analysis together. The public demo creates a 24-hour isolated workspace with 100 items, four fictional Spanish stores and 190 days of simulated sales. It supports English and Spanish, light and dark themes, and responsive navigation.

### What to try

- Executive metrics and comparison filters by date, store and category.
- Product variants, stock adjustments, transfers, store targets, alerts and CSV exports.
- Simulated checkout with discounts, store tax, PDF receipts and full returns.
- Personal Shopper recommendations constrained by store stock, size and pre-tax budget.
- A business assistant that answers eight kinds of questions and sales forecasts for 7, 15 and 30 days. Moving average and exponential smoothing are compared on a 28-observation temporal backtest. The forecast range is indicative.

### Local setup and architecture

With Node.js 22 or later, run `npm ci`, start `npm run api` and launch `npm run dev` in a second terminal. Open [the local frontend](http://127.0.0.1:5173) and select **Explore the demo**. The first startup applies the migration to local embedded PostgreSQL. `DATABASE_URL` selects managed PostgreSQL.

**Browser → React/Vite on Vercel → same-origin gateway → Express on Render → PostgreSQL 17 on Neon.**

Zod validates the API contracts. The server resolves the workspace from a session, applies role checks on writes, stores session token hashes and hashes passwords with scrypt. Secure HttpOnly cookies carry the production session. PostgreSQL locks each workspace row during stock and sales transactions. The demo uses a JSONB workspace document. A higher-volume installation should split these entities into operational tables.

Vercel deploys the GitHub `main` branch to the public domain. The demo uses Vercel Hobby, Render Free and Neon Free. [Example environment variables](.env.example) and [test commands](#pruebas) are documented above. GitHub Actions runs lint, strict type checking, build, Vitest and Playwright.

### AI and limits

The public demo uses the local rule-based engine without API keys. An optional Chat Completions provider classifies the question intent. Approved server queries compute the figures, and the local engine handles provider failures or disagreements on recognised questions. Inventory, sales and credentials stay outside the model request.

For a free local provider, run [Ollama](https://ollama.com/blog/openai-compatibility) with `qwen2.5:0.5b` and start the API with `AI_BASE_URL=http://127.0.0.1:11434/v1`, `AI_MODEL=qwen2.5:0.5b` and `AI_API_KEY=ollama`. This last field is a non-secret compatibility value for Ollama. Local verification covered revenue classification and fallback for forecast questions that the small model misclassified. A public visitor does not need Ollama.

Render Free may sleep after inactivity. The landing page remains available, and the demo displays a startup message if opening a session takes longer. Records are fictional, checkout is simulated, and PDF receipts are for demonstration. Editorial and sample catalogue images were created for this project.

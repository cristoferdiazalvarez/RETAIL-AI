# RETAIL AI — Intelligent Fashion Management

**The future of intelligent retail.**

RETAIL AI es una aplicación de gestión para comercios de moda. La demo genera un espacio aislado de 24 horas con 100 artículos, cuatro tiendas ficticias en España y 190 días de ventas simuladas.

## Inicio local

Requiere Node.js 22 o posterior y npm.

```sh
npm ci
npm run api
```

En otra terminal, ejecuta `npm run dev` y abre [http://127.0.0.1:5173](http://127.0.0.1:5173). Selecciona **Explorar la demo**. La API aplica automáticamente la migración inicial y PostgreSQL embebido conserva los datos en `.data/postgres`. `PGDATA_LOCAL=memory://` habilita una base efímera.

```sh
npm run lint
npm run typecheck
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

## Funcionalidades

- Indicadores netos sin impuestos, beneficios, ventas y comparativas por periodo, categoría y establecimiento.
- Catálogo, variantes, archivado, ajustes y transferencias con registro de movimientos.
- Punto de venta simulado, impuestos por tienda, descuentos, devolución completa, recibos PDF y CSV.
- Panel de tiendas, objetivos comerciales y alertas personales por espacio.
- Personal Shopper con cuatro combinaciones como máximo, filtradas por presupuesto antes de impuestos, talla y disponibilidad.
- Asistente con ocho consultas de negocio validadas. El proveedor opcional solo clasifica la intención. La API calcula todas las cifras.
- Pronóstico a 7, 15 y 30 días con media móvil de 14 días y suavizado exponencial. Se selecciona por error absoluto medio en 28 predicciones de un paso con ventana expansiva. El intervalo es orientativo.

## Arquitectura

React, TypeScript y Vite consumen una API Express con esquemas Zod. PostgreSQL almacena usuarios, sesiones y el documento JSONB de cada organización. Las mutaciones bloquean la fila de la organización para que ventas, devoluciones y transferencias sean atómicas. Este diseño favorece la instalación simple de la demo. Una instalación con alta concurrencia debería normalizar movimientos y transacciones para reducir la contención.

Las contraseñas usan scrypt y las sesiones usan tokens opacos en cookies HttpOnly. La base guarda únicamente el hash de cada token. Las entidades se consultan dentro del espacio obtenido de la sesión. Los roles comerciales se aplican en los endpoints de escritura. Para crear una cuenta privada usa `npm run provision` con `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `USER_ROLE` y, para añadir a una organización existente, `WORKSPACE_ID`. Carga estas variables desde el entorno y evita almacenar contraseñas en el repositorio.

## Producción

La configuración de Render selecciona el plan gratuito y requiere un `DATABASE_URL` de Neon. Define `APP_ORIGINS` con el origen HTTPS exacto del frontend. En Vercel, configura `RETAIL_API_ORIGIN` con el origen HTTPS del backend y `VITE_REPO_URL` con el repositorio publicado. La pasarela mantiene la cookie en el dominio del frontend. Con la URL pública comprobada, puedes ejecutar la misma suite mediante `DEMO_URL=https://… npm run test:e2e`.

El modo local prescinde de servicios de IA. `AI_BASE_URL`, `AI_MODEL` y `AI_API_KEY` activan un clasificador compatible con Chat Completions. La aplicación valida su esquema y vuelve al motor local ante errores. Imágenes editoriales y de catálogo de demostración generadas para este proyecto.

---

## English

RETAIL AI is a fashion retail operations app. Each demo gets a 24-hour isolated workspace with 100 items, four fictional Spanish stores and 190 days of simulated sales.

Run `npm ci`, start `npm run api` and launch `npm run dev` in a second terminal. Open [the local frontend](http://127.0.0.1:5173) and select **Explore the demo**. The first startup applies the SQL migration and initializes local embedded PostgreSQL. `DATABASE_URL` switches the server to managed PostgreSQL.

The workspace includes executive reporting, catalogue management, stock movements and transfers, simulated checkout and returns, PDF receipts, CSV exports, store targets, alerts, outfit suggestions and a business assistant. Forecasts cover 7, 15 and 30 days and compare a moving average against exponential smoothing using temporal backtesting. Forecast ranges are indicative.

React and Vite talk to a Zod-validated Express API. Sessions use opaque HttpOnly cookies and scrypt protects passwords. PostgreSQL isolates tenants and serializes each tenant's mutations. The optional model provider classifies the question intent, while approved server queries compute business figures. The default demo needs no AI keys.

Use the commands and environment variables documented above for verification and deployment. The GitHub Actions workflow runs lint, strict type checking, production build, unit and integration tests and Playwright.

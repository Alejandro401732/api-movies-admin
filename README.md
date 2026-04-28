# API Movies — Frontend Admin

Panel de administración (HTML / CSS / JavaScript vanilla) que consume la API de [api-movies-backend](https://github.com/Alejandro401732/api-movies-backend). **Solo cuentas con rol `Admin` pueden iniciar sesión aquí.**

Si buscas el catálogo público (registro, puntuar, comentar), está en [api-movies-public](https://github.com/Alejandro401732/api-movies-public).

## Características

- Login con verificación del rol del usuario (rechaza no-admin con un toast).
- CRUD completo de **Películas** y **Categorías**.
- Tabla de películas con columna de puntuación promedio y número de comentarios.
- Sesión y token JWT en `localStorage`; manejo automático de 401 con redirect al login.
- UI responsive con tema oscuro y feedback por toasts.

## Cómo correrlo

1. Levanta primero el backend (sigue el README de [api-movies-backend](https://github.com/Alejandro401732/api-movies-backend)).
2. Abre `index.html` con la extensión **Live Server** de VS Code (clic derecho → *Open with Live Server*). Por defecto queda en `http://127.0.0.1:5500`, que ya está incluido en la whitelist CORS del backend.
3. Login con `admin` / `Admin123!`.

## Configuración

`config.js` apunta por defecto a `http://localhost:5299/api`. Cambia esa línea si tu backend corre en otro puerto.

## Decisiones técnicas destacadas

- Sin frameworks ni build step: HTML + CSS + JS plano para mantenerlo ligero.
- Cliente HTTP propio (`api.request`) que inyecta el `Authorization: Bearer` automáticamente y centraliza el manejo de errores (401, validation errors, conflicto, etc.).
- Modales accesibles y delegación de eventos en una sola tabla para evitar listeners por fila.
- El rol del usuario se verifica en el frontend (UX) y en el backend (seguridad real).

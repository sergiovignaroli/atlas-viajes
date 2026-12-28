# ATLAS Viajes

Agencia de viajes personal: una app web instalable (PWA) con servidor propio en Supabase.

- **Raíz**: la app ya armada. Es lo que publica GitHub Pages.
- **`fuente/`**: el código. Se arma con `python3 -I fuente/arma.py`, que reescribe `index.html`, `app.js`, `sw.js` y `fuente/servidor/nucleo.js`.
- **`fuente/servidor/`**: base de datos (`.sql`) y función `atlas` (`.ts`).

Este repositorio es público. Acá no van viajes, documentos, códigos de reserva ni claves: los viajes viven en el dispositivo y en la base privada, y las claves se cargan solo en Supabase. La clave de `config.js` es la pública y no abre datos sin iniciar sesión.

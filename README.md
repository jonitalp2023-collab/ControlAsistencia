# VIAL AGRO — Control de asistencia

Panel web administrativo para VIAL AGRO.

## Tecnología
- React + Vite
- Supabase Auth
- Supabase Edge Function `admin-api`
- GitHub Pages para publicación del panel

## Desarrollo local
```bash
npm install
npm run dev
```

## Publicación
Cada push a `main` ejecuta el workflow de GitHub Actions y publica `dist` en GitHub Pages.

## Seguridad
La clave publishable de Supabase está destinada al cliente. La clave service-role nunca debe incluirse en este repositorio ni en el navegador. Las operaciones administrativas pasan por la Edge Function autenticada `admin-api`.

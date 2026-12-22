# Mesa del DM

Mesa privada de D&D 5e (simplificado) para 3 amigos, con una IA como Dungeon Master.

> README completo (Cloudflare Tunnel, Docker) en la Fase 5.

## Arranque rápido

Requiere Node 22.13 o superior.

```bash
npm install
cp .env.example .env    # en Windows: copy .env.example .env
# edita .env y pon tu APP_PASSWORD
npm run dev
```

Abre http://localhost:3000, escribe la contraseña y crea una campaña.

- `npm test` — pruebas
- `npm run build && npm start` — modo producción

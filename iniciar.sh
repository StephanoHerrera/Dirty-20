#!/usr/bin/env bash
# Mesa del DM: lanzador para Ubuntu/Linux/macOS.
# Revisa Node, instala lo necesario, crea la configuración la primera vez, arranca la mesa
# y, si quieres, abre un túnel de Cloudflare para jugar por internet.
#   ./iniciar.sh            (normal)
#   ./iniciar.sh --tunel    (abre el túnel sin preguntar)
set -euo pipefail
cd "$(dirname "$0")"
ENV_FILE="${MESA_ENV:-.env}"
amarillo() { printf '\033[33m%s\033[0m\n' "$1"; }
verde() { printf '\033[32m  ✔ %s\033[0m\n' "$1"; }
falla() { printf '\033[31m  ✘ %s\033[0m\n' "$1"; exit 1; }

amarillo "🎲  Mesa del DM — deja esta terminal abierta mientras juegan."

command -v node >/dev/null || falla "Falta Node.js 22.13 o más nuevo. En Ubuntu: https://nodejs.org (o 'sudo snap install node --classic')."
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)' || falla "Tu Node es $(node -v); se necesita 22.13 o más nuevo."
verde "Node $(node -v)"

mkdir -p .mesa
huella="$(sha256sum package-lock.json | cut -d' ' -f1)"
if [ ! -d node_modules ] || [ "$(cat .mesa/dependencias 2>/dev/null)" != "$huella" ]; then
  echo "  Instalando lo necesario (la primera vez tarda unos minutos)…"
  npm install --no-audit --no-fund
  echo "$huella" > .mesa/dependencias
fi
verde "Dependencias listas"

if [ ! -f dist/client/index.html ] || [ -n "$(find src content -newer dist/client/index.html -type f | head -1)" ]; then
  echo "  Construyendo la página…"
  npm run build --silent
fi
verde "Página lista"

if [ ! -f "$ENV_FILE" ]; then
  amarillo "Configuración inicial (solo esta vez)"
  clave=""
  while [ ${#clave} -lt 4 ] || [[ "$clave" == *'"'* ]]; do read -rp "  Contraseña del sitio (para tus amigos): " clave; done
  echo "  ¿Quién hará de DM?  1) simulado (gratis)  2) DeepSeek (centavos)  3) Ollama local (gratis)  4) otro compatible con OpenAI"
  read -rp "  Elige [1]: " op; op="${op:-1}"
  proveedor=mock; url=https://api.deepseek.com; modelo=deepseek-flash; key=""
  case "$op" in
    2) proveedor=openai; read -rp "  Clave de DeepSeek: " key ;;
    3) proveedor=openai; url=http://localhost:11434/v1; read -rp "  Modelo de Ollama [qwen2.5:7b]: " modelo; modelo="${modelo:-qwen2.5:7b}" ;;
    4) proveedor=openai; read -rp "  URL de la API (termina en /v1): " url; read -rp "  Modelo: " modelo; read -rp "  Clave (vacía si no usa): " key ;;
  esac
  read -rp "  Tope de gasto de IA al mes en dólares [3]: " tope
  cat > "$ENV_FILE" <<EOF
# Configuración de la Mesa del DM (creada por el lanzador).
APP_PASSWORD="$clave"
PORT=3000
LLM_PROVIDER=$proveedor
LLM_BASE_URL=$url
LLM_MODEL=$modelo
LLM_API_KEY=$key
MAX_USD_MES=${tope:-3}
MAX_JUGADORES=8
EOF
  verde "Configuración guardada en $ENV_FILE"
fi
PUERTO="$(grep -E '^\s*PORT\s*=' "$ENV_FILE" | head -1 | sed -E 's/.*=\s*([0-9]+).*/\1/')"; PUERTO="${PUERTO:-3000}"

MESA_ENV="$ENV_FILE" NODE_ENV=production node --import tsx src/server/index.ts &
SERVIDOR=$!
TUNEL=""
trap 'kill $SERVIDOR ${TUNEL:-} 2>/dev/null || true' EXIT INT TERM
for _ in $(seq 1 120); do (echo >/dev/tcp/127.0.0.1/"$PUERTO") 2>/dev/null && break; sleep 0.5; done
verde "Mesa abierta en http://localhost:$PUERTO"
ip="$(hostname -I 2>/dev/null | awk '{print $1}')"; [ -n "$ip" ] && echo "  En tu misma red también entran con: http://$ip:$PUERTO"

abrir="n"
if [ "${1:-}" = "--tunel" ]; then abrir="s"; else read -rp "  ¿Abrir la mesa por internet para tus amigos? (Cloudflare, gratis) [S/n]: " abrir; abrir="${abrir:-s}"; fi
enlace=""
if [[ "$abrir" =~ ^[sSyY] ]] && command -v tailscale >/dev/null && tailscale status >/dev/null 2>&1; then
  echo "  Abriendo la mesa con Tailscale Funnel…"
  tailscale funnel "$PUERTO" > .mesa/funnel.log 2>&1 &
  TUNEL=$!
  avisado=""
  for _ in $(seq 1 600); do
    enlace="$(grep -oE 'https://[a-z0-9.-]+\.ts\.net' .mesa/funnel.log | head -1 || true)"; [ -n "$enlace" ] && break
    kill -0 $TUNEL 2>/dev/null || break
    act="$(grep -oE 'https://login\.tailscale\.com/f/funnel[^ ]*' .mesa/funnel.log | head -1 || true)"
    if [ -n "$act" ] && [ -z "$avisado" ]; then avisado=1; amarillo "  Activa Funnel en tu cuenta (solo una vez) y regresa: $act"; fi
    sleep 0.5
  done
  if [ -n "$enlace" ]; then amarillo "  Comparte este enlace fijo (y la contraseña) con tus amigos: $enlace"; else kill $TUNEL 2>/dev/null || true; TUNEL=""; echo "  Tailscale Funnel no respondió; intento con Cloudflare."; fi
fi
if [[ "$abrir" =~ ^[sSyY] ]] && [ -z "$enlace" ]; then
  if ! command -v cloudflared >/dev/null; then
    echo "  Falta cloudflared. Instálalo: https://github.com/cloudflare/cloudflared/releases (en Ubuntu, el paquete .deb)."
  else
    cloudflared tunnel --no-autoupdate --url "http://localhost:$PUERTO" 2> .mesa/tunel.log &
    TUNEL=$!
    for _ in $(seq 1 60); do enlace="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .mesa/tunel.log | head -1 || true)"; [ -n "$enlace" ] && break; sleep 0.5; done
    if [ -n "${enlace:-}" ]; then amarillo "  Comparte este enlace (y la contraseña) con tus amigos: $enlace"; else echo "  No obtuve el enlace; revisa .mesa/tunel.log"; fi
  fi
fi
echo "  Para cerrar la mesa: Ctrl+C."
wait $SERVIDOR

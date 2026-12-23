<#
  Mesa del DM: lanzador para Windows.
  Revisa Node, instala lo necesario, prepara la configuración la primera vez,
  arranca el servidor, abre el navegador y (si quieres) el túnel de Cloudflare para jugar por internet.

  Uso normal: doble clic en «Iniciar Mesa.bat».
  Opciones: -Puerto 3000  -SinNavegador  -SinTunel  -Tunel  -NoPreguntar  -ArchivoEnv ruta
#>
param(
  [string]$ArchivoEnv = '.env',
  [int]$Puerto = 0,
  [switch]$SinNavegador,
  [switch]$SinTunel,
  [switch]$Tunel,
  [switch]$NoPreguntar
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$raiz = Split-Path $PSScriptRoot -Parent
Set-Location $raiz
$utf8SinBom = New-Object System.Text.UTF8Encoding $false

function Titulo($t) { Write-Host ''; Write-Host "== $t ==" -ForegroundColor Yellow }
function Ok($t) { Write-Host "  ✔ $t" -ForegroundColor Green }
function Aviso($t) { Write-Host "  ! $t" -ForegroundColor DarkYellow }
function Falla($t) {
  Write-Host ''
  Write-Host "  ✘ $t" -ForegroundColor Red
  if (-not $NoPreguntar) { Read-Host '  Presiona Enter para cerrar' | Out-Null }
  exit 1
}
function Preguntar($texto, $porDefecto = '') {
  if ($NoPreguntar) { return $porDefecto }
  $r = Read-Host "  $texto$(if ($porDefecto) { " [$porDefecto]" })"
  if ([string]::IsNullOrWhiteSpace($r)) { return $porDefecto }
  return $r.Trim()
}
function SiNo($texto, $porDefecto = 'S') {
  $r = Preguntar "$texto (S/N)" $porDefecto
  return $r -match '^[sSyY]'
}

# Amarra el servidor y el túnel a esta ventana (un «Job Object» de Windows): si la ventana se cierra
# como sea (la X, Ctrl+C, apagar), Windows los cierra también y el puerto queda libre.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class TrabajoMesa {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string n);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int clase, IntPtr info, uint largo);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr proceso);
  [StructLayout(LayoutKind.Sequential)] struct Basica {
    public long a; public long b; public uint Banderas; public UIntPtr c; public UIntPtr d; public uint e; public UIntPtr f; public uint g; public uint h;
  }
  [StructLayout(LayoutKind.Sequential)] struct Contadores { public ulong a, b, c, d, e, f; }
  [StructLayout(LayoutKind.Sequential)] struct Extendida { public Basica B; public Contadores C; public UIntPtr m1, m2, m3, m4; }
  static IntPtr trabajo = IntPtr.Zero;
  public static bool Amarrar(IntPtr proceso) {
    if (trabajo == IntPtr.Zero) {
      IntPtr j = CreateJobObject(IntPtr.Zero, null);
      if (j == IntPtr.Zero) return false;
      Extendida info = new Extendida();
      info.B.Banderas = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
      int n = Marshal.SizeOf(typeof(Extendida));
      IntPtr p = Marshal.AllocHGlobal(n);
      try {
        Marshal.StructureToPtr(info, p, false);
        if (!SetInformationJobObject(j, 9, p, (uint)n)) return false;
      } finally { Marshal.FreeHGlobal(p); }
      trabajo = j;
    }
    return AssignProcessToJobObject(trabajo, proceso);
  }
}
'@
function Amarrar($proceso) {
  try { if (-not [TrabajoMesa]::Amarrar($proceso.Handle)) { Aviso 'Al cerrar la ventana quizá tengas que cerrar la mesa a mano.' } } catch {}
}

Write-Host ''
Write-Host '   🎲  Mesa del DM' -ForegroundColor Yellow
Write-Host '   Deja esta ventana abierta mientras juegan.' -ForegroundColor DarkGray

# ---------- 1. Node ----------
Titulo 'Revisando Node.js'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  Aviso 'No encontré Node.js (lo necesita la mesa).'
  if ((Get-Command winget -ErrorAction SilentlyContinue) -and (SiNo '¿Lo instalo ahora con winget?')) {
    winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
    Falla 'Node.js quedó instalado. Cierra esta ventana y vuelve a abrir «Iniciar Mesa».'
  }
  Falla 'Instala Node.js LTS desde https://nodejs.org y vuelve a abrir «Iniciar Mesa».'
}
$version = (& node -v).TrimStart('v')
$partes = $version.Split('.') | ForEach-Object { [int]$_ }
if ($partes[0] -lt 22 -or ($partes[0] -eq 22 -and $partes[1] -lt 13)) { Falla "Tienes Node $version; se necesita 22.13 o más nuevo. Actualízalo desde https://nodejs.org" }
Ok "Node $version"

# ---------- 2. Dependencias ----------
Titulo 'Preparando la mesa'
New-Item -ItemType Directory -Force -Path '.mesa' | Out-Null
$huella = (Get-FileHash 'package-lock.json' -Algorithm SHA256).Hash
$huellaGuardada = if (Test-Path '.mesa\dependencias') { Get-Content '.mesa\dependencias' -Raw } else { '' }
if (-not (Test-Path 'node_modules') -or $huellaGuardada.Trim() -ne $huella) {
  Write-Host '  Instalando lo necesario (la primera vez tarda unos minutos)…'
  & npm install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Falla 'No se pudo instalar. Revisa tu conexión a internet y vuelve a intentar.' }
  [IO.File]::WriteAllText((Join-Path $raiz '.mesa\dependencias'), $huella, $utf8SinBom)
}
Ok 'Dependencias listas'

$indice = 'dist\client\index.html'
$cambios = Get-ChildItem 'src', 'content' -Recurse -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not (Test-Path $indice) -or $cambios.LastWriteTime -gt (Get-Item $indice).LastWriteTime) {
  Write-Host '  Construyendo la página…'
  & npm run build --silent
  if ($LASTEXITCODE -ne 0) { Falla 'No se pudo construir la página.' }
}
Ok 'Página lista'

# ---------- 3. Configuración (solo la primera vez) ----------
if (-not (Test-Path $ArchivoEnv)) {
  if ($NoPreguntar) { Falla "Falta el archivo de configuración $ArchivoEnv" }
  Titulo 'Configuración inicial (solo esta vez)'
  Write-Host '  Esta contraseña la pedirá la página a todos los que entren. Compártela solo con tus amigos.'
  do { $clave = Preguntar 'Contraseña del sitio' } while ($clave.Length -lt 4 -or $clave.Contains('"'))
  Write-Host ''
  Write-Host '  ¿Quién hará de Dungeon Master?'
  Write-Host '    1) DM simulado: gratis, para probar (respuestas sencillas)'
  Write-Host '    2) DeepSeek: el recomendado, unos centavos de dólar por sesión (necesitas una clave)'
  Write-Host '    3) Modelo local con Ollama: gratis, pero necesita una PC con buena memoria'
  Write-Host '    4) Otro servicio compatible con OpenAI'
  $op = Preguntar 'Elige 1, 2, 3 o 4' '1'
  $ia = @{ PROVIDER = 'mock'; URL = 'https://api.deepseek.com'; MODELO = 'deepseek-flash'; KEY = '' }
  switch ($op) {
    '2' { $ia.PROVIDER = 'openai'; $ia.KEY = Preguntar 'Pega tu clave de DeepSeek (https://platform.deepseek.com)' }
    '3' {
      $ia.PROVIDER = 'openai'; $ia.URL = 'http://localhost:11434/v1'
      $ia.MODELO = Preguntar 'Nombre del modelo de Ollama' 'qwen2.5:7b'
      Aviso "Recuerda tener Ollama abierto y el modelo descargado: ollama pull $($ia.MODELO)"
    }
    '4' {
      $ia.PROVIDER = 'openai'
      $ia.URL = Preguntar 'Dirección de la API (termina en /v1)'
      $ia.MODELO = Preguntar 'Nombre del modelo'
      $ia.KEY = Preguntar 'Clave (déjala vacía si no usa)'
    }
  }
  $tope = Preguntar 'Tope de gasto de IA al mes, en dólares' '3'
  $puertoNuevo = Preguntar 'Puerto' '3000'
  $texto = @"
# Configuración de la Mesa del DM (creada por el lanzador). Puedes editarla con el Bloc de notas.
APP_PASSWORD="$clave"
PORT=$puertoNuevo
LLM_PROVIDER=$($ia.PROVIDER)
LLM_BASE_URL=$($ia.URL)
LLM_MODEL=$($ia.MODELO)
LLM_API_KEY=$($ia.KEY)
MAX_USD_MES=$tope
MAX_JUGADORES=8
"@
  [IO.File]::WriteAllText((Join-Path $raiz $ArchivoEnv), $texto, $utf8SinBom)
  Ok "Configuración guardada en $ArchivoEnv"
}
if ($Puerto -eq 0) {
  $linea = Select-String -Path $ArchivoEnv -Pattern '^\s*PORT\s*=\s*(\d+)' | Select-Object -First 1
  $Puerto = if ($linea) { [int]$linea.Matches[0].Groups[1].Value } else { 3000 }
}
# Enlace fijo guardado (Tailscale Funnel): si existe, la mesa se abre a internet sin preguntar.
$lineaUrl = Select-String -Path $ArchivoEnv -Pattern '^\s*URL_PUBLICA\s*=\s*"?([^"\s]+)' | Select-Object -First 1
$urlFija = if ($lineaUrl) { $lineaUrl.Matches[0].Groups[1].Value.TrimEnd('/') } else { $null }

# Acceso directo en el escritorio (se ofrece una sola vez).
$marcaAcceso = Join-Path $raiz '.mesa\acceso-directo'
if (-not $NoPreguntar -and -not (Test-Path $marcaAcceso)) {
  New-Item -ItemType File -Force $marcaAcceso | Out-Null
  if (SiNo '¿Crear un acceso directo «Mesa del DM» en el escritorio?' 'S') {
    try {
      $sh = New-Object -ComObject WScript.Shell
      $acceso = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Mesa del DM.lnk'))
      $acceso.TargetPath = Join-Path $raiz 'Iniciar Mesa.bat'
      $acceso.WorkingDirectory = $raiz
      $acceso.IconLocation = "$env:SystemRoot\System32\imageres.dll,76"
      $acceso.Description = 'Abrir la Mesa del DM'
      $acceso.Save()
      Ok 'Acceso directo creado: la próxima vez, doble clic en «Mesa del DM» del escritorio.'
    } catch { Aviso 'No pude crear el acceso directo.' }
  }
}

# ---------- 4. Servidor ----------
Titulo 'Abriendo la mesa'
# Una mesa anterior que se quedó abierta (o su túnel) se cierra sola; otro programa en el puerto, no se toca.
$huerfanos = Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='tailscale.exe' OR Name='cloudflared.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -match 'src[\\/]server[\\/]index\.ts' -or $_.CommandLine -match "funnel\s+$Puerto\b" -or $_.CommandLine -match "tunnel .*localhost:$Puerto\b" } |
  # Solo las huérfanas: si su ventana sigue abierta, es una mesa en uso y no se toca.
  Where-Object { -not (Get-Process -Id $_.ParentProcessId -ErrorAction SilentlyContinue) }
if ($huerfanos) {
  $huerfanos | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 1
  Ok 'Cerré una mesa anterior que se había quedado abierta.'
}
$ocupado = Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue
if ($ocupado) { Falla "El puerto $Puerto ya está en uso: ¿ya tienes la mesa abierta en otra ventana? Si no, cierra el programa que lo usa o cambia PORT en $ArchivoEnv." }

$env:MESA_ENV = $ArchivoEnv
$env:NODE_ENV = 'production'
$env:PORT = "$Puerto"
$servidor = Start-Process -FilePath 'node' -ArgumentList '--import', 'tsx', 'src/server/index.ts' -NoNewWindow -PassThru
Amarrar $servidor
$url = "http://localhost:$Puerto"
$listo = $false
# Se espera a que el puerto acepte conexiones (TCP directo: sin proxies ni sorpresas de IPv6).
for ($i = 0; $i -lt 120 -and -not $servidor.HasExited; $i++) {
  $tcp = New-Object System.Net.Sockets.TcpClient
  try {
    $intento = $tcp.BeginConnect('127.0.0.1', $Puerto, $null, $null)
    if ($intento.AsyncWaitHandle.WaitOne(500) -and $tcp.Connected) { $listo = $true; break }
  } catch {
  } finally { $tcp.Close() }
  Start-Sleep -Milliseconds 500
}
if (-not $listo) { Falla 'El servidor no arrancó. Revisa los mensajes de arriba.' }
Ok "Mesa abierta en $url"

$ipLocal = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -in 'Dhcp', 'Manual' } |
  Select-Object -First 1 -ExpandProperty IPAddress
if ($ipLocal) { Write-Host "  En tu misma red Wi-Fi también entran con: http://${ipLocal}:$Puerto" -ForegroundColor Cyan }

if (-not $SinNavegador) { Start-Process $url }

function Mostrar-Enlace($enlace, $nota) {
  Write-Host ''
  Write-Host '  ┌──────────────────────────────────────────────────────────┐' -ForegroundColor Green
  Write-Host "     Comparte este enlace con tus amigos:" -ForegroundColor Green
  Write-Host "     $enlace" -ForegroundColor White
  Write-Host '  └──────────────────────────────────────────────────────────┘' -ForegroundColor Green
  try { Set-Clipboard $enlace; Ok 'Ya quedó copiado: pégalo en tu chat.' } catch {}
  Write-Host "  ($nota Pásales también la contraseña.)" -ForegroundColor DarkGray
}

# ---------- 5. Jugar por internet: Tailscale Funnel (enlace fijo) o túnel de Cloudflare ----------
# Con los dos, tus amigos solo abren un enlace https en su navegador: no instalan nada.
$procTunel = $null
$enlace = $null
$quiereInternet = -not $SinTunel -and ($Tunel -or ($urlFija -match '\.ts\.net') -or (SiNo '¿Abrir la mesa por internet para tus amigos? (gratis)' 'S'))
$ts = Get-Command tailscale -ErrorAction SilentlyContinue
if ($quiereInternet -and $ts) {
  & $ts.Source status *> $null
  if ($LASTEXITCODE -ne 0) {
    Aviso 'Tienes Tailscale pero no está conectado (ábrelo e inicia sesión). Uso Cloudflare.'
  } else {
    Write-Host '  Abriendo la mesa con Tailscale Funnel…'
    $salidaTs = Join-Path $raiz '.mesa\funnel.log'
    Remove-Item $salidaTs -ErrorAction SilentlyContinue
    # En primer plano: el enlace se cierra solo cuando se cierra esta ventana.
    $procTunel = Start-Process -FilePath $ts.Source -ArgumentList 'funnel', "$Puerto" -NoNewWindow -PassThru -RedirectStandardOutput $salidaTs -RedirectStandardError "$salidaTs.err"
    Amarrar $procTunel
    $avisado = $false
    for ($i = 0; $i -lt 600 -and -not $enlace -and -not $procTunel.HasExited; $i++) {
      Start-Sleep -Milliseconds 500
      $texto = (Get-Content $salidaTs, "$salidaTs.err" -Raw -ErrorAction SilentlyContinue) -join "`n"
      if ($texto -match '(https://[a-z0-9.-]+\.ts\.net)') { $enlace = $Matches[1] }
      elseif (-not $avisado -and $texto -match '(https://login\.tailscale\.com/f/funnel\S*)') {
        $avisado = $true
        Aviso 'Falta activar Funnel en tu cuenta de Tailscale (solo una vez).'
        Write-Host "    Se abrirá esta página; pulsa «Enable» y regresa aquí: $($Matches[1])" -ForegroundColor Cyan
        Start-Process $Matches[1]
      }
    }
    if ($enlace) {
      $enlace = $enlace.TrimEnd('/')
      Mostrar-Enlace $enlace 'Este enlace es siempre el mismo.'
      # Se guarda para que el enlace de invitación de la mesa use esta dirección (desde la próxima vez).
      if ($urlFija -ne $enlace) {
        $textoEnv = [IO.File]::ReadAllText((Join-Path $raiz $ArchivoEnv)) -replace '(?m)^\s*URL_PUBLICA\s*=.*\r?\n?', ''
        [IO.File]::WriteAllText((Join-Path $raiz $ArchivoEnv), $textoEnv.TrimEnd() + "`r`nURL_PUBLICA=$enlace`r`n", $utf8SinBom)
        Ok 'Guardé el enlace fijo en la configuración.'
      }
    } else {
      if (-not $procTunel.HasExited) { Stop-Process -Id $procTunel.Id -Force -ErrorAction SilentlyContinue }
      $procTunel = $null
      Aviso "Tailscale Funnel no respondió (revisa $salidaTs). Intento con Cloudflare."
    }
  }
}

if ($quiereInternet -and -not $enlace) {
  $cf = Get-Command cloudflared -ErrorAction SilentlyContinue
  if (-not $cf -and (Get-Command winget -ErrorAction SilentlyContinue) -and (SiNo 'No tienes cloudflared. ¿Lo instalo con winget?')) {
    winget install --id Cloudflare.cloudflared -e --accept-package-agreements --accept-source-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $cf = Get-Command cloudflared -ErrorAction SilentlyContinue
  }
  if (-not $cf) {
    Aviso 'Sin cloudflared no se puede abrir por internet. Instálalo desde https://github.com/cloudflare/cloudflared/releases'
  } else {
    $bitacora = Join-Path $raiz '.mesa\tunel.log'
    Remove-Item $bitacora -ErrorAction SilentlyContinue
    $procTunel = Start-Process -FilePath $cf.Source -ArgumentList 'tunnel', '--no-autoupdate', '--url', $url -NoNewWindow -PassThru -RedirectStandardError $bitacora
    Amarrar $procTunel
    for ($i = 0; $i -lt 60 -and -not $enlace; $i++) {
      Start-Sleep -Milliseconds 500
      if (Test-Path $bitacora) {
        $m = Select-String -Path $bitacora -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
        if ($m) { $enlace = $m.Matches[0].Value }
      }
    }
    if ($enlace) {
      Mostrar-Enlace $enlace 'El enlace cambia cada vez que abres la mesa.'
    } else {
      Aviso "No obtuve el enlace del túnel. Revisa $bitacora"
    }
  }
}

Write-Host ''
Write-Host '  Para cerrar la mesa: cierra esta ventana o presiona Ctrl+C.' -ForegroundColor DarkGray
try {
  Wait-Process -Id $servidor.Id
} finally {
  if ($procTunel -and -not $procTunel.HasExited) { Stop-Process -Id $procTunel.Id -Force -ErrorAction SilentlyContinue }
  if (-not $servidor.HasExited) { Stop-Process -Id $servidor.Id -Force -ErrorAction SilentlyContinue }
}

# Configurar Git con la cuenta TriniumMX en tu máquina

Todo commit que suba a los repos de Hydra debe aparecer con la cuenta **TriniumMX**, sin importar desde qué máquina se trabaje. Esta configuración se hace **solo dentro del repo** (no afecta tus otros proyectos personales).

---

## Repos del proyecto

| Alias local | URL |
|---|---|
| `origin` | https://github.com/TriniumMX/Hydra-Real.git |
| `hydra1`  | https://github.com/TriniumMX/hydra1.0.git |

---

## Paso 1 — Clonar o abrir el repo

Si ya tienes el repo clonado, ve directo al Paso 2.

Si no lo tienes aún, clónalo con la URL de TriniumMX:

```bash
git clone https://github.com/TriniumMX/Hydra-Real.git
cd Hydra-Real
```

---

## Paso 2 — Configurar usuario local del repo

Dentro de la carpeta del proyecto, ejecuta estos dos comandos.
El flag `--local` hace que apliquen **solo a este repo**, no a tu git global.

```bash
git config --local user.name  "Trinium"
git config --local user.email "triniummx@gmail.com"
```

Verifica que quedó bien:

```bash
git config user.name   # debe mostrar: Trinium
git config user.email  # debe mostrar: triniummx@gmail.com
```

---

## Paso 3 — Agregar el segundo remote (si aplica)

Si trabajas también con `hydra1.0.git`, agrégalo como remote adicional:

```bash
git remote add hydra1 https://github.com/TriniumMX/hydra1.0.git
```

Para ver todos tus remotes configurados:

```bash
git remote -v
```

Debe mostrar algo así:

```
hydra1   https://github.com/TriniumMX/hydra1.0.git (fetch)
hydra1   https://github.com/TriniumMX/hydra1.0.git (push)
origin   https://github.com/TriniumMX/Hydra-Real.git (fetch)
origin   https://github.com/TriniumMX/Hydra-Real.git (push)
```

---

## Paso 4 — Autenticarte con la cuenta TriniumMX en GitHub (GitHub CLI)

Usamos **GitHub CLI (`gh`)** para autenticarnos. Es el método más limpio porque maneja las credenciales automáticamente sin tocar el Administrador de credenciales de Windows.

### 4.1 — Instalar gh

Descarga el instalador desde: https://cli.github.com

### 4.2 — Iniciar sesión con la cuenta TriniumMX

Abre una terminal (cmd o PowerShell) y ejecuta:

```bash
gh auth login
```

Responde las preguntas así:

```
? Where do you use GitHub?                          GitHub.com
? What is your preferred protocol for Git operations? HTTPS
? Authenticate Git with your GitHub credentials?    Yes
? How would you like to authenticate GitHub CLI?    Login with a web browser
```

Te dará un **código de un solo uso**, por ejemplo `EE1F-40FF`. Cópialo, abre el navegador en https://github.com/login/device, pégalo e inicia sesión con la cuenta **TriniumMX**.

Al terminar verás:

```
✓ Authentication complete.
✓ Configured git protocol
✓ Logged in as TriniumMX
```

### 4.3 — Verificar sesión activa

```bash
gh auth status
```

Debe mostrar `Logged in to github.com account TriniumMX`.

---

## Paso 5 — Verificar que un commit queda bien

Haz cualquier cambio, crea un commit y revisa cómo aparece el autor:

```bash
git log --oneline --format="%h %an <%ae> %s" -3
```

Debe mostrar `Trinium <triniummx@gmail.com>` como autor de tus commits.

---

## Si ya tienes sesión de otra cuenta en gh

Si `gh auth status` muestra tu cuenta personal en lugar de TriniumMX:

```bash
gh auth logout
gh auth login
```

Repite el Paso 4.2 iniciando sesión con TriniumMX.

---

## Resumen rápido (copiar y pegar)

```bash
# 1. Instalar gh desde https://cli.github.com y autenticarse con TriniumMX
gh auth login
# Elegir: GitHub.com → HTTPS → Yes → Login with a web browser

# 2. Dentro de la carpeta del proyecto, configurar usuario local
git config --local user.name  "Trinium"
git config --local user.email "triniummx@gmail.com"

# 3. Agregar remotes
git remote add hydra1 https://github.com/TriniumMX/hydra1.0.git
# (origin ya apunta a Hydra-Real.git si clonaste desde ahí)

# 4. Verificar todo
gh auth status
git config user.name
git config user.email
git remote -v
```

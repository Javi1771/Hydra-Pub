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

## Paso 4 — Autenticarte con la cuenta TriniumMX en GitHub

Windows usa el **Administrador de credenciales** para guardar el token de GitHub. La primera vez que hagas un `push` te pedirá autenticarte.

### Opción A — Autenticación automática al hacer push (recomendado)

1. Intenta hacer un push normal:
   ```bash
   git push origin main
   ```
2. Windows abrirá el navegador o una ventana de inicio de sesión de GitHub.
3. Inicia sesión con la cuenta **TriniumMX** (no con tu cuenta personal).
4. El token queda guardado en el Administrador de credenciales de Windows y no te lo vuelve a pedir.

### Opción B — Personal Access Token (PAT) manual

Si el método automático no funciona:

1. Ve a GitHub → Settings → Developer settings → [Personal Access Tokens](https://github.com/settings/tokens) → **Tokens (classic)**
2. Genera un token con permisos: `repo`, `workflow`
3. Al hacer push, cuando te pida contraseña, pega el token (no la contraseña de la cuenta).

---

## Paso 5 — Verificar que un commit queda bien

Haz cualquier cambio, crea un commit y revisa cómo aparece el autor:

```bash
git log --oneline --format="%h %an <%ae> %s" -3
```

Debe mostrar `Trinium <triniummx@gmail.com>` como autor de tus commits.

---

## Si ya tienes credenciales de otra cuenta guardadas

Si Windows tiene guardadas las credenciales de tu cuenta personal y al hacer push sube con esa cuenta en lugar de TriniumMX:

1. Abre el **Administrador de credenciales de Windows**
   (Busca "Credential Manager" o "Administrador de credenciales" en el menú Inicio)
2. Ve a **Credenciales de Windows**
3. Busca entradas de `github.com` y elimínalas
4. El siguiente `push` te pedirá iniciar sesión — usa la cuenta TriniumMX

---

## Resumen rápido (copiar y pegar)

```bash
# Dentro de la carpeta del proyecto
git config --local user.name  "Trinium"
git config --local user.email "triniummx@gmail.com"
git remote add hydra1 https://github.com/TriniumMX/hydra1.0.git

# Verificar
git config user.name
git config user.email
git remote -v
```

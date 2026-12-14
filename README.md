# PSICO AWARDS 2026

Web de votación para GitHub Pages + Supabase (plan gratuito).

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Página pública de votación |
| `admin.html` | Panel privado |
| `js/config.js` | **Lo único que debes editar** |
| `supabase/schema.sql` | Base de datos y reglas de seguridad |
| `css/`, `js/`, `assets/` | Diseño y funcionamiento |

## 1. Crear la base de datos

1. Entra en <https://supabase.com>, crea una cuenta y un proyecto en el plan **Free**. No necesitas tarjeta ni ningún complemento.
2. Abre **SQL Editor**, pega todo `supabase/schema.sql` y pulsa **Run**. Se ejecuta una sola vez.
3. En **Authentication > Users > Add user > Create new user**, crea tu usuario con correo y una contraseña larga, marcando **Auto Confirm User**.
4. Vuelve al SQL Editor y date permisos (cambia el correo):

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'tu-correo@ejemplo.com';
```

5. En **Authentication > Sign In / Providers > Email**, deja activado **Confirm email**.
6. En **Project Settings > API Keys**, copia la URL del proyecto y la clave **publishable** (o `anon`) en `js/config.js`.

Esa clave es pública por diseño. **Nunca** publiques la clave `secret` / `service_role`, la contraseña de la base de datos ni el secreto de Google.

## 2. Publicar en GitHub Pages

1. Crea un repositorio **público** (Pages es gratis en repositorios públicos).
2. En **Add file > Upload files**, arrastra el contenido de esta carpeta (con sus subcarpetas) y confirma.
3. En **Settings > Pages**, elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
4. Tu página quedará en `https://TU-USUARIO.github.io/TU-REPOSITORIO/` y el panel en la misma dirección terminada en `admin.html`.

## 3. Opción A: Google con correo institucional

Es gratis y **no envía correos** a los votantes. Solo funciona si los correos institucionales son cuentas de Google (Google Workspace). Si usan Microsoft/Outlook, pasa a la opción B.

1. En <https://console.cloud.google.com>, crea un proyecto. No actives facturación.
2. Abre **Google Auth Platform**:
   - **Branding:** nombre "PSICO AWARDS 2026" y tu correo de contacto. No subas logo (puede exigir una verificación).
   - **Audience:** tipo **External** y luego **Publish app**. Si queda en *Testing*, solo entran hasta 100 usuarios de prueba.
   - **Data access:** solo `openid`, `email` y `profile`. Son permisos básicos.
3. En **Clients > Create client > Web application**, añade como *Authorized redirect URI*:
   `https://TU-PROYECTO.supabase.co/auth/v1/callback`
4. En Supabase, **Authentication > Sign In / Providers > Google**: actívalo y pega *Client ID* y *Client Secret*.
5. En **Authentication > URL Configuration**, pon la dirección de tu página en **Site URL** y en **Redirect URLs** (exacta, terminada en `/`).
6. En **Authentication > Hooks > Before User Created**, elige *Postgres function* `public.hook_solo_dominio`. Así no se crean cuentas de otros dominios.
7. En el panel, pestaña **Votación**, elige Google, escribe el dominio (lo que va después de `@`) y guarda.

**Límites**

- **Prueba antes con una cuenta institucional real.** Quien administra los correos de tu institución puede bloquear aplicaciones externas, y eso no se puede saltar.
- La pantalla de Google mostrará la dirección `…supabase.co`. Cambiarla cuesta dinero.
- Se permite un voto por cuenta. Quien tenga varias cuentas del dominio, o preste la suya, podría votar más de una vez.
- El plan gratuito admite 50 000 usuarios activos al mes.

## 3. Opción B: votación abierta

En **Votación**, elige *Abierta con el enlace*. No se pide correo y no necesitas Google.

**No se puede garantizar un voto por persona.** El límite es por navegador: usando otro dispositivo, una ventana privada o borrando datos se puede repetir, y alguien con conocimientos técnicos podría enviar muchos votos automáticamente. No presentes los resultados como infalibles.

Elige el modo antes de abrir: con votos registrados ya no se puede cambiar.

## 4. Usar el panel

1. **Categorías:** crea categorías y nominados. Ordénalos con ↑ ↓.
2. **Votación:** haz una prueba completa, cierra, borra los votos de prueba en **Resultados** y vuelve a abrir.
3. **Resultados:** aparecen solo con la votación cerrada. Se exportan a CSV.
4. **Accesos:** para invitar a otra persona, crea su usuario en Supabase (paso 1.3) y luego añade su correo aquí. Tendrá los mismos permisos que tú. Si quieres ser la única, no añadas a nadie.

Una categoría o nominado con votos no se puede eliminar; desactívalo. Puedes volver a abrir una votación cerrada, así que si miras resultados parciales y reabres, tenlo en cuenta.

## Privacidad

- Modo abierto: no se guardan nombres ni correos; solo un identificador aleatorio por navegador.
- Modo Google: Supabase Auth guarda nombre, correo y foto de perfil de Google. Los votos se guardan separados de la constancia de quién votó y sin fecha. Aun así, quien tenga acceso total al proyecto de Supabase (tú) podría en teoría relacionarlos con métodos técnicos: no prometas anonimato absoluto.
- Al terminar el evento, puedes borrar las cuentas de votantes en **Authentication > Users** (solo después de cerrar, y sin borrar la tuya).
- Los proveedores (GitHub, Supabase, YouTube, Google) tienen sus propios registros técnicos.

## Límites del plan gratuito

- **Pausa por inactividad:** Supabase puede pausar el proyecto tras unos 7 días con poca actividad. Entra al panel y comprueba la página unos días antes; si está pausado, pulsa *Resume* (gratis).
- **Base de datos:** 500 MB, suficiente para miles de votos.
- **Imágenes:** 1 GB de almacenamiento y unos 5 GB de descarga al mes. El panel reduce las imágenes al subirlas. Si esperas más de mil visitas con muchas imágenes, guárdalas en el repositorio (p. ej. `assets/fotos/`) y pega su dirección completa de GitHub Pages en el campo de enlace de imagen.
- **Sin copias de seguridad automáticas:** exporta el CSV al cerrar.
- **GitHub Pages:** unos 100 GB de tráfico al mes.

Las cifras pueden cambiar; revisa <https://supabase.com/pricing>.

## Imágenes y videos

Sube solo material que puedas usar y pide permiso a las personas que aparezcan. Si un nominado no tiene imagen, se usa la miniatura de YouTube y, si tampoco hay video, el símbolo Ψ. En el recap, una imagen de un enlace externo que no permita descargarla se sustituye por Ψ.

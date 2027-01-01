# Email

Email envía correos desde el backend, todos con el mismo encabezado y pie. Configurás la cuenta una vez y la usan tanto tus módulos como [Identity](/modules/identity/), que manda los correos de verificación y recuperación.

Tiene dos piezas independientes: el **transporte**, que envía, y la **plantilla**, que da forma.

## Enviar un correo

```ts
import {EmailLayoutServiceFactory, EmailTransportServiceFactory} from '@drax/email-back'

await EmailTransportServiceFactory.instance.sendEmail({
    to: 'cliente@example.com',
    subject: 'Tu factura',
    html: EmailLayoutServiceFactory.instance.html('<p>Adjuntamos tu factura.</p>'),
    text: 'Adjuntamos tu factura.',
    attachments: [{filename: 'factura.pdf', path: '/ruta/factura.pdf'}],
})
```

Vos escribís solo el contenido. La plantilla agrega el encabezado, el pie y el resto del HTML. Acepta además las opciones de [Nodemailer](https://nodemailer.com/message/), como `cc`, `bcc` y `replyTo`.

Escapá los datos que vengan de usuarios: la plantilla inserta el HTML tal cual.

## Configurar la cuenta

No hay rutas ni permisos que registrar. Alcanza con las variables de entorno.

::: code-group

```bash [SMTP]
EMAIL_TYPE=smtp
EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_AUTH_USERNAME=avisos@example.com
EMAIL_AUTH_PASSWORD=...
EMAIL_FROM="Mi Empresa <avisos@example.com>"
```

```bash [Gmail]
EMAIL_TYPE=gmail
EMAIL_AUTH_USERNAME=avisos@gmail.com
EMAIL_AUTH_PASSWORD=...   # una contraseña de aplicación
```

:::

Para cuentas que no admiten contraseña, usá `EMAIL_AUTH_TYPE=oauth2`. El token se renueva solo.

## Poner tu marca

```bash
EMAIL_HEADER_TITLE="Mi Empresa"
EMAIL_HEADER_LOGO=https://example.com/logo.png
EMAIL_FOOTER_COPYRIGHT="Mi Empresa. Todos los derechos reservados."
```

Cambiá al menos el copyright: el valor por defecto es un ejemplo en inglés. Las imágenes necesitan una URL pública, porque un cliente de correo no llega a `localhost`. El resto de las opciones está en [Variables de entorno](/referencia/variables-de-entorno#email).

Para cambiar el diseño de **un solo** correo:

```ts
const layout = new EmailLayoutService({
    ...EmailLayoutServiceFactory.getOptions,
    footerUnsubscribe: '<p><a href="https://example.com/baja">Darme de baja</a></p>',
})
const html = layout.html('<h2>Novedades</h2>')
```

## Envíos masivos

Los proveedores limitan la velocidad. `EMAIL_RATE_LIMIT` y `EMAIL_RATE_DELTA` la regulan para todos los correos. Para que una campaña no demore las recuperaciones de contraseña, creá un servicio aparte:

```ts
export const bulkEmail = new EmailTransportService(EmailTransportServiceFactory.getType, {
    ...EmailTransportServiceFactory.getOptions,
    rateLimit: 5,
    rateDelta: 1000, // 5 por segundo
})
```

::: warning No hay cola persistente
Los correos en espera se pierden si el proceso se detiene, y no hay reintentos ni historial. Si no podés perder ninguno, guardalos vos antes de enviarlos.
:::

## Probar sin enviar

```ts
const sendEmail = vi.fn().mockResolvedValue({})
vi.spyOn(EmailTransportServiceFactory, 'instance', 'get').mockReturnValue({sendEmail} as any)
```

## Resolver problemas

| Síntoma | Causa probable |
| --- | --- |
| `wrong version number` | `EMAIL_SECURE=true` con el puerto 587. Quitá esa variable |
| `Unsupported email service type` | Falta `EMAIL_TYPE` o no es `smtp` ni `gmail`. Aparece recién en el primer envío |
| Se rechaza el certificado | El servidor usa uno propio |
| Se rechaza el remitente | Definí `EMAIL_FROM` con una dirección de la cuenta |
| Un cambio de variables no se aplica | Hay que reiniciar el proceso |

En un controller, un error de envío responde 500. Convertilo si querés otro mensaje.

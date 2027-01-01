# AI

AI conecta modelos de lenguaje con tu aplicación. Sirve para dos cosas: pedirle algo puntual a un modelo desde el código, o crear **agentes** que conversan con los usuarios y trabajan sobre tus entidades.

![Chat con un agente, con selector, dictado y lectura en voz alta](/img/agente.png)

Funciona con OpenAI, Google, Ollama y DeepSeek. Cambiar de proveedor es cambiar una variable.

## Qué necesitás resolver

| Querés… | Usá |
| --- | --- |
| Clasificar un texto, resumir, extraer datos | Un [prompt desde el backend](#un-prompt-desde-el-backend) |
| Que el usuario consulte o cargue datos conversando | Un [agente](#un-agente-sobre-una-entidad) |
| Repartir temas entre varios agentes | Un [router](./agentes#router) |
| Ayudar a completar un formulario | `isAiAssistable` en el [CRUD](/modules/crud/pantalla) |
| Generar o analizar imágenes | [Prompts y proveedores](./prompts#imagenes) |
| Leer respuestas en voz alta | [Voz](./prompts#voz) |

## Elegir el proveedor

```bash
AI_PROVIDER=OpenAi     # OpenAi, GoogleAi, OllamaAi o DeepSeek
OPENAI_API_KEY=...
OPENAI_MODEL=...
```

Instalá también su SDK en el backend: `openai` para OpenAI y DeepSeek, `@google/genai` para Google. Ollama no necesita ninguno.

## Un prompt desde el backend

Con un schema Zod, la respuesta llega estructurada:

```ts
const schema = z.object({
    category: z.string(),
    urgent: z.boolean(),
    summary: z.string().nullable(),
})

const {output} = await AiProviderFactory.instance().prompt({
    systemPrompt: 'Clasificá el reclamo.',
    userInput: claim.text,
    zodSchema: schema,
    operationTitle: 'clasificar-reclamo',
    operationGroup: 'reclamos',
    user: userId,
    tenant: tenantId,
})
const result = schema.parse(JSON.parse(output))
```

Usá `nullable()` y no `optional()`: OpenAI no admite campos opcionales. Completá `operationTitle` y `operationGroup`, que permiten separar el consumo después.

## Un agente sobre una entidad

Un agente tiene instrucciones y **tools**: las funciones que puede ejecutar. `BuildContextTool` genera las de una entidad a partir de su schema y su service.

```ts
const personTools = ({input, session}: DraxAgentPromptContext) => [new BuildContextTool({
    entityName: 'Person',
    schema: PersonBaseSchema,
    service: PersonServiceFactory.instance,
    methods: ['search', 'paginate', 'findById', 'create', 'updatePartial'],
    context: {userId: input?.userId ?? session.userId, tenantId: input?.tenantId ?? session.tenantId},
    tenantFilter: true, tenantSetter: true, tenantAssert: true,
})]

DraxAgentFactory.instance('personas', 'Consulta y carga de personas').configure({
    systemPrompt: 'Respondé en español. Pedí los datos que falten antes de guardar.',
    toolBuilders: personTools,
    access: {requireUser: true, permissions: ['person:view', 'person:create', 'person:update']},
})
```

Este ejemplo busca, lee, crea y edita personas, pero **no** puede borrarlas: `delete` no está en `methods`.

::: danger Las instrucciones no son seguridad
Las tools llaman al service, que no comprueba permisos. Lo que limita al agente es el código: la lista de `methods`, los campos del `schema`, las reglas de tenant y los permisos de `access`. Un «no muestres los sueldos» en el prompt no protege nada.
:::

Los agentes viven en memoria, así que se definen en cada arranque. El scaffold lo hace en `back/src/setup/InitializeAgent.ts`.

## Mostrar el chat

Un botón en la barra de tu aplicación:

```vue
<drax-agent-button title="Ventas" welcome-message="Hola. ¿Qué buscás?" />
```

Aparece para quien tenga el permiso `agent:session`. También podés usar `DraxAgent` dentro de una página, `DraxAgentExpress` para conversar por voz, o `useDraxAgent()` para dibujar tu propia interfaz.

## Ponerlo en marcha

El scaffold ya incluye los agentes, el chat y el registro de consumo. Las rutas de voz (`TTSRoutes`, `TTSVoiceRoutes`) se suman aparte.

- En el backend, cargá los permisos, definí los agentes con la base conectada y registrá las rutas que uses. `DraxAgentRoutes` acepta `{agentIdentifier: 'ventas'}` como agente por defecto.
- En el frontend, `AiRoutes` y `AiI18nMessages`.

| Pantalla | Qué muestra | Permiso |
| --- | --- | --- |
| `/drax-agent`, `/drax-agent-express` | Chat y chat por voz | `agent:session` |
| `/crud/ailog`, `/ailog/dashboard` | Consumo | `ailog:manage` |
| `/crud/agentsession` | Conversaciones | `agentsession:manage` |
| `/crud/ttsvoice` | Voces | `ttsvoice:manage` |

## Controlar el consumo

Cada prompt, imagen y audio queda en `AILog`, con tokens, duración, usuario y error. El tablero de `/ailog/dashboard` lo resume.

Dos advertencias:

- `AILog` guarda el prompt **entero**, con los datos personales que contenga.
- No hay límites de consumo. El permiso `ai:prompt` deja elegir instrucciones y modelo: dalo solo a roles de confianza.

## Lo que no hace

No responde en streaming, no incluye búsqueda vectorial, no sube archivos ni calcula precios.

## Para seguir

- [Agentes y router](./agentes): acceso, sesiones, errores y pruebas.
- [Prompts y proveedores](./prompts): parámetros, imágenes, documentos y voz.

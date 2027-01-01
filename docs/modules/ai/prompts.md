# Prompts y proveedores

Todo pedido a un modelo pasa por el mismo método, `prompt`, sin importar el proveedor.

```ts
const {output, tokens, time} = await AiProviderFactory.instance().prompt({
    systemPrompt: 'Resumí en dos oraciones.',
    userInput: texto,
})
```

## Parámetros

Solo `systemPrompt` es obligatorio.

| Parámetro | Para qué sirve |
| --- | --- |
| `userInput` | El texto del usuario |
| `userImages` | Imágenes, por URL o en base64 |
| `userContent` | Textos e imágenes intercalados. Reemplaza a los dos anteriores |
| `history` | Mensajes anteriores |
| `memory`, `knowledgeBase` | Datos y textos que se suman a las instrucciones |
| `zodSchema` | Formato de la respuesta |
| `tools` | Funciones que puede llamar el modelo |
| `model` | Otro modelo, solo para este pedido |
| `audioResponse` | Recibir también la respuesta hablada |
| `operationTitle`, `operationGroup` | Nombre y grupo en el registro de consumo |
| `user`, `tenant` | Quién hizo el pedido. Completalos: no se deducen solos |

En la respuesta, `output` es siempre texto. Con `zodSchema`, es un JSON que tenés que convertir y validar.

## Diferencias entre proveedores

| | Genera imágenes | Embeddings | Respuesta con formato |
| --- | --- | --- | --- |
| OpenAI | Sí | Sí | Sin campos `optional()` |
| Google | Sí | Sí | Sí |
| Ollama | No | Sí | Sí |
| DeepSeek | No | No | Pide JSON sin garantizar la forma |

Validá la respuesta siempre, sea cual sea el proveedor.

Si una tarea tiene que usar un proveedor fijo, pedilo a su factory: `OpenAiProviderFactory`, `GoogleAiProviderFactory`, `OllamaAiProviderFactory` o `DeepSeekAiProviderFactory`.

## Imágenes

Para **analizar** una, pasala en `userImages`. Para **generar**, comprobá antes que el proveedor pueda:

```ts
const provider = AiProviderFactory.instance()
if (!provider.generateImage) throw new BadRequestError('El proveedor no genera imágenes')

const {images} = await provider.generateImage({prompt: 'Logo minimalista de un faro'})
const file = Buffer.from(images[0].data, 'base64')
```

El modelo se define en `OPENAI_IMAGE_MODEL` o `GOOGLE_AI_IMAGE_MODEL`. Para guardar el resultado, usá [Media](/modules/media/#guardar-un-archivo-desde-codigo).

## Responder según un documento

`KnowledgeService` extrae el texto de un TXT, un PDF o una página:

```ts
const text = await new KnowledgeService().getFromPdf('files/manual.pdf', 'file')

await AiProviderFactory.instance().prompt({
    systemPrompt: 'Respondé según el manual.',
    userInput: pregunta,
    knowledgeBase: [text],
})
```

El segundo argumento, `'file'`, es para archivos locales. Sin él, espera una URL. Instalá `office-text-extractor` para leer PDF o `jsdom` para páginas web.

::: warning No le pases rutas ni URL del usuario
Permitirían leer archivos del servidor o direcciones de tu red interna.
:::

El texto va completo en cada pedido. Para documentos largos, divididos con `chunkTextBySentence`, la búsqueda de las partes relevantes la resolvés vos: `generateEmbedding` está en las clases de OpenAI, Google y Ollama, pero Drax no incluye búsqueda vectorial.

## Voz

El chat puede leer las respuestas con la voz del navegador, sin configurar nada, o con ElevenLabs:

```bash
ELEVENLABS_API_KEY=...
ELEVENLABS_VOICE_ID=...
```

Registrá `TTSRoutes` y `TTSVoiceRoutes`. Para usar las voces de ElevenLabs en el chat hacen falta los permisos `tts:textToSpeech` y `ttsvoice:view`.

También desde código:

```ts
// backend
const {audio} = await TTSProviderFactory.instance().textToSpeech({text: 'Tu pedido está listo'})

// frontend
const url = await TTSProvider.instance.textToSpeechObjectUrl({text: 'Tu pedido está listo'})
new Audio(url).play()
```

Si el audio falla, el texto de la respuesta sigue siendo válido.

## Otro proveedor

Heredá `AbstractAiProvider`, que ya resuelve tools, audio y registro de consumo, y pasalo en `provider` al agente. `AI_PROVIDER` solo admite los cuatro incluidos.

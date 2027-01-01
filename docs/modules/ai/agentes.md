# Agentes y router

Esta página profundiza en los agentes: quién los usa, qué pueden hacer, cómo combinarlos y cómo probarlos. La introducción está en [AI](./).

## Configurar un agente

`configure` recibe las opciones del agente:

| Opción | Para qué sirve | Por defecto |
| --- | --- | --- |
| `systemPrompt` | Instrucciones. Texto o función | |
| `tools`, `toolBuilders` | Lo que puede ejecutar | |
| `access` | Quién puede usarlo | Cualquiera con `agent:session` |
| `provider`, `model` | Otro proveedor o modelo | Los de `AI_PROVIDER` |
| `historyLimit` | Mensajes anteriores que recibe | `20` |
| `toolMaxIterations` | Máximo de llamadas al modelo por mensaje | `5` |
| `emptyOutputMessage` | Qué mostrar si el modelo no responde nada | Un texto en español |

Cada opción se reemplaza completa: si volvés a pasar `access`, se pierde el anterior.

## Darle herramientas

### De una entidad

`BuildContextTool` trae las mismas protecciones que un controller, pero **apagadas**. Activá las que use la entidad:

| Opción | Efecto |
| --- | --- |
| `tenantFilter`, `userFilter` | Limitan búsquedas y listados |
| `tenantAssert`, `userAssert` | Controlan el dueño al leer por ID, editar y borrar |
| `tenantSetter`, `userSetter` | Asignan el dueño al crear |

Sin usuario o tenant en el contexto, su regla no se aplica. Combinalas con `requireUser` y `requireTenant` en `access`.

Usá una **función** en `toolBuilders`, como en el ejemplo de la introducción: así cada mensaje trabaja con la identidad de quien escribe. `BuilderTool`, sin contexto, es solo para catálogos comunes a todos.

El modelo lee los textos de `.describe()` del schema Zod. Son el mejor lugar para aclarar formatos.

### Propias

```ts
const stockTool: IPromptTool = {
    name: 'consultar_stock',
    description: 'Devuelve el stock de un producto por código',
    parameters: {type: 'object', properties: {code: {type: 'string'}}, required: ['code']},
    execute: async ({code}) => {
        if (!code) throw new BadRequestError('Falta el código del producto')
        return stockService.byCode(String(code))
    },
}
DraxAgentFactory.instance('ventas', 'Consultas de stock').configure({tools: [stockTool]})
```

Si una tool falla, el modelo recibe el error y puede explicarlo. Solo ve el mensaje de los errores de Drax y de Zod.

## Limitar el acceso

```ts
access: {
    requireUser: true,
    requireTenant: true,
    permissions: ['person:view'], // exige todos
    authorize: async ({tenantId}) => await tienePlanPremium(tenantId),
}
```

El usuario, el tenant y los permisos salen siempre de la sesión. Los que lleguen en el cuerpo del pedido se ignoran.

## Router

Con varios agentes, el usuario no tiene por qué saber a cuál hablarle. El router lee cada mensaje y lo deriva a **un** especialista.

```ts
DraxAgentFactory.instance('personas').configure({
    routing: {
        eligible: true,
        capabilities: 'Consulta y carga de personas. No maneja ventas.',
        examples: ['Buscá a Ana Pérez'],
    },
})

DraxAgentFactory.router('auto', 'Automático', {
    routing: {recommended: true}, // queda elegido al abrir el chat
    access: {requireUser: true},
    candidateIdentifiers: ['personas', 'ventas'],
})
```

Un especialista participa si es `eligible`, describe sus `capabilities` y el usuario puede acceder a él.

Sus límites son deliberados:

- No encadena especialistas. Si un pedido necesita dos, pide separarlo y no ejecuta nada.
- No tiene tools propias.
- No ve imágenes ni archivos, solo cuántos hay.
- Cada mensaje cuesta al menos dos llamadas: una clasifica y otra responde. Con `routingModel` podés usar un modelo rápido para la primera.

El detalle completo, con sus garantías y pruebas recomendadas, está en [Diseño interno del router](/agent-router).

## Conversaciones

Cada conversación se guarda en `AgentSession` y pertenece a un agente, un usuario y un tenant. Nadie más puede verla ni continuarla.

::: warning Varios procesos
Las conversaciones en curso se bloquean en memoria. Si corrés varias instancias, dirigí cada conversación siempre a la misma.
:::

## Llamar a un agente desde código

```ts
const answer = await DraxAgentFactory.lookup('personas')!.sendMessage({
    message: 'Buscá a Ana Pérez', userId, tenantId,
    accessContext: {userId, tenantId, permissions, authenticated: true},
})
```

Repetí el mismo `sessionId` para continuar una conversación. Armá `accessContext` en el servidor, nunca con datos del pedido.

## Errores frecuentes

| Código | Qué pasó |
| --- | --- |
| `AGENT_NOT_FOUND`, `AGENT_ACCESS_DENIED` | No existe, o el usuario no puede usarlo |
| `SESSION_BUSY` | Hay otro mensaje en curso en esa conversación |
| `SESSION_ACCESS_DENIED` | La conversación es de otro usuario, tenant o agente |
| `AGENT_TURN_FAILED` | Falló el modelo |
| `ROUTER_NO_CANDIDATES` | Ningún especialista disponible para ese usuario |
| `ROUTING_PROVIDER_FAILED`, `ROUTING_DECISION_INVALID` | Falló la clasificación. No se ejecutó nada |
| `SPECIALIST_EXECUTION_FAILED` | Falló el especialista |

Si el error trae `operationMayHaveCompleted: true`, una tool pudo haber guardado datos. Comprobalo antes de reintentar.

Para encontrar la causa, buscá en el log del backend `[drax-agent] error` con el `correlationId` de la respuesta.

## Probar sin gastar tokens

Pasá un proveedor simulado y desactivá la base:

```ts
const calls: IPromptParams[] = []
const provider: IAIProvider = {
    async prompt(input) {
        calls.push(input)
        return {output: 'ok', tokens: 0, inputTokens: 0, outputTokens: 0, time: 0}
    },
}
const agent = new DraxAgent('personas-test', 'Prueba').configure({
    provider, sessionService: false, toolBuilders: personTools,
})
await agent.sendMessage({message: 'Hola', userId: 'u1', tenantId: 't1'})
// calls[0].tools: comprobá que no haya ninguna de más
```

El simulador no ejecuta las tools. Probalas aparte con `tool.execute(args)`, también con datos de otro tenant.

# Temas pendientes

## Módulo AI

- [ ] **Limitar lo que el cliente puede enviar a un agente.** Quien tiene `agent:session` puede elegir `model` y `toolMaxIterations` sin tope en `POST /api/ai/agent/message`, y agregar texto a las instrucciones con `memory` y `knowledgeBase`. Falta definir qué campos se aceptan y un máximo de iteraciones. Ver `packages/ai/ai-back/src/controllers/DraxAgentController.ts`.
- [ ] **Hacer portable `jsonSchema`.** OpenAI lo recibe sin convertir y exige `{type: 'json_schema', json_schema: {name, schema}}`; Google, Ollama y DeepSeek aceptan también un JSON Schema simple. Ver `packages/ai/ai-back/src/providers/ai/OpenAiProvider.ts`.
- [ ] **Enviar `inputFiles` al modelo.** Hoy solo se guarda en `AILog` y en la sesión; ningún proveedor manda su contenido. Al resolverlo, ajustar lo que `docs/agent-router.md` dice sobre los archivos adjuntos.
- [ ] **Liberar la memoria de las sesiones de agentes.** El historial y los dueños de cada conversación quedan en memoria hasta reiniciar, salvo que se borre la conversación. Ver `packages/ai/ai-back/src/agents/DraxAgent.ts`.
- [ ] **Registrar los embeddings en `AILog`.** `generateEmbedding` no deja registro de consumo.

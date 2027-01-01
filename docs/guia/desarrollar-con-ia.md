# Desarrollar con IA

Los proyectos Drax pueden incluir **skills**: instrucciones que enseñan a un agente de código, como Claude Code o Codex, a usar lo que el framework ya ofrece. Sin ellas, un agente suele escribir a mano lo que Drax resuelve con una opción.

Esta documentación y las skills se complementan. Acá están las ideas y los recorridos, pensados para leer. Las skills tienen el detalle exhaustivo: todo lo que exporta cada package y cada advertencia conocida.

## Instalarlas

Las skills viven en el repositorio `draxjs/ai-skills` y se montan como submódulo en `.agents/`. Necesitás acceso a ese repositorio.

En el scaffold ya están configuradas. Para descargarlas:

```bash
./skills-init.sh     # después de clonar
./skills-update.sh   # para traer la última versión
```

Codex las lee de `.agents/skills/`. Claude Code usa `.claude/skills/`, donde hay un enlace a cada una.

## Usarlas

El agente elige la skill según lo que le pidas. También podés nombrarla, con `/drax-crud` en Claude Code o `$drax-crud` en Codex.

| Si querés… | Skill |
| --- | --- |
| Crear una entidad | `drax-arch` y después `drax-crud` |
| Cambiar un listado, un formulario o su lógica | `drax-crud` |
| Proteger una ruta o definir permisos | `drax-identity` |
| Adjuntar archivos | `drax-media` |
| Mostrar métricas | `drax-dashboard` |
| Sumar un asistente a tu aplicación | `drax-ai` |
| Probar services, endpoints o la aplicación completa | `drax-test-crud-services`, `drax-test-crud-endpoints`, `drax-test-e2e` |

Hay una skill por módulo, con el nombre `drax-` seguido del módulo.

## Pedir bien

Da mejor resultado describir **el comportamiento** que la implementación:

> Agregá a productos un campo "vencimiento". Mostralo en el listado, permití filtrar por rango y no dejes guardar una fecha pasada.

El agente sabe que eso son un campo, un filtro y una validación en el esquema, y no un componente nuevo.

::: warning Revisá estos dos puntos
Que las entidades nuevas se creen con [Arch](/modules/arch/) y que no se ejecute `copy:force`, porque pisa personalizaciones.
:::

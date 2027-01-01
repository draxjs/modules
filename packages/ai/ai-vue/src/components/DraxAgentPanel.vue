<script setup lang="ts">
import {useDraxAgent} from '../composables'
import DraxAgent from './DraxAgent.vue'
import DraxAgentExpress from './DraxAgentExpress.vue'

// Owns the conversation, so it survives switching between the full, minimized and Express views.
const props = withDefaults(defineProps<{
  mode?: 'agent' | 'express'
  minimized?: boolean
  initialAgentIdentifier?: string
  allowManualSelection?: boolean
  showResolvedAgent?: boolean
  welcomeMessage?: string
  newSessionMessage?: string
}>(), {
  mode: 'agent',
  minimized: false,
  allowManualSelection: true,
  showResolvedAgent: false,
})

const chat = useDraxAgent(props)
</script>

<template>
  <DraxAgent
    v-if="minimized || mode === 'agent'"
    :chat="chat"
    :show-title="false"
    :compact="minimized"
    :show-resolved-agent="showResolvedAgent"
  />

  <DraxAgentExpress
    v-else
    :chat="chat"
    :allow-navigation-toggle="true"
    :show-resolved-agent="showResolvedAgent"
  />
</template>

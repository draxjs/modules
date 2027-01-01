<script setup lang="ts">
defineProps<{pasos: {titulo: string, texto?: string}[]}>()
</script>

<template>
  <ol class="flujo">
    <li v-for="paso in pasos" :key="paso.titulo">
      <strong>{{ paso.titulo }}</strong>
      <span v-if="paso.texto">{{ paso.texto }}</span>
    </li>
  </ol>
</template>

<style scoped>
.flujo {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(122px, 1fr));
  gap: 10px;
  margin: 20px 0;
  padding: 0;
  list-style: none;
  counter-reset: paso;
}

.flujo li {
  margin: 0;
  padding: 10px 12px 12px;
  border: 1px solid var(--vp-c-divider);
  border-top: 2px solid var(--vp-c-brand-1);
  border-radius: 6px;
  background: var(--vp-c-bg-soft);
  counter-increment: paso;
}

.flujo li::before {
  color: var(--vp-c-brand-1);
  font-size: 13px;
  font-weight: 600;
  content: counter(paso);
}

.flujo strong {
  display: block;
  font-size: 14px;
  line-height: 1.4;
}

.flujo span {
  display: block;
  margin-top: 4px;
  color: var(--vp-c-text-2);
  font-size: 13px;
  line-height: 1.45;
}
</style>

<script setup lang="ts">
import {withBase} from 'vitepress'
import {grupos} from '../../modulos'
</script>

<template>
  <div class="mapa">
    <section v-for="grupo in grupos" :key="grupo.titulo">
      <h3>{{ grupo.titulo }}</h3>
      <p>{{ grupo.texto }}</p>
      <div class="tarjetas">
        <a v-for="modulo in grupo.modulos" :key="modulo.id" :href="withBase(`/modules/${modulo.id}/`)">
          <strong>{{ modulo.nombre }}</strong>
          <span>{{ modulo.texto }}</span>
        </a>
      </div>
    </section>
  </div>
</template>

<style scoped>
.mapa section {
  margin: 32px 0;
}

.mapa h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.mapa p {
  margin: 4px 0 14px;
  color: var(--vp-c-text-2);
}

.tarjetas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 12px;
}

.tarjetas a {
  display: block;
  padding: 14px 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  color: var(--vp-c-text-1);
  font-weight: 400;
  text-decoration: none;
  transition: border-color .2s;
}

.tarjetas a:hover {
  border-color: var(--vp-c-brand-1);
}

.tarjetas strong {
  display: block;
  color: var(--vp-c-brand-1);
}

.tarjetas span {
  display: block;
  margin-top: 4px;
  color: var(--vp-c-text-2);
  font-size: 14px;
  line-height: 1.5;
}
</style>

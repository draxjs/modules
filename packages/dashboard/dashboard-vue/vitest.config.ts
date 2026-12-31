import {fileURLToPath} from 'node:url'
import {defineConfig} from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
    plugins: [vue()],
    test: {
        environment: 'jsdom',
        css: false,
        server: {deps: {inline: ['vuetify']}},
        include: ['test/**/*.test.ts'],
        root: fileURLToPath(new URL('./', import.meta.url))
    }
})

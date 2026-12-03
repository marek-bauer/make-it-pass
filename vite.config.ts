import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/make-it-pass/' : '/',
  oxc: {
    decorator: { legacy: true },
    typescript: {
      experimentalDecorators: true,
      useDefineForClassFields: false,
    },
  },
}))

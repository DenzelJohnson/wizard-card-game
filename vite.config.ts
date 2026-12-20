import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/wizard-card-game/' : '/',
  plugins: [react()],
  // Keep the trained weights and decision engine cacheable across UI releases.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'opponents', test: /\/src\/ai\/engine\// }] },
      },
    },
  },
}));

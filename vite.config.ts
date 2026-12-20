import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/wizard-card-game/' : '/',
  plugins: [react()],
  // Keep the trained weights and decision engine cacheable across UI releases.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'league', test: /\/src\/ai\/engine\/league-.*\.json$/, priority: 10 },
            { name: 'specialists', test: /\/research\/weights\/roles\.json$/, priority: 10 },
            { name: 'amazo', test: /\/research\/weights\/amazo\.json$/, priority: 10 },
            { name: 'amazo-2', test: /\/research\/weights\/amazo-2\.json$/, priority: 10 },
            { name: 'selector', test: /\/research\/weights\/selector\.json$/, priority: 10 },
            { name: 'opponents', test: /\/(src\/ai\/engine|research|reports)\// },
          ],
        },
      },
    },
  },
}));

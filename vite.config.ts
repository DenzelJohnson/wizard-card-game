import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/wizard-card-game/' : '/',
  plugins: [react()],
  // Load the full decision engine in the analysis worker only if the leader
  // has no dedicated build exposing its search scores.
  worker: { format: 'es' },
  // Keep React, the trained weights and the decision engine cacheable across UI releases.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /\/node_modules\/(react|react-dom|scheduler)\// },
            { name: 'league', test: /\/src\/ai\/engine\/league-.*\.json$/, priority: 10 },
            { name: 'specialists', test: /\/research\/weights\/roles\.json$/, priority: 10 },
            { name: 'amazo', test: /\/research\/weights\/amazo\.json$/, priority: 10 },
            { name: 'amazo-2', test: /\/research\/weights\/amazo-2\.json$/, priority: 10 },
            { name: 'meruem', test: /\/research\/weights\/cell\.json$/, priority: 10 },
            { name: 'selector', test: /\/research\/weights\/selector\.json$/, priority: 10 },
            { name: 'ascent', test: /\/research\/(ascent\/.*\.wasm|weights\/ascent\.json)/, priority: 10 },
            { name: 'opponents', test: /\/(src\/ai\/engine|research|reports)\// },
          ],
        },
      },
    },
  },
}));

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { contentPolicy } from './scripts/content-policy.mjs';

export default defineConfig(({ mode }) => ({
  plugins: [react(), {
    name: 'deployment-content-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler() {
        const policy = contentPolicy({...loadEnv(mode,process.cwd(),'VITE_'),...process.env});
        return [{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:policy},injectTo:'head-prepend'}];
      }
    }
  }],
  server: { port: 5173 }
}));

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { aiApi } from './server/ai';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    // GitHub Pages: ตั้ง BASE_PATH=/ชื่อ-repo/ ตอน build (ดู .github/workflows/pages.yml)
    base: process.env.BASE_PATH ?? '/',
    plugins: [react(), aiApi(env)],
    optimizeDeps: { exclude: ['@imgly/background-removal'] },
  };
});

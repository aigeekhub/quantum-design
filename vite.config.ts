import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      base: '/quantum/',
      server: {
        port: 3000,
        host: '0.0.0.0',
        proxy: {
          '/proxy/openai': {
            target: 'https://api.openai.com',
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/proxy\/openai/, '')
          },
          '/proxy/claude': {
            target: 'https://api.anthropic.com',
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/proxy\/claude/, '')
          },
          '/proxy/grok': {
            target: 'https://api.x.ai',
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/proxy\/grok/, '')
          },
          '/proxy/openrouter': {
            target: 'https://openrouter.ai',
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/proxy\/openrouter/, '')
          },
          '/proxy/gemini': {
            target: 'https://generativelanguage.googleapis.com',
            changeOrigin: true,
            rewrite: (path) => path.replace(/^\/proxy\/gemini/, '')
          }
        }
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});

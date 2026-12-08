// ESLint flat config: Next.js recommended rules + Core Web Vitals + TypeScript.
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Omitting a property with rest destructuring (`const { a, ...rest } = obj`) is intentional.
      '@typescript-eslint/no-unused-vars': ['warn', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
    },
  },
  globalIgnores(['.next/**', 'out/**', 'node_modules/**', 'src/generated/**', 'public/pdfjs/**', 'next-env.d.ts']),
]);

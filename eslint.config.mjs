import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Tests mutate raw JSON fixtures; typing every fixture shape would add noise, not safety.
  { files: ['tests/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
  globalIgnores(['.next/**', 'out/**', '.preview/**', 'test-results/**', 'playwright-report/**', 'next-env.d.ts']),
]);

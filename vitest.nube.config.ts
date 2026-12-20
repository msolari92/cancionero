import { defineConfig } from 'vitest/config';

// Pruebas que necesitan el simulador de Firebase (y Java): npm run test:nube
export default defineConfig({
  test: { include: ['tests/nube/*.nube.ts'], fileParallelism: false, testTimeout: 30_000, hookTimeout: 30_000 },
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.{test,spec}.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.ts'],
      // index.ts solo re-exporta modulos; IBandeja.ts solo declara tipos (no genera codigo)
      exclude: ['src/index.ts', 'src/domain/bandejas/IBandeja.ts'],
      // La catedra exige cobertura minima del 90 %: el CI falla si no se alcanza
      thresholds: {
        statements: 90,
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
  },
});

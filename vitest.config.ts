import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // browser-only tests run under vitest.browser.config.ts (npm run test:browser)
    exclude: [...configDefaults.exclude, 'tests/browser/**'],
    setupFiles: ['tests/setup/data.ts', 'tests/setup/engine.ts'],
  },
});

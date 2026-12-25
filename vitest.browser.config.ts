/**
 * Browser test run (npm run test:browser): tests/browser/*.browser.test.ts in Chromium, Firefox and
 * WebKit through Playwright. Kept apart from vitest.config.ts so the Node run is unchanged.
 * Pick one browser with: npx vitest run -c vitest.browser.config.ts --project=chromium
 */
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  test: {
    include: ['tests/browser/**/*.browser.test.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      screenshotFailures: false,
      instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
    },
  },
});

import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
  testDir:'./tests',testMatch:'**/*.spec.ts',workers:1,timeout:60000,
  use:{actionTimeout:10000,baseURL:process.env.DEMO_URL??'http://127.0.0.1:5173',trace:'retain-on-failure'},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}},{name:'mobile',use:{...devices['iPhone 13'],defaultBrowserType:'chromium'}}],
  webServer:process.env.DEMO_URL?undefined:[
    {command:'PGDATA_LOCAL=memory:// npm run api',url:'http://127.0.0.1:3001/api/health',reuseExistingServer:!process.env.CI,timeout:60000},
    {command:'npm run dev',url:'http://127.0.0.1:5173',reuseExistingServer:!process.env.CI,timeout:60000}
  ]
});

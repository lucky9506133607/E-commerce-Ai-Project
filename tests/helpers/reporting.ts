import fs from 'fs';
import path from 'path';
import { TestInfo } from '@playwright/test';

export async function saveBugReport(testInfo: TestInfo, details: { steps: string; error?: string }) {
  const reportsDir = path.join(process.cwd(), 'reports');
  if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir);

  const filename = `${testInfo.title.replace(/\s+/g, '_')}_${Date.now()}.json`;
  const payload = {
    title: testInfo.title,
    location: testInfo.location,
    duration: testInfo.duration,
    status: testInfo.status,
    ...details,
  };
  fs.writeFileSync(path.join(reportsDir, filename), JSON.stringify(payload, null, 2));
}

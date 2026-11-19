import { run } from './lib.mjs';

const [who, ...paths] = process.argv.slice(2);

await run(`explore-${who}`, { video: false, viewport: who === 'driver' ? { width: 390, height: 844 } : undefined, mobile: who === 'driver' }, async ({ page, login, goto, snapshot, shot }) => {
  if (who !== 'anon') await login(who);
  for (const p of paths) {
    await goto(p);
    await page.waitForTimeout(1200);
    const label = p.replace(/[^a-z0-9]+/gi, '_');
    await shot(label, p);
    const y = await snapshot(label);
    console.log(`==== ${p}\n${y.slice(0, 6000)}`);
  }
});

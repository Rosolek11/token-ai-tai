const { test, expect } = require('@playwright/test');

test('homepage starts its animations and remembers an explicit pause', async ({page, baseURL}) => {
  await page.route(url => url.origin !== baseURL, route => route.abort());
  await page.goto('/');
  const sweep = page.locator('.orbit-sweep');
  await expect(page.locator('#hero-title')).toHaveCSS('opacity', '1');
  await expect(sweep).toHaveCSS('animation-duration', '8s');
  await expect(sweep).toHaveCSS('animation-iteration-count', 'infinite');
  await expect(sweep).toHaveCSS('animation-play-state', 'running');
  await expect.poll(() => sweep.evaluate(element => element.getAnimations()[0]?.currentTime || 0)).toBeGreaterThan(0);

  await page.getByRole('button', {name:'Pause animations'}).click();
  await expect(sweep).toHaveCSS('animation-play-state', 'paused');
  await page.goto('/analysis');
  await page.goBack();
  await expect(sweep).toHaveCSS('animation-play-state', 'paused');
  await page.getByRole('button', {name:'Resume animations'}).click();
  await expect(sweep).toHaveCSS('animation-play-state', 'running');
});

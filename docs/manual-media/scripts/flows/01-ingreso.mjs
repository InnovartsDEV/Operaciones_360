import { run, accounts } from '../lib.mjs';

await run('01-ingreso', {}, async ({ page, goto, shot }) => {
  await goto('/login');
  await shot('login', 'Pantalla de inicio de sesión de Bioger 360.', page.getByRole('heading', { name: 'Iniciar sesión' }).locator('..').locator('..'));
  await page.getByRole('textbox', { name: 'Usuario o correo electrónico' }).pressSequentially(accounts.comercial.email, { delay: 35 });
  await page.getByRole('textbox', { name: 'Contraseña' }).pressSequentially('••••••••••', { delay: 35 });
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(accounts.comercial.password);
  await shot('login-lleno', 'Escribe tu correo o usuario y tu contraseña, y pulsa Iniciar sesión.', page.getByRole('button', { name: 'Iniciar sesión' }));
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.getByRole('row').nth(2).waitFor({ timeout: 30000 });
  await page.getByRole('textbox', { name: /Buscar por nombre, código o documento/ }).fill('Industrias Verdes');
  await page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first().waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length <= 2, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await shot('inicio', 'Al entrar llegas a tu primera pantalla permitida. A la izquierda está el menú, que solo muestra lo que tu rol puede usar.', page.locator('[data-sidebar="sidebar"]').first());
  await page.getByRole('button', { name: new RegExp(accounts.comercial.name) }).first().click();
  await page.waitForTimeout(600);
  await shot('menu-usuario', 'El menú de tu usuario (abajo a la izquierda) tiene Seguridad y Cerrar sesión.', page.getByRole('menu').first());
  await page.keyboard.press('Escape');
  await goto('/settings/security');
  await shot('seguridad', 'En Seguridad cambias tu contraseña y activas la verificación en dos pasos.', page.getByRole('main').last());
});

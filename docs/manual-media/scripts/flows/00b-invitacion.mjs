import { randomBytes } from 'node:crypto';
import { run, accounts } from '../lib.mjs';
import { clearMail, waitMail, firstLink, showMail } from '../maildev.mjs';

const STOP = process.env.STOP ?? 'end';
const NUEVO = {
  code: 'C-PACIFICO',
  documentNumber: '900333444',
  name: 'Plásticos del Pacífico S.A.S.',
  phone: '3164447788',
  contact: 'Andrés Mejía',
  email: 'compras.pacifico@example.com',
  address: 'Calle 10 # 4-25, Buenaventura',
  city: 'Buenaventura',
  department: 'Valle del Cauca',
};
const password = `Bg-${randomBytes(6).toString('hex')}!9`;

await clearMail();

let resetLink;

await run('00b-invitacion', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('comercial');
  await goto('/clients');
  await page.getByRole('row').nth(2).waitFor({ timeout: 120000 });
  const search = page.getByRole('textbox', { name: /Buscar por nombre, código o documento/ });
  await search.fill('Industrias Verdes');
  await page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first().waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length <= 2, null, { timeout: 60000 });
  await shot('clientes', 'El comercial abre Clientes y pulsa Crear cliente.', page.getByRole('button', { name: 'Crear cliente' }));
  await page.getByRole('button', { name: 'Crear cliente' }).click();
  const dlg = page.getByRole('dialog', { name: 'Crear cliente' });
  await dlg.waitFor();
  if (STOP === 'form') return void (await snapshot('form'));
  const type = async (id, value) => dlg.locator(`#${id}`).pressSequentially(value, { delay: 20 });
  await type('client-code', NUEVO.code);
  await type('client-document', NUEVO.documentNumber);
  await type('client-name', NUEVO.name);
  await type('client-phone', NUEVO.phone);
  await type('client-contact', NUEVO.contact);
  await type('client-email', NUEVO.email);
  await type('client-address', NUEVO.address);
  await type('client-city', NUEVO.city);
  await type('client-deparment', NUEVO.department);
  await dlg.locator('#client-email').scrollIntoViewIfNeeded();
  await shot('crear-cliente', 'Llena los datos del cliente. El Correo de inicio de sesión es el que usará el cliente para entrar al portal.', dlg.locator('#client-email').locator('..'));
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await dlg.waitFor({ state: 'detached', timeout: 30000 });
  await search.fill(NUEVO.documentNumber);
  const row = page.getByRole('row', { name: /Plásticos del Pacífico/ }).first();
  await row.waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length <= 2, null, { timeout: 60000 });
  await row.getByRole('button', { name: 'Acciones del cliente' }).click();
  await page.waitForTimeout(500);
  if (!(await page.getByRole('menuitem', { name: 'Dar acceso al portal' }).count())) {
    await page.keyboard.press('Escape');
    await row.getByRole('button', { name: 'Acciones del cliente' }).click();
    await page.waitForTimeout(500);
  }
  if (STOP === 'menu') return void (await snapshot('menu'));
  await shot('menu-acceso', 'En la fila del cliente, abre el menú de acciones y elige Dar acceso al portal.', page.getByRole('menuitem', { name: 'Dar acceso al portal' }));
  await page.getByRole('menuitem', { name: 'Dar acceso al portal' }).click();
  const confirm = page.getByRole('alertdialog');
  await confirm.waitFor();
  await shot('confirmar-acceso', 'Confirma con Dar acceso. El cliente recibe un correo para crear su contraseña.', confirm);
  await confirm.getByRole('button', { name: 'Dar acceso' }).click();
  await confirm.waitFor({ state: 'detached', timeout: 30000 });
  const mail = await waitMail(NUEVO.email);
  resetLink = firstLink(mail, /reset-password/);
  await showMail(page, mail);
  await shot('correo', 'Al cliente le llega la invitación de Bioger 360. Pulsa el botón para crear su contraseña.', page.locator('a[href*="reset-password"]').first());
});

await run('00b-invitacion-cliente', {}, async ({ page, goto, shot, snapshot }) => {
  await page.goto(resetLink);
  await page.getByRole('heading', { name: 'Nueva contraseña' }).waitFor({ timeout: 30000 });
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(password);
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill(password);
  if (STOP === 'reset') return void (await snapshot('reset'));
  await shot('nueva-contrasena', 'El enlace abre Nueva contraseña. El cliente escribe su contraseña dos veces y la guarda.', page.locator('form'));
  await page.locator('form').getByRole('button').last().click();
  await page.getByRole('heading', { name: 'Contraseña actualizada' }).waitFor({ timeout: 30000 });
  await shot('contrasena-lista', 'Contraseña creada. Ya puede iniciar sesión.', page.getByRole('heading', { name: 'Contraseña actualizada' }).locator('..'));
  await goto('/login');
  await page.getByRole('textbox', { name: 'Usuario o correo electrónico' }).pressSequentially(NUEVO.email, { delay: 25 });
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await shot('login', 'Entra con su correo de inicio de sesión y la contraseña que acaba de crear.', page.getByRole('button', { name: 'Iniciar sesión' }));
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL((u) => u.pathname.startsWith('/portal'), { timeout: 30000 });
  await page.getByRole('heading', { name: 'Mis solicitudes' }).waitFor({ timeout: 30000 });
  const nueva = page.getByRole('link', { name: /Nueva solicitud/ }).or(page.getByRole('button', { name: /Nueva solicitud/ })).first();
  await shot('portal', 'Llega a su portal. Desde Nueva solicitud de cotización pide su primer servicio (Flujo 2).', nueva);
});

if (STOP === 'end') {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { root } = await import('../api.mjs');
  const a = path.join(root, 'captures', '00b-invitacion');
  const b = path.join(root, 'captures', '00b-invitacion-cliente');
  const sa = JSON.parse(fs.readFileSync(path.join(a, 'steps.json'), 'utf8'));
  const sb = JSON.parse(fs.readFileSync(path.join(b, 'steps.json'), 'utf8'));
  let n = sa.steps.length;
  for (const s of sb.steps) {
    n += 1;
    const file = `${String(n).padStart(2, '0')}-${s.file.replace(/^\d+-/, '')}`;
    fs.copyFileSync(path.join(b, s.file), path.join(a, file));
    sa.steps.push({ ...s, file });
  }
  fs.writeFileSync(path.join(a, 'steps.json'), JSON.stringify(sa, null, 2));
  fs.copyFileSync(path.join(b, 'recording.webm'), path.join(a, 'recording-cliente.webm'));
  fs.rmSync(b, { recursive: true, force: true });
  console.log(`  [00b-invitacion] ${sa.steps.length} pasos`);
}

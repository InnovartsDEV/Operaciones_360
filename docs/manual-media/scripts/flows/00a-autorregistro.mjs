import { randomBytes } from 'node:crypto';
import { run } from '../lib.mjs';
import { clearMail, waitMail, firstLink, showMail } from '../maildev.mjs';

const STOP = process.env.STOP ?? 'end';
const NUEVO = {
  name: 'Reciclajes Andinos S.A.S.',
  documentNumber: '900111222',
  contact: 'Carolina Ruiz',
  email: 'registro.andinos@example.com',
  phone: '3105551234',
  address: 'Carrera 7 # 45-12, Bogotá',
};
const password = `Bg-${randomBytes(6).toString('hex')}!9`;

await clearMail();

await run('00a-autorregistro', {}, async ({ page, goto, shot, snapshot }) => {
  await goto('/login');
  await shot('login', 'En la pantalla de inicio, el cliente nuevo pulsa Registrarse como cliente.', page.getByRole('link', { name: 'Registrarse como cliente' }));
  await page.getByRole('link', { name: 'Registrarse como cliente' }).click();
  await page.getByRole('heading', { name: 'Registro de clientes' }).waitFor();
  if (STOP === 'form') return void (await snapshot('form'));
  const type = async (label, value) => page.getByLabel(label, { exact: true }).pressSequentially(value, { delay: 25 });
  await type('Razón social o nombre', NUEVO.name);
  await type('NIT o número de identificación', NUEVO.documentNumber);
  await type('Persona de contacto (opcional)', NUEVO.contact);
  await type('Correo electrónico', NUEVO.email);
  await type('Teléfono', NUEVO.phone);
  await type('Dirección', NUEVO.address);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByLabel('Confirmar contraseña', { exact: true }).fill(password);
  await shot('formulario', 'Completa sus datos: razón social, NIT, correo, teléfono, dirección y una contraseña. Luego pulsa Crear cuenta.', page.locator('form'));
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByRole('heading', { name: 'Revisa tu correo' }).waitFor({ timeout: 30000 });
  await shot('revisa-correo', 'El sistema le pide revisar su correo para verificar la cuenta.', page.getByRole('heading', { name: 'Revisa tu correo' }).locator('..'));
  const mail = await waitMail(NUEVO.email);
  const link = firstLink(mail, /verify-email/);
  await showMail(page, mail);
  await shot('correo', 'Le llega un correo de Bioger 360. Pulsa el botón para verificar su cuenta.', page.locator(`a[href*="verify-email"]`).first());
  await page.goto(link);
  await page.waitForURL((u) => u.pathname.startsWith('/portal'), { timeout: 30000 });
  await page.getByRole('heading', { name: 'Mis solicitudes' }).waitFor({ timeout: 30000 });
  if (STOP === 'portal') return void (await snapshot('portal'));
  const nueva = page.getByRole('link', { name: /Nueva solicitud/ }).or(page.getByRole('button', { name: /Nueva solicitud/ })).first();
  await shot('portal', 'Con la cuenta verificada entra directo a su portal. Desde Nueva solicitud de cotización pide su primer servicio.', nueva);
  await nueva.click();
  await page.getByRole('textbox', { name: 'RUT (número)' }).waitFor({ timeout: 30000 });
  await shot('nueva-solicitud', 'Se abre el asistente de 4 pasos (Flujo 2). Como es cliente nuevo, en el paso 2 debe cargar su RUT.', page.getByText(/no está verificado en SIESA\. Deberás cargar/));
});

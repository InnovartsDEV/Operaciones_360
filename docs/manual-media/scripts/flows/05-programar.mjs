import { run } from '../lib.mjs';

const STOP = process.env.STOP ?? 'end';

await run('05-programar', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('admin');
  await goto('/waste-requests');
  await page.getByRole('textbox', { name: 'Buscar por ID, Solicitante o Documento' }).fill('Industrias Verdes');
  await page.waitForTimeout(1500);
  const row = page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first();
  await row.waitFor();
  await shot('lista-pendiente', 'La solicitud aceptada aparece como Pendiente de programación.', row);
  await row.getByRole('button', { name: 'Acciones de la solicitud' }).click();
  await page.waitForTimeout(400);
  if (!(await page.getByRole('menu').count())) {
    await row.getByRole('button', { name: 'Acciones de la solicitud' }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('menuitem', { name: 'Programar' }).click();
  await page.waitForTimeout(1500);
  if (STOP === 'form') return void (await snapshot('form'));
  const dlg = page.getByRole('dialog', { name: 'Programar recolección' });
  const today = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' }).format(new Date()).replace(',', ',');
  await dlg.getByRole('button', { name: 'Fecha' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('gridcell', { name: new RegExp(today.split(' de ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
  await page.waitForTimeout(400);
  await dlg.getByRole('button', { name: 'Hora' }).click();
  await page.waitForTimeout(500);
  if (STOP === 'hora') return void (await snapshot('hora'));
  await page.getByRole('listbox', { name: 'Hora' }).getByRole('option', { name: String(Math.min(23, Number(new Intl.DateTimeFormat('es-CO', { hour: '2-digit', hour12: false, timeZone: 'America/Bogota' }).format(new Date())) + 2)).padStart(2, '0'), exact: true }).click();
  await page.getByRole('listbox', { name: 'Minutos' }).getByRole('option').first().click();
  await page.waitForTimeout(300);
  if (await page.getByRole('listbox', { name: 'Minutos' }).isVisible().catch(() => false)) {
    await dlg.getByRole('heading', { name: 'Programar recolección' }).click();
    await page.waitForTimeout(300);
  }
  await dlg.getByRole('combobox', { name: 'Vehículo' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('option', { name: /BGR360/ }).first().click();
  await page.waitForTimeout(800);
  if (STOP === 'veh') return void (await snapshot('veh'));
  await shot('formulario', 'Programar: por cada vehículo se eligen fecha, hora, vehículo y conductor. El sistema muestra la capacidad libre.', dlg);
  await dlg.getByRole('button', { name: /Confirmar 1 vehículo/ }).click();
  await page.waitForTimeout(3000);
  await goto('/waste-requests');
  await page.getByRole('textbox', { name: 'Buscar por ID, Solicitante o Documento' }).fill('Industrias Verdes');
  await page.waitForTimeout(1500);
  const after = page.getByRole('row', { name: /Industrias Verdes del Valle.*Programada|Programada.*Industrias Verdes del Valle/ }).first();
  await after.waitFor({ timeout: 60000 });
  await shot('programada', 'La solicitud queda Programada con su fecha y vehículo.', after);
  await goto('/route-schedule');
  await page.getByPlaceholder(/Placa, conductor/).fill('BGR360');
  await page.waitForTimeout(1200);
  await page.getByRole('row', { name: /BGR360/ }).first().waitFor({ timeout: 30000 }).catch(() => {});
  await shot('agenda', 'El servicio también aparece en Rutas › Programación con su fecha, hora, vehículo y conductor.', page.getByRole('row', { name: /BGR360|Industrias Verdes/ }).first());
  if (STOP === 'end') await snapshot('end');
});

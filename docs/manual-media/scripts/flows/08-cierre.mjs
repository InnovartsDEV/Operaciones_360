import { run } from '../lib.mjs';

const STOP = process.env.STOP ?? 'end';

await run('08-cierre', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('comercial');
  await goto('/waste-requests');
  await page.getByRole('textbox', { name: 'Buscar por ID, Solicitante o Documento' }).fill('Industrias Verdes');
  await page.waitForTimeout(1500);
  const row = page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first();
  await row.waitFor();
  await shot('en-ejecucion', 'Con el primer viaje pesado, la solicitud pasa a En ejecución y muestra el avance en kilos.', row);
  await row.getByRole('button', { name: 'Acciones de la solicitud' }).click();
  await page.waitForTimeout(400);
  if (!(await page.getByRole('menu').count())) {
    await row.getByRole('button', { name: 'Acciones de la solicitud' }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('menuitem', { name: 'Detalles' }).click();
  await page.waitForTimeout(1500);
  const dlg = page.getByRole('dialog').first();
  if (STOP === 'detail') return void (await snapshot('detail'));
  await shot('detalle-avance', 'El detalle muestra el estado de la solicitud y sus datos. Desde Acciones se cambia el estado.', dlg);
  await dlg.getByRole('button', { name: 'Acciones' }).click();
  await page.waitForTimeout(500);
  if (STOP === 'acciones') return void (await snapshot('acciones'));
  await page.getByRole('menuitem', { name: 'Cambiar estado' }).click();
  await page.waitForTimeout(700);
  const st = page.getByRole('dialog', { name: 'Cambiar estado' });
  await st.getByRole('combobox').first().click();
  await page.waitForTimeout(400);
  if (STOP === 'opciones') return void (await snapshot('opciones'));
  await page.getByRole('option', { name: /Cerrada/i }).first().click();
  await st.getByRole('textbox').last().fill('Servicio completado: 6.025 kg recibidos en planta.');
  await shot('cerrar', 'Para cerrar, el comercial cambia el estado a Cerrada y escribe el motivo. El cierre nunca es automático.', st);
  await st.getByRole('button', { name: /Guardar|Cambiar estado|Confirmar/ }).last().click();
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape').catch(() => {});
  await goto('/waste-requests');
  await page.getByRole('textbox', { name: 'Buscar por ID, Solicitante o Documento' }).fill('Industrias Verdes');
  await page.waitForTimeout(1500);
  const after = page.getByRole('row', { name: /Industrias Verdes del Valle.*Cerrada|Cerrada.*Industrias Verdes del Valle/ }).first();
  await after.waitFor({ timeout: 60000 });
  await shot('cerrada', 'La solicitud queda Cerrada; el cliente lo ve en la línea de tiempo de su portal.', after);
  if (STOP === 'end') await snapshot('end');
});

import { run } from '../lib.mjs';

const STOP = process.env.STOP ?? 'end';

await run('03-comercial-cotiza', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('comercial');
  await goto('/waste-requests');
  await page.getByRole('textbox', { name: 'Buscar por ID, Solicitante o Documento' }).fill('Industrias Verdes');
  await page.waitForTimeout(1500);
  const row = page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first();
  await row.waitFor();
  const blocked = /Bloqueada/.test(await row.innerText());
  await shot('lista', 'El comercial abre Solicitudes y encuentra la solicitud nueva del cliente.', row);
  await row.getByRole('button', { name: 'Acciones de la solicitud' }).click();
  await page.waitForTimeout(400);
  if (!(await page.getByRole('menu').count())) {
    await row.getByRole('button', { name: 'Acciones de la solicitud' }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('menuitem', { name: 'Detalles' }).click();
  await page.waitForTimeout(1000);
  const dlg = page.getByRole('dialog').first();
  await shot('detalle', 'El detalle muestra el estado, el motivo y los datos de la solicitud en pestañas.', dlg);
  await dlg.getByRole('tab', { name: 'Residuo' }).click();
  await shot('detalle-residuo', 'En la pestaña Residuo se ven el residuo, la cantidad, el tratamiento y la tarifa.', dlg);

  if (blocked) {
    await dlg.getByRole('button', { name: 'Acciones' }).click();
    await page.waitForTimeout(500);
    await page.getByRole('menuitem', { name: 'Cambiar estado' }).click();
    await page.waitForTimeout(700);
    const st = page.getByRole('dialog', { name: 'Cambiar estado' });
    await st.getByRole('combobox').first().click();
    await page.waitForTimeout(400);
    await page.getByRole('option', { name: /Pendiente de cotizar/i }).first().click();
    await st.getByRole('textbox').last().fill('Cliente verificado por el área comercial; Siesa no respondió al crear la solicitud.');
    await shot('cambiar-estado', 'Con Acciones › Cambiar estado se pasa a Pendiente de cotizar, escribiendo el motivo.', st);
    await st.getByRole('button', { name: /Guardar|Cambiar estado|Confirmar/ }).last().click();
    await page.waitForTimeout(1500);
  }

  await dlg.getByRole('button', { name: 'Acciones' }).click();
  await page.waitForTimeout(500);
  if (STOP === 'acciones2') return void (await snapshot('acciones2'));
  await page.getByRole('menuitem', { name: 'Generar cotización' }).click();
  await page.waitForTimeout(1500);
  if (STOP === 'quote') return void (await snapshot('quote'));
  const q = page.getByRole('dialog', { name: 'Generar cotización' });
  await shot('cotizacion-tarifas', 'Generar cotización: el sistema trae los precios del residuo y del transporte y calcula el total.', q.getByRole('group').first());
  await q.getByRole('spinbutton', { name: 'Duración (meses)' }).fill('12');
  await q.getByRole('textbox', { name: 'Fecha de terminación' }).fill('2027-11-17');
  await q.getByRole('textbox', { name: 'Observaciones (opcional)' }).fill('Incluye recolección en la planta de Acopi y disposición en celda autorizada.');
  await q.getByRole('textbox', { name: 'Observaciones (opcional)' }).scrollIntoViewIfNeeded();
  await shot('cotizacion-contrato', 'Abajo se completan los datos del contrato: representante legal, duración y fechas de vigencia.', q.getByText('Datos del contrato', { exact: true }).locator('..'));
  await q.getByRole('button', { name: 'Previsualizar' }).click();
  await page.waitForTimeout(6000);
  if (STOP === 'preview') return void (await snapshot('preview'));
  const rv = page.getByRole('dialog', { name: 'Revisar cotización' });
  await rv.waitFor();
  await rv.locator('canvas, iframe, embed, object').first().waitFor({ timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(4000);
  await shot('revisar-cotizacion', 'Previsualizar muestra el PDF de la cotización tal como lo verá el cliente.', rv);
  await rv.getByRole('tab', { name: 'Contrato' }).click();
  await rv.locator('canvas, iframe, embed, object').first().waitFor({ timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(4000);
  await shot('revisar-contrato', 'En la pestaña Contrato se revisa el contrato generado con los datos del cliente.', rv);
  await rv.getByRole('button', { name: 'Enviar al cliente' }).click();
  await page.waitForTimeout(8000);
  await page.keyboard.press('Escape').catch(() => {});
  await goto('/waste-requests');
  await page.getByRole('textbox', { name: 'Buscar por ID, Solicitante o Documento' }).fill('Industrias Verdes');
  await page.waitForTimeout(1500);
  const after = page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first();
  await after.waitFor();
  await shot('cotizada', 'Al enviarla, la solicitud pasa a Cotizada y el cliente recibe un correo con el enlace.', after);
  if (STOP === 'end') await snapshot('end');
});

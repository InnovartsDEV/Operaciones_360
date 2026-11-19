import { run, fixture, MOBILE } from '../lib.mjs';

const STOP = process.env.STOP ?? 'end';

await run('06-conductor', { viewport: MOBILE, mobile: true }, async ({ page, login, goto, shot, snapshot }) => {
  await login('driver');
  await goto('/conductor/hoy');
  const card = page.getByRole('link', { name: /Industrias Verdes del Valle/ }).first();
  await card.waitFor();
  await shot('hoy', 'El conductor abre la app en el celular y ve sus servicios de hoy.', card);
  await card.click();
  await page.waitForTimeout(1500);
  const serviceUrl = page.url();
  await shot('servicio', 'El detalle dice dónde recoger, a qué celda llevar el residuo y en qué paso va el servicio.', page.getByRole('region', { name: 'Recoger en' }));
  const confirmar = page.getByRole('button', { name: 'Confirmar tripulación' });
  if (await confirmar.count()) {
    await confirmar.click();
    await page.waitForTimeout(1500);
  }

  await goto('/conductor/vehiculo');
  const salida = page.getByRole('region', { name: 'Salida de hoy' });
  if (await salida.getByRole('button', { name: 'Confirmar y salir a ruta' }).count()) {
    for (const name of ['Documentos al día', 'Mantenimiento verificado', 'Combustible completo', 'Kit de seguridad revisado']) {
      await salida.getByRole('checkbox', { name }).check();
    }
    await shot('salida', 'Antes de salir revisa el vehículo en Mi vehículo y confirma la salida a ruta.', salida);
    await salida.getByRole('button', { name: 'Confirmar y salir a ruta' }).click();
    await page.waitForTimeout(2000);
  }

  await page.goto(serviceUrl);
  await page.waitForTimeout(1500);
  const steps = [
    ['Iniciar ruta', 'iniciar-ruta', 'Iniciar ruta avisa que el vehículo va en camino; el cliente lo ve en su portal.'],
    ['Marcar llegada al cliente', 'llegada', 'Al llegar a la dirección del cliente marca la llegada.'],
    ['Iniciar recolección', 'recoleccion', 'Iniciar recolección abre el registro de lo que se carga.'],
  ];
  for (const [name, file, caption] of steps) {
    const b = page.getByRole('button', { name, exact: true });
    if (await b.count()) {
      await shot(file, caption, b);
      await b.click();
      await page.waitForTimeout(2000);
    }
  }
  const dlg = page.getByRole('dialog', { name: 'Registro de recolección' });
  if (!(await dlg.count())) {
    const again = page.getByRole('button', { name: /Registrar recolección|Iniciar recolección/ });
    if (await again.count()) await again.first().click();
  }
  await dlg.waitFor();
  await dlg.getByRole('spinbutton', { name: 'Cantidad' }).fill('6000');
  await dlg.getByRole('combobox', { name: 'Unidad de medida' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('option', { name: /Kilogramo/i }).first().click();
  await dlg.getByRole('textbox', { name: 'Número de manifiesto' }).fill('MAN-2026-1187');
  await dlg.locator('input[type=file]').last().setInputFiles(fixture('evidencia.png'));
  await page.waitForTimeout(1500);
  await shot('registro', 'Registra el residuo, la cantidad, el número de manifiesto y una foto de evidencia.', dlg);
  if (STOP === 'beforeconfirm') return void (await snapshot('beforeconfirm'));
  await dlg.getByRole('button', { name: 'Confirmar recolección' }).click();
  await page.waitForTimeout(3000);
  await shot('recolectado', 'Al confirmar, el servicio queda listo para el pesaje en planta y el cliente recibe el aviso.', page.getByRole('region', { name: 'Línea de tiempo' }));
  if (STOP === 'end') await snapshot('end');
  if (STOP === 'walk') {
    for (let i = 0; i < 5; i++) {
      if (await page.getByRole('dialog').count()) {
        await snapshot(`walk-dialog-${i}`);
        console.log('DIALOG at', i);
        return;
      }
      const btns = page.locator('main button:visible').filter({ hasNotText: /^$/ });
      const names = (await btns.allInnerTexts()).map((t) => t.trim()).filter(Boolean);
      console.log(i, JSON.stringify(names));
      if (!names.length) return void (await snapshot(`walk-${i}`));
      await page.getByRole('button', { name: names[names.length - 1] }).last().click();
      await page.waitForTimeout(2000);
    }
    return;
  }
});

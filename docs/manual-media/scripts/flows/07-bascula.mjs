import { run } from '../lib.mjs';

const STOP = process.env.STOP ?? 'end';

await run('07-bascula', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('admin');
  await goto('/weighing');
  const consulta = page.getByRole('search', { name: 'Consultar placa' });
  if (process.env.SKIPLLENO) { await page.waitForTimeout(500); } else {
  await consulta.getByRole('textbox').fill('BGR360');
  await consulta.getByRole('button', { name: 'Consultar' }).click();
  await page.waitForTimeout(2000);
  if (STOP === 'placa') return void (await snapshot('placa'));
  const info = page.getByRole('dialog', { name: /Consulta de placa/ });
  await shot('consulta-placa', 'En Básculas y pesaje se consulta la placa: aparecen el vehículo, su tara y los servicios pendientes de pesaje.', info);
  await info.getByRole('button', { name: 'Registrar pesaje lleno' }).click();
  await page.waitForTimeout(1500);
  if (STOP === 'lleno') return void (await snapshot('lleno'));
  const lleno = page.getByRole('dialog', { name: 'Registrar pesaje lleno' });
  await lleno.getByRole('combobox', { name: 'Báscula de entrada' }).click();
  await page.waitForTimeout(400);
  await page.getByRole('option', { name: /00025/ }).first().click();
  await lleno.getByRole('textbox', { name: 'Peso lleno' }).fill('14240');
  await lleno.getByRole('textbox', { name: 'Observaciones (opcional)' }).fill('Ingreso sin novedad.');
  await shot('pesaje-lleno', 'Registrar pesaje lleno: elige la báscula, digita el peso del vehículo cargado y confirma generador y tratamiento.', lleno.getByRole('group', { name: 'Báscula y peso' }));
  await lleno.getByRole('button', { name: 'Registrar pesaje lleno' }).click();
  await page.waitForTimeout(3000);
  if (STOP === 'post-lleno') return void (await snapshot('post-lleno'));
  }
  await page.getByRole('searchbox', { name: 'Buscar registro' }).fill('BGR360');
  await page.waitForTimeout(1500);
  const row = page.getByRole('row', { name: /Acciones del viaje BGR360/ }).first();
  await shot('en-planta', 'El viaje queda En planta, esperando la descarga en la celda.', row);
  const menu = async (item) => {
    await row.getByRole('button', { name: /Acciones del viaje/ }).click();
    await page.waitForTimeout(400);
    if (!(await page.getByRole('menu').count())) {
      await row.getByRole('button', { name: /Acciones del viaje/ }).click();
      await page.waitForTimeout(400);
    }
    if (STOP === `menu-${item}`) return void (await snapshot(`menu-${item}`));
    const mi = page.getByRole('menuitem', { name: item });
    if (!(await mi.count())) {
      await page.keyboard.press('Escape');
      return false;
    }
    await mi.click();
    await page.waitForTimeout(1200);
    return true;
  };
  if (await menu('Confirmar descarga')) {
    if (STOP === 'descarga') return void (await snapshot('descarga'));
    const desc = page.getByRole('alertdialog');
    await shot('confirmar-descarga', 'Cuando el vehículo descarga en la celda, se confirma la descarga (si no lo hizo el conductor).', desc);
    await desc.getByRole('button', { name: 'Confirmar descarga' }).click();
    await page.waitForTimeout(2500);
  }
  await menu('Registrar pesaje vacío');
  if (STOP === 'vacio') return void (await snapshot('vacio'));
  const vacio = page.getByRole('dialog', { name: 'Registrar pesaje vacío' });
  await vacio.getByRole('textbox', { name: 'Peso vacío' }).fill('8215');
  await page.waitForTimeout(500);
  await shot('pesaje-vacio', 'Registrar pesaje vacío: digita el peso del vehículo vacío y el sistema calcula el peso neto.', vacio);
  await vacio.getByRole('button', { name: 'Registrar pesaje vacío' }).click();
  await page.waitForTimeout(3000);
  await page.keyboard.press('Escape').catch(() => {});
  await goto('/weighing');
  await page.getByRole('searchbox', { name: 'Buscar registro' }).fill('BGR360');
  await page.waitForTimeout(1500);
  const done = page.getByRole('row', { name: /Acciones del viaje BGR360/ }).first();
  await done.waitFor();
  await shot('finalizado', 'El viaje queda Finalizado con su peso de entrada, de salida y el neto.', done);
  if (STOP === 'menu-final') {
    await done.getByRole('button', { name: /Acciones del viaje/ }).click();
    await page.waitForTimeout(500);
    return void (await snapshot('menu-final'));
  }
  await done.getByRole('button', { name: /Acciones del viaje/ }).click();
  await page.waitForTimeout(400);
  if (!(await page.getByRole('menu').count())) {
    await done.getByRole('button', { name: /Acciones del viaje/ }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('menuitem', { name: 'Ver detalle' }).click();
  await page.waitForTimeout(2000);
  await shot('detalle-pesaje', 'Ver detalle muestra el pesaje completo y las fotos de la recolección. Desde el menú se descargan los tiquetes.', page.getByRole('dialog').first());
  if (STOP === 'end') await snapshot('end');
});

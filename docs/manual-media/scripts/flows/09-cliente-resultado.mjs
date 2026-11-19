import { run } from '../lib.mjs';

await run('09-cliente-resultado', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('client');
  await goto('/portal');
  const row = page.getByRole('row', { name: /PAB-/ }).first();
  await row.waitFor();
  await row.getByRole('button', { name: /Acciones de la solicitud/ }).click();
  await page.waitForTimeout(400);
  if (!(await page.getByRole('menu').count())) {
    await row.getByRole('button', { name: /Acciones de la solicitud/ }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('menuitem', { name: 'Ver detalle' }).click();
  await page.waitForURL(/\/portal\/[0-9a-f-]{20,}/);
  await shot('linea-tiempo', 'El cliente sigue todo el proceso en la línea de tiempo de su solicitud, hasta Completada.', page.getByRole('list', { name: 'Progreso de la solicitud' }));
  await goto('/portal/servicios');
  await page.getByRole('combobox').filter({ hasText: /Activos/ }).first().click();
  await page.waitForTimeout(500);
  await page.getByRole('option', { name: /^Todos/ }).first().click();
  const servicio = page.getByRole('row', { name: /SRV-/ }).first();
  await servicio.waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await shot('servicios', 'En Mis servicios ve cada recolección con su estado. Con el filtro Todos aparecen también las ya ejecutadas.', servicio);
  await goto('/portal/informes');
  await page.getByRole('button', { name: 'Buscar' }).click().catch(() => {});
  await page.waitForTimeout(1500);
  await shot('informe-pesajes', 'En Informes consulta los pesajes por periodo: cantidad pedida, peso neto recibido y diferencia.', page.getByRole('table').first());
  await page.getByRole('table').first().getByRole('row').nth(1).getByRole('button').first().click();
  await page.waitForTimeout(500);
  const ver = page.getByRole('menuitem', { name: /Ver pesaje/ }).first();
  if (await ver.count()) {
    await ver.click();
    await page.waitForTimeout(2000);
    await shot('pesaje', 'Cada pesaje se abre con todos sus datos y las fotos de la recolección. Con Descargar tiquete obtiene el tiquete en PDF.', page.getByRole('main').last());
  }
  await snapshot('end');
});

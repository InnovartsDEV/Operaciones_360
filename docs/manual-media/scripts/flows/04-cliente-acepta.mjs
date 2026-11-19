import { run, fixture } from '../lib.mjs';

const STOP = process.env.STOP ?? 'end';

await run('04-cliente-acepta', {}, async ({ page, login, goto, shot, snapshot }) => {
  await login('client');
  await goto('/portal');
  const row = page.getByRole('row', { name: /Cotizada/ }).first();
  await row.waitFor();
  await shot('lista-cotizada', 'El cliente recibe el correo y ve su solicitud en estado Cotizada.', row);
  await row.getByRole('button', { name: /Acciones de la solicitud/ }).click();
  await page.waitForTimeout(400);
  if (!(await page.getByRole('menu').count())) {
    await row.getByRole('button', { name: /Acciones de la solicitud/ }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole('menuitem', { name: 'Ver detalle' }).click();
  await page.waitForURL(/\/portal\/[0-9a-f-]{20,}/);
  await page.getByRole('list', { name: 'Progreso de la solicitud' }).waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  if (STOP === 'detail') return void (await snapshot('detail'));
  await shot('detalle-cotizada', 'El detalle muestra la línea de tiempo y el valor cotizado.', page.getByRole('list', { name: 'Progreso de la solicitud' }));
  const docs = page.getByRole('heading', { name: 'Documentos para autorizar' }).locator('xpath=ancestor::section[1] | ancestor::div[2]').first();
  await page.getByRole('heading', { name: 'Documentos para autorizar' }).scrollIntoViewIfNeeded();
  const firmado = page.getByText('Contrato firmado', { exact: true }).locator('xpath=ancestor::div[contains(@class,"border")][1]');
  await shot('contrato-por-firmar', 'Antes de aceptar, descarga el contrato, lo firma y lo carga con el botón Cargar firmado.', firmado);
  await page.locator('input[type=file]').first().setInputFiles(fixture('Contrato-firmado.pdf'));
  await page.waitForTimeout(2500);
  await shot('contrato-cargado', 'Con el contrato firmado cargado, se habilita Aceptar cotización.', page.getByRole('button', { name: 'Aceptar cotización' }));
  await page.getByRole('button', { name: 'Aceptar cotización' }).click();
  await page.waitForTimeout(1000);
  if (STOP === 'accept') return void (await snapshot('accept'));
  const confirm = page.getByRole('alertdialog');
  await shot('confirmar', 'El sistema pide confirmar: una vez aceptada, la respuesta no se puede cambiar.', confirm);
  await confirm.getByRole('button', { name: /Sí, aceptar/ }).click();
  await page.waitForTimeout(3000);
  await page.reload();
  await shot('aceptada', 'La solicitud avanza en la línea de tiempo y queda pendiente de programación.', page.getByRole('list', { name: 'Progreso de la solicitud' }));
  if (STOP === 'end') await snapshot('end');
  if (STOP === 'docs') {
    await page.screenshot({ path: 'docs/manual-media/captures/04-cliente-acepta/debug-docs.png' });
    console.log(await docs.innerText());
    console.log(await docs.evaluate((el) => [...el.querySelectorAll('button, a, input')].map((b) => `${b.tagName} ${b.getAttribute('type') ?? ''} ${b.getAttribute('aria-label') ?? ''} ${b.textContent.trim().slice(0, 40)}`).join('\n')));
    return;
  }
});

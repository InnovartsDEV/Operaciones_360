import { run } from '../lib.mjs';

const screens = [
  ['clientes', '/clients', 'Clientes: lista con búsqueda, estado de cartera y verificación en Siesa.'],
  ['tarifas', '/tariffs', 'Tarifas: precios por residuo y por vehículo.'],
  ['notificaciones', '/delivery-proposals', 'Notificaciones: propuestas de entrega de clientes con flota propia.'],
  ['vehiculos', '/vehicles', 'Vehículos: flota con documentos, tara y pesaje.'],
  ['conductores', '/drivers', 'Conductores y tripulación.'],
  ['empresas', '/transportation-companies', 'Empresas de transporte.'],
  ['formularios', '/forms', 'Formularios y listas de chequeo.'],
  ['basculas', '/scales', 'Básculas registradas.'],
  ['roles', '/roles', 'Roles y tabla de permisos.'],
  ['residuos', '/waste-types', 'Catálogo de residuos.'],
  ['ejes', '/axle-configurations', 'Configuración de ejes: capacidad en kg por tipo de vehículo.'],
  ['celdas', '/disposal-sites', 'Celdas de disposición.'],
  ['areas', '/areas', 'Áreas de la empresa.'],
  ['zonas', '/zones', 'Zonas y sectores.'],
  ['parametros', '/parameters', 'Parámetros y tipos de parámetro.'],
  ['tratamientos', '/treatments', 'Tratamientos y sus residuos.'],
];

await run('10-pantallas', { video: false }, async ({ page, login, goto, shot }) => {
  await login('admin');
  for (const [name, url, caption] of screens) {
    await goto(url);
    if (name === 'clientes') {
      await page.getByRole('row').nth(2).waitFor({ timeout: 30000 });
      await page.getByRole('textbox', { name: /Buscar por nombre, código o documento/ }).fill('Industrias Verdes');
      await page.getByRole('row', { name: /Industrias Verdes del Valle/ }).first().waitFor({ timeout: 60000 });
      await page.waitForFunction(() => document.querySelectorAll('tbody tr').length <= 2, null, { timeout: 60000 });
    }
    if (name === 'notificaciones') await page.getByRole('textbox', { name: /Buscar por cliente/ }).fill('Industrias Verdes').catch(() => {});
    await page.waitForTimeout(1500);
    await shot(name, caption, null);
  }
});

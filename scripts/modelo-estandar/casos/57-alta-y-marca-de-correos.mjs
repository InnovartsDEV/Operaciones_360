import { login, call, ADMIN } from './lib.mjs';

const MAILDEV = process.env.MAILDEV_URL ?? 'http://localhost:1080';
const OTHER_ADMIN = { email: 'qa.otra@local.test', password: ADMIN.password };
const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? '✔' : '✘'} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function mailsTo(address) {
  const res = await fetch(`${MAILDEV}/api/email`);
  if (!res.ok) throw new Error(`maildev ${res.status}`);
  const all = await res.json();
  return all.filter((mail) => (mail.to ?? []).some((to) => to.address?.toLowerCase() === address.toLowerCase()));
}

async function waitForMail(address, since, predicate = () => true) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const found = (await mailsTo(address)).filter((mail) => new Date(mail.time).getTime() >= since && predicate(mail));
    if (found.length > 0) return found.at(-1);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return null;
}

const readinessItem = (readiness, key) => readiness?.items?.find((item) => item.key === key);
const stamp = Date.now().toString().slice(-6);
const orgName = `Caso 57 ${stamp}`;

try {
  const superadmin = await login(ADMIN.email, ADMIN.password);
  const created = await call(superadmin, 'POST', 'auth/organization/create', { name: orgName, slug: `caso57-${stamp}`, nit: `957${stamp}` });
  check('1. El superadmin crea una empresa nueva', created.ok && !!(created.body?.id ?? created.data?.id), created.ok ? String(created.body?.id ?? created.data?.id) : `${created.status} ${JSON.stringify(created.body)}`);
  const orgId = created.body?.id ?? created.data?.id;

  const readiness = await call(superadmin, 'GET', `admin/organizations/${orgId}/readiness`);
  check('2. Arranca con los catálogos básicos cargados', readiness.ok && readiness.data.missingStandardCatalogs === false, JSON.stringify(readiness.data?.missingStandardCatalogs ?? readiness.status));
  check('   5 tipos de documento', readinessItem(readiness.data, 'catalog.documentType')?.count === 5, String(readinessItem(readiness.data, 'catalog.documentType')?.count));
  check('   5 tipos de vehículo', readinessItem(readiness.data, 'catalog.vehicleType')?.count === 5, String(readinessItem(readiness.data, 'catalog.vehicleType')?.count));
  check('   4 unidades de medida', readinessItem(readiness.data, 'catalog.measurementUnit')?.count === 4, String(readinessItem(readiness.data, 'catalog.measurementUnit')?.count));
  check('3. La lista dice que todavía no está lista (sin clientes, productos, vehículos ni conductores)', readiness.data?.ready === false && ['operation.clients', 'operation.items', 'operation.vehicles', 'operation.drivers'].every((key) => readinessItem(readiness.data, key)?.ready === false));
  check('   sin Báscula ni Cotización no pide báscula, tiquete ni motor de plantillas', !readinessItem(readiness.data, 'module.scales') && !readinessItem(readiness.data, 'module.ticketHeader') && !readinessItem(readiness.data, 'module.templateEngine'));

  const again = await call(superadmin, 'POST', `admin/organizations/${orgId}/standard-catalogs`, {});
  check('4. Cargar catálogos de nuevo no duplica nada', again.ok && again.data.created.length === 0, JSON.stringify(again.data ?? again.status));

  await call(superadmin, 'PUT', `admin/organizations/${orgId}/modules`, { modules: ['TMS_CORE', 'ORDERS', 'WEIGHING'] });
  const withScale = await call(superadmin, 'GET', `admin/organizations/${orgId}/readiness`);
  check('5. Con Báscula y Solicitudes pide básculas, encabezado del tiquete, tarifas y frecuencias', ['module.scales', 'module.ticketHeader', 'operation.tariffs', 'catalog.pickupFrequency'].every((key) => !!readinessItem(withScale.data, key)));

  const other = await login(OTHER_ADMIN.email, OTHER_ADMIN.password);
  const forbidden = await call(other, 'GET', `admin/organizations/${orgId}/readiness`);
  check('6. Un administrador que no es superadmin no ve la lista de otra empresa', forbidden.status === 403, String(forbidden.status));
  const forbiddenLoad = await call(other, 'POST', `admin/organizations/${orgId}/standard-catalogs`, {});
  check('   ni puede cargar catálogos', forbiddenLoad.status === 403, String(forbiddenLoad.status));
  const otherOrg = (await call(other, 'GET', 'auth/organization/list')).body?.[0]?.id;
  await call(other, 'POST', 'auth/organization/set-active', { organizationId: otherOrg });
  const own = await call(other, 'GET', 'organization/readiness');
  check('   pero sí consulta la de su empresa activa', own.ok && Array.isArray(own.data?.items), String(own.status));

  await call(superadmin, 'POST', 'auth/organization/set-active', { organizationId: orgId });
  const branded = await call(superadmin, 'PATCH', 'organization/branding', { logoUrl: PNG_DATA_URL });
  check('7. Se carga un logo a la empresa', branded.ok, branded.ok ? '' : `${branded.status} ${JSON.stringify(branded.body)}`);
  const afterLogo = await call(superadmin, 'GET', `admin/organizations/${orgId}/readiness`);
  check('   la lista marca el logo como listo', readinessItem(afterLogo.data, 'branding.logo')?.ready === true);

  const invitee = `caso57+${stamp}@local.test`;
  const since = Date.now() - 2000;
  const invited = await call(superadmin, 'POST', 'auth/organization/invite-member', { email: invitee, role: 'member', organizationId: orgId });
  check('8. Se invita a una persona a la empresa', invited.ok, invited.ok ? '' : `${invited.status} ${JSON.stringify(invited.body)}`);
  const invitation = await waitForMail(invitee, since);
  check('   llega el correo de invitación', !!invitation);
  if (invitation) {
    const from = invitation.from?.[0] ?? {};
    check('   el remitente lleva el nombre de la empresa', from.name === orgName, `${from.name} <${from.address}>`);
    check('   el correo muestra el logo de la empresa y no el de Operations360', invitation.html.includes(`alt="${orgName}"`) && !invitation.html.includes('Operations360'));
    const logo = (invitation.attachments ?? []).find((attachment) => String(attachment.contentId ?? attachment.cid ?? '').includes('logo'));
    check('   el logo va adjunto como imagen PNG', logo?.contentType === 'image/png', JSON.stringify((invitation.attachments ?? []).map((a) => [a.contentType, a.contentId])));
  }

  const resetSince = Date.now() - 2000;
  const reset = await call(superadmin, 'POST', 'auth/request-password-reset', { email: OTHER_ADMIN.email, redirectTo: 'http://localhost:5173/reset-password' });
  check('9. Un correo de cuenta (cambio de contraseña) se pide', reset.ok, String(reset.status));
  const resetMail = await waitForMail(OTHER_ADMIN.email, resetSince);
  check('   y sale con la marca de la plataforma', resetMail?.from?.[0]?.name === 'Operations360' && resetMail.html.includes('alt="Operations360"'), resetMail ? `${resetMail.from?.[0]?.name}` : 'sin correo');
} catch (error) {
  check('Sin errores inesperados', false, String(error));
}

console.log(`\n${results.filter(Boolean).length}/${results.length} comprobaciones correctas`);
process.exit(results.every(Boolean) ? 0 : 1);

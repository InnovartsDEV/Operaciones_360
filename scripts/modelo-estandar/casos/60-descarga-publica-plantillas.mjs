import { login, call, ADMIN, API, ORG } from './lib.mjs';

const stamp = Date.now().toString().slice(-6);
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'OK ' : 'FALLA'} ${name}${detail ? ` - ${detail}` : ''}`);
};
const must = (name, response) => {
  if (!response.ok) throw new Error(`${name}: ${response.status} ${JSON.stringify(response.body)}`);
  return response.data;
};
const download = (id) => fetch(`${API}/public/form-templates/${id}/download`);

const admin = await login(ADMIN.email, ADMIN.password, ORG);
const type = must('crear tipo', await call(admin, 'POST', 'parameter-types', {
  code: `CASO60_${stamp}`,
  name: `Caso 60 ${stamp}`,
  attributeDefinitions: [{ name: 'url', label: 'Archivo', type: 'FILE' }],
}));

const content = `%PDF-1.4 caso 60 ${stamp}`;
const form = new FormData();
form.append('file', new Blob([content], { type: 'application/pdf' }), 'plantilla.pdf');
const uploaded = await fetch(`${API}/parameters/attribute-files`, {
  method: 'POST',
  headers: { cookie: admin.cookie, origin: 'http://localhost:5173' },
  body: form,
});
const uploadedBody = await uploaded.json();
if (!uploaded.ok) throw new Error(`subir archivo: ${uploaded.status} ${JSON.stringify(uploadedBody)}`);

const parameters = [];
const createParameter = async (code, attributes) => {
  const parameter = must('crear parámetro', await call(admin, 'POST', 'parameters', {
    parameterTypeId: type.id,
    code: `${code}_${stamp}`,
    name: `${code} ${stamp}`,
    attributes,
  }));
  parameters.push(parameter.id);
  return parameter;
};

try {
  const withFile = await createParameter('CON_ARCHIVO', { url: uploadedBody.data.storagePath });
  const withoutFile = await createParameter('SIN_ARCHIVO', {});

  const ok = await download(withFile.id);
  const body = await ok.text();
  check('descarga sin sesión responde 200', ok.status === 200, String(ok.status));
  check('entrega el archivo subido', body === content);
  check('tipo de contenido PDF', (ok.headers.get('content-type') ?? '').includes('application/pdf'));

  const empty = await download(withoutFile.id);
  check('parámetro sin archivo responde 404', empty.status === 404, String(empty.status));

  const missing = await download('00000000-0000-7000-8000-000000000000');
  check('id inexistente responde 404', missing.status === 404, String(missing.status));
} finally {
  for (const id of parameters) await call(admin, 'DELETE', `parameters/${id}`);
  await call(admin, 'DELETE', `parameter-types/${type.id}`);
}

console.log(`${results.filter(Boolean).length}/${results.length}`);
process.exit(results.every(Boolean) ? 0 : 1);

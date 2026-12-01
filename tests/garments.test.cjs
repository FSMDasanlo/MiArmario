const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

function loadService({ failUpload } = {}) {
  const writes = [];
  const uploads = [];
  let nextId = 0;
  const firestore = {
    getFirestore: () => ({}),
    collection: () => ({}),
    doc: (_collection, id) => ({ id: id ?? (nextId++ === 0 ? 'new-garment' : `new-garment-${nextId}`) }),
    serverTimestamp: () => 'timestamp',
    setDoc: async (ref, data) => writes.push({ ref, data }),
  };
  const storage = {
    getStorage: () => ({}),
    ref: (_storage, imagePath) => imagePath,
    uploadBytes: async (ref, photo) => {
      if (photo === failUpload) throw new Error('Error de subida');
      uploads.push({ ref, photo });
    },
  };
  const modules = {
    '../firebase/client': { firebaseApp: {} },
    'firebase/firestore/lite': firestore,
    'firebase/storage': storage,
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'services', 'garments.ts'), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  const requireMock = (name) => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
    return modules[name];
  };
  new Function('exports', 'require', code)(exports, requireMock);
  return { saveGarment: exports.saveGarment, saveGarmentsBulk: exports.saveGarmentsBulk, writes, uploads };
}

const garment = {
  name: 'Camiseta',
  category: 'camisetas',
  color: 'azul',
  price: 25.5,
  season: ['verano'],
  style: ['casual'],
};

test('guarda una prenda con foto usando el mismo identificador', async () => {
  const { saveGarment, writes, uploads } = loadService();
  await saveGarment('user-1', garment, undefined, { type: 'image/png', size: 10 });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].ref.id, 'new-garment');
  assert.equal(writes[0].data.imagePath, 'users/user-1/garments/new-garment/photo');
  assert.equal(uploads[0].ref, writes[0].data.imagePath);
  assert.equal(writes[0].data.price, 25.5);
});

test('guarda una prenda sin foto y admite precio cero', async () => {
  const { saveGarment, writes, uploads } = loadService();
  await saveGarment('user-1', { ...garment, price: 0 });
  assert.equal(writes[0].data.price, 0);
  assert.equal('imagePath' in writes[0].data, false);
  assert.equal(uploads.length, 0);
});

test('el volcado crea prendas independientes sin precio y permite reintentar solo los fallos', async () => {
  const first = { name: 'uno.png', type: 'image/png', size: 10 };
  const second = { name: 'dos.png', type: 'image/png', size: 10 };
  const third = { name: 'tres.png', type: 'image/png', size: 10 };
  const { saveGarmentsBulk, writes, uploads } = loadService({ failUpload: second });
  const progress = [];
  const input = { name: 'Camiseta', category: 'camisetas', color: '', brand: 'Vintage', season: ['todo el año'], style: ['casual'] };
  const failures = await saveGarmentsBulk('user-1', input, [first, second, third], (done, total) => progress.push([done, total]));
  assert.deepEqual(failures, [{ photo: second, message: 'Error de subida' }]);
  assert.deepEqual(progress, [[1, 3], [2, 3], [3, 3]]);
  assert.equal(writes.length, 2);
  assert.notEqual(writes[0].ref.id, writes[1].ref.id);
  assert.deepEqual(uploads.map(({ photo }) => photo), [first, third]);
  for (const { data } of writes) {
    assert.equal('price' in data, false);
    assert.equal(data.color, '');
    assert.equal(data.brand, 'Vintage');
    assert.deepEqual(data.season, ['todo el año']);
    assert.deepEqual(data.style, ['casual']);
  }
  const retry = loadService();
  assert.deepEqual(await retry.saveGarmentsBulk('user-1', input, failures.map(({ photo }) => photo), () => {}), []);
  assert.deepEqual(retry.uploads.map(({ photo }) => photo), [second]);
});

test('el volcado informa de fotografías no admitidas sin guardarlas', async () => {
  const { saveGarmentsBulk, writes } = loadService();
  const photo = { name: 'foto.gif', type: 'image/gif', size: 10 };
  const failures = await saveGarmentsBulk('user-1', garment, [photo], () => {});
  assert.equal(failures.length, 1);
  assert.match(failures[0].message, /JPG, PNG o WebP/);
  assert.equal(writes.length, 0);
});

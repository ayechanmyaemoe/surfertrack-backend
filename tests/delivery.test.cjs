const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
const digest = value => createHash('sha256').update(value).digest('hex');
const authRepo = require('../dist/modules/auth/auth.repository');
const repo = require('../dist/modules/delivery/delivery.repository');
const findServicesForCity = repo.findServicesForCity;

const providerIds = { shwe: randomUUID(), khit: randomUUID() };
const townshipIds = { bahan: randomUUID(), tamwe: randomUUID(), amarapura: randomUUID(), lewe: randomUUID() };
const catalog = new Map([
  [`yangon:${townshipIds.bahan}`, [
    { id: providerIds.khit, name: 'Khit Thit', baseFee: '3000', fee: '4200' },
    { id: providerIds.shwe, name: 'Shwe Express', baseFee: '3200', fee: '3500' },
  ]],
  [`mandalay:${townshipIds.amarapura}`, [{ id: providerIds.shwe, name: 'Shwe Express', baseFee: '2500', fee: '4000' }]],
]);
const lookups = [];
const cityList = [
  { id: randomUUID(), name: 'mandalay', townships: [{ id: townshipIds.amarapura, name: 'Amarapura' }] },
  { id: randomUUID(), name: 'naypyidaw', townships: [{ id: townshipIds.lewe, name: 'Lewe' }] },
  { id: randomUUID(), name: 'yangon', townships: [{ id: townshipIds.bahan, name: 'Bahan' }, { id: townshipIds.tamwe, name: 'Tamwe' }] },
];
repo.findServicesForCity = async (city, townshipId) => {
  lookups.push({ city, townshipId });
  // Prisma returns Decimal fees; toString normalizes 3500.00 to "3500".
  return (catalog.get(`${city}:${townshipId}`) ?? []).map(entry => ({
    id: entry.id,
    name: entry.name,
    cityPrices: [{ fee: { toString: () => entry.baseFee } }],
    townshipCoverage: [{ fee: { toString: () => entry.fee } }],
  }));
};
repo.findCities = async () => cityList;

const sessions = new Map();
const tokens = { SME: 'S'.repeat(43), OPERATOR: 'O'.repeat(43), RIDER: 'R'.repeat(43), expired: 'E'.repeat(43) };
for (const role of ['SME', 'OPERATOR', 'RIDER']) sessions.set(digest(tokens[role]), {
  accessExpiresAt: new Date(Date.now() + 60000), account: {
    id: randomUUID(), email: `${role.toLowerCase()}@example.com`,
    emailVerifiedAt: new Date(), profile: { role },
  },
});
sessions.set(digest(tokens.expired), { ...sessions.get(digest(tokens.SME)), accessExpiresAt: new Date(0) });
authRepo.findSession = async hash => sessions.get(hash) || null;

const { app } = require('../dist/app');
let server, base;
before(async () => { server = app.listen(0, '127.0.0.1'); await new Promise(r => server.on('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(async () => { await new Promise(r => server.close(r)); await require('../dist/config/prisma').prisma.$disconnect(); });
async function get(path, token) {
  const response = await fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: response.status, body: await response.json() };
}

test('authentication and the SME role protect the delivery catalog', async () => {
  const query = `city=yangon&townshipId=${townshipIds.bahan}`;
  for (const token of [undefined, 'invalid', tokens.expired]) assert.equal((await get(`/api/delivery/services?${query}`, token)).status, 401);
  for (const role of ['OPERATOR', 'RIDER']) {
    assert.equal((await get(`/api/delivery/services?${query}`, tokens[role])).status, 403);
    assert.equal((await get('/api/delivery/cities', tokens[role])).status, 403);
  }
  assert.equal((await get('/api/delivery/cities')).status, 401);
});

test('a city is required and unknown query parameters are rejected', async () => {
  for (const path of [
    '/api/delivery/services',
    '/api/delivery/services?city=%20',
    '/api/delivery/services?city=yangon',
    `/api/delivery/services?city=yangon&townshipId=not-a-uuid`,
    `/api/delivery/services?city=yangon&townshipId=${townshipIds.bahan}&page=1`,
  ]) {
    const result = await get(path, tokens.SME);
    assert.equal(result.status, 400);
    assert.equal(result.body.error.code, 'VALIDATION_ERROR');
  }
});

test('services are normalized by city and priced in MMK', async () => {
  lookups.length = 0;
  const result = await get(`/api/delivery/services?city=%20Yangon%20&townshipId=${townshipIds.bahan}`, tokens.SME);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    success: true,
    data: {
      city: 'yangon',
      services: [
        { id: providerIds.khit, name: 'Khit Thit', city: 'yangon', fee: '4200', currency: 'MMK' },
        { id: providerIds.shwe, name: 'Shwe Express', city: 'yangon', fee: '3500', currency: 'MMK' },
      ],
    },
  });
  assert.deepEqual(lookups, [{ city: 'yangon', townshipId: townshipIds.bahan }]);
});
test('service lookup excludes providers without a verified, active Operator assigned', async () => {
  const { prisma } = require('../dist/config/prisma');
  const originalFindMany = prisma.deliveryProvider.findMany;
  let query;
  prisma.deliveryProvider.findMany = async args => {
    query = args;
    return [{ id: providerIds.shwe, name: 'Shwe Express', cityPrices: [{ fee: { toString: () => '3500' } }] }];
  };
  try {
    await findServicesForCity('yangon', townshipIds.bahan);
    assert.deepEqual(query.where.operators, {
      some: {
        role: 'OPERATOR',
        deactivatedAt: null,
        account: { is: { emailVerifiedAt: { not: null }, isSuspended: false } },
      },
    });
    assert.deepEqual(query.where.cityPrices, {
      some: { city: { is: { name: 'yangon' } }, isActive: true },
    });
    assert.deepEqual(query.where.townshipCoverage.some, {
      townshipId: townshipIds.bahan,
      township: { is: { city: { is: { name: 'yangon' } } } },
    });
    assert.deepEqual(query.select.townshipCoverage, { where: { townshipId: townshipIds.bahan }, select: { fee: true } });
  } finally { prisma.deliveryProvider.findMany = originalFindMany; }
});

test('a city without providers returns an empty list', async () => {
  const result = await get(`/api/delivery/services?city=naypyidaw&townshipId=${townshipIds.lewe}`, tokens.SME);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.data, { city: 'naypyidaw', services: [] });
});

test('cities include their database-backed townships in alphabetical order', async () => {
  const result = await get('/api/delivery/cities', tokens.SME);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { success: true, data: { cities: cityList } });
});

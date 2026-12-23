const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';

const { prisma } = require('../dist/config/prisma');
const auth = require('../dist/modules/auth/auth.service');
const repository = require('../dist/modules/admin/admin.repository');
const actualRepository = { ...repository };
const providerId = randomUUID();
const operatorId = randomUUID();
const accountId = randomUUID();
let providerError = null;
let suspensionResult = 'updated';
let overviewInput;

repository.overview = async input => {
  overviewInput = input;
  return {
    users: [],
    providers: [],
    pagination: { page: input.page, pageSize: input.pageSize, total: 0, totalPages: 0 },
  };
};
repository.createProvider = async name => {
  if (providerError) throw providerError;
  return { id: providerId, name, isActive: true, createdAt: new Date() };
};
repository.isUniqueConflict = error => error?.code === 'P2002';
repository.updateProvider = async id => id === providerId
  ? { id, name: 'Updated Provider', isActive: true, createdAt: new Date() }
  : null;
repository.assignOperator = async () => suspensionResult;
repository.setAccountSuspended = async () => suspensionResult;
auth.authenticate = async token => ({ id: token, role: token });

const { app } = require('../dist/app');
let server;
let base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.on('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise(resolve => server.close(resolve));
  await prisma.$disconnect();
});

async function call(body, role = 'ADMIN') {
  const headers = { 'Content-Type': 'application/json' };
  if (role) headers.Authorization = `Bearer ${role}`;
  const response = await fetch(base + '/api/admin/management', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

test('Admin management requires an authenticated ADMIN role', async () => {
  assert.equal((await call({ action: 'overview' }, null)).status, 401);
  for (const role of ['SME', 'OPERATOR', 'RIDER']) {
    assert.equal((await call({ action: 'overview' }, role)).status, 403);
  }
  const result = await call({ action: 'overview', page: 2, pageSize: 20, search: 'ops' });
  assert.equal(result.status, 200);
  assert.deepEqual(overviewInput, { action: 'overview', page: 2, pageSize: 20, search: 'ops' });
  assert.equal(result.data.data.pagination.page, 2);
});

test('Admin actions validate input and map provider conflicts and missing records', async () => {
  assert.equal((await call({ action: 'create-admin', email: 'bad@example.test' })).status, 400);
  assert.equal((await call({ action: 'overview', role: 'ADMIN' })).status, 400);
  assert.equal((await call({ action: 'overview', page: 0 })).status, 400);

  const created = await call({ action: 'create-provider', name: 'Parcel Provider' });
  assert.equal(created.status, 201);
  assert.equal(created.data.data.provider.name, 'Parcel Provider');

  providerError = { code: 'P2002' };
  const conflict = await call({ action: 'create-provider', name: 'Duplicate Provider' });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.error.code, 'PROVIDER_NAME_CONFLICT');
  providerError = null;

  const missing = await call({ action: 'update-provider', providerId: randomUUID(), isActive: false });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.error.code, 'PROVIDER_NOT_FOUND');
});

test('Admin service rejects suspended assignment targets and Admin account suspension', async () => {
  suspensionResult = 'ACCOUNT_SUSPENDED';
  const assign = await call({ action: 'assign-operator', operatorId, providerId });
  assert.equal(assign.status, 409);
  assert.equal(assign.data.error.code, 'ACCOUNT_SUSPENDED');

  suspensionResult = 'ADMIN_SUSPENSION_FORBIDDEN';
  const suspend = await call({ action: 'set-account-suspended', accountId, suspended: true });
  assert.equal(suspend.status, 403);
  assert.equal(suspend.data.error.code, 'ADMIN_SUSPENSION_FORBIDDEN');
  suspensionResult = 'OPERATOR_NOT_ACTIVE';
  const inactive = await call({ action: 'assign-operator', operatorId, providerId });
  assert.equal(inactive.status, 409);
  assert.equal(inactive.data.error.code, 'OPERATOR_NOT_ACTIVE');
  suspensionResult = 'updated';
});

test('Admin overview paginates and searches every account, including role labels', async () => {
  const originalTransaction = prisma.$transaction;
  let profileQuery;
  const tx = {
    profile: {
      findMany: async query => { profileQuery = query; return []; },
      count: async () => 137,
    },
    deliveryProvider: { findMany: async () => [] },
  };
  prisma.$transaction = async work => work(tx);
  try {
    const result = await actualRepository.overview({ page: 3, pageSize: 20, search: 'operator' });
    assert.equal(profileQuery.skip, 40);
    assert.equal(profileQuery.take, 20);
    assert.deepEqual(profileQuery.where.account, { isNot: null });
    assert.ok(profileQuery.where.OR.some(term => term.role?.in.includes('OPERATOR')));
    assert.deepEqual(result.pagination, { page: 3, pageSize: 20, total: 137, totalPages: 7 });
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

test('Admin assignment refuses Operators without a verified active account', async () => {
  const originalTransaction = prisma.$transaction;
  let providerLookup = false;
  const tx = {
    profile: {
      findFirst: async () => ({
        id: operatorId,
        deactivatedAt: null,
        account: { isSuspended: false, emailVerifiedAt: null },
      }),
    },
    deliveryProvider: { findUnique: async () => { providerLookup = true; return { isActive: true }; } },
    profileUpdate: async () => {},
  };
  prisma.$transaction = async work => work(tx);
  try {
    assert.equal(await actualRepository.assignOperator(operatorId, providerId), 'OPERATOR_NOT_ACTIVE');
    assert.equal(providerLookup, false);
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

test('Suspending an account locks it and revokes its active sessions transactionally', async () => {
  const originalTransaction = prisma.$transaction;
  const events = [];
  const tx = {
    $queryRaw: async () => { events.push('lock'); },
    account: {
      findUnique: async () => ({ id: accountId, isSuspended: false, profile: { role: 'SME' } }),
      update: async () => { events.push('suspend'); },
    },
    authSession: {
      deleteMany: async ({ where }) => { events.push(`revoke:${where.accountId}`); },
    },
  };
  prisma.$transaction = async work => work(tx);
  try {
    assert.equal(await actualRepository.setAccountSuspended(accountId, true), 'updated');
    assert.deepEqual(events, ['lock', 'suspend', `revoke:${accountId}`]);
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

test('Admin accounts are protected from suspension', async () => {
  const originalTransaction = prisma.$transaction;
  let mutated = false;
  const tx = {
    $queryRaw: async () => {},
    account: {
      findUnique: async () => ({ id: accountId, isSuspended: false, profile: { role: 'ADMIN' } }),
      update: async () => { mutated = true; },
    },
    authSession: { deleteMany: async () => { mutated = true; } },
  };
  prisma.$transaction = async work => work(tx);
  try {
    assert.equal(await actualRepository.setAccountSuspended(accountId, true), 'ADMIN_SUSPENSION_FORBIDDEN');
    assert.equal(mutated, false);
  } finally {
    prisma.$transaction = originalTransaction;
  }
});

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
const { Prisma } = require('../dist/generated/prisma/client');
const { prisma } = require('../dist/config/prisma');
const auth = require('../dist/modules/auth/auth.service');
const users = require('../dist/modules/users/user.service');
const repo = require('../dist/modules/providers/provider.repository');
const orders = require('../dist/modules/orders/order.repository');
const service = require('../dist/modules/orders/order.service');
const providers = require('../dist/modules/providers/provider.service');
const validation = require('../dist/modules/providers/provider.validation');
const { createOrderSchema } = require('../dist/modules/orders/order.validation');
const actualFindOperator = orders.findOperator;
const actualFindOperatorForProvider = orders.findOperatorForProvider;
const actualCreateOrder = orders.createOrder;
const id = randomUUID(), owner = randomUUID(), operator = randomUUID(), townshipId = randomUUID();
auth.authenticate = async token => ({ id: owner, role: token });
users.getProfile = async () => ({ id: owner, role: 'SME', fullName: 'Test Shop' });
orders.findOperator = async () => ({ id: operator });
const input = () => ({ operatorId: operator, destinationCity: ' Yangon ', deliveryProviderId: id, recipientName: 'Test', phoneNumber: '09999999999', township: 'Tamwe', deliveryAddress: 'Test address', senderName: 'Shop', parcelWeight: 1, codAmount: '5000.00' });
let fee = '3500.00', active = true, covered = true, failures = 0, writes = [];
orders.createOrder = async (data, validate) => {
  if (failures-- > 0) throw { code: 'P2034' };
  const deliveryFee = validate(covered ? { fee: new Prisma.Decimal(fee), provider: { isActive: active }, townshipExists: true, townshipCovered: true } : null);
  const row = { ...data, id: randomUUID(), deliveryFee, deliveryProvider: { id, name: 'Test Express' }, parcelWeightKg: new Prisma.Decimal(data.parcelWeightKg), codAmount: new Prisma.Decimal(data.codAmount), paidAmount: new Prisma.Decimal(data.paidAmount), status: 'CREATED', currency: 'MMK', createdAt: new Date(), updatedAt: new Date() };
  writes.push(row); return row;
};
after(async () => prisma.$disconnect());
test('city normalization and decimal boundaries reject malformed input and overrides', () => {
  assert.equal(validation.citySchema.parse('  YANGON  '), 'yangon');
  assert.equal(validation.citySchema.parse('Nay   Pyi Taw'), 'nay pyi taw');
  assert.deepEqual(validation.providerQuerySchema.parse({ city: ' Yangon ', townshipId }), { city: 'yangon', townshipId });
  assert.equal(validation.providerQuerySchema.safeParse({ city: 'yangon' }).success, false);
  assert.equal(validation.providerQuerySchema.safeParse({ city: 'yangon', townshipId: 'invalid' }).success, false);
  for (const bad of ['', '123', 'a/b']) assert.equal(validation.citySchema.safeParse(bad).success, false);
  for (const fee of ['-1', '1.001', '10000000000', '1e2', 'NaN']) assert.equal(validation.priceSchema.safeParse({ fee }).success, false);
  assert.equal(validation.priceSchema.parse({ fee: '9999999999.99' }).fee, '9999999999.99');
  assert.equal(createOrderSchema.safeParse({ ...input(), deliveryFee: '0' }).success, false);
  assert.equal(createOrderSchema.safeParse({ ...input(), deliveryProviderId: undefined }).success, false);
});
test('payment status validation uses exact decimal amounts and defaults legacy requests to COD', () => {
  const legacy = createOrderSchema.parse(input());
  assert.equal(legacy.paymentStatus, 'COD');
  assert.equal(legacy.paidAmount, undefined);
  assert.equal(createOrderSchema.safeParse({ ...input(), paymentStatus: 'COD', paidAmount: '0.01' }).success, false);
  assert.equal(createOrderSchema.safeParse({ ...input(), paymentStatus: 'PRE_PAID' }).success, false);
  assert.equal(createOrderSchema.safeParse({ ...input(), paymentStatus: 'PRE_PAID', paidAmount: '5000.00' }).success, false);
  assert.equal(createOrderSchema.safeParse({ ...input(), paymentStatus: 'PRE_PAID', codAmount: '0.30', paidAmount: '0.29' }).success, true);
  assert.equal(createOrderSchema.safeParse({ ...input(), paymentStatus: 'FULL_PAID', paidAmount: '4999.99' }).success, false);
});
test('server snapshots fixed fees independently of COD and weight and retains history', async () => {
  active = covered = true; fee = '3500.00'; writes = [];
  const first = await service.createOrder(owner, createOrderSchema.parse(input()));
  const heavy = await service.createOrder(owner, createOrderSchema.parse({ ...input(), parcelWeight: 999 }));
  assert.equal(first.deliveryFee, '3500.00'); assert.equal(heavy.deliveryFee, first.deliveryFee);
  assert.equal(first.codAmount, '5000'); assert.equal(first.status, 'CREATED');
  assert.equal(first.amountDueOnDelivery, '8500');
  assert.equal(first.destinationCity, 'yangon'); assert.equal(first.deliveryProviderId, id);
  fee = '4500.25';
  assert.equal((await service.createOrder(owner, createOrderSchema.parse(input()))).deliveryFee, '4500.25');
  assert.equal(writes[0].deliveryFee.toFixed(2), '3500.00');
});
test('pre-paid and fully-paid orders persist advances and calculate delivery collection correctly', async () => {
  fee = '3500.00';
  const prePaid = await service.createOrder(owner, createOrderSchema.parse({ ...input(), paymentStatus: 'PRE_PAID', paidAmount: '2000.00' }));
  assert.equal(prePaid.paymentStatus, 'PRE_PAID');
  assert.equal(prePaid.paidAmount, '2000');
  assert.equal(prePaid.amountDueOnDelivery, '6500');
  const full = await service.createOrder(owner, createOrderSchema.parse({ ...input(), paymentStatus: 'FULL_PAID' }));
  assert.equal(full.paymentStatus, 'FULL_PAID');
  assert.equal(full.paidAmount, '5000');
  assert.equal(full.amountDueOnDelivery, '3500');
});
test('missing SME profile name is rejected without substituting recipient identity', async () => {
  const writeCount = writes.length;
  users.getProfile = async () => ({ id: owner, role: 'SME', fullName: null });
  await assert.rejects(
    () => service.createOrder(owner, createOrderSchema.parse(input())),
    error => error.code === 'VALIDATION_ERROR' && /profile name/i.test(error.message),
  );
  assert.equal(writes.length, writeCount);
  users.getProfile = async () => ({ id: owner, role: 'SME', fullName: 'Test Shop' });
});
test('inactive provider and unsupported city reject creation before writes', async () => {
  const count = writes.length;
  active = false; covered = true;
  await assert.rejects(() => service.createOrder(owner, createOrderSchema.parse(input())), e => e.code === 'PROVIDER_CITY_UNAVAILABLE');
  active = true; covered = false;
  await assert.rejects(() => service.createOrder(owner, createOrderSchema.parse(input())), e => e.code === 'PROVIDER_CITY_UNAVAILABLE');
  assert.equal(writes.length, count); covered = true;
});
test('a township must belong to the selected destination city', async () => {
  const originalCreateOrder = orders.createOrder;
  orders.createOrder = async (data, validate) => {
    validate({ fee: new Prisma.Decimal(fee), provider: { isActive: true }, townshipExists: false, townshipCovered: false });
    throw new Error('Expected township validation to reject the order.');
  };
  await assert.rejects(
    () => service.createOrder(owner, createOrderSchema.parse(input())),
    error => error.code === 'TOWNSHIP_CITY_MISMATCH',
  );
  orders.createOrder = originalCreateOrder;
});
test('a provider without coverage for the selected township cannot create an order', async () => {
  const originalCreateOrder = orders.createOrder;
  orders.createOrder = async (_data, validate) => {
    validate({ fee: new Prisma.Decimal(fee), provider: { isActive: true }, townshipExists: true, townshipCovered: false });
    throw new Error('Expected township coverage validation to reject the order.');
  };
  await assert.rejects(
    () => service.createOrder(owner, createOrderSchema.parse(input())),
    error => error.code === 'PROVIDER_TOWNSHIP_UNAVAILABLE',
  );
  orders.createOrder = originalCreateOrder;
});
test('serialization conflicts retry from current price with a bounded conflict response', async () => {
  const { isTransactionConflict } = require('../dist/lib/errors/transaction-conflict');
  assert.equal(isTransactionConflict({ name: 'DriverAdapterError', cause: { kind: 'TransactionWriteConflict' } }), true);
  assert.equal(isTransactionConflict(new Error('TransactionWriteConflict')), false);
  failures = 2; fee = '999.99';
  assert.equal((await service.createOrder(owner, createOrderSchema.parse(input()))).deliveryFee, fee);
  failures = 5;
  await assert.rejects(() => service.createOrder(owner, createOrderSchema.parse(input())), e => e.code === 'PRICING_CONFLICT');
  failures = 0;
});
test('provider discovery requires an assigned operator profile', async () => {
  let query;
  const findMany = prisma.deliveryProvider.findMany;
  prisma.deliveryProvider.findMany = async args => {
    query = args;
    return [];
  };
  try {
    assert.deepEqual(await repo.available('yangon', townshipId), []);
    assert.deepEqual(query.where.operators, {
      some: {
        role: 'OPERATOR',
        deactivatedAt: null,
        account: { is: { emailVerifiedAt: { not: null }, isSuspended: false } },
      },
    });
  } finally {
    prisma.deliveryProvider.findMany = findMany;
  }
});
test('order assignment looks up only verified, active, non-suspended Operators', async () => {
  const findFirst = prisma.profile.findFirst;
  const calls = [];
  prisma.profile.findFirst = async args => { calls.push(args); return null; };
  try {
    await actualFindOperator(operator, id);
    await actualFindOperatorForProvider(id);
    const eligibility = {
      deactivatedAt: null,
      account: { is: { emailVerifiedAt: { not: null }, isSuspended: false } },
    };
    assert.deepEqual(calls[0].where, { id: operator, role: 'OPERATOR', providerId: id, ...eligibility });
    assert.deepEqual(calls[1].where, { role: 'OPERATOR', providerId: id, ...eligibility });
  } finally {
    prisma.profile.findFirst = findFirst;
  }
});
test('order creation revalidates Operator eligibility inside its transaction', async () => {
  const originalTransaction = prisma.$transaction;
  let where;
  const tx = {
    profile: { findFirst: async args => { where = args.where; return null; } },
  };
  prisma.$transaction = async work => work(tx);
  try {
    await assert.rejects(
      () => actualCreateOrder({
        orderCode: 'test',
        qrIdentifier: 'test',
        ownerId: owner,
        destinationCity: 'yangon',
        deliveryProviderId: id,
        operatorId: operator,
        recipientName: 'Recipient',
        phoneNumber: '09999999999',
        township: 'Tamwe',
        deliveryAddress: 'Address',
        parcelWeightKg: 1,
        codAmount: '0',
        senderName: 'Shop',
        deliveryInstructions: null,
      }, () => new Prisma.Decimal('3500'), eligible => {
        if (!eligible) throw Object.assign(new Error('Operator is not available.'), { code: 'OPERATOR_NOT_AVAILABLE' });
      }),
      error => error.code === 'OPERATOR_NOT_AVAILABLE',
    );
    assert.equal(where.id, operator);
    assert.equal(where.role, 'OPERATOR');
    assert.equal(where.providerId, id);
    assert.deepEqual(where.account, { is: { emailVerifiedAt: { not: null }, isSuspended: false } });
  } finally {
    prisma.$transaction = originalTransaction;
  }
});
test('SME discovery has safe fields, distinct provider fees and a real empty state', async () => {
  let lookup;
  repo.available = async (city, requestedTownship) => {
    lookup = { city, townshipId: requestedTownship };
    return city === 'yangon' ? [
      { id, name: 'One', cityPrices: [{ fee: new Prisma.Decimal('3500') }], townshipCoverage: [{ fee: new Prisma.Decimal('3700.25') }] },
      { id: randomUUID(), name: 'Two', cityPrices: [{ fee: new Prisma.Decimal('4000.25') }], townshipCoverage: [{ fee: null }] },
    ] : [];
  };
  const result = await providers.available({ id: owner, role: 'SME' }, 'yangon', townshipId);
  assert.deepEqual(lookup, { city: 'yangon', townshipId });
  assert.deepEqual(result.providers.map(p => p.deliveryFee), ['3700.25', '4000.25']);
  assert.deepEqual(Object.keys(result.providers[0]).sort(), ['currency', 'deliveryFee', 'id', 'name']);
  assert.deepEqual((await providers.available({ id: owner, role: 'SME' }, 'unknown', townshipId)).providers, []);
});

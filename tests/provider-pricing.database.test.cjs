const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
test('provider pricing, snapshots and concurrency against confirmed development PostgreSQL', {
  skip: process.env.PARCELOPS_PRICING_DB_TEST !== 'confirmed', timeout: 120000,
}, async () => {
  require('dotenv').config({ quiet: true });
  assert.equal(new URL(process.env.DATABASE_URL).hostname, process.env.PARCELOPS_PRICING_DB_HOST);
  assert.notEqual(process.env.NODE_ENV, 'production');
  const { prisma } = require('../dist/config/prisma');
  const providers = require('../dist/modules/providers/provider.service');
  const orders = require('../dist/modules/orders/order.service');
  const { createOrderSchema } = require('../dist/modules/orders/order.validation');
  const operator = { id: randomUUID(), role: 'OPERATOR' }, otherOperator = { id: randomUUID(), role: 'OPERATOR' }, sme = { id: randomUUID(), role: 'SME' };
  const providerIds = [randomUUID(), randomUUID()];
  const cityIds = {}, townshipIds = {};
  const input = (providerId, city = 'Yangon', weight = 1) => createOrderSchema.parse({ operatorId: providerId === providerIds[1] ? otherOperator.id : operator.id, deliveryProviderId: providerId, destinationCity: city, recipientName: 'Fictional Pricing Test', phoneNumber: '09999999999', township: city.toLowerCase() === 'mandalay' ? 'Amarapura' : 'Tamwe', deliveryAddress: 'Fictional address', senderName: 'Fictional Shop', parcelWeight: weight, codAmount: '10000' });
  try {
    await prisma.profile.createMany({ data: [operator, otherOperator, sme] });
    for (const name of ['yangon', 'mandalay']) {
      const city = await prisma.deliveryCity.upsert({ where: { name }, create: { name }, update: {} });
      cityIds[name] = city.id;
    }
    for (const [cityName, townshipName] of [['yangon', 'Tamwe'], ['mandalay', 'Amarapura']]) {
      const township = await prisma.deliveryTownship.upsert({
        where: { cityId_name: { cityId: cityIds[cityName], name: townshipName } },
        create: { cityId: cityIds[cityName], name: townshipName },
        update: {},
      });
      townshipIds[cityName] = township.id;
    }
    for (const id of providerIds) await prisma.deliveryProvider.create({ data: { id, name: `Pricing fixture ${id}` } });
    const [one, two] = providerIds;
    await prisma.deliveryTownshipProvider.createMany({
      data: [
        { providerId: one, townshipId: townshipIds.yangon, fee: null },
        { providerId: two, townshipId: townshipIds.yangon, fee: '4200' },
        { providerId: one, townshipId: townshipIds.mandalay, fee: '6500' },
      ],
    });
    await prisma.profile.update({ where: { id: operator.id }, data: { providerId: one } });
    await prisma.profile.update({ where: { id: otherOperator.id }, data: { providerId: two } });
    async function putPrice(actor, providerId, city, input) {
      const caller = providerId === one ? operator : otherOperator;
      const cityId = cityIds[city.toLowerCase()];
      assert.ok(cityId, `No test city configured for ${city}`);
      const old = await prisma.deliveryCityPrice.findUnique({ where: { providerId_cityId: { providerId, cityId } } });
      for (let attempt = 0; attempt < 5; attempt++) {
        try { return old ? await providers.updatePrice(caller, old.id, input) : await providers.createPrice(caller, { city, ...input }); }
        catch (error) { if (error.code !== 'PRICING_CONFLICT' || attempt === 4) throw error; }
      }
    }
    await putPrice(operator, one, 'yangon', { fee: '3500' });
    await putPrice(operator, two, 'yangon', { fee: '4000' });
    await putPrice(operator, one, 'mandalay', { fee: '6000' });
    await putPrice(otherOperator, two, 'mandalay', { fee: '3000' });
    const eligible = await providers.available(sme, 'yangon', townshipIds.yangon);
    assert.deepEqual(eligible.providers.filter(p => providerIds.includes(p.id)).map(p => p.deliveryFee).sort(), ['3500.00', '4200.00']);
    const mandalayEligible = await providers.available(sme, 'mandalay', townshipIds.mandalay);
    assert.deepEqual(mandalayEligible.providers.filter(p => providerIds.includes(p.id)).map(p => p.deliveryFee), ['6500.00']);
    await assert.rejects(() => orders.createOrder(sme.id, input(two, 'Mandalay')), e => e.code === 'PROVIDER_TOWNSHIP_UNAVAILABLE');
    assert.equal((await orders.createOrder(sme.id, input(one))).deliveryFee, '3500.00');
    assert.equal((await orders.createOrder(sme.id, input(two))).deliveryFee, '4200.00');
    assert.equal((await orders.createOrder(sme.id, input(one, 'Yangon', 999))).deliveryFee, '3500.00');
    assert.equal((await orders.createOrder(sme.id, input(one, 'Mandalay'))).deliveryFee, '6500.00');
    const first = await orders.createOrder(sme.id, input(one));
    await putPrice(operator, one, 'yangon', { fee: '4500.25' });
    assert.equal((await orders.getOrder(sme.id, { kind: 'id', value: first.id })).deliveryFee, '3500.00');
    await assert.rejects(() => orders.getOrder(operator.id, { kind: 'id', value: first.id }), e => e.status === 404);
    await assert.rejects(() => orders.createOrder(sme.id, input(one, 'Unsupported')), e => e.code === 'PROVIDER_CITY_UNAVAILABLE');
    await prisma.deliveryProvider.update({ where: { id: one }, data: { isActive: false } });
    await assert.rejects(() => orders.createOrder(sme.id, input(one)), e => e.code === 'PROVIDER_CITY_UNAVAILABLE');
    assert.equal((await providers.available(sme, 'yangon', townshipIds.yangon)).providers.some(p => p.id === one), false);
    await prisma.deliveryProvider.update({ where: { id: one }, data: { isActive: true } });
    await putPrice(operator, one, 'yangon', { fee: '4500.25', isActive: false });
    assert.equal((await providers.available(sme, 'yangon', townshipIds.yangon)).providers.some(p => p.id === one), false);
    await assert.rejects(() => orders.createOrder(sme.id, input(one)), e => e.code === 'PROVIDER_CITY_UNAVAILABLE');
    await putPrice(operator, one, 'yangon', { fee: '4500.25', isActive: true });
    await assert.rejects(() => providers.createPrice(operator, { city: 'yangon', fee: '4500.25' }), e => e.code === 'CITY_PRICE_CONFLICT');
    const otherPrice = await prisma.deliveryCityPrice.findUnique({ where: { providerId_cityId: { providerId: two, cityId: cityIds.yangon } } });
    await assert.rejects(() => providers.updatePrice(operator, otherPrice.id, { fee: '0' }), e => e.code === 'CITY_PRICE_NOT_FOUND');
    assert.equal((await providers.myProvider(operator)).provider.id, one);
    assert.equal(await prisma.deliveryCityPrice.count({ where: { providerId: one, cityId: cityIds.yangon } }), 1);
    // A concurrent write can serialize before or after creation, but cannot produce a mixed/unknown fee.
    const results = await Promise.allSettled([
      ...Array.from({ length: 4 }, () => orders.createOrder(sme.id, input(one))),
      putPrice(operator, one, 'yangon', { fee: '5500.50' }),
    ]);
    for (const result of results.slice(0, 4)) {
      assert.equal(result.status, 'fulfilled', result.status === 'rejected' ? `${result.reason.code}: ${result.reason.message}` : undefined);
      assert.ok(['4500.25', '5500.50'].includes(result.value.deliveryFee));
      assert.equal(result.value.status, 'CREATED');
    }
    assert.equal(results[4].status, 'fulfilled');
    assert.equal((await prisma.parcelOrder.findUnique({ where: { id: first.id } })).deliveryFee.toFixed(2), '3500.00');
    console.log('Development pricing checks verified with isolated UUID fixtures; original business records untouched.');
  } finally {
    await prisma.parcelOrder.deleteMany({ where: { ownerId: sme.id, deliveryProviderId: { in: providerIds } } });
    await prisma.deliveryTownshipProvider.deleteMany({ where: { providerId: { in: providerIds } } });
    await prisma.deliveryCityPrice.deleteMany({ where: { providerId: { in: providerIds } } });
    await prisma.profile.updateMany({ where: { id: { in: [operator.id, otherOperator.id] }, providerId: { in: providerIds } }, data: { providerId: null } });
    await prisma.deliveryProvider.deleteMany({ where: { id: { in: providerIds } } });
    await prisma.profile.deleteMany({ where: { id: { in: [sme.id, operator.id, otherOperator.id] } } });
    await prisma.$disconnect();
  }
});

import { randomUUID } from "node:crypto";
import { prisma } from "../../config/prisma";
import type { Role } from "../../generated/prisma/enums";

export function overview(input: { page: number; pageSize: number; search?: string }) {
  const search = input.search?.trim();
  const searchLower = search?.toLowerCase();
  const roles: { role: Role; label: string }[] = [
    { role: "ADMIN", label: "admin" },
    { role: "SME", label: "seller" },
    { role: "OPERATOR", label: "operator" },
    { role: "RIDER", label: "rider" },
  ];
  const matchingRoles = roles.filter(({ role, label }) => role.toLowerCase().includes(searchLower ?? "") || label.includes(searchLower ?? ""));
  const where = {
    account: { isNot: null },
    ...(search ? {
      OR: [
        { fullName: { contains: search, mode: "insensitive" as const } },
        { account: { is: { email: { contains: search, mode: "insensitive" as const } } } },
        { provider: { is: { name: { contains: search, mode: "insensitive" as const } } } },
        ...(matchingRoles.length ? [{ role: { in: matchingRoles.map(({ role }) => role) } }] : []),
      ],
    } : {}),
  };
  return prisma.$transaction(async tx => {
    const [users, totalUsers, providers] = await Promise.all([
      tx.profile.findMany({
        where,
        select: {
          id: true,
          role: true,
          fullName: true,
          phone: true,
          providerId: true,
          createdAt: true,
          provider: { select: { id: true, name: true, isActive: true } },
          account: { select: { email: true, emailVerifiedAt: true, isSuspended: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      tx.profile.count({ where }),
      tx.deliveryProvider.findMany({
        select: { id: true, name: true, isActive: true, createdAt: true, _count: { select: { operators: true, orders: true } } },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
    ]);
    return {
      users: users.filter(user => user.account !== null).map(user => ({
        id: user.id,
        role: user.role,
        fullName: user.fullName,
        phone: user.phone,
        providerId: user.providerId,
        provider: user.provider,
        email: user.account!.email,
        emailVerified: user.account!.emailVerifiedAt !== null,
        isSuspended: user.account!.isSuspended,
        createdAt: user.createdAt,
      })),
      providers: providers.map(({ _count, ...provider }) => ({
        ...provider,
        operatorCount: _count.operators,
        orderCount: _count.orders,
      })),
      pagination: {
        page: input.page,
        pageSize: input.pageSize,
        total: totalUsers,
        totalPages: Math.ceil(totalUsers / input.pageSize),
      },
    };
  }, { isolationLevel: "RepeatableRead" });
}

export async function createProvider(name: string) {
  return prisma.deliveryProvider.create({ data: { name }, select: { id: true, name: true, isActive: true, createdAt: true } });
}

export async function deleteProvider(id: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "public"."legacy_delivery_services" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const provider = await tx.deliveryProvider.findUnique({
      where: { id },
      select: {
        id: true,
        _count: { select: { cityPrices: true, townshipCoverage: true, orders: true, operators: true, invitations: true, incidents: true } },
      },
    });
    if (!provider) return "PROVIDER_NOT_FOUND" as const;
    const count = Object.values(provider._count).reduce((total, value) => total + value, 0);
    if (count > 0) {
      await tx.deliveryProvider.update({ where: { id }, data: { isActive: false } });
      return "DEACTIVATED" as const;
    }
    await tx.deliveryProvider.delete({ where: { id } });
    return "DELETED" as const;
  }, { isolationLevel: "Serializable" });
}

export async function createManagedAccount(data: {
  email: string;
  passwordHash: string;
  role: Exclude<Role, "ADMIN">;
  fullName?: string;
  phone?: string;
}) {
  const id = randomUUID();
  return prisma.account.create({
    data: {
      email: data.email,
      passwordHash: data.passwordHash,
      profile: { create: { id, role: data.role, fullName: data.fullName ?? null, phone: data.phone ?? null } },
    },
    select: { id: true, email: true, isSuspended: true, emailVerifiedAt: true, profile: { select: { role: true, fullName: true, phone: true } } },
  });
}

export async function updateManagedAccount(id: string, data: {
  email?: string;
  role?: Exclude<Role, "ADMIN">;
  fullName?: string | null;
  phone?: string | null;
}) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "public"."accounts" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const current = await tx.account.findUnique({
      where: { id },
      select: { id: true, email: true, profile: { select: { role: true } } },
    });
    if (!current) return "ACCOUNT_NOT_FOUND" as const;
    if (current.profile.role === "ADMIN" && data.role !== undefined) return "ADMIN_ROLE_CHANGE_FORBIDDEN" as const;

    const emailChanged = data.email !== undefined && data.email !== current.email;
    const identityChanged = emailChanged || (data.role !== undefined && data.role !== current.profile.role);
    const profileData = {
      ...(data.role === undefined ? {} : { role: data.role }),
      ...(data.fullName === undefined ? {} : { fullName: data.fullName }),
      ...(data.phone === undefined ? {} : { phone: data.phone }),
      ...(data.role !== undefined && data.role !== "OPERATOR" ? { providerId: null } : {}),
    };
    const updated = await tx.account.update({
      where: { id },
      data: {
        ...(emailChanged ? { email: data.email, emailVerifiedAt: null } : {}),
        ...(Object.keys(profileData).length ? { profile: { update: profileData } } : {}),
      },
      select: { id: true, email: true, isSuspended: true, emailVerifiedAt: true, profile: { select: { role: true, fullName: true, phone: true } } },
    });
    if (emailChanged) {
      await tx.emailVerificationToken.deleteMany({ where: { accountId: id } });
      await tx.passwordResetToken.deleteMany({ where: { accountId: id } });
    }
    if (identityChanged) await tx.authSession.deleteMany({ where: { accountId: id } });
    return { account: updated, emailChanged };
  }, { isolationLevel: "Serializable" });
}

export async function deleteManagedAccount(id: string) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "public"."accounts" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const account = await tx.account.findUnique({
      where: { id },
      select: {
        id: true,
        isSuspended: true,
        profile: { select: { role: true, _count: { select: {
          orders: true,
          operatorOrders: true,
          statusEvents: true,
          riderAssignments: true,
          assignedParcels: true,
          incidents: true,
          reviewedIncidents: true,
        } } } },
        _count: { select: { riderInvitations: true } },
      },
    });
    if (!account) return "ACCOUNT_NOT_FOUND" as const;
    if (account.profile.role === "ADMIN") return "ADMIN_DELETE_FORBIDDEN" as const;
    const profileReferences = Object.values(account.profile._count).reduce((total, value) => total + value, 0);
    if (profileReferences + account._count.riderInvitations > 0) {
      await tx.account.update({ where: { id }, data: { isSuspended: true } });
      await tx.authSession.deleteMany({ where: { accountId: id } });
      return "SUSPENDED" as const;
    }
    await tx.account.delete({ where: { id } });
    return "DELETED" as const;
  }, { isolationLevel: "Serializable" });
}

export async function updateProvider(id: string, data: { name?: string; isActive?: boolean }) {
  const updated = await prisma.deliveryProvider.updateMany({ where: { id }, data });
  if (updated.count !== 1) return null;
  return prisma.deliveryProvider.findUnique({
    where: { id },
    select: { id: true, name: true, isActive: true, createdAt: true },
  });
}

export async function assignOperator(operatorId: string, providerId: string | null) {
  return prisma.$transaction(async tx => {
    const operator = await tx.profile.findFirst({
      where: { id: operatorId, role: "OPERATOR" },
      select: {
        id: true,
        deactivatedAt: true,
        account: { select: { isSuspended: true, emailVerifiedAt: true } },
      },
    });
    if (!operator) return "OPERATOR_NOT_FOUND" as const;
    if (operator.account?.isSuspended) return "ACCOUNT_SUSPENDED" as const;
    if (!operator.account?.emailVerifiedAt || operator.deactivatedAt) return "OPERATOR_NOT_ACTIVE" as const;

    if (providerId) {
      const provider = await tx.deliveryProvider.findUnique({ where: { id: providerId }, select: { isActive: true } });
      if (!provider) return "PROVIDER_NOT_FOUND" as const;
      if (!provider.isActive) return "PROVIDER_INACTIVE" as const;
    }

    await tx.profile.update({ where: { id: operatorId }, data: { providerId } });
    return "assigned" as const;
  }, { isolationLevel: "Serializable" });
}

export async function setAccountSuspended(accountId: string, suspended: boolean) {
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "public"."accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    const account = await tx.account.findUnique({
      where: { id: accountId },
      select: { id: true, isSuspended: true, profile: { select: { role: true } } },
    });
    if (!account) return "ACCOUNT_NOT_FOUND" as const;
    if (account.profile.role === "ADMIN") return "ADMIN_SUSPENSION_FORBIDDEN" as const;

    await tx.account.update({ where: { id: accountId }, data: { isSuspended: suspended } });
    if (suspended && !account.isSuspended) {
      await tx.authSession.deleteMany({ where: { accountId } });
    }
    return "updated" as const;
  }, { isolationLevel: "Serializable" });
}

export function isUniqueConflict(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}


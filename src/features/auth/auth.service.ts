import crypto from 'node:crypto';
import argon2 from 'argon2';
import { Prisma, Role } from '../../generated/prisma/client.js';
import { ApiError } from '../../lib/api-error.js';
import { prisma } from '../../lib/prisma.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';
import {
  generateRefreshToken,
  getRefreshTokenExpiresAt,
  hashRefreshToken,
  signAccessToken,
} from './auth.tokens.js';
import { USER_PUBLIC_SELECT, type AuthSessionResult, type PublicUser } from './auth.types.js';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

export const authService = {
  async register(input: RegisterInput): Promise<AuthSessionResult> {
    const existing = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing !== null) {
      throw ApiError.conflict('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });

    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = getRefreshTokenExpiresAt();

    let user: PublicUser;
    try {
      user = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email: input.email,
            fullName: input.fullName,
            passwordHash,
            role: Role.USER,
          },
          select: USER_PUBLIC_SELECT,
        });

        await tx.refreshToken.create({
          data: {
            tokenHash,
            familyId,
            userId: createdUser.id,
            expiresAt,
          },
        });

        return createdUser;
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw ApiError.conflict('An account with this email already exists');
      }
      throw error;
    }

    const accessToken = await signAccessToken({
      userId: user.id,
      role: user.role,
    });

    return {
      user,
      accessToken,
      refreshToken: rawRefreshToken,
    };
  },

  async login(input: LoginInput): Promise<AuthSessionResult> {
    const record = await prisma.user.findUnique({
      where: { email: input.email },
      select: {
        ...USER_PUBLIC_SELECT,
        passwordHash: true,
      },
    });

    if (record === null) {
      throw ApiError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordValid = await argon2
      .verify(record.passwordHash, input.password)
      .catch(() => false);
    if (!passwordValid) {
      throw ApiError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
    }

    const user: PublicUser = {
      id: record.id,
      email: record.email,
      fullName: record.fullName,
      role: record.role,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };

    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const familyId = crypto.randomUUID();
    const expiresAt = getRefreshTokenExpiresAt();

    await prisma.refreshToken.create({
      data: {
        tokenHash,
        familyId,
        userId: user.id,
        expiresAt,
      },
    });

    const accessToken = await signAccessToken({
      userId: user.id,
      role: user.role,
    });

    return {
      user,
      accessToken,
      refreshToken: rawRefreshToken,
    };
  },

  async refresh(rawToken: string | undefined): Promise<AuthSessionResult> {
    if (rawToken === undefined) {
      throw ApiError.unauthorized('Refresh token is required');
    }

    const incomingHash = hashRefreshToken(rawToken);
    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash: incomingHash },
      include: {
        user: {
          select: USER_PUBLIC_SELECT,
        },
      },
    });

    if (storedToken === null) {
      throw ApiError.unauthorized('Invalid refresh token');
    }

    const now = new Date();

    if (storedToken.revokedAt !== null) {
      await prisma.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });
      throw ApiError.unauthorized('Refresh token reuse detected; session revoked');
    }

    if (storedToken.expiresAt <= now) {
      await prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { revokedAt: now },
      });
      throw ApiError.unauthorized('Refresh token has expired');
    }

    const nextRawRefreshToken = generateRefreshToken();
    const nextTokenHash = hashRefreshToken(nextRawRefreshToken);
    const nextExpiresAt = getRefreshTokenExpiresAt(now);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { revokedAt: now },
      }),
      prisma.refreshToken.create({
        data: {
          tokenHash: nextTokenHash,
          familyId: storedToken.familyId,
          userId: storedToken.userId,
          expiresAt: nextExpiresAt,
        },
      }),
    ]);

    const user: PublicUser = storedToken.user;
    const accessToken = await signAccessToken({
      userId: user.id,
      role: user.role,
    });

    return {
      user,
      accessToken,
      refreshToken: nextRawRefreshToken,
    };
  },

  async logout(rawToken: string | undefined): Promise<void> {
    if (rawToken === undefined) {
      return;
    }

    const tokenHash = hashRefreshToken(rawToken);
    await prisma.refreshToken.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  },

  async getMe(userId: string): Promise<PublicUser> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: USER_PUBLIC_SELECT,
    });

    if (user === null) {
      throw ApiError.unauthorized('User account no longer exists');
    }

    return user;
  },
};

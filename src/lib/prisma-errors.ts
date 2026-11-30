import { Prisma } from '../generated/prisma/client.js';

export type KnownPrismaErrorCode = 'P2002' | 'P2003' | 'P2025';

export function isPrismaKnownRequestError(
  error: unknown,
  code?: KnownPrismaErrorCode,
): error is Prisma.PrismaClientKnownRequestError {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }

  return code === undefined ? true : error.code === code;
}

export function isUniqueConstraintError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return isPrismaKnownRequestError(error, 'P2002');
}

export function isForeignKeyConstraintError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return isPrismaKnownRequestError(error, 'P2003');
}

export function isRecordNotFoundError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return isPrismaKnownRequestError(error, 'P2025');
}

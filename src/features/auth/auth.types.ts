import type { Prisma, Role } from '../../generated/prisma/client.js';

export const USER_PUBLIC_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthContext {
  userId: string;
  role: Role;
}

export interface AuthResponsePayload {
  user: PublicUser;
  accessToken: string;
}

export interface AuthSessionResult extends AuthResponsePayload {
  refreshToken: string;
}

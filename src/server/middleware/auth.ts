import { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { DecodedIdToken } from 'firebase-admin/auth';
import { db } from '../../db/index.ts';
import {
  adminActivityLogs,
  adminUsers,
  permissions,
  profiles,
  rolePermissions,
  roles,
} from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';

export interface AdminSessionUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  roleId: number;
  roleName: string;
  roleSlug: string;
  permissions: string[];
  lastLoginAt: Date | null;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  adminUser?: AdminSessionUser;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

export async function logAudit(params: {
  adminEmail: string;
  adminRole?: string | null;
  action: string;
  module: string;
  status?: 'success' | 'failed';
  targetId?: string | number | null;
  details: string;
  req?: Request;
}) {
  try {
    await db.insert(adminActivityLogs).values({
      adminEmail: params.adminEmail,
      adminRole: params.adminRole ?? null,
      action: params.action,
      module: params.module,
      status: params.status ?? 'success',
      targetId: params.targetId !== undefined && params.targetId !== null ? String(params.targetId) : null,
      details: params.details,
      ipAddress: params.req ? getClientIp(params.req) : null,
      userAgent: params.req ? String(params.req.headers['user-agent'] ?? '').slice(0, 240) : null,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await logAudit({
      adminEmail: 'anonymous',
      action: 'UNAUTHORIZED_ACCESS',
      module: 'security',
      status: 'failed',
      details: `Missing Bearer token on ${req.method} ${req.originalUrl}`,
      req,
    });
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
  }

  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    await logAudit({
      adminEmail: 'unknown',
      action: 'LOGIN_FAILED',
      module: 'security',
      status: 'failed',
      details: `Invalid or expired ID token on ${req.method} ${req.originalUrl}`,
      req,
    });
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }

  const email = (decodedToken.email ?? '').toLowerCase();
  const fullName = decodedToken.name ?? email.split('@')[0] ?? 'Admin User';
  const avatarUrl = decodedToken.picture ?? null;

  if (!email) {
    return res.status(403).json({ error: 'Account email is required for admin access' });
  }

  try {
    // 1. Atomic upsert profile
    const [profile] = await db
      .insert(profiles)
      .values({
        uid: decodedToken.uid,
        email,
        fullName,
        avatarUrl,
        accountType: 'admin',
        status: 'active',
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email,
          fullName,
          avatarUrl,
          updatedAt: new Date(),
        },
      })
      .returning();

    // 2. Find admin record by email or uid
    let [adminRow] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.email, email))
      .limit(1);

    // First-run bootstrap: if the signed-in email isn't in admin_users yet AND no admin has a linked uid yet,
    // allow the project owner / first admin to claim Super Admin access cleanly.
    if (!adminRow) {
      const existingAdmins = await db.select().from(adminUsers).limit(10);
      const anyLinked = existingAdmins.some((a) => Boolean(a.uid));
      if (!anyLinked) {
        const [superRole] = await db
          .select()
          .from(roles)
          .where(eq(roles.slug, 'super_admin'))
          .limit(1);
        if (superRole) {
          const [created] = await db
            .insert(adminUsers)
            .values({
              profileId: profile.id,
              uid: decodedToken.uid,
              email,
              fullName,
              avatarUrl,
              roleId: superRole.id,
              isActive: true,
              lastLoginAt: new Date(),
            })
            .onConflictDoUpdate({
              target: adminUsers.email,
              set: {
                uid: decodedToken.uid,
                profileId: profile.id,
                avatarUrl,
                lastLoginAt: new Date(),
              },
            })
            .returning();
          adminRow = created;
        }
      }
    }

    if (!adminRow) {
      await logAudit({
        adminEmail: email,
        action: 'LOGIN_FAILED',
        module: 'security',
        status: 'failed',
        details: `Non-admin account attempted to access ${req.originalUrl}`,
        req,
      });
      return res.status(403).json({
        error: 'Access Denied: Your account does not have NIKITA admin privileges. Ask a Super Admin to invite your email.',
      });
    }

    if (!adminRow.isActive) {
      await db
        .update(adminUsers)
        .set({
          failedLoginCount: adminRow.failedLoginCount + 1,
          lastFailedLoginAt: new Date(),
        })
        .where(eq(adminUsers.id, adminRow.id));

      await logAudit({
        adminEmail: email,
        action: 'LOGIN_FAILED',
        module: 'security',
        status: 'failed',
        details: 'Suspended admin account attempted access',
        req,
      });
      return res.status(403).json({ error: 'Your admin account has been deactivated.' });
    }

    // Link uid / profile on first sign-in or refresh lastLoginAt if stale
    if (!adminRow.uid || adminRow.profileId !== profile.id) {
      const [updated] = await db
        .update(adminUsers)
        .set({
          uid: decodedToken.uid,
          profileId: profile.id,
          avatarUrl: adminRow.avatarUrl ?? avatarUrl,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(adminUsers.id, adminRow.id))
        .returning();
      adminRow = updated;
    }

    // Load role and permissions
    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.id, adminRow.roleId))
      .limit(1);

    const permRows = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, adminRow.roleId));

    req.firebaseUser = decodedToken;
    req.adminUser = {
      id: adminRow.id,
      uid: decodedToken.uid,
      email: adminRow.email,
      fullName: adminRow.fullName,
      phone: adminRow.phone,
      avatarUrl: adminRow.avatarUrl,
      roleId: adminRow.roleId,
      roleName: roleRow?.name ?? 'Admin',
      roleSlug: roleRow?.slug ?? 'admin',
      permissions: permRows.map((p) => p.code),
      lastLoginAt: adminRow.lastLoginAt,
    };

    return next();
  } catch (error) {
    console.error('Auth middleware database error:', error);
    return res.status(500).json({ error: 'Authentication verification failed. Please try again.' });
  }
};

export const requirePermission = (permissionCode: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const admin = req.adminUser;
    if (!admin) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (admin.roleSlug === 'super_admin' || admin.permissions.includes(permissionCode)) {
      return next();
    }
    await logAudit({
      adminEmail: admin.email,
      adminRole: admin.roleName,
      action: 'PERMISSION_DENIED',
      module: 'security',
      status: 'failed',
      details: `Attempted ${req.method} ${req.originalUrl} without permission ${permissionCode}`,
      req,
    });
    return res.status(403).json({
      error: `Forbidden: Missing required permission (${permissionCode})`,
    });
  };
};

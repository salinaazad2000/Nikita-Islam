import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, ShieldCheck, CheckCircle2, X } from 'lucide-react';
import { apiRequest, formatDateTime } from '../../lib/api';
import {
  ActivityLogRecord,
  AdminUserRecord,
  PermissionRecord,
  RoleRecord,
} from '../../types/admin';
import { StatusBadge } from './StatusBadge';

interface SecurityViewProps {
  mode: 'admin_users' | 'roles' | 'security';
}

export const SecurityView: React.FC<SecurityViewProps> = ({ mode }) => {
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [logFilter, setLogFilter] = useState<'all' | 'logins' | 'failed'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === 'admin_users') {
        const [usersRes, rolesRes] = await Promise.all([
          apiRequest<AdminUserRecord[]>('/api/admin/users'),
          apiRequest<{ roles: RoleRecord[]; permissions: PermissionRecord[] }>('/api/admin/roles'),
        ]);
        setAdminUsers(usersRes);
        setRoles(rolesRes.roles);
        if (!inviteRoleId && rolesRes.roles[0]) {
          setInviteRoleId(String(rolesRes.roles[0].id));
        }
      } else if (mode === 'roles') {
        const rolesRes = await apiRequest<{ roles: RoleRecord[]; permissions: PermissionRecord[] }>(
          '/api/admin/roles'
        );
        setRoles(rolesRes.roles);
        setPermissions(rolesRes.permissions);
      } else {
        const logsRes = await apiRequest<ActivityLogRecord[]>(
          `/api/admin/activity-logs?filter=${logFilter}`
        );
        setLogs(logsRes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load security data');
    } finally {
      setLoading(false);
    }
  }, [mode, logFilter, inviteRoleId]);

  useEffect(() => {
    loadAll();
  }, [mode, logFilter]);

  const handleInviteAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: {
          email: inviteEmail.trim(),
          fullName: inviteName.trim(),
          phone: invitePhone.trim() || undefined,
          roleId: Number(inviteRoleId),
          isActive: true,
        },
      });
      setInviteOpen(false);
      setInviteEmail('');
      setInviteName('');
      setInvitePhone('');
      setMsg('Admin account authorized. They can now sign in via Google OAuth.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add admin user');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: AdminUserRecord) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: { isActive: !u.isActive },
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update admin status');
    }
  };

  const handleChangeRole = async (userId: number, roleId: number) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: { roleId },
      });
      setMsg('Admin role updated and logged.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change admin role');
    }
  };

  const handleToggleRolePermission = async (role: RoleRecord, permId: number) => {
    if (role.slug === 'super_admin') return;
    const exists = role.permissionIds.includes(permId);
    const nextIds = exists
      ? role.permissionIds.filter((id) => id !== permId)
      : [...role.permissionIds, permId];
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/api/admin/roles/${role.id}/permissions`, {
        method: 'PUT',
        body: { permissionIds: nextIds },
      });
      setRoles((prev) =>
        prev.map((r) => (r.id === role.id ? { ...r, permissionIds: nextIds } : r))
      );
      setMsg(`Updated permissions for ${role.name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save permission change');
    }
  };

  return (
    <div className="space-y-5">
      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {msg}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* MODE 1: ADMIN USERS */}
      {mode === 'admin_users' && (
        <>
          <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">
                Admin Team & Access Control
              </h2>
              <p className="text-xs text-[#6B5475]">
                Authorize NIKITA executives and managers across 6 distinct RBAC roles.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg nikita-royal-gradient text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-[#E6C775]" />
              Authorize Admin User
            </button>
          </div>

          <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                    <th className="px-5 py-3.5 font-semibold">Admin User</th>
                    <th className="px-4 py-3.5 font-semibold">Assigned Role</th>
                    <th className="px-4 py-3.5 font-semibold">Last Login</th>
                    <th className="px-4 py-3.5 font-semibold text-center">Failed Logins</th>
                    <th className="px-4 py-3.5 font-semibold">Status</th>
                    <th className="px-5 py-3.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECF8] text-xs">
                  {adminUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF7FC]/75">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#26112C]">{u.fullName}</p>
                        <p className="text-[11px] text-[#7A5E87]">{u.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={u.roleId}
                          onChange={(e) => handleChangeRole(u.id, Number(e.target.value))}
                          className="px-2.5 py-1.5 border border-[#E8DCF2] rounded-lg bg-white text-xs font-semibold text-[#3B0D44]"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3.5 text-[#594364] whitespace-nowrap">
                        {formatDateTime(u.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-[#594364]">
                        {u.failedLoginCount}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge value={u.isActive ? 'active' : 'inactive'} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className="px-3 py-1.5 rounded-lg border border-[#E8DCF2] hover:border-[#9D174D] font-semibold text-[#3B0D44] cursor-pointer"
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {inviteOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#26112C]/55 backdrop-blur-xs">
              <div className="bg-white rounded-2xl border border-[#E8DCF2] w-full max-w-md shadow-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EFE6F7] nikita-soft-gradient flex items-center justify-between">
                  <h3 className="font-display text-2xl font-semibold text-[#26112C]">
                    Authorize New Admin
                  </h3>
                  <button
                    type="button"
                    onClick={() => setInviteOpen(false)}
                    className="p-1 text-[#6B5475] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleInviteAdmin} className="p-6 space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">
                      Google Workspace Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="manager@nikita.com"
                      className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">Phone</label>
                    <input
                      type="text"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                      className="w-full px-3 py-2 font-mono border border-[#E8DCF2] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#3B0D44] mb-1">Role *</label>
                    <select
                      value={inviteRoleId}
                      onChange={(e) => setInviteRoleId(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8DCF2] rounded-lg bg-white font-semibold"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setInviteOpen(false)}
                      className="px-4 py-2 rounded-lg border border-[#E8DCF2] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg nikita-royal-gradient text-white font-semibold cursor-pointer"
                    >
                      {saving ? 'Authorizing...' : 'Authorize Admin'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODE 2: ROLES & PERMISSIONS MATRIX */}
      {mode === 'roles' && (
        <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
          <div className="p-5 border-b border-[#EFE6F7]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#C9A24D]" />
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">
                Role-Based Access Control (RBAC) Matrix
              </h2>
            </div>
            <p className="text-xs text-[#6B5475] mt-1">
              Toggle module permissions per role. Enforced server-side on every Express API route.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                  <th className="px-5 py-3.5 font-semibold min-w-[200px]">Permission</th>
                  {roles.map((r) => (
                    <th key={r.id} className="px-3 py-3.5 font-semibold text-center whitespace-nowrap">
                      {r.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3ECF8]">
                {permissions.map((perm) => (
                  <tr key={perm.id} className="hover:bg-[#FAF7FC]/75">
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#26112C]">{perm.label}</p>
                      <p className="font-mono text-[10px] text-[#8C6D9B]">{perm.code}</p>
                    </td>
                    {roles.map((r) => {
                      const checked =
                        r.slug === 'super_admin' || r.permissionIds.includes(perm.id);
                      return (
                        <td key={`${r.id}-${perm.id}`} className="px-3 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={r.slug === 'super_admin'}
                            onChange={() => handleToggleRolePermission(r, perm.id)}
                            className="w-4 h-4 accent-[#9D174D] cursor-pointer disabled:opacity-50"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODE 3: SECURITY & ACTIVITY LOGS */}
      {mode === 'security' && (
        <>
          <div className="bg-white rounded-xl border border-[#E8DCF2] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#26112C]">
                Security Audit & Login Activity History
              </h2>
              <p className="text-xs text-[#6B5475]">
                Immutable server-side record of sign-ins, failed attempts, and administrative
                mutations.
              </p>
            </div>
            <div className="inline-flex bg-[#FAF7FC] border border-[#E8DCF2] rounded-lg p-1 gap-1">
              {[
                { key: 'all', label: 'All Events' },
                { key: 'logins', label: 'Login History' },
                { key: 'failed', label: 'Failed Attempts' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setLogFilter(t.key as typeof logFilter)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                    logFilter === t.key ? 'bg-[#9D174D] text-white' : 'text-[#594364]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E8DCF2] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF7FC] border-b border-[#EFE6F7] text-[11px] uppercase tracking-wider text-[#7A5E87]">
                    <th className="px-5 py-3.5 font-semibold">Timestamp</th>
                    <th className="px-4 py-3.5 font-semibold">Admin / Actor</th>
                    <th className="px-4 py-3.5 font-semibold">Action & Module</th>
                    <th className="px-4 py-3.5 font-semibold">Details</th>
                    <th className="px-5 py-3.5 font-semibold">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3ECF8] text-xs">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF7FC]/75">
                      <td className="px-5 py-3 font-mono text-[11px] text-[#6B5475] whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#26112C]">{log.adminEmail}</p>
                        <p className="text-[11px] text-[#8C6D9B]">
                          {log.adminRole || 'External'} {log.ipAddress ? `· ${log.ipAddress}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#3B0D44]">{log.action}</p>
                        <p className="text-[11px] text-[#8C6D9B] capitalize">{log.module}</p>
                      </td>
                      <td className="px-4 py-3 text-[#4B3456] max-w-md">{log.details}</td>
                      <td className="px-5 py-3">
                        <StatusBadge value={log.status} />
                      </td>
                    </tr>
                  ))}
                  {!loading && logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#8C6D9B]">
                        No security events in this category yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

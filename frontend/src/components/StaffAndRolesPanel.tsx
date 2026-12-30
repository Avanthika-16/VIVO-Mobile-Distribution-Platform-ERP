import React, { useEffect, useState } from 'react';
import {
  Users,
  Shield,
  Plus,
  Edit3,
  Power,
  Activity,
  Trash2,
  X,
  Check,
} from 'lucide-react';
import { api, getApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface PermModule {
  key: string;
  label: string;
  group: string;
}

export function StaffAndRolesPanel({
  branches,
  onChanged,
}: {
  branches: any[];
  onChanged?: () => void;
}) {
  const { user: currentUser, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'staff' | 'roles'>('staff');
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<PermModule[]>([]);
  const [search, setSearch] = useState('');

  // Create/Edit user state
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: 'Password@123',
    custom_role_id: '',
    branch_id: branches[0]?.branch_id || '',
    module_permissions: [] as string[],
    useCustomPerms: false,
  });

  // Activity modal
  const [activityUser, setActivityUser] = useState<any | null>(null);
  const [activityData, setActivityData] = useState<any>(null);

  // Role form
  const [editingRole, setEditingRole] = useState<any | null>(null);
  const [roleForm, setRoleForm] = useState({
    name: '',
    base_role: 'WAREHOUSE',
    description: '',
    permissions: [] as string[],
  });

  const isSuper = currentUser?.role === 'MANAGEMENT';
  const canManageRoles = hasPermission('role_management');

  const loadData = async () => {
    try {
      const [u, r, c] = await Promise.all([
        api.get('/users'),
        api.get('/roles'),
        api.get('/permissions/catalog'),
      ]);
      setUsers(u.data);
      setRoles(r.data);
      setCatalog(c.data);
      if (r.data[0] && !userForm.custom_role_id) {
        const def = r.data.find((x: any) => x.slug === 'warehouse-staff') || r.data[0];
        setUserForm((f) => ({ ...f, custom_role_id: def.role_id }));
      }
      if (branches[0] && !userForm.branch_id) {
        setUserForm((f) => ({ ...f, branch_id: branches[0].branch_id }));
      }
    } catch (e) {
      showToast(getApiError(e), 'error');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetUserForm = () => {
    setEditingUser(null);
    const def = roles.find((x) => x.slug === 'warehouse-staff') || roles[0];
    setUserForm({
      name: '',
      email: '',
      password: 'Password@123',
      custom_role_id: def?.role_id || '',
      branch_id: branches[0]?.branch_id || currentUser?.branch_id || '',
      module_permissions: [],
      useCustomPerms: false,
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        name: userForm.name,
        email: userForm.email,
        custom_role_id: userForm.custom_role_id || null,
        branch_id: userForm.branch_id,
        module_permissions: userForm.useCustomPerms ? userForm.module_permissions : null,
      };
      if (userForm.password.trim()) {
        payload.password = userForm.password.trim();
      }
      if (editingUser) {
        await api.patch(`/users/${editingUser.user_id}`, payload);
        showToast('Employee updated successfully.', 'success');
      } else {
        await api.post('/users', { ...payload, password: userForm.password || 'Password@123' });
        showToast('Employee account created.', 'success');
      }
      resetUserForm();
      await loadData();
      onChanged?.();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const startEditUser = (u: any) => {
    setEditingUser(u);
    const hasCustom = Array.isArray(u.module_permissions) && u.module_permissions.length > 0;
    setUserForm({
      name: u.name,
      email: u.email,
      password: '',
      custom_role_id: u.custom_role_id || roles.find((r) => r.base_role === u.role)?.role_id || '',
      branch_id: u.branch_id,
      module_permissions: hasCustom ? u.module_permissions : u.effective_permissions || [],
      useCustomPerms: hasCustom,
    });
  };

  const toggleActive = async (u: any) => {
    try {
      await api.patch(`/users/${u.user_id}/toggle-active`);
      showToast(`${u.name} ${u.is_active ? 'deactivated' : 'activated'}.`, 'info');
      await loadData();
      onChanged?.();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const viewActivity = async (u: any) => {
    setActivityUser(u);
    setActivityData(null);
    try {
      const { data } = await api.get(`/users/${u.user_id}/activity`);
      setActivityData(data);
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRole) {
        await api.patch(`/roles/${editingRole.role_id}`, roleForm);
        showToast('Role permissions updated.', 'success');
      } else {
        await api.post('/roles', roleForm);
        showToast('Custom role created.', 'success');
      }
      setEditingRole(null);
      setRoleForm({ name: '', base_role: 'WAREHOUSE', description: '', permissions: [] });
      await loadData();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const handleDeleteRole = async (r: any) => {
    try {
      await api.delete(`/roles/${r.role_id}`);
      showToast(`Role "${r.name}" deleted.`, 'info');
      await loadData();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  };

  const togglePermInList = (list: string[], key: string) =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];

  const groupedCatalog = catalog.reduce<Record<string, PermModule[]>>((acc, m) => {
    acc[m.group] = acc[m.group] || [];
    acc[m.group].push(m);
    return acc;
  }, {});

  const filteredUsers = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.branch?.code?.toLowerCase().includes(q) ||
      (u.custom_role?.name || u.role).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSubTab('staff')}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
            subTab === 'staff' ? 'bg-indigo-600 text-white' : 'erp-btn-ghost'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Staff Accounts ({users.length})
        </button>
        {canManageRoles && (
          <button
            onClick={() => setSubTab('roles')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
              subTab === 'roles' ? 'bg-indigo-600 text-white' : 'erp-btn-ghost'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Roles & Permissions ({roles.length})
          </button>
        )}
      </div>

      {subTab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Add / Edit Employee Form */}
          <form onSubmit={handleSaveUser} className="erp-card p-5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Plus className="w-4 h-4 text-cyan-400" />
                {editingUser ? `Edit ${editingUser.name}` : 'Add New Employee'}
              </h3>
              {editingUser && (
                <button type="button" onClick={resetUserForm} className="text-xs text-[var(--text-muted)] hover:text-white">
                  Cancel
                </button>
              )}
            </div>
            <input
              required
              placeholder="Full Name"
              value={userForm.name}
              onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
              className="erp-input w-full text-xs"
            />
            <input
              required
              type="email"
              placeholder="Email Address"
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              className="erp-input w-full text-xs"
            />
            <input
              type="password"
              required={!editingUser}
              placeholder={editingUser ? 'New Password (leave blank to keep)' : 'Password (min 6 chars)'}
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              className="erp-input w-full text-xs"
            />
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Assigned Role</label>
              <select
                value={userForm.custom_role_id}
                onChange={(e) => setUserForm({ ...userForm, custom_role_id: e.target.value })}
                className="erp-input w-full text-xs"
              >
                {roles
                  .filter((r) => isSuper || r.base_role !== 'MANAGEMENT')
                  .map((r) => (
                    <option key={r.role_id} value={r.role_id}>
                      {r.name} ({r.base_role})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)] block mb-1">Assigned Warehouse / Branch</label>
              <select
                disabled={!isSuper}
                value={userForm.branch_id}
                onChange={(e) => setUserForm({ ...userForm, branch_id: e.target.value })}
                className="erp-input w-full text-xs disabled:opacity-60"
              >
                {branches.map((b) => (
                  <option key={b.branch_id} value={b.branch_id}>
                    {b.code} — {b.name} ({b.type})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] pt-1">
              <input
                type="checkbox"
                checked={userForm.useCustomPerms}
                onChange={(e) => setUserForm({ ...userForm, useCustomPerms: e.target.checked })}
              />
              Override module-level permissions for this employee
            </label>

            {userForm.useCustomPerms && (
              <div className="max-h-48 overflow-y-auto p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] space-y-2 text-[11px]">
                {Object.entries(groupedCatalog).map(([group, mods]) => (
                  <div key={group}>
                    <div className="font-bold text-cyan-400 uppercase mb-1">{group}</div>
                    <div className="grid grid-cols-1 gap-1">
                      {mods.map((m) => (
                        <label key={m.key} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={userForm.module_permissions.includes(m.key)}
                            onChange={() =>
                              setUserForm((f) => ({
                                ...f,
                                module_permissions: togglePermInList(f.module_permissions, m.key),
                              }))
                            }
                          />
                          <span>{m.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button className="erp-btn-primary w-full text-xs">
              {editingUser ? 'Save Employee Changes' : 'Create Employee Account'}
            </button>
          </form>

          {/* Staff Table */}
          <div className="lg:col-span-2 erp-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-bold text-sm">Staff Directory ({filteredUsers.length})</h3>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, role, branch..."
                className="erp-input text-xs w-60"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  <tr>
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredUsers.map((u) => (
                    <tr key={u.user_id} className="hover:bg-white/5">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{u.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">{u.email}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 font-semibold">
                          {u.custom_role?.name || u.role}
                        </span>
                        <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                          {(u.effective_permissions || []).length} modules
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div>{u.branch?.code}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{u.branch?.type}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            u.is_active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {u.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => startEditUser(u)}
                          title="Edit employee"
                          className="erp-btn-ghost py-1 px-2 text-xs"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => toggleActive(u)}
                          title={u.is_active ? 'Deactivate' : 'Activate'}
                          className="erp-btn-ghost py-1 px-2 text-xs"
                        >
                          <Power className={`w-3.5 h-3.5 ${u.is_active ? 'text-amber-400' : 'text-emerald-400'}`} />
                        </button>
                        <button
                          onClick={() => viewActivity(u)}
                          title="View activity"
                          className="erp-btn-ghost py-1 px-2 text-xs"
                        >
                          <Activity className="w-3.5 h-3.5 text-cyan-400" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'roles' && canManageRoles && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSaveRole} className="erp-card p-5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {editingRole ? `Edit Role: ${editingRole.name}` : 'Create Custom Role'}
              </h3>
              {editingRole && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingRole(null);
                    setRoleForm({ name: '', base_role: 'WAREHOUSE', description: '', permissions: [] });
                  }}
                  className="text-xs text-[var(--text-muted)]"
                >
                  Cancel
                </button>
              )}
            </div>

            <input
              required
              disabled={editingRole?.is_system}
              placeholder="Role Name (e.g., Floor Supervisor)"
              value={roleForm.name}
              onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
              className="erp-input w-full text-xs disabled:opacity-60"
            />
            <select
              disabled={editingRole?.is_system}
              value={roleForm.base_role}
              onChange={(e) => setRoleForm({ ...roleForm, base_role: e.target.value })}
              className="erp-input w-full text-xs disabled:opacity-60"
            >
              <option value="WAREHOUSE">WAREHOUSE (Warehouse Portal)</option>
              <option value="CASHIER">CASHIER (Retail Operations)</option>
              <option value="WHOLESALE">WHOLESALE (Wholesale Desk)</option>
              <option value="MANAGEMENT">MANAGEMENT (Admin)</option>
            </select>
            <input
              placeholder="Description"
              value={roleForm.description}
              onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
              className="erp-input w-full text-xs"
            />

            <div className="text-[11px] font-semibold text-[var(--text-muted)] uppercase">Module Permissions</div>
            <div className="max-h-64 overflow-y-auto p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] space-y-2.5 text-[11px]">
              {Object.entries(groupedCatalog).map(([group, mods]) => (
                <div key={group}>
                  <div className="font-bold text-cyan-400 uppercase mb-1">{group}</div>
                  {mods.map((m) => (
                    <label key={m.key} className="flex items-center gap-1.5 py-0.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={roleForm.permissions.includes(m.key)}
                        onChange={() =>
                          setRoleForm((f) => ({
                            ...f,
                            permissions: togglePermInList(f.permissions, m.key),
                          }))
                        }
                      />
                      <span>{m.label}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>

            <button className="erp-btn-primary w-full text-xs">
              <Check className="w-3.5 h-3.5" />
              {editingRole ? 'Update Role Permissions' : 'Create Custom Role'}
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 h-fit">
            {roles.map((r) => (
              <div key={r.role_id} className="erp-card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm flex items-center gap-2">
                      {r.name}
                      {r.is_system && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300">DEFAULT</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Base: {r.base_role} • {r._count?.users ?? 0} employees
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditingRole(r);
                        setRoleForm({
                          name: r.name,
                          base_role: r.base_role,
                          description: r.description || '',
                          permissions: Array.isArray(r.permissions) ? r.permissions : [],
                        });
                      }}
                      className="erp-btn-ghost p-1.5 text-xs"
                      title="Edit permissions"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    {!r.is_system && (
                      <button
                        onClick={() => handleDeleteRole(r)}
                        className="erp-btn-ghost p-1.5 text-xs text-rose-400"
                        title="Delete custom role"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {r.description && <p className="text-xs text-[var(--text-secondary)]">{r.description}</p>}
                <div className="text-[11px] text-indigo-300">
                  {(Array.isArray(r.permissions) ? r.permissions : []).length} permitted modules
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Employee Activity Modal */}
      {activityUser && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="erp-card max-w-2xl w-full max-h-[80vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Employee Activity — {activityUser.name}</h3>
                <div className="text-xs text-[var(--text-muted)]">{activityUser.email}</div>
              </div>
              <button onClick={() => setActivityUser(null)} className="erp-btn-ghost p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              {!activityData ? (
                <div className="py-8 text-center text-[var(--text-muted)]">Loading activity...</div>
              ) : (
                <>
                  <div>
                    <div className="font-bold text-cyan-400 mb-2">Recent Audit Actions ({activityData.logs.length})</div>
                    {activityData.logs.length === 0 ? (
                      <div className="text-[var(--text-muted)]">No actions recorded.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {activityData.logs.slice(0, 15).map((l: any) => (
                          <div key={l.audit_id} className="p-2 rounded-lg bg-[var(--bg-surface-2)] flex justify-between">
                            <span className="font-mono text-indigo-300">{l.action}</span>
                            <span className="text-[var(--text-muted)]">{new Date(l.created_at).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-purple-400 mb-2">Stock Movements ({activityData.movements.length})</div>
                    {activityData.movements.length === 0 ? (
                      <div className="text-[var(--text-muted)]">No stock movements recorded.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {activityData.movements.slice(0, 10).map((m: any) => (
                          <div key={m.movement_id} className="p-2 rounded-lg bg-[var(--bg-surface-2)] flex justify-between">
                            <span>{m.source_type} — {m.sku?.model}</span>
                            <span className="text-[var(--text-muted)]">{new Date(m.moved_at).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

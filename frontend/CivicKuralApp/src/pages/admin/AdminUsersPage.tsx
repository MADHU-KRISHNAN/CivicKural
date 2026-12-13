import React, { useState, useEffect, useMemo } from 'react';
import apiService, { User, UserRole } from '../../services/api';
import { useTranslation } from '../../i18n';

export const AdminUsersPage: React.FC = () => {
  const { t, tRole } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'citizens' | 'hierarchy'>('citizens');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    const res = await apiService.getUsers();
    if (res.success && (res.users || res.data)) {
      setUsers((res.users || res.data) as User[]);
    }
    setLoading(false);
  };

  const handleToggleRole = (userId: string, currentRole: UserRole) => {
    const nextRole: UserRole = currentRole === 'citizen' ? 'staff' : currentRole === 'staff' ? 'admin' : 'citizen';
    setUsers((prev) =>
      prev.map((u) => (u.id === userId || u._id === userId ? { ...u, role: nextRole, userType: nextRole } : u))
    );
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch = (u.name + ' ' + u.email + ' ' + (u.department || '')).toLowerCase().includes(searchTerm.toLowerCase());
      return matchesSearch;
    });
  }, [users, searchTerm]);

  const citizens = filteredUsers.filter(u => (u.role || u.userType) === 'citizen' || (!u.role && !u.userType));
  const staffAndAdmins = filteredUsers.filter(u => (u.role || u.userType) === 'staff' || (u.role || u.userType) === 'admin');

  // Hierarchy Logic
  // Group by supervisorId
  const staffBySupervisor = useMemo(() => {
    const map = new Map<string, User[]>();
    const rootStaff: User[] = [];

    staffAndAdmins.forEach(user => {
      const uRole = user.role || user.userType;
      // If user has no supervisor, or is an admin, they are at the root
      if (!user.supervisorId || uRole === 'admin') {
        rootStaff.push(user);
      } else {
        const supId = typeof user.supervisorId === 'object' ? String((user.supervisorId as any)._id || user.supervisorId) : String(user.supervisorId);
        if (!map.has(supId)) {
          map.set(supId, []);
        }
        map.get(supId)!.push(user);
      }
    });

    return { rootStaff, map };
  }, [staffAndAdmins]);

  const renderStaffCard = (staff: User, depth: number = 0) => {
    const role = staff.role || staff.userType || 'staff';
    const isRoot = depth === 0;
    const subordinates = staffBySupervisor.map.get(staff.id || staff._id || '') || [];

    return (
      <div key={staff.id || staff._id} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: isRoot ? '24px' : '12px' }}>
        <div 
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between',
            padding: isRoot ? '16px 20px' : '12px 16px',
            backgroundColor: isRoot ? '#ffffff' : 'var(--color-slate-50)',
            borderRadius: '12px',
            border: isRoot ? '1px solid var(--color-slate-300)' : '1px solid var(--color-slate-200)',
            marginLeft: `${depth * 40}px`,
            position: 'relative',
            boxShadow: isRoot ? '0 2px 4px rgba(0,0,0,0.02)' : 'none'
          }}
        >
          {/* Visual connector line for nested items */}
          {depth > 0 && (
            <div style={{ position: 'absolute', left: '-20px', top: '50%', width: '20px', height: '2px', backgroundColor: 'var(--color-slate-300)' }} />
          )}
          {depth > 0 && (
            <div style={{ position: 'absolute', left: '-20px', bottom: '50%', width: '2px', height: '150%', backgroundColor: 'var(--color-slate-300)' }} />
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{
              width: isRoot ? '48px' : '36px',
              height: isRoot ? '48px' : '36px',
              borderRadius: '50%',
              backgroundColor: role === 'admin' ? '#f3e8ff' : '#e0f2fe',
              color: role === 'admin' ? '#7e22ce' : '#0369a1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: '700',
              fontSize: isRoot ? '20px' : '14px'
            }}>
              {(staff.name || 'U').charAt(0).toUpperCase()}
            </div>
            
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontWeight: '700', color: 'var(--color-slate-900)', fontSize: isRoot ? '16px' : '14px' }}>{staff.name || t('common.unknownUser')}</span>
                <span style={{ 
                  padding: '2px 8px', 
                  borderRadius: '10px', 
                  fontSize: '10px', 
                  fontWeight: '800', 
                  backgroundColor: role === 'admin' ? '#581c87' : staff.staffTier === 2 ? '#075985' : '#1e293b', 
                  color: role === 'admin' ? '#e9d5ff' : staff.staffTier === 2 ? '#7dd3fc' : '#cbd5e1',
                  textTransform: 'uppercase'
                }}>
                  {role === 'admin' ? t('roles.admin') : staff.staffTier === 2 ? t('roles.supervisor') : t('roles.fieldStaff')}
                </span>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--color-slate-600)', marginTop: '4px' }}>
                {staff.email} • {staff.department || t('common.generalAdmin')} {staff.phone ? `• ${staff.phone}` : ''}
              </div>
            </div>
          </div>
          
          <button
            type="button"
            onClick={() => handleToggleRole(staff.id || staff._id || '', role as UserRole)}
            style={{
              backgroundColor: 'transparent',
              color: 'var(--color-primary)',
              border: '1px solid var(--color-primary)',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            {t('adminUsers.switchRole')}
          </button>
        </div>

        {/* Recursively render subordinates */}
        {subordinates.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', position: 'relative' }}>
            {subordinates.map(sub => renderStaffCard(sub, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ backgroundColor: 'var(--color-slate-50)', minHeight: '100vh', padding: '30px 24px', width: '100%', boxSizing: 'border-box', color: 'var(--color-slate-900)' }}>
      <div style={{ marginBottom: '25px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
          <span style={{ backgroundColor: 'var(--color-primary)', color: '#ffffff', fontSize: '11px', fontWeight: '900', padding: '4px 10px', borderRadius: '12px', letterSpacing: '1px' }}>
            {t('adminUsers.badge')}
          </span>
          <span style={{ fontSize: '13px', color: 'var(--color-slate-600)' }}>{t('adminUsers.topSub')}</span>
        </div>
        <h1 style={{ fontSize: '30px', fontWeight: '900', color: 'var(--color-slate-900)' }}>
          {t('adminUsers.title')}
        </h1>
        <p style={{ color: 'var(--color-slate-600)', fontSize: '15px' }}>
          {t('adminUsers.subtitle')}
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px', borderBottom: '2px solid var(--color-slate-200)', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('citizens')}
          style={{
            background: 'none',
            border: 'none',
            padding: '12px 24px',
            fontSize: '15px',
            fontWeight: '700',
            color: activeTab === 'citizens' ? 'var(--color-primary)' : 'var(--color-slate-500)',
            borderBottom: activeTab === 'citizens' ? '3px solid var(--color-primary)' : '3px solid transparent',
            marginBottom: '-2px',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
        >
          {t('adminUsers.tabCitizens', { count: citizens.length })}
        </button>
        <button
          onClick={() => setActiveTab('hierarchy')}
          style={{
            background: 'none',
            border: 'none',
            padding: '12px 24px',
            fontSize: '15px',
            fontWeight: '700',
            color: activeTab === 'hierarchy' ? 'var(--color-primary)' : 'var(--color-slate-500)',
            borderBottom: activeTab === 'hierarchy' ? '3px solid var(--color-primary)' : '3px solid transparent',
            marginBottom: '-2px',
            cursor: 'pointer',
            transition: 'all 0.2s'
          }}
        >
          {t('adminUsers.tabHierarchy', { count: staffAndAdmins.length })}
        </button>
      </div>

      {/* Filter Toolbar */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid var(--color-slate-300)', padding: '18px', marginBottom: '25px' }}>
        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ flex: '1 1 300px', display: 'flex', alignItems: 'center', backgroundColor: 'var(--color-slate-100)', border: '1px solid var(--color-slate-300)', borderRadius: '8px', padding: '0 14px' }}>
            <span style={{ marginRight: '10px', color: 'var(--color-slate-600)' }}>🔍</span>
            <input
              type="text"
              placeholder={t('adminUsers.searchPlaceholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', padding: '12px 0', fontSize: '14px', color: 'var(--color-slate-900)' }}
            />
          </div>
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div style={{ padding: '50px', textAlign: 'center' }}>
          <span className="spinner" style={{ borderColor: 'rgba(56, 189, 248, 0.2)', borderTopColor: 'var(--color-primary)' }} />
        </div>
      ) : activeTab === 'citizens' ? (
        // Citizen Roster Table
        <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid var(--color-slate-300)', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--color-slate-100)', borderBottom: '1px solid var(--color-slate-300)', color: 'var(--color-slate-600)', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <th style={{ padding: '16px 20px' }}>{t('adminUsers.colUserEmail')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminUsers.colPhone')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminUsers.colRegDate')}</th>
                <th style={{ padding: '16px 20px' }}>{t('adminUsers.colActions')}</th>
              </tr>
            </thead>
            <tbody>
              {citizens.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ padding: '32px', textAlign: 'center', color: 'var(--color-slate-500)' }}>{t('adminUsers.noCitizens')}</td>
                </tr>
              ) : (
                citizens.map((u) => (
                  <tr key={u.id || u._id} style={{ borderBottom: '1px solid var(--color-slate-300)' }}>
                    <td style={{ padding: '16px 20px' }}>
                      <div style={{ fontWeight: '700', color: 'var(--color-slate-900)' }}>{u.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-slate-600)' }}>{u.email}</div>
                    </td>
                    <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--color-slate-600)' }}>{u.phone || t('common.na')}</td>
                    <td style={{ padding: '16px 20px', fontSize: '13px', color: 'var(--color-slate-600)' }}>
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '16px 20px' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleRole(u.id || u._id || '', 'citizen')}
                        style={{
                          backgroundColor: 'var(--color-slate-100)',
                          color: 'var(--color-primary)',
                          border: '1px solid var(--color-slate-300)',
                          borderRadius: '6px',
                          padding: '6px 12px',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                        }}
                      >
                        {t('adminUsers.makeStaff')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        // Municipal Hierarchy View
        <div style={{ padding: '16px 0', overflowX: 'auto' }}>
          {staffBySupervisor.rootStaff.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-slate-500)', backgroundColor: '#fff', borderRadius: '12px', border: '1px solid var(--color-slate-300)' }}>
              {t('adminUsers.noStaff')}
            </div>
          ) : (
            staffBySupervisor.rootStaff.map(rootStaff => renderStaffCard(rootStaff, 0))
          )}
        </div>
      )}
    </div>
  );
};

export default AdminUsersPage;

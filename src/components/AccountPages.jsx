import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api.js'

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export function AccountSettingsPage({ user, onProfileUpdated, onPasswordChanged, onAccountDeactivated }) {
  const [name, setName] = useState(user.name || '')
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileBusy, setProfileBusy] = useState(false)
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [passwordError, setPasswordError] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [accountError, setAccountError] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)

  async function saveProfile(event) {
    event.preventDefault()
    setProfileError('')
    setProfileMessage('')
    setProfileBusy(true)
    try {
      const result = await apiRequest('/users/me', { method: 'PATCH', body: { name: name.trim() } })
      onProfileUpdated(result.data)
      setName(result.data.name)
      setProfileMessage('Your profile was updated.')
    } catch (requestError) {
      setProfileError(requestError.message)
    } finally {
      setProfileBusy(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setPasswordError('')
    if (password.newPassword !== password.confirmPassword) {
      setPasswordError('New password and confirmation do not match.')
      return
    }
    setPasswordBusy(true)
    try {
      await apiRequest('/users/me/change-password', {
        method: 'PATCH',
        body: { currentPassword: password.currentPassword, newPassword: password.newPassword },
      })
      onPasswordChanged()
    } catch (requestError) {
      setPasswordError(requestError.message)
      setPasswordBusy(false)
    }
  }

  async function deactivateAccount() {
    if (!window.confirm('Deactivate your Hookflow account? Your sessions will be revoked and you will be signed out.')) return
    setAccountError('')
    setAccountBusy(true)
    try {
      await apiRequest('/users/me', { method: 'DELETE' })
      onAccountDeactivated()
    } catch (requestError) {
      setAccountError(requestError.message)
      setAccountBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading"><div><div className="auth-kicker">ACCOUNT</div><h1>Profile & security</h1><p>Manage your personal details and account access.</p></div></div>
      <section className="content-card account-card">
        <div className="section-heading"><div><div className="auth-kicker">PROFILE</div><h2>Personal details</h2><p>Your account identity and access level.</p></div></div>
        <form className="account-form" onSubmit={saveProfile}>
          <label className="field"><span>Name</span><input required minLength="2" maxLength="80" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>Email</span><input value={user.email || ''} disabled /><small className="field-hint">Email address cannot be changed here.</small></label>
          <div className="account-meta"><span>Role <strong>{user.role || 'USER'}</strong></span><span>Account status <strong>{user.status || 'ACTIVE'}</strong></span></div>
          {profileError && <div className="form-error" role="alert">{profileError}</div>}
          {profileMessage && <div className="success-message" role="status">{profileMessage}</div>}
          <button className="button button--primary" disabled={profileBusy || name.trim() === user.name} type="submit">{profileBusy ? 'Saving…' : 'Save profile'}</button>
        </form>
      </section>

      <section className="content-card account-card">
        <div className="section-heading"><div><div className="auth-kicker">SECURITY</div><h2>Change password</h2><p>Changing your password revokes existing sessions, then signs you out.</p></div></div>
        <form className="account-form" onSubmit={changePassword}>
          <label className="field"><span>Current password</span><input type="password" autoComplete="current-password" required value={password.currentPassword} onChange={(event) => setPassword({ ...password, currentPassword: event.target.value })} /></label>
          <label className="field"><span>New password</span><input type="password" autoComplete="new-password" minLength="8" maxLength="128" required value={password.newPassword} onChange={(event) => setPassword({ ...password, newPassword: event.target.value })} /></label>
          <label className="field"><span>Confirm new password</span><input type="password" autoComplete="new-password" minLength="8" maxLength="128" required value={password.confirmPassword} onChange={(event) => setPassword({ ...password, confirmPassword: event.target.value })} /></label>
          {passwordError && <div className="form-error" role="alert">{passwordError}</div>}
          <button className="button button--secondary" disabled={passwordBusy} type="submit">{passwordBusy ? 'Updating…' : 'Change password'}</button>
        </form>
      </section>

      <section className="content-card account-card account-danger">
        <div className="section-heading"><div><div className="auth-kicker">DANGER ZONE</div><h2>Deactivate account</h2><p>Deactivating ends active sessions and prevents signing in.</p></div></div>
        {accountError && <div className="form-error" role="alert">{accountError}</div>}
        <button className="button button--danger" disabled={accountBusy} type="button" onClick={deactivateAccount}>{accountBusy ? 'Deactivating…' : 'Deactivate my account'}</button>
      </section>
    </>
  )
}

export function AdminUsersPage({ currentUser }) {
  const [users, setUsers] = useState([])
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 })
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [detailError, setDetailError] = useState('')

  useEffect(() => {
    let active = true
    async function fetchUsers() {
      try {
        const params = new URLSearchParams({ page: String(page), limit: '20' })
        if (query) params.set('search', query)
        if (statusFilter) params.set('status', statusFilter)
        if (roleFilter) params.set('role', roleFilter)
        const result = await apiRequest(`/users?${params}`)
        if (active) {
          setUsers(result.data ?? [])
          setPagination(result.pagination ?? { page, totalPages: 1, total: result.data?.length ?? 0 })
          setError('')
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchUsers()
    return () => { active = false }
  }, [page, query, statusFilter, roleFilter, refreshKey])

  async function inspectUser(id) {
    setDetailError('')
    try {
      const result = await apiRequest(`/users/${encodeURIComponent(id)}`)
      setSelected(result.data)
    } catch (requestError) {
      setDetailError(requestError.message)
    }
  }

  async function updateUser(id, field, value) {
    const previousUser = users.find((item) => item.id === id)
    setError('')
    try {
      const result = await apiRequest(`/users/${encodeURIComponent(id)}/${field === 'role' ? 'role' : 'status'}`, {
        method: 'PATCH',
        body: { [field]: value },
      })
      setUsers((current) => current.map((item) => item.id === id ? { ...item, ...result.data } : item))
      if (selected?.id === id) setSelected((current) => ({ ...current, ...result.data }))
    } catch (requestError) {
      if (previousUser) {
        setUsers((current) => current.map((item) => item.id === id ? { ...item, role: previousUser.role, status: previousUser.status } : item))
      }
      setError(requestError.message)
    }
  }

  async function deleteUser(user) {
    if (!window.confirm(`Permanently delete ${user.email}? This cannot be undone.`)) return
    setError('')
    try {
      await apiRequest(`/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' })
      setSelected(null)
      setLoading(true)
      setRefreshKey((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  function searchUsers(event) {
    event.preventDefault()
    setLoading(true)
    setPage(1)
    setQuery(search.trim())
    setRefreshKey((value) => value + 1)
  }

  return (
    <>
      <div className="page-heading"><div><div className="auth-kicker">ADMINISTRATION</div><h1>Users</h1><p>Search accounts and manage user roles and access status.</p></div></div>
      <section className="content-card admin-card">
        <form className="admin-search" onSubmit={searchUsers}>
          <label className="field"><span>Search users</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" /></label>
          <label className="field"><span>Status</span><select value={statusFilter} onChange={(event) => { setLoading(true); setPage(1); setStatusFilter(event.target.value) }}><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="SUSPENDED">Suspended</option></select></label>
          <label className="field"><span>Role</span><select value={roleFilter} onChange={(event) => { setLoading(true); setPage(1); setRoleFilter(event.target.value) }}><option value="">All roles</option><option value="USER">User</option><option value="ADMIN">Admin</option></select></label>
          <button className="button button--secondary" type="submit">Search</button>
        </form>
        {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); setRefreshKey((value) => value + 1) }}>Retry</button></div>}
        {loading ? <div className="loading-state"><span className="spinner" />Loading users…</div> : (
          <>
            <div className="webhook-table-wrap"><table className="webhook-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
              <tbody>{users.map((item) => <tr key={item.id}>
                <td><strong>{item.name}</strong><small className="admin-email">{item.email}</small></td>
                <td><select aria-label={`Role for ${item.email}`} value={item.role} disabled={item.id === currentUser.id} onChange={(event) => updateUser(item.id, 'role', event.target.value)}><option value="USER">User</option><option value="ADMIN">Admin</option></select></td>
                <td><select aria-label={`Status for ${item.email}`} value={item.status} onChange={(event) => updateUser(item.id, 'status', event.target.value)}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="SUSPENDED">Suspended</option></select></td>
                <td className="date-cell">{formatDate(item.createdAt)}</td>
                <td><button className="text-action" type="button" onClick={() => inspectUser(item.id)}>Details</button>{item.id !== currentUser.id && <button className="text-action" type="button" onClick={() => deleteUser(item)}>Delete</button>}</td>
              </tr>)}</tbody>
            </table></div>
            {!users.length && <div className="empty-state"><h3>No matching users</h3><p>Try a different search.</p></div>}
            <div className="admin-pagination"><span>{pagination.total ?? users.length} users</span><div><button className="button button--secondary" type="button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>Previous</button><span>Page {page} of {Math.max(1, pagination.totalPages || 1)}</span><button className="button button--secondary" type="button" disabled={!pagination.hasNextPage && page >= (pagination.totalPages || 1)} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>Next</button></div></div>
          </>
        )}
      </section>
      {detailError && <div className="inline-error" role="alert">{detailError}</div>}
      {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="admin-user-title"><div className="modal-heading"><div><div className="auth-kicker">USER RECORD</div><h2 id="admin-user-title">{selected.name}</h2></div><button className="icon-button" type="button" aria-label="Close dialog" onClick={() => setSelected(null)}>×</button></div><dl className="record-details"><dt>Email</dt><dd>{selected.email}</dd><dt>Role</dt><dd>{selected.role}</dd><dt>Status</dt><dd>{selected.status}</dd><dt>Email verified</dt><dd>{selected.emailVerified ? 'Yes' : 'No'}</dd><dt>Created</dt><dd>{formatDate(selected.createdAt)}</dd><dt>Updated</dt><dd>{formatDate(selected.updatedAt)}</dd></dl><div className="modal-actions"><button className="button button--secondary" type="button" onClick={() => setSelected(null)}>Close</button></div></section></div>}
    </>
  )
}

const auditActions = ['USER_ROLE_UPDATED', 'USER_STATUS_UPDATED', 'USER_DELETED', 'USER_PASSWORD_CHANGED', 'USER_ACCOUNT_DEACTIVATED']

export function AuditLogsPage() {
  const [logs, setLogs] = useState([])
  const [pagination, setPagination] = useState({ totalPages: 1, total: 0 })
  const [page, setPage] = useState(1)
  const [action, setAction] = useState('')
  const [actorInput, setActorInput] = useState('')
  const [targetInput, setTargetInput] = useState('')
  const [actorId, setActorId] = useState('')
  const [targetUserId, setTargetUserId] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)

  useEffect(() => {
    let active = true
    async function fetchLogs() {
      try {
        const params = new URLSearchParams({ page: String(page), limit: '20' })
        if (action) params.set('action', action)
        if (actorId) params.set('actorId', actorId)
        if (targetUserId) params.set('targetUserId', targetUserId)
        const result = await apiRequest(`/users/audit-logs?${params}`)
        if (active) {
          setLogs(result.data ?? [])
          setPagination(result.pagination ?? { totalPages: 1, total: result.data?.length ?? 0 })
          setError('')
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchLogs()
    return () => { active = false }
  }, [page, action, actorId, targetUserId, refreshKey])

  async function inspectLog(log) {
    const id = log._id || log.id
    try {
      const result = await apiRequest(`/users/audit-logs/${encodeURIComponent(id)}`)
      setSelected(result.data)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  function applyFilters(event) {
    event.preventDefault()
    setLoading(true)
    setPage(1)
    setActorId(actorInput.trim())
    setTargetUserId(targetInput.trim())
  }

  return (
    <>
      <div className="page-heading"><div><div className="auth-kicker">ADMINISTRATION</div><h1>Audit logs</h1><p>Review administrative account changes and security events.</p></div></div>
      <section className="content-card admin-card">
        <form className="admin-search audit-filter" onSubmit={applyFilters}>
          <label className="field"><span>Action</span><select value={action} onChange={(event) => { setLoading(true); setPage(1); setAction(event.target.value) }}><option value="">All actions</option>{auditActions.map((item) => <option value={item} key={item}>{item.replaceAll('_', ' ').toLowerCase()}</option>)}</select></label>
          <label className="field"><span>Actor ID</span><input maxLength="24" pattern="[a-fA-F0-9]{24}" value={actorInput} onChange={(event) => setActorInput(event.target.value)} placeholder="Optional 24-character ID" /></label>
          <label className="field"><span>Target user ID</span><input maxLength="24" pattern="[a-fA-F0-9]{24}" value={targetInput} onChange={(event) => setTargetInput(event.target.value)} placeholder="Optional 24-character ID" /></label>
          <button className="button button--secondary" type="submit">Apply filters</button>
        </form>
        {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); setRefreshKey((value) => value + 1) }}>Retry</button></div>}
        {loading ? <div className="loading-state"><span className="spinner" />Loading audit logs…</div> : (
          <>
            <div className="webhook-table-wrap"><table className="webhook-table"><thead><tr><th>Action</th><th>Actor</th><th>Target user</th><th>When</th><th /></tr></thead>
              <tbody>{logs.map((log) => <tr key={log._id || log.id}><td><strong>{String(log.action).replaceAll('_', ' ')}</strong></td><td><code>{String(log.actorId?._id || log.actorId || '—')}</code></td><td><code>{String(log.targetUserId?._id || log.targetUserId || '—')}</code></td><td className="date-cell">{formatDate(log.createdAt)}</td><td><button className="text-action" type="button" onClick={() => inspectLog(log)}>Details</button></td></tr>)}</tbody>
            </table></div>
            {!logs.length && <div className="empty-state"><h3>No audit events found</h3><p>Security and administrative events will be listed here.</p></div>}
            <div className="admin-pagination"><span>{pagination.total ?? logs.length} events</span><div><button className="button button--secondary" type="button" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1) }}>Previous</button><span>Page {page} of {Math.max(1, pagination.totalPages || 1)}</span><button className="button button--secondary" type="button" disabled={page >= (pagination.totalPages || 1)} onClick={() => { setLoading(true); setPage((value) => value + 1) }}>Next</button></div></div>
          </>
        )}
      </section>
      {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="audit-detail-title"><div className="modal-heading"><div><div className="auth-kicker">AUDIT EVENT</div><h2 id="audit-detail-title">{String(selected.action).replaceAll('_', ' ')}</h2></div><button className="icon-button" type="button" aria-label="Close dialog" onClick={() => setSelected(null)}>×</button></div><dl className="record-details"><dt>Actor ID</dt><dd>{String(selected.actorId?._id || selected.actorId || '—')}</dd><dt>Target user ID</dt><dd>{String(selected.targetUserId?._id || selected.targetUserId || '—')}</dd><dt>Timestamp</dt><dd>{formatDate(selected.createdAt)}</dd><dt>Metadata</dt><dd><pre>{JSON.stringify(selected.metadata ?? {}, null, 2)}</pre></dd><dt>IP address</dt><dd>{selected.ipAddress || '—'}</dd></dl><div className="modal-actions"><button className="button button--secondary" type="button" onClick={() => setSelected(null)}>Close</button></div></section></div>}
    </>
  )
}

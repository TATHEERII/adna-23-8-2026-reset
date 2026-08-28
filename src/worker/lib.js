export function generateId() {
  return crypto.randomUUID();
}

export function generateResetToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function nowISO() {
  return new Date().toISOString();
}

export function today() {
  return new Date().toISOString().split('T')[0];
}

export function timeNow() {
  return new Date().toTimeString().split(' ')[0];
}

export async function createAuditLog(env, data) {
  const id = generateId();
  await env.DB.prepare(
    `INSERT INTO audit_logs (id, user, action, module, reference, register, date, time, description, old_status, new_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    data.user,
    data.action,
    data.module,
    data.reference || null,
    data.register || null,
    today(),
    timeNow(),
    data.description || null,
    data.oldStatus || null,
    data.newStatus || null
  ).run();
}

export async function verifySession(request, env) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader) return null;

  const token = authHeader.replace('Bearer ', '');
  const session = await env.SESSIONS_V2.get(token, 'json');
  if (!session) return null;

  const user = await env.DB.prepare(
    'SELECT id, username, name, email, role, permissions, tenant_id FROM users WHERE id = ?'
  )
    .bind(session.userId)
    .first();

  if (!user) return null;

  return {
    ...user,
    permissions: JSON.parse(user.permissions || '{}'),
  };
}

export async function getTenantStatus(env, tenantId) {
  const row = await env.DB.prepare(
    'SELECT status FROM tenants WHERE id = ?'
  )
    .bind(tenantId)
    .first();
  return row ? row.status : null;
}

export async function isSuperAdmin(user) {
  return user.role === 'super_admin';
}

export async function generateJoinCode(env) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let attempt = 0; attempt < 5; attempt++) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars[bytes[i] % chars.length];
    }
    const existing = await env.DB.prepare(
      'SELECT id FROM tenants WHERE join_code = ?'
    )
      .bind(code)
      .first();
    if (!existing) return code;
  }
  return generateId().slice(0, 8).toUpperCase();
}

export async function createTenantNotification(env, tenantId, type, message, notifySuperAdmins = false) {
  let userIds = [];

  if (notifySuperAdmins) {
    const admins = await env.DB.prepare(
      "SELECT id FROM users WHERE role = 'super_admin' AND status = 'active'"
    ).all();
    userIds = admins.results.map(u => u.id);
  } else {
    const members = await env.DB.prepare(
      'SELECT id FROM users WHERE tenant_id = ? AND status = ?'
    )
      .bind(tenantId, 'active')
      .all();
    userIds = members.results.map(u => u.id);
  }

  for (const userId of userIds) {
    await createNotification(env, {
      userId,
      type,
      message,
      tenantId: notifySuperAdmins ? null : tenantId,
    });
  }
}

export async function createNotification(env, data) {
  const id = generateId();
  const tenantId = data.tenantId || null;

  const query = tenantId !== null
    ? 'INSERT INTO notifications (id, user_id, tenant_id, type, reference, message, read) VALUES (?, ?, ?, ?, ?, ?, ?)'
    : 'INSERT INTO notifications (id, user_id, type, reference, message, read) VALUES (?, ?, ?, ?, ?, ?)';

  const binds = tenantId !== null
    ? [id, data.userId, tenantId, data.type, data.reference || null, data.message, data.read || 0]
    : [id, data.userId, data.type, data.reference || null, data.message, data.read || 0];

  try {
    await env.DB.prepare(query).bind(...binds).run();
  } catch (_) {
    if (tenantId !== null) {
      await env.DB.prepare(
        'INSERT INTO notifications (id, user_id, type, reference, message, read) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(id, data.userId, data.type, data.reference || null, data.message, data.read || 0).run();
    }
  }
}

export async function getSettings(env) {
  const settings = await env.DB.prepare('SELECT * FROM settings WHERE id = 1').first();
  return settings || null;
}

export async function setOptionalColumns(env, table, id, fields) {
  const cols = Object.keys(fields).filter((k) => fields[k] !== undefined);
  if (cols.length === 0) return;
  try {
    const sets = cols.map((c) => `${c} = ?`);
    const binds = cols.map((c) => (fields[c] === undefined ? null : fields[c]));
    await env.DB.prepare(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, id).run();
  } catch (_) {
    // Column may not exist on this schema version — safe to ignore.
  }
}

export async function enforceTenantStatus(request, env, user) {
  if (user.role === 'super_admin') return null;
  if (user.tenant_id == null) return null;

  const status = await getTenantStatus(env, user.tenant_id);
  if (status !== 'active') {
    return new Response(JSON.stringify({ error: 'Tenant not active', status }), {
      status: 403,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  return null;
}

import { verifySession, generateId, nowISO, createAuditLog, createNotification, enforceTenantStatus } from './lib.js';

export async function handleRegisters(request, env) {
  const url = new URL(request.url);
  const method = request.method;
  const user = await verifySession(request, env);

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const tenantBlock = await enforceTenantStatus(request, env, user);
  if (tenantBlock) return tenantBlock;

  if (method === 'GET' && url.pathname === '/api/registers') {
    const status = url.searchParams.get('status');
    const ownerId = url.searchParams.get('owner_id');

    let query = 'SELECT * FROM registers WHERE 1=1 AND tenant_id = ?';
    const params = [user.tenant_id];

    if (status) { query += ' AND status = ?'; params.push(status); }
    if (ownerId) { query += ' AND owner_id = ?'; params.push(ownerId); }

    query += ' ORDER BY created_at DESC';
    const stmt = env.DB.prepare(query);
    const rows = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();

    return new Response(JSON.stringify(rows.results || []), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'GET' && url.pathname.startsWith('/api/registers/')) {
    const id = url.pathname.split('/')[3];
    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(register), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/registers') {
    const body = await request.json();
    const id = generateId();
    const now = nowISO();

    await env.DB.prepare(
      `INSERT INTO registers (id, name, type, opening_balance, description, status, owner_id, tenant_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, body.name, body.type || 'General', body.opening_balance || 0, body.description || null, body.status || 'draft', user.id, user.tenant_id, now, now).run();

    await createAuditLog(env, {
      user: user.username,
      action: 'create',
      module: 'Registers',
      reference: id,
      description: `Created register ${body.name}`,
    });

    const newRegister = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
    return new Response(JSON.stringify(newRegister), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname.endsWith('/request-closure')) {
    const id = url.pathname.split('/')[3]
    const body = await request.json().catch(() => ({}))
    const reason = body.reason || ''

    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (register.status !== 'active') {
      return new Response(JSON.stringify({ error: 'Only active registers can be closed' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const requesterName = user.name || user.username
    const now = nowISO()
    await env.DB.prepare(
      `UPDATE registers SET status = 'pending_closure', updated_at = ? WHERE id = ? AND tenant_id = ?`
    ).bind(now, id, user.tenant_id).run()

    try {
      await env.DB.prepare(
        `UPDATE registers SET requested_by = ? WHERE id = ? AND tenant_id = ?`
      ).bind(user.id, id, user.tenant_id).run()
    } catch { /* column may not exist until migration is applied */ }

    await createAuditLog(env, {
      user: user.username,
      action: 'submit',
      module: 'RegisterClosure',
      reference: id,
      description: `${requesterName} requested closure of register ${register.name}${reason ? ': ' + reason : ''}`,
      oldStatus: 'active',
      newStatus: 'pending_closure',
    })

    const closureRecipients = await env.DB.prepare('SELECT id FROM users WHERE tenant_id = ?').bind(user.tenant_id).all()
    if (closureRecipients.results) {
      for (const u of closureRecipients.results) {
        if (u.id === user.id) continue
        await createNotification(env, {
          userId: u.id,
          type: 'closure_register',
          reference: id,
          message: `${requesterName} requested closure of register ${register.name}`,
          read: 0,
        })
      }
    }

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (method === 'POST' && url.pathname.endsWith('/approve-closure')) {
    const id = url.pathname.split('/')[3]

    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (register.status !== 'pending_closure') {
      return new Response(JSON.stringify({ error: 'Register is not pending closure' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const requesterId = register.requested_by || register.owner_id
    if (requesterId === user.id) {
      return new Response(JSON.stringify({ error: 'Cannot approve your own closure request' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const approverName = user.name || user.username
    const now = nowISO()
    await env.DB.prepare(
      `UPDATE registers SET status = 'closed', rejection_reason = '', updated_at = ? WHERE id = ? AND tenant_id = ?`
    ).bind(now, id, user.tenant_id).run()

    try {
      await env.DB.prepare(
        `UPDATE registers SET closed_at = ? WHERE id = ? AND tenant_id = ?`
      ).bind(now, id, user.tenant_id).run()
    } catch {
      // Column may not exist yet until migration is applied — safe to ignore.
    }
    try {
      await env.DB.prepare(
        `UPDATE registers SET requested_by = NULL WHERE id = ? AND tenant_id = ?`
      ).bind(id, user.tenant_id).run()
    } catch {
      // Column may not exist yet until migration is applied — safe to ignore.
    }

    await createAuditLog(env, {
      user: user.username,
      action: 'approve',
      module: 'RegisterClosure',
      reference: id,
      description: `${approverName} approved closure of register ${register.name}`,
      oldStatus: 'pending_closure',
      newStatus: 'closed',
    })

    await createNotification(env, {
      userId: requesterId,
      type: 'closure_register',
      reference: id,
      message: `${approverName} approved closure of register ${register.name}`,
      read: 0,
    })

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (method === 'POST' && url.pathname.endsWith('/reject-closure')) {
    const id = url.pathname.split('/')[3]
    const body = await request.json().catch(() => ({}))
    const reason = body.rejection_reason || ''

    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (register.status !== 'pending_closure') {
      return new Response(JSON.stringify({ error: 'Register is not pending closure' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const requesterId = register.requested_by || register.owner_id
    if (requesterId === user.id) {
      return new Response(JSON.stringify({ error: 'Cannot reject your own closure request' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const approverName = user.name || user.username
    const now = nowISO()
    await env.DB.prepare(
      `UPDATE registers SET status = 'active', rejection_reason = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`
    ).bind(reason, now, id, user.tenant_id).run()

    try {
      await env.DB.prepare(
        `UPDATE registers SET requested_by = NULL WHERE id = ? AND tenant_id = ?`
      ).bind(id, user.tenant_id).run()
    } catch {
      // Column may not exist yet until migration is applied — safe to ignore.
    }

    await createAuditLog(env, {
      user: user.username,
      action: 'reject',
      module: 'RegisterClosure',
      reference: id,
      description: `${approverName} rejected closure of register ${register.name}${reason ? ': ' + reason : ''}`,
      oldStatus: 'pending_closure',
      newStatus: 'active',
    })

    await createNotification(env, {
      userId: requesterId,
      type: 'closure_register',
      reference: id,
      message: `${approverName} rejected the closure request for ${register.name}${reason ? ': ' + reason : ''}`,
      read: 0,
    })

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // --- Reopen request (closed -> pending_reopen) -------------------------
  if (method === 'POST' && url.pathname.endsWith('/request-reopen')) {
    const id = url.pathname.split('/')[3]
    const body = await request.json().catch(() => ({}))
    const reason = body.reason || ''

    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (register.status !== 'closed') {
      return new Response(JSON.stringify({ error: 'Only closed registers can be reopened' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const requesterName = user.name || user.username
    const now = nowISO()
    await env.DB.prepare(
      `UPDATE registers SET status = 'pending_reopen', updated_at = ? WHERE id = ? AND tenant_id = ?`
    ).bind(now, id, user.tenant_id).run()

    try {
      await env.DB.prepare(
        `UPDATE registers SET requested_by = ? WHERE id = ? AND tenant_id = ?`
      ).bind(user.id, id, user.tenant_id).run()
    } catch { /* column may not exist until migration is applied */ }

    await createAuditLog(env, {
      user: user.username,
      action: 'submit',
      module: 'RegisterReopen',
      reference: id,
      description: `${requesterName} requested to reopen register ${register.name}${reason ? ': ' + reason : ''}`,
      oldStatus: 'closed',
      newStatus: 'pending_reopen',
    })

    const reopenRecipients = await env.DB.prepare('SELECT id FROM users WHERE tenant_id = ?').bind(user.tenant_id).all()
    if (reopenRecipients.results) {
      for (const u of reopenRecipients.results) {
        if (u.id === user.id) continue
        await createNotification(env, {
          userId: u.id,
          type: 'reopen_register',
          reference: id,
          message: `${requesterName} requested to reopen register ${register.name}`,
          read: 0,
        })
      }
    }

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // --- Approve reopen (pending_reopen -> active) ------------------------
  if (method === 'POST' && url.pathname.endsWith('/approve-reopen')) {
    const id = url.pathname.split('/')[3]

    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (register.status !== 'pending_reopen') {
      return new Response(JSON.stringify({ error: 'Register is not pending reopen' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const requesterId = register.requested_by || register.owner_id
    if (requesterId === user.id) {
      return new Response(JSON.stringify({ error: 'Cannot approve your own reopen request' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const approverName = user.name || user.username
    const now = nowISO()
    await env.DB.prepare(
      `UPDATE registers SET status = 'active', rejection_reason = '', updated_at = ? WHERE id = ? AND tenant_id = ?`
    ).bind(now, id, user.tenant_id).run()

    try {
      await env.DB.prepare(
        `UPDATE registers SET requested_by = NULL WHERE id = ? AND tenant_id = ?`
      ).bind(id, user.tenant_id).run()
    } catch { /* ignore */ }
    try {
      await env.DB.prepare(
        `UPDATE registers SET closed_at = NULL WHERE id = ? AND tenant_id = ?`
      ).bind(id, user.tenant_id).run()
    } catch { /* ignore */ }

    await createAuditLog(env, {
      user: user.username,
      action: 'approve',
      module: 'RegisterReopen',
      reference: id,
      description: `${approverName} approved reopening of register ${register.name}`,
      oldStatus: 'pending_reopen',
      newStatus: 'active',
    })

    await createNotification(env, {
      userId: requesterId,
      type: 'reopen_register',
      reference: id,
      message: `${approverName} approved reopening of register ${register.name}`,
      read: 0,
    })

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // --- Reject reopen (pending_reopen -> closed) -------------------------
  if (method === 'POST' && url.pathname.endsWith('/reject-reopen')) {
    const id = url.pathname.split('/')[3]
    const body = await request.json().catch(() => ({}))
    const reason = body.rejection_reason || body.reason || ''

    const register = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!register) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (register.status !== 'pending_reopen') {
      return new Response(JSON.stringify({ error: 'Register is not pending reopen' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const requesterId = register.requested_by || register.owner_id
    if (requesterId === user.id) {
      return new Response(JSON.stringify({ error: 'Cannot reject your own reopen request' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const approverName = user.name || user.username
    const now = nowISO()
    await env.DB.prepare(
      `UPDATE registers SET status = 'closed', rejection_reason = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`
    ).bind(reason, now, id, user.tenant_id).run()

    try {
      await env.DB.prepare(
        `UPDATE registers SET requested_by = NULL WHERE id = ? AND tenant_id = ?`
      ).bind(id, user.tenant_id).run()
    } catch { /* ignore */ }

    await createAuditLog(env, {
      user: user.username,
      action: 'reject',
      module: 'RegisterReopen',
      reference: id,
      description: `${approverName} rejected reopen request for register ${register.name}${reason ? ': ' + reason : ''}`,
      oldStatus: 'pending_reopen',
      newStatus: 'closed',
    })

    await createNotification(env, {
      userId: requesterId,
      type: 'reopen_register',
      reference: id,
      message: `${approverName} rejected the reopen request for ${register.name}${reason ? ': ' + reason : ''}`,
      read: 0,
    })

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (method === 'PUT' && url.pathname.startsWith('/api/registers/')) {
    const id = url.pathname.split('/')[3];
    const body = await request.json();
    const now = nowISO();

    const existing = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
    if (!existing) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await env.DB.prepare(
      `UPDATE registers SET name = ?, type = ?, opening_balance = ?, description = ?, status = ?, updated_at = ?
       WHERE id = ? AND tenant_id = ?`
    ).bind(body.name || existing.name, body.type || existing.type, body.opening_balance ?? existing.opening_balance, body.description ?? existing.description, body.status || existing.status, now, id, user.tenant_id).run();

    await createAuditLog(env, {
      user: user.username,
      action: 'update',
      module: 'Registers',
      reference: id,
      description: `Updated register ${body.name || existing.name}`,
      oldStatus: existing.status,
      newStatus: body.status || existing.status,
    });

    const updated = await env.DB.prepare('SELECT * FROM registers WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Method not allowed' }), {
    status: 405,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

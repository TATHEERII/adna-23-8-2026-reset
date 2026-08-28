import { verifySession, generateId, nowISO, createAuditLog, setOptionalColumns, enforceTenantStatus } from './lib.js';

export async function handleExpenses(request, env) {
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

  if (method === 'GET' && url.pathname === '/api/expenses') {
    const status = url.searchParams.get('status');
    const registerId = url.searchParams.get('register_id');

    let query = 'SELECT * FROM expenses WHERE 1=1';
    const params = [];
    query += ' AND tenant_id = ?'; params.push(user.tenant_id);

    if (status) { query += ' AND status = ?'; params.push(status); }
    if (registerId) { query += ' AND register_id = ?'; params.push(registerId); }

    query += ' ORDER BY created_at DESC';
    const stmt = env.DB.prepare(query);
    const rows = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();

    return new Response(JSON.stringify(rows.results || []), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'GET' && url.pathname.startsWith('/api/expenses/')) {
    const id = url.pathname.split('/')[3];
    const expense = await env.DB.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
    if (!expense) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(expense), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/expenses') {
    const body = await request.json()
    const register = await env.DB.prepare('SELECT status FROM registers WHERE id = ?').bind(body.register_id).first()
    if (register && register.status === 'closed') {
      return new Response(JSON.stringify({ error: 'Cannot create transaction in a closed register' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const id = generateId()
    const now = nowISO()

    await env.DB.prepare(
      `INSERT INTO expenses (id, expense_number, date, register_id, category, description, amount, status, created_by, rejection_reason, created_at, updated_at, tenant_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, body.expense_number, body.date, body.register_id, body.category || null, body.description || null, body.amount, body.status || 'draft', user.id, null, now, now, user.tenant_id).run();

    await setOptionalColumns(env, 'expenses', id, { notes: body.notes, paid_through: body.paid_through });

    await createAuditLog(env, {
      user: user.username,
      action: 'create',
      module: 'Expenses',
      reference: body.expense_number,
      description: `Created expense ${body.expense_number}`,
    });

    const newExpense = await env.DB.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
    return new Response(JSON.stringify(newExpense), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'PUT' && url.pathname.startsWith('/api/expenses/')) {
    const id = url.pathname.split('/')[3]
    const body = await request.json()
    const now = nowISO()

    const existing = await env.DB.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first()
    if (!existing) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const registerId = body.register_id || existing.register_id
    const register = await env.DB.prepare('SELECT status FROM registers WHERE id = ?').bind(registerId).first()
    if (register && register.status === 'closed') {
      return new Response(JSON.stringify({ error: 'Cannot update transaction in a closed register' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    await env.DB.prepare(
      `UPDATE expenses SET expense_number = ?, date = ?, register_id = ?, category = ?, description = ?, amount = ?, status = ?, rejection_reason = ?, updated_at = ?
       WHERE id = ? AND tenant_id = ?`
      ).bind(body.expense_number || existing.expense_number, body.date || existing.date, body.register_id || existing.register_id, body.category ?? existing.category, body.description ?? existing.description, body.amount ?? existing.amount, body.status || existing.status, body.rejection_reason ?? existing.rejection_reason, now, id, user.tenant_id).run();

    await setOptionalColumns(env, 'expenses', id, { notes: body.notes, paid_through: body.paid_through });

    await createAuditLog(env, {
      user: user.username,
      action: 'update',
      module: 'Expenses',
      reference: body.expense_number || existing.expense_number,
      description: `Updated expense ${body.expense_number || existing.expense_number}`,
      oldStatus: existing.status,
      newStatus: body.status || existing.status,
    });

    const updated = await env.DB.prepare('SELECT * FROM expenses WHERE id = ? AND tenant_id = ?').bind(id, user.tenant_id).first();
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
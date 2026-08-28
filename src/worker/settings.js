import { verifySession, getSettings, enforceTenantStatus, generateId, nowISO, createAuditLog } from './lib.js';

async function generateUniqueJoinCode(env) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let attempt = 0; attempt < 10; attempt++) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars[bytes[i] % chars.length];
    }
    const existing = await env.DB.prepare('SELECT 1 FROM join_codes WHERE code = ?').bind(code).first();
    if (!existing) return code;
  }
  return crypto.randomUUID().slice(0, 8).toUpperCase();
}

export async function handleSettings(request, env) {
  const url = new URL(request.url);
  const method = request.method;
  const user = await verifySession(request, env);

  const tenantBlock = await enforceTenantStatus(request, env, user);
  if (tenantBlock) return tenantBlock;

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

  if (method === 'GET' && url.pathname === '/api/settings') {
    const settings = await env.DB.prepare('SELECT * FROM settings WHERE tenant_id = ?').bind(user.tenant_id).first();
    if (!settings) {
      return new Response(JSON.stringify({ error: 'Settings not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(settings), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'PUT' && url.pathname === '/api/settings') {
    const body = await request.json();
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO settings (tenant_id, business_name, phone, email, address, currency, register_prefix, purchase_prefix, sales_prefix, expense_prefix, payment_prefix, register_approval, purchase_approval, sales_approval, expense_approval, payment_approval, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(tenant_id) DO UPDATE SET
        business_name = excluded.business_name,
        phone = excluded.phone,
        email = excluded.email,
        address = excluded.address,
        currency = excluded.currency,
        register_prefix = excluded.register_prefix,
        purchase_prefix = excluded.purchase_prefix,
        sales_prefix = excluded.sales_prefix,
        expense_prefix = excluded.expense_prefix,
        payment_prefix = excluded.payment_prefix,
        register_approval = excluded.register_approval,
        purchase_approval = excluded.purchase_approval,
        sales_approval = excluded.sales_approval,
        expense_approval = excluded.expense_approval,
        payment_approval = excluded.payment_approval,
        updated_at = excluded.updated_at`
    ).bind(
      user.tenant_id,
      body.business_name || 'Import Business',
      body.phone || null,
      body.email || null,
      body.address || null,
      body.currency || 'PKR',
      body.register_prefix || 'REG-',
      body.purchase_prefix || 'PUR-',
      body.sales_prefix || 'SAL-',
      body.expense_prefix || 'EXP-',
      body.payment_prefix || 'PAY-',
      body.register_approval || 'Authorized User',
      body.purchase_approval || 'Authorized User',
      body.sales_approval || 'Authorized User',
      body.expense_approval || 'Authorized User',
      body.payment_approval || 'Authorized User',
      now
    ).run();

    const updated = await env.DB.prepare('SELECT * FROM settings WHERE tenant_id = ?').bind(user.tenant_id).first();
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'GET' && url.pathname === '/api/settings/join-codes') {
    if (!user.tenant_id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const isOwnerOrAdmin = user.role === 'owner' || user.role === 'admin';
    if (!isOwnerOrAdmin) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const codes = await env.DB.prepare(
      'SELECT id, tenant_id, code, used_by, used_at, created_by, created_at, expires_at FROM join_codes WHERE tenant_id = ? ORDER BY created_at DESC'
    ).bind(user.tenant_id).all();

    const formatted = (codes.results || []).map((r) => ({
      id: r.id,
      code: r.code,
      status: r.used_by ? 'used' : 'active',
      usedBy: r.used_by,
      usedAt: r.used_at,
      createdBy: r.created_by,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
    }));

    return new Response(JSON.stringify(formatted), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/settings/join-codes') {
    if (!user.tenant_id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const isOwnerOrAdmin = user.role === 'owner' || user.role === 'admin';
    if (!isOwnerOrAdmin) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const code = await generateUniqueJoinCode(env);
    const now = nowISO();

    await env.DB.prepare(
      'INSERT INTO join_codes (id, tenant_id, code, created_by, created_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(generateId(), user.tenant_id, code, user.id, now).run();

    await createAuditLog(env, {
      user: user.username,
      action: 'join_code_created',
      module: 'tenant',
      reference: user.tenant_id,
      description: `Join code ${code} created for tenant`,
    });

    return new Response(JSON.stringify({ code, createdAt: now }), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Method not allowed' }), {
    status: 405,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

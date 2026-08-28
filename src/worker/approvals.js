import { verifySession, createAuditLog, createNotification, enforceTenantStatus } from './lib.js';

export async function handleApprovals(request, env) {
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

  if (method === 'GET' && url.pathname === '/api/approvals') {
    const results = [];

    const registers = await env.DB.prepare(
      "SELECT id, name, status, owner_id, created_at, 'register' as type, 'Register' as label FROM registers WHERE status = 'pending' AND tenant_id = ?"
    ).bind(user.tenant_id).all()
    if (registers.results) {
      for (const r of registers.results) {
        const owner = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(r.owner_id, user.tenant_id).first()
        results.push({ ...r, owner_name: owner ? owner.name : 'Unknown', entity_type: 'register' })
      }
    }

    const closures = await env.DB.prepare(
      "SELECT id, name, status, owner_id, created_at, 'closure' as type, 'Closure' as label FROM registers WHERE status = 'pending_closure' AND tenant_id = ?"
    ).bind(user.tenant_id).all()
    if (closures.results) {
      for (const c of closures.results) {
        const owner = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(c.owner_id, user.tenant_id).first()
        results.push({ ...c, owner_name: owner ? owner.name : 'Unknown', entity_type: 'closure' })
      }
    }

    const reopens = await env.DB.prepare(
      "SELECT id, name, status, owner_id, created_at, 'reopen' as type, 'Reopen' as label FROM registers WHERE status = 'pending_reopen' AND tenant_id = ?"
    ).bind(user.tenant_id).all()
    if (reopens.results) {
      for (const r of reopens.results) {
        const owner = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(r.owner_id, user.tenant_id).first()
        results.push({ ...r, owner_name: owner ? owner.name : 'Unknown', entity_type: 'reopen' })
      }
    }

    const purchases = await env.DB.prepare(
      "SELECT id, purchase_number, status, created_by, created_at, 'purchase' as type, 'Purchase' as label FROM purchases WHERE status = 'pending' AND tenant_id = ?"
    ).bind(user.tenant_id).all();
    if (purchases.results) {
      for (const p of purchases.results) {
        const creator = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(p.created_by, user.tenant_id).first();
        results.push({ ...p, owner_name: creator ? creator.name : 'Unknown', entity_type: 'purchase' });
      }
    }

    const sales = await env.DB.prepare(
      "SELECT id, sale_number, status, created_by, created_at, 'sale' as type, 'Sale' as label FROM sales WHERE status = 'pending' AND tenant_id = ?"
    ).bind(user.tenant_id).all();
    if (sales.results) {
      for (const s of sales.results) {
        const creator = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(s.created_by, user.tenant_id).first();
        results.push({ ...s, owner_name: creator ? creator.name : 'Unknown', entity_type: 'sale' });
      }
    }

    const expenses = await env.DB.prepare(
      "SELECT id, expense_number, status, created_by, created_at, 'expense' as type, 'Expense' as label FROM expenses WHERE status = 'pending' AND tenant_id = ?"
    ).bind(user.tenant_id).all();
    if (expenses.results) {
      for (const e of expenses.results) {
        const creator = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(e.created_by, user.tenant_id).first();
        results.push({ ...e, owner_name: creator ? creator.name : 'Unknown', entity_type: 'expense' });
      }
    }

    const payments = await env.DB.prepare(
      "SELECT id, payment_number, status, created_by, created_at, 'payment' as type, 'Payment' as label FROM payments WHERE status = 'pending' AND tenant_id = ?"
    ).bind(user.tenant_id).all();
    if (payments.results) {
      for (const p of payments.results) {
        const creator = await env.DB.prepare('SELECT name FROM users WHERE id = ? AND tenant_id = ?').bind(p.created_by, user.tenant_id).first();
        results.push({ ...p, owner_name: creator ? creator.name : 'Unknown', entity_type: 'payment' });
      }
    }

    return new Response(JSON.stringify(results), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname.endsWith('/approve')) {
    const parts = url.pathname.split('/');
    const entity = parts[3];
    const id = parts[4];

    const tables = {
      register: { table: 'registers', idCol: 'id', ownerCol: 'owner_id' },
      purchase: { table: 'purchases', idCol: 'id', ownerCol: 'created_by' },
      sale: { table: 'sales', idCol: 'id', ownerCol: 'created_by' },
      expense: { table: 'expenses', idCol: 'id', ownerCol: 'created_by' },
      payment: { table: 'payments', idCol: 'id', ownerCol: 'created_by' },
    };

    const config = tables[entity];
    if (!config) {
      return new Response(JSON.stringify({ error: 'Invalid entity type' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const item = await env.DB.prepare(`SELECT * FROM ${config.table} WHERE ${config.idCol} = ? AND tenant_id = ?`).bind(id, user.tenant_id).first();
    if (!item) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (item[config.ownerCol] === user.id) {
      return new Response(JSON.stringify({ error: 'Cannot approve your own request' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const newStatus = entity === 'register' ? 'active' : 'approved';
    const now = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE ${config.table} SET status = ?, rejection_reason = '', updated_at = ? WHERE ${config.idCol} = ? AND tenant_id = ?`
    ).bind(newStatus, now, id, user.tenant_id).run();

    await createAuditLog(env, {
      user: user.username,
      action: 'approve',
      module: entity.charAt(0).toUpperCase() + entity.slice(1),
      reference: id,
      description: `Approved ${entity} ${id}`,
      oldStatus: 'pending',
      newStatus: newStatus,
    });

    await createNotification(env, {
      userId: item[config.ownerCol],
      type: `approval_${entity}`,
      reference: id,
      message: `Your ${entity} has been approved`,
      read: 0,
      tenant_id: user.tenant_id,
    });

    const updated = await env.DB.prepare(`SELECT * FROM ${config.table} WHERE ${config.idCol} = ? AND tenant_id = ?`).bind(id, user.tenant_id).first();
    return new Response(JSON.stringify(updated), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname.endsWith('/reject')) {
    const parts = url.pathname.split('/');
    const entity = parts[3];
    const id = parts[4];

    const body = await request.json().catch(() => ({}));
    const reason = body.rejection_reason || '';

    const tables = {
      register: { table: 'registers', idCol: 'id', ownerCol: 'owner_id' },
      purchase: { table: 'purchases', idCol: 'id', ownerCol: 'created_by' },
      sale: { table: 'sales', idCol: 'id', ownerCol: 'created_by' },
      expense: { table: 'expenses', idCol: 'id', ownerCol: 'created_by' },
      payment: { table: 'payments', idCol: 'id', ownerCol: 'created_by' },
    };

    const config = tables[entity];
    if (!config) {
      return new Response(JSON.stringify({ error: 'Invalid entity type' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const item = await env.DB.prepare(`SELECT * FROM ${config.table} WHERE ${config.idCol} = ? AND tenant_id = ?`).bind(id, user.tenant_id).first();
    if (!item) {
      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (item[config.ownerCol] === user.id) {
      return new Response(JSON.stringify({ error: 'Cannot reject your own request' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const now = new Date().toISOString();

    await env.DB.prepare(
      `UPDATE ${config.table} SET status = 'rejected', rejection_reason = ?, updated_at = ? WHERE ${config.idCol} = ? AND tenant_id = ?`
    ).bind(reason, now, id, user.tenant_id).run();

    await createAuditLog(env, {
      user: user.username,
      action: 'reject',
      module: entity.charAt(0).toUpperCase() + entity.slice(1),
      reference: id,
      description: `Rejected ${entity} ${id}`,
      oldStatus: 'pending',
      newStatus: 'rejected',
    });

    await createNotification(env, {
      userId: item[config.ownerCol],
      type: 'approval',
      reference: id,
      message: `Your ${entity} has been rejected`,
      read: 0,
      tenant_id: user.tenant_id,
    });

    const updated = await env.DB.prepare(`SELECT * FROM ${config.table} WHERE ${config.idCol} = ? AND tenant_id = ?`).bind(id, user.tenant_id).first();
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

import {
  generateId,
  generateJoinCode,
  createAuditLog,
  createNotification,
  createTenantNotification,
  isSuperAdmin,
  verifySession,
  nowISO,
  today,
  timeNow,
} from './lib.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function handleTenants(request, env) {
  const url = new URL(request.url);
  const method = request.method;

  if (method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const user = await verifySession(request, env);
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    if (method === 'POST' && url.pathname === '/api/tenants') {
      if (await isSuperAdmin(user)) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (user.tenant_id) {
        return new Response(JSON.stringify({ error: 'User already belongs to a tenant' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const body = await request.json();
      const name = (body.name || '').trim();
      if (!name || name.length < 2) {
        return new Response(JSON.stringify({ error: 'Name is required and must be at least 2 characters' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tenantId = generateId();
      const joinCode = await generateJoinCode(env);
      const now = nowISO();

      await env.DB.prepare(
        'INSERT INTO tenants (id, name, join_code, status, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).bind(tenantId, name, joinCode, 'pending', user.id, now, now).run();

      await env.DB.prepare(
        'UPDATE users SET tenant_id = ?, role = ? WHERE id = ?'
      ).bind(tenantId, 'owner', user.id).run();

      await env.DB.prepare(
        'INSERT INTO settings (tenant_id, business_name, currency) VALUES (?, ?, ?)'
      ).bind(tenantId, name, 'PKR').run();

      await createAuditLog(env, {
        user: user.username,
        action: 'tenant_created',
        module: 'tenant',
        reference: tenantId,
        description: `Tenant ${name} created`,
      });

      await createTenantNotification(env, null, 'new_tenant_pending', `New tenant "${name}" created by ${user.name} (${user.email})`, true);

      const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();

      return new Response(JSON.stringify(tenant), {
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (method === 'POST' && url.pathname === '/api/tenants/join') {
      if (user.tenant_id) {
        return new Response(JSON.stringify({ error: 'User already belongs to a tenant' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const body = await request.json();
      const joinCode = (body.join_code || '').trim();
      if (!joinCode) {
        return new Response(JSON.stringify({ error: 'join_code is required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const joinCodeRow = await env.DB.prepare('SELECT * FROM join_codes WHERE code = ?').bind(joinCode).first();
      if (!joinCodeRow) {
        return new Response(JSON.stringify({ error: 'Join code not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (joinCodeRow.used_by) {
        return new Response(JSON.stringify({ error: 'Join code has already been used' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(joinCodeRow.tenant_id).first();
      if (!tenant) {
        return new Response(JSON.stringify({ error: 'Tenant not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (tenant.status !== 'active') {
        return new Response(JSON.stringify({ error: 'Tenant is not active and cannot be joined' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const markUsed = await env.DB.prepare(
        'UPDATE join_codes SET used_by = ?, used_at = ? WHERE id = ? AND used_by IS NULL'
      ).bind(user.id, nowISO(), joinCodeRow.id).run();

      if (markUsed.changes === 0) {
        return new Response(JSON.stringify({ error: 'Join code has already been used' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      await env.DB.prepare(
        'UPDATE users SET tenant_id = ?, role = ? WHERE id = ?'
      ).bind(tenant.id, 'member', user.id).run();

      await createAuditLog(env, {
        user: user.username,
        action: 'user_joined_tenant',
        module: 'tenant',
        reference: tenant.id,
        description: `User joined tenant ${tenant.name}`,
      });

      await createTenantNotification(env, tenant.id, 'tenant_joined', `${user.name} joined the tenant`);

      const updatedTenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenant.id).first();

      return new Response(JSON.stringify(updatedTenant), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (method === 'GET' && url.pathname === '/api/tenants') {
      if (!await isSuperAdmin(user)) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      let query = 'SELECT * FROM tenants WHERE 1=1';
      const params = [];

      const status = url.searchParams.get('status');
      if (status) {
        query += ' AND status = ?';
        params.push(status);
      }

      const search = url.searchParams.get('search');
      if (search) {
        query += ' AND name LIKE ?';
        params.push(`%${search}%`);
      }

      query += ' ORDER BY created_at DESC';
      const stmt = env.DB.prepare(query);
      const rows = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();

      return new Response(JSON.stringify(rows.results || []), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (method === 'GET' && url.pathname.startsWith('/api/tenants/') && url.pathname.split('/').length === 4) {
      const tenantId = url.pathname.split('/')[3];

      const isAdmin = await isSuperAdmin(user);
      const isMember = user.tenant_id === tenantId;

      if (!isAdmin && !isMember) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();
      if (!tenant) {
        return new Response(JSON.stringify({ error: 'Tenant not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify(tenant), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (method === 'POST' && url.pathname.startsWith('/api/tenants/') && url.pathname.split('/').length === 5) {
      const parts = url.pathname.split('/');
      const tenantId = parts[3];
      const action = parts[4];

      const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();
      if (!tenant) {
        return new Response(JSON.stringify({ error: 'Tenant not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'regenerate-join-code') {
        const isAdmin = await isSuperAdmin(user);
        const isOwnerOrAdmin = user.tenant_id === tenantId && (user.role === 'owner' || user.role === 'admin');

        if (!isAdmin && !isOwnerOrAdmin) {
          return new Response(JSON.stringify({ error: 'Forbidden' }), {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const newCode = await generateJoinCode(env);
        const now = nowISO();

        await env.DB.prepare(
          'UPDATE tenants SET join_code = ?, updated_at = ? WHERE id = ?'
        ).bind(newCode, now, tenantId).run();

        await createAuditLog(env, {
          user: user.username,
          action: 'tenant_join_code_regenerated',
          module: 'tenant',
          reference: tenantId,
          description: `Join code regenerated for tenant ${tenant.name}`,
        });

        const updated = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!await isSuperAdmin(user)) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'approve') {
        const oldStatus = tenant.status;
        const now = nowISO();

        await env.DB.prepare(
          'UPDATE tenants SET status = ?, approved_by = ?, approved_at = ?, updated_at = ? WHERE id = ?'
        ).bind('active', user.id, now, now, tenantId).run();

        await createAuditLog(env, {
          user: user.username,
          action: 'tenant_approved',
          module: 'tenant',
          reference: tenantId,
          description: `Tenant ${tenant.name} approved`,
          old_status: oldStatus,
          new_status: 'active',
        });

        await createTenantNotification(env, tenantId, 'tenant_approved', `Your tenant "${tenant.name}" has been approved`);

        const updated = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'reject') {
        const body = await request.json().catch(() => ({}));
        const rejectionReason = body.rejection_reason || null;

        await env.DB.prepare(
          'UPDATE tenants SET status = ?, rejection_reason = ?, updated_at = ? WHERE id = ?'
        ).bind('rejected', rejectionReason, nowISO(), tenantId).run();

        await createAuditLog(env, {
          user: user.username,
          action: 'tenant_rejected',
          module: 'tenant',
          reference: tenantId,
          description: `Tenant ${tenant.name} rejected`,
        });

        await createTenantNotification(env, tenantId, 'tenant_rejected', `Your tenant "${tenant.name}" has been rejected`);

        const updated = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'suspend') {
        await env.DB.prepare(
          'UPDATE tenants SET status = ?, updated_at = ? WHERE id = ?'
        ).bind('suspended', nowISO(), tenantId).run();

        await createAuditLog(env, {
          user: user.username,
          action: 'tenant_suspended',
          module: 'tenant',
          reference: tenantId,
          description: `Tenant ${tenant.name} suspended`,
        });

        await createTenantNotification(env, tenantId, 'tenant_suspended', `Your tenant "${tenant.name}" has been suspended`);

        const updated = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (action === 'reactivate') {
        const now = nowISO();

        await env.DB.prepare(
          'UPDATE tenants SET status = ?, approved_by = ?, approved_at = ?, rejection_reason = NULL, updated_at = ? WHERE id = ?'
        ).bind('active', user.id, now, now, tenantId).run();

        await createAuditLog(env, {
          user: user.username,
          action: 'tenant_reactivated',
          module: 'tenant',
          reference: tenantId,
          description: `Tenant ${tenant.name} reactivated`,
        });

        await createTenantNotification(env, tenantId, 'tenant_reactivated', `Your tenant "${tenant.name}" has been reactivated`);

        const updated = await env.DB.prepare('SELECT * FROM tenants WHERE id = ?').bind(tenantId).first();

        return new Response(JSON.stringify(updated), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    return new Response(JSON.stringify({ error: 'Not found' }), {
      status: 404,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

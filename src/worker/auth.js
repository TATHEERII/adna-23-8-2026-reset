import bcrypt from 'bcryptjs';
import { sign } from 'hono/jwt';
import { verifySession as getSession, generateResetToken } from './lib.js';

export async function handleAuth(request, env) {
  const url = new URL(request.url);
  const method = request.method;

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (method === 'POST' && url.pathname === '/api/auth/login') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      const raw = await request.text();
      return new Response(JSON.stringify({ error: 'Invalid JSON', details: e.message, raw: raw.slice(0, 100) }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { username, password } = body;

    const user = await env.DB.prepare('SELECT * FROM users WHERE (username = ? OR email = ?) AND status = ?')
      .bind(username, username, 'active')
      .first();

    if (!user) {
      return new Response(JSON.stringify({ error: 'Invalid credentials' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return new Response(JSON.stringify({ error: 'Invalid credentials' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const payload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      permissions: JSON.parse(user.permissions || '{}'),
      tenant_id: user.tenant_id || null,
    };

    const token = await sign(payload, env.JWT_SECRET || 'dev-secret-change-in-production');

    await env.SESSIONS_V2.put(token, JSON.stringify({
      userId: user.id,
      username: user.username,
      role: user.role,
      tenantId: user.tenant_id || null,
      expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000),
    }), { expirationTtl: 7 * 24 * 60 * 60 });

    return new Response(JSON.stringify({
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: JSON.parse(user.permissions || '{}'),
        tenant_id: user.tenant_id || null,
      },
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/logout') {
    const authHeader = request.headers.get('Authorization');
    if (authHeader) {
      const token = authHeader.replace('Bearer ', '');
      await env.SESSIONS_V2.delete(token);
    }
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'GET' && url.pathname === '/api/auth/me') {
    const user = await getSession(request, env);
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({
      id: user.id,
      username: user.username,
      name: user.name,
      email: user.email,
      role: user.role,
      permissions: user.permissions,
      tenant_id: user.tenant_id || null,
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/forgot-password') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      const raw = await request.text();
      return new Response(JSON.stringify({ error: 'Invalid JSON', details: e.message, raw: raw.slice(0, 100) }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { username } = body;

    const user = await env.DB.prepare('SELECT * FROM users WHERE (username = ? OR email = ?) AND status = ?')
      .bind(username, username, 'active')
      .first();

    if (user) {
      const resetToken = generateResetToken();
      const resetUrl = `${new URL(request.url).origin}/reset-password?token=${resetToken}`;

      await env.SESSIONS_V2.put(`pwd-reset:${resetToken}`, JSON.stringify({
        email: user.email,
        createdAt: new Date().toISOString(),
      }), { expirationTtl: 3600 });

      await sendEmail(env, user.email, resetUrl);
    }

    return new Response(JSON.stringify({
      success: true,
      message: 'If an account exists, a password reset link has been sent.',
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/reset-password') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      const raw = await request.text();
      return new Response(JSON.stringify({ error: 'Invalid JSON', details: e.message, raw: raw.slice(0, 100) }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { token, password } = body;

    const resetData = await env.SESSIONS_V2.get(`pwd-reset:${token}`, 'json');
    if (!resetData) {
      return new Response(JSON.stringify({ error: 'Invalid or expired reset token' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE email = ?')
      .bind(passwordHash, resetData.email)
      .run();

    await env.SESSIONS_V2.delete(`pwd-reset:${token}`);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  if (method === 'POST' && url.pathname === '/api/auth/google') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      const raw = await request.text();
      return new Response(JSON.stringify({ error: 'Invalid JSON', details: e.message, raw: raw.slice(0, 100) }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { id_token } = body;

    const tokenInfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(id_token)}`);
    if (tokenInfoRes.status !== 200) {
      return new Response(JSON.stringify({ error: 'Invalid Google token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const tokenInfo = await tokenInfoRes.json();
    if (!tokenInfo.email) {
      return new Response(JSON.stringify({ error: 'Invalid Google token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const email = tokenInfo.email;
    const name = tokenInfo.name || email.split('@')[0];
    const googleSub = tokenInfo.sub;

    let user = await env.DB.prepare('SELECT * FROM users WHERE email = ?')
      .bind(email)
      .first();

    if (!user) {
      const id = crypto.randomUUID();
      const baseUsername = email.split('@')[0];
      let username = baseUsername;
      let counter = 1;
      while (await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first()) {
        username = `${baseUsername}${counter}`;
        counter++;
      }

      const passwordHash = await bcrypt.hash(crypto.randomUUID(), 10);

      await env.DB.prepare(
        'INSERT INTO users (id, username, password_hash, name, email, role, status, permissions) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(id, username, passwordHash, name, email, 'owner', 'active', '{}').run();

      user = { id, username, name, email, role: 'owner', status: 'active', permissions: '{}' };
    } else {
      await env.DB.prepare('UPDATE users SET updated_at = datetime("now") WHERE id = ?')
        .bind(user.id)
        .run();
    }

    const payload = {
      sub: user.id,
      username: user.username,
      role: user.role,
      permissions: JSON.parse(user.permissions || '{}'),
      tenant_id: user.tenant_id || null,
    };

    const token = await sign(payload, env.JWT_SECRET || 'dev-secret-change-in-production');

    await env.SESSIONS_V2.put(token, JSON.stringify({
      userId: user.id,
      username: user.username,
      role: user.role,
      tenantId: user.tenant_id || null,
      expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000),
    }), { expirationTtl: 7 * 24 * 60 * 60 });

    return new Response(JSON.stringify({
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        role: user.role,
        permissions: JSON.parse(user.permissions || '{}'),
        tenant_id: user.tenant_id || null,
      },
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not Found' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sendEmail(env, to, resetUrl) {
  const apiUrl = env.RESET_EMAIL_API_URL;
  const apiKey = env.RESET_EMAIL_API_KEY;
  const fromEmail = env.RESET_EMAIL_API_FROM || 'noreply@importbiz.com';

  if (!apiUrl || !apiKey) {
    console.warn('Email service not configured. Reset URL:', resetUrl);
    return;
  }

  try {
    await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to,
        subject: 'Password Reset Request - ImportBiz Accounting',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h2 style="color: #2563eb;">Password Reset Request</h2>
            <p>You requested to reset your password for ImportBiz Accounting.</p>
            <p>Click the link below to reset your password. This link will expire in 1 hour.</p>
            <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background-color: #2563eb; color: white; text-decoration: none; border-radius: 6px; font-weight: 600;">Reset Password</a>
            <p style="color: #6b7280; font-size: 14px; margin-top: 20px;">If you didn't request this, please ignore this email.</p>
          </div>
        `,
      }),
    });
  } catch (err) {
    console.error('Failed to send reset email:', err);
  }
}

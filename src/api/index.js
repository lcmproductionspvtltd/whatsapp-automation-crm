// JSON API for the dashboard: /api/<action>. Each area of the app has its own file in routes/.
'use strict';
const auth = require('../auth');
const { getWs } = require('../workspace');
const { fail, HttpError } = require('./http');

const handlers = Object.assign(
  {},
  require('./routes/account'),
  require('./routes/whatsapp'),
  require('./routes/inbox'),
  require('./routes/catalog'),
  require('./routes/automation'),
  require('./routes/admin'),
  require('./routes/setup'),
  require('./routes/backup'),
);

// Calls that work without being logged in
const PUBLIC = new Set(['GET me', 'POST login', 'POST signup', 'POST logout']);

async function handle(ctx) {
  const key = `${ctx.req.method} ${ctx.action}`;
  const fn = handlers[key] || fail('Unknown action', 404);
  ctx.acc = auth.current(ctx.req);
  ctx.ws = ctx.acc ? getWs(ctx.acc.id) : null;
  if (!PUBLIC.has(key) && !ctx.acc) fail('Please log in', 401);
  // State-changing calls must come from our own page (basic CSRF protection)
  if (ctx.req.method === 'POST' && ctx.req.headers['x-requested-with'] !== 'wacrm') fail('Bad request', 400);
  try {
    return await fn(ctx);
  } catch (e) {
    // Bugs stay 500 (and are logged); everything else is a message for the user, e.g. "WhatsApp is not connected yet"
    if (e instanceof HttpError || e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError)
      throw e;
    throw new HttpError(400, e.message);
  }
}

module.exports = { handle, HttpError };

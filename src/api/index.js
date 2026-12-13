// JSON API for the dashboard: /api/<action>. Each area of the app has its own file in routes/.
'use strict';
const auth = require('../core/auth');
const { getWs } = require('../core/workspace');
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
  require('./routes/team'),
  require('./routes/integrations'),
  require('./routes/appointments'),
  require('./routes/workflows'),
);

// Calls that work without being logged in
const PUBLIC = new Set(['GET me', 'POST login', 'POST signup', 'POST logout']);

// Team members. Agents: chats and contacts. Managers: everything about the bot and products,
// but not the WhatsApp connection, team, API keys, backups or other businesses.
const AGENT = new Set([
  'GET me',
  'POST logout',
  'POST password',
  'GET conversations',
  'GET messages',
  'POST send',
  'POST send_product',
  'POST send_template',
  'POST contact_update',
  'GET export_contacts',
  'GET stats',
  'GET products',
  'GET templates',
  'GET faq',
  'POST simulate',
  'POST upload',
  'GET team',
  'GET appointments',
  'GET appointment_slots',
  'POST appointment_update',
  'POST appointment_create',
  'GET workflows',
  'GET workflow_runs',
  'POST workflow_start',
]);
const MANAGER_DENY = new Set([
  'POST connect',
  'POST webhook_sync',
  'POST disconnect',
  'POST embedded_signup',
  'POST request_sync',
  'POST team_create',
  'POST team_update',
  'POST team_password',
  'POST team_delete',
  'POST team_visibility',
  'GET api_keys',
  'POST api_key_create',
  'POST api_key_delete',
  'POST api_settings_save',
  'POST api_webhook_test',
  'GET apps',
  'POST app_save',
  'POST app_delete',
  'POST app_test',
  'POST sheet_import',
  'POST telegram_chats',
  'POST ai_test',
  'POST ai_models',
  'POST platform_ai_test',
  'GET backup',
  'POST restore',
  'GET export_chats',
  'POST contact_delete',
  'GET accounts',
  'POST account_create',
  'POST account_delete',
  'POST account_password',
  'POST signup_toggle',
  'GET platform',
  'POST platform_save',
]);
function allowed(acc, key) {
  if (!acc || !acc.workspace_id) return true;
  if (acc.team_role === 'manager') return !MANAGER_DENY.has(key);
  return AGENT.has(key);
}

async function handle(ctx) {
  const key = `${ctx.req.method} ${ctx.action}`;
  const fn = handlers[key] || fail('Unknown action', 404);
  ctx.acc = auth.current(ctx.req);
  ctx.ws = ctx.acc ? getWs(auth.wsIdOf(ctx.acc)) : null;
  if (!PUBLIC.has(key) && !ctx.acc) fail('Please log in', 401);
  if (ctx.acc && !allowed(ctx.acc, key)) fail('Your role does not allow this. Ask the business owner.', 403);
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

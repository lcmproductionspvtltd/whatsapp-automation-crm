// API: Team — agents and managers who share this business's inbox, each with their own login.
'use strict';
const auth = require('../../core/auth');
const { fail } = require('../http');

// Only the business itself (not a team member) manages the team
const ownerOnly = (acc) => {
  if (acc.workspace_id) fail('Only the business owner can manage the team', 403);
};
const memberOf = (ws, id) => auth.teamOf(ws.id).find((m) => m.id === Number(id)) || fail('Team member not found', 404);

module.exports = {
  // Everyone in the business (used for "assign chat to…")
  'GET team': ({ ws }) => {
    const owner = auth.accounts().list.find((a) => a.id === ws.id);
    return {
      visibility: ws.get('team_visibility'),
      members: [
        owner && { ...auth.publicAccount(owner), team_role: 'owner' },
        ...auth.teamOf(ws.id).map((m) => ({ ...auth.publicAccount(m), last_seen_at: m.last_seen_at || null })),
      ].filter(Boolean),
    };
  },

  'POST team_create': ({ acc, ws, body }) => {
    ownerOnly(acc);
    if (auth.teamOf(ws.id).length >= 50) fail('A business can have up to 50 team members');
    const m = auth.createMember(ws.id, body);
    return { ok: true, member: auth.publicAccount(m) };
  },

  'POST team_update': ({ acc, ws, body }) => {
    ownerOnly(acc);
    const m = memberOf(ws, body.id);
    if (body.name !== undefined) m.name = String(body.name).trim() || m.username;
    if (body.team_role) m.team_role = body.team_role === 'manager' ? 'manager' : 'agent';
    require('../../core/store').save('accounts');
    return { ok: true };
  },

  'POST team_visibility': ({ acc, ws, body }) => {
    ownerOnly(acc);
    ws.set('team_visibility', body.visibility === 'assigned' ? 'assigned' : 'all');
    return { ok: true };
  },

  'POST team_password': ({ acc, ws, body }) => {
    ownerOnly(acc);
    auth.setPassword(memberOf(ws, body.id), body.password);
    return { ok: true };
  },

  'POST team_delete': ({ acc, ws, body }) => {
    ownerOnly(acc);
    const m = memberOf(ws, body.id);
    auth.deleteAccount(m.id);
    // their chats become unassigned
    for (const c of ws.contacts) if (c.assigned_to === m.id) c.assigned_to = null;
    ws.save('contacts');
    return { ok: true };
  },
};

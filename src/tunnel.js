// Desktop hosting over the internet: opens a free Cloudflare quick tunnel so WhatsApp (and your phone)
// can reach this computer at a public https:// address. Started with:  node server.js --tunnel
'use strict';
const { spawn, spawnSync } = require('child_process');

let publicUrl = null;
let status = 'off'; // off | starting | on | error
let lastError = '';

function hasBinary(cmd) {
  try {
    return spawnSync(cmd, ['--version'], { stdio: 'ignore', shell: process.platform === 'win32' }).status === 0;
  } catch {
    return false;
  }
}

function start(port, onUrl) {
  status = 'starting';
  const target = `http://localhost:${port}`;
  let cmd, args;
  if (process.env.TUNNEL_CMD) {
    // for testing / custom tunnels
    [cmd, ...args] = process.env.TUNNEL_CMD.split(' ');
    args.push(target);
  } else if (hasBinary('cloudflared')) {
    cmd = 'cloudflared';
    args = ['tunnel', '--no-autoupdate', '--url', target];
  } else {
    // downloads Cloudflare's official cloudflared the first time (needs Node's npx)
    cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    args = ['--yes', 'cloudflared', 'tunnel', '--no-autoupdate', '--url', target];
  }
  console.log('  🌐 Opening a secure internet tunnel (Cloudflare)…');
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const scan = (buf) => {
    const m = String(buf).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (m && m[0] !== publicUrl) {
      publicUrl = m[0];
      status = 'on';
      console.log(`\n  🌍 Public address: ${publicUrl}`);
      console.log(`     WhatsApp webhook: ${publicUrl}/webhook`);
      console.log('     (This address changes each time you restart — update it in Meta if it does.)\n');
      if (onUrl) onUrl(publicUrl);
    }
  };
  child.stdout.on('data', scan);
  child.stderr.on('data', scan);
  child.on('error', (e) => {
    status = 'error';
    lastError = e.message;
    console.error('  ⚠️  Tunnel could not start:', e.message);
  });
  child.on('exit', (code) => {
    if (status !== 'error') {
      status = 'error';
      lastError = `tunnel stopped (code ${code})`;
    }
    publicUrl = null;
    console.warn('  ⚠️  Tunnel stopped — retrying in 15 s');
    setTimeout(() => start(port, onUrl), 15000);
  });
  const stop = () => {
    try {
      child.kill();
    } catch {
      /* */
    }
  };
  process.on('exit', stop);
}

module.exports = { start, url: () => publicUrl, info: () => ({ status, url: publicUrl, error: lastError }) };

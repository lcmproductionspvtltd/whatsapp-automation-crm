// Flow designer: build a workflow by dragging boxes (nodes) onto a canvas and connecting their outputs.
// Branches: "Continue if" (yes / no), "Wait for the answer" (one output per answer, something else, no
// answer in time) and "A/B split". An extra way to build workflows — step-list workflows stay as they are.
'use strict';

const FD_EXTRA = {
  reply: ['chat', 'Wait for the answer'],
  split: ['flow', 'A/B split'],
};
const fdInfo = (type) => (type === 'trigger' ? ['zap', 'Start'] : FD_EXTRA[type] || WF_STEPS[type] || ['zap', type]);
const FD_PALETTE = [
  ['Send', ['text', 'buttons', 'image', 'video', 'document', 'audio', 'product', 'menu', 'template']],
  ['Timing & decisions', ['wait', 'reply', 'condition', 'split', 'stop']],
  ['Actions', ['tag', 'untag', 'stage', 'assign', 'notify', 'webhook']],
];
const FD_W = 230; // node width

function fdPorts(n) {
  if (n.type === 'stop') return [];
  if (n.type === 'condition')
    return [
      ['yes', 'Yes'],
      ['no', 'No'],
    ];
  if (n.type === 'split')
    return [
      ['a', `A · ${n.percent || 50}%`],
      ['b', `B · ${100 - (n.percent || 50)}%`],
    ];
  if (n.type === 'reply')
    return [
      ...(n.options || []).map((o, i) => ['o' + i, o.label || `Answer ${i + 1}`]),
      ['other', 'Something else'],
      ['timeout', 'No answer'],
    ];
  return [['next', '']];
}
function fdSummary(n) {
  const cut = (t, k = 70) => {
    t = String(t || '').replace(/\s+/g, ' ');
    return t.length > k ? t.slice(0, k) + '…' : t;
  };
  switch (n.type) {
    case 'trigger':
      return wfTriggerText(n._trigger);
    case 'text':
    case 'notify':
      return cut(n.text) || '<em>Write the message…</em>';
    case 'buttons':
      return (
        (cut(n.text, 50) || '<em>Message…</em>') +
        ' · ' +
        (n.buttons || [])
          .filter((b) => b && b.title)
          .map((b) => `[${b.title}]`)
          .join(' ')
      );
    case 'image':
    case 'video':
    case 'document':
    case 'audio':
      return n.file ? cut(n.filename || n.file, 40) : '<em>Upload a file…</em>';
    case 'template':
      return n.template || '<em>Choose a template…</em>';
    case 'wait':
      return `${n.amount ?? 1} ${n.unit || 'hours'}${n.at ? ' · then at ' + n.at : ''}`;
    case 'condition':
      return `${n.negate ? 'NOT: ' : ''}${(WF.checks || {})[n.check] || ''}${n.value ? ' ' + n.value : ''}`;
    case 'reply':
      return `Up to ${n.amount || 24} ${n.unit || 'hours'}`;
    case 'split':
      return `${n.percent || 50}% get A, the rest B`;
    case 'tag':
    case 'untag':
    case 'stage':
    case 'webhook':
      return esc(n.value || '') || '<em>Choose…</em>';
    case 'product': {
      const p = wfProds().find((x) => x.id === Number(n.product_id));
      return p ? esc(p.name) : '<em>Choose…</em>';
    }
    case 'assign': {
      const m = (wfTeam || []).find((x) => x.id === Number(n.value));
      return m ? esc(m.name || m.username) : 'Nobody';
    }
    default:
      return '';
  }
}

/** Step list → flow (straight line). "Continue only if" becomes a branch whose "No" ends the flow. */
function fdFromSteps(w) {
  const nodes = [{ id: 'start', type: 'trigger', x: 60, y: 40 }];
  const edges = [];
  let prev = 'start',
    port = 'next',
    y = 40;
  (w.steps || []).forEach((st, i) => {
    y += 150;
    const id = 'n' + (i + 1);
    nodes.push({ ...JSON.parse(JSON.stringify(st)), id, x: 60, y });
    edges.push({ from: prev, port, to: id });
    prev = id;
    port = st.type === 'condition' ? 'yes' : 'next'; // "continue only if" → its Yes output continues
  });
  return { nodes, edges };
}

function flowDesigner(w, root) {
  w = JSON.parse(JSON.stringify(w));
  w.audience = w.audience || {};
  const g = w.graph ? JSON.parse(JSON.stringify(w.graph)) : fdFromSteps(w);
  let seq = g.nodes.reduce((m, n) => Math.max(m, Number(String(n.id).replace(/\D/g, '')) || 0), 0);
  const newId = () => 'n' + ++seq;
  const view = { x: 40, y: 20, z: 1 };
  let selected = null; // node id
  let dirty = false;
  const trig = () => g.nodes.find((n) => n.type === 'trigger');

  const el = document.createElement('div');
  el.className = 'fd';
  el.innerHTML = `
    <div class="fd-top">
      <button class="icon-btn" id="fdClose" title="Close">${ic('left')}</button>
      <input id="fdName" class="fd-name" value="${esc(w.name || '')}" placeholder="Workflow name" maxlength="80">
      <label class="switch fd-on" title="On / off"><input type="checkbox" id="fdOn" ${w.active ? 'checked' : ''}><span class="hide-sm">On</span></label>
      <span class="grow"></span>
      <div class="fd-zoom"><button class="icon-btn sm" id="fdOut" title="Zoom out">−</button><button class="icon-btn sm" id="fdFit" title="Fit">${ic('grid', 'sm')}</button><button class="icon-btn sm" id="fdIn" title="Zoom in">+</button></div>
      <button class="btn" id="fdTidy" title="Arrange neatly">${ic('flow', 'sm')}<span class="hide-sm">Tidy</span></button>
      <button class="btn" id="fdTest">${ic('play', 'sm')}<span class="hide-sm">Test</span></button>
      <button class="btn primary" id="fdSave">${ic('check', 'sm')} Save</button>
    </div>
    <div class="fd-body">
      <aside class="fd-pal">${FD_PALETTE.map(
        ([g2, types]) =>
          `<div class="fd-pal-h">${g2}</div>${types
            .map((t) => {
              const [icon, label] = fdInfo(t);
              return `<button class="fd-item" data-add="${t}" title="Drag onto the canvas, or tap to add">${ic(icon, 'sm')}<span>${label}</span></button>`;
            })
            .join('')}`,
      ).join('')}</aside>
      <div class="fd-canvas" id="fdCanvas"><div class="fd-world" id="fdWorld"><svg class="fd-edges" id="fdEdges"></svg></div>
        <div class="fd-help">Drag a box from the left · drag from a ● to another box to connect · drag the canvas to move</div></div>
      <aside class="fd-ins hidden" id="fdIns"></aside>
    </div>`;
  document.body.appendChild(el);
  document.body.classList.add('fd-open');
  const canvas = $('#fdCanvas', el),
    world = $('#fdWorld', el),
    svg = $('#fdEdges', el),
    ins = $('#fdIns', el);
  const mark = () => (dirty = true);

  // ---------- drawing ----------
  const applyView = () => (world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`);
  function nodeHtml(n) {
    const [icon, label] = fdInfo(n.type);
    if (n.type === 'trigger') n._trigger = w.trigger;
    const ports = fdPorts(n);
    return `<div class="fd-node t-${n.type} ${n.id === selected ? 'sel' : ''}" data-id="${n.id}" style="left:${n.x}px;top:${n.y}px;width:${FD_W}px">
      ${n.type !== 'trigger' ? '<span class="fd-in" title="Input"></span>' : ''}
      <div class="fd-head">${ic(icon, 'sm')}<b>${label}</b></div>
      <div class="fd-sum">${n.type === 'trigger' ? esc(fdSummary(n)) : fdSummary(n)}</div>
      ${ports.length ? `<div class="fd-ports">${ports.map(([p, l]) => `<span class="fd-port" data-port="${p}">${l ? `<small>${esc(l)}</small>` : ''}<i class="fd-out" data-port="${p}"></i></span>`).join('')}</div>` : ''}
    </div>`;
  }
  function draw() {
    $$('.fd-node', world).forEach((x) => x.remove());
    world.insertAdjacentHTML('beforeend', g.nodes.map(nodeHtml).join(''));
    // boxes nothing leads to (and not the start) are dimmed: they never run
    const reached = new Set(g.edges.map((e) => e.to));
    $$('.fd-node', world).forEach((x) => {
      const n = g.nodes.find((k) => k.id === x.dataset.id);
      x.classList.toggle('orphan', n.type !== 'trigger' && !reached.has(n.id));
      bindNode(x, n);
    });
    drawEdges();
  }
  const center = (elm) => {
    const r = elm.getBoundingClientRect(),
      wr = world.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - wr.left) / view.z, y: (r.top + r.height / 2 - wr.top) / view.z };
  };
  const curve = (a, b) => {
    const dy = Math.max(40, Math.abs(b.y - a.y) / 2);
    return `M${a.x},${a.y} C${a.x},${a.y + dy} ${b.x},${b.y - dy} ${b.x},${b.y}`;
  };
  function drawEdges(temp) {
    let html = '';
    for (const e of g.edges) {
      const from = $(`.fd-node[data-id="${e.from}"] .fd-out[data-port="${e.port || 'next'}"]`, world);
      const to = $(`.fd-node[data-id="${e.to}"] .fd-in`, world);
      if (!from || !to) continue;
      const a = center(from),
        b = center(to);
      // the remove button sits along the line, near where it arrives (clear of the box it leaves)
      const dy = Math.max(40, Math.abs(b.y - a.y) / 2),
        t = 0.72,
        u = 1 - t;
      const mid = {
        x: u ** 3 * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t ** 3 * b.x,
        y: u ** 3 * a.y + 3 * u * u * t * (a.y + dy) + 3 * u * t * t * (b.y - dy) + t ** 3 * b.y,
      };
      const cls = { yes: 'yes', no: 'no', timeout: 'muted', other: 'muted' }[e.port] || '';
      html += `<g class="fd-edge ${cls}" data-from="${e.from}" data-port="${e.port || 'next'}"><path class="hit" d="${curve(a, b)}"/><path class="line" d="${curve(a, b)}"/>
        <g class="fd-x" transform="translate(${mid.x},${mid.y})"><circle r="10"/><path d="M-4,-4 L4,4 M4,-4 L-4,4"/></g></g>`;
    }
    if (temp) html += `<path class="fd-temp" d="${curve(temp.a, temp.b)}"/>`;
    svg.innerHTML = html;
    $$('.fd-x', svg).forEach(
      (x) =>
        (x.onclick = (ev) => {
          ev.stopPropagation();
          const gg = x.closest('.fd-edge');
          g.edges = g.edges.filter((e) => !(e.from === gg.dataset.from && (e.port || 'next') === gg.dataset.port));
          mark();
          draw();
        }),
    );
  }

  // ---------- pointer helpers ----------
  const toWorld = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z };
  };
  function drag(ev, move, up) {
    ev.preventDefault();
    const mm = (e) => move(e);
    const uu = (e) => {
      window.removeEventListener('pointermove', mm);
      window.removeEventListener('pointerup', uu);
      window.removeEventListener('pointercancel', uu);
      up && up(e);
    };
    window.addEventListener('pointermove', mm);
    window.addEventListener('pointerup', uu);
    window.addEventListener('pointercancel', uu);
  }

  function bindNode(x, n) {
    // move the box
    x.onpointerdown = (ev) => {
      if (ev.target.closest('.fd-out')) return;
      if (ev.button !== undefined && ev.button !== 0) return;
      const start = { x: ev.clientX, y: ev.clientY, nx: n.x, ny: n.y };
      let moved = false;
      drag(
        ev,
        (e) => {
          const dx = (e.clientX - start.x) / view.z,
            dy = (e.clientY - start.y) / view.z;
          if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
          n.x = Math.round(start.nx + dx);
          n.y = Math.round(start.ny + dy);
          x.style.left = n.x + 'px';
          x.style.top = n.y + 'px';
          drawEdges();
        },
        () => {
          if (moved) mark();
          else select(n.id);
        },
      );
    };
    // connect: drag from an output dot to another box
    $$('.fd-out', x).forEach(
      (o) =>
        (o.onpointerdown = (ev) => {
          ev.stopPropagation();
          const a = center(o);
          drag(
            ev,
            (e) => drawEdges({ a, b: toWorld(e.clientX, e.clientY) }),
            (e) => {
              const target = document.elementFromPoint(e.clientX, e.clientY);
              const tn = target && target.closest('.fd-node');
              const port = o.dataset.port;
              if (tn && tn.dataset.id !== n.id && g.nodes.find((k) => k.id === tn.dataset.id).type !== 'trigger') {
                g.edges = g.edges.filter((k) => !(k.from === n.id && (k.port || 'next') === port));
                g.edges.push({ from: n.id, port, to: tn.dataset.id });
                mark();
              }
              draw();
            },
          );
        }),
    );
  }

  // pan the canvas
  canvas.onpointerdown = (ev) => {
    if (ev.target.closest('.fd-node, .fd-x')) return;
    const s0 = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y };
    let moved = false;
    drag(
      ev,
      (e) => {
        view.x = s0.vx + e.clientX - s0.x;
        view.y = s0.vy + e.clientY - s0.y;
        if (Math.abs(e.clientX - s0.x) + Math.abs(e.clientY - s0.y) > 3) moved = true;
        applyView();
      },
      () => !moved && select(null),
    );
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY);
    },
    { passive: false },
  );
  function zoomAt(f, cx, cy) {
    const r = canvas.getBoundingClientRect();
    const px = cx === undefined ? r.width / 2 : cx - r.left,
      py = cy === undefined ? r.height / 2 : cy - r.top;
    const z = Math.min(1.6, Math.max(0.35, view.z * f));
    view.x = px - ((px - view.x) * z) / view.z;
    view.y = py - ((py - view.y) * z) / view.z;
    view.z = z;
    applyView();
  }
  function fit() {
    if (!g.nodes.length) return;
    const xs = g.nodes.map((n) => n.x),
      ys = g.nodes.map((n) => n.y);
    const minX = Math.min(...xs),
      minY = Math.min(...ys),
      maxX = Math.max(...xs) + FD_W,
      maxY = Math.max(...ys) + 120;
    const r = canvas.getBoundingClientRect();
    view.z = Math.min(1.2, Math.max(0.35, Math.min((r.width - 60) / (maxX - minX), (r.height - 60) / (maxY - minY))));
    view.x = (r.width - (maxX - minX) * view.z) / 2 - minX * view.z;
    view.y = 30 - minY * view.z;
    applyView();
  }
  $('#fdIn', el).onclick = () => zoomAt(1.2);
  $('#fdOut', el).onclick = () => zoomAt(1 / 1.2);
  $('#fdFit', el).onclick = fit;

  // ---------- adding boxes ----------
  function addNode(type, at) {
    const base =
      type === 'wait'
        ? { amount: 1, unit: 'hours' }
        : type === 'condition'
          ? { check: 'replied' }
          : type === 'reply'
            ? {
                options: [
                  { label: 'Yes', match: 'yes, haan, ok' },
                  { label: 'No', match: 'no, nahi' },
                ],
                amount: 24,
                unit: 'hours',
              }
            : type === 'split'
              ? { percent: 50 }
              : type === 'buttons'
                ? { text: '', buttons: [{ title: '' }, { title: '' }, { title: '' }] }
                : {};
    const from = selected && g.nodes.find((n) => n.id === selected);
    let pos = at;
    if (!pos) {
      if (from) pos = { x: from.x, y: from.y + 170 };
      else {
        const r = canvas.getBoundingClientRect();
        pos = toWorld(r.left + r.width / 2 - (FD_W * view.z) / 2, r.top + 80);
      }
    }
    const n = { id: newId(), type, x: Math.round(pos.x), y: Math.round(pos.y), ...base };
    g.nodes.push(n);
    // tapped (not dropped): connect it after the selected box's first free output
    if (!at && from) {
      const free = fdPorts(from)
        .map((p) => p[0])
        .find((p) => !g.edges.some((e) => e.from === from.id && (e.port || 'next') === p));
      if (free) g.edges.push({ from: from.id, port: free, to: n.id });
    }
    mark();
    selected = n.id;
    draw();
    openInspector(n);
  }
  $$('.fd-item', el).forEach((b) => {
    b.onpointerdown = (ev) => {
      const t = b.dataset.add;
      const ghost = document.createElement('div');
      ghost.className = 'fd-ghost';
      ghost.innerHTML = b.innerHTML;
      let moved = false;
      drag(
        ev,
        (e) => {
          if (!moved && Math.abs(e.clientX - ev.clientX) + Math.abs(e.clientY - ev.clientY) > 6) {
            moved = true;
            document.body.appendChild(ghost);
          }
          ghost.style.left = e.clientX + 'px';
          ghost.style.top = e.clientY + 'px';
        },
        (e) => {
          ghost.remove();
          if (!moved) return addNode(t);
          const r = canvas.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            const p = toWorld(e.clientX, e.clientY);
            addNode(t, { x: p.x - FD_W / 2, y: p.y - 20 });
          }
        },
      );
    };
  });

  // ---------- inspector (settings of the selected box) ----------
  function select(id) {
    selected = id;
    $$('.fd-node', world).forEach((x) => x.classList.toggle('sel', x.dataset.id === id));
    const n = id && g.nodes.find((k) => k.id === id);
    if (n) openInspector(n);
    else ins.classList.add('hidden');
  }
  const refreshNode = (n) => {
    const x = $(`.fd-node[data-id="${n.id}"]`, world);
    if (!x) return;
    x.outerHTML = nodeHtml(n);
    const nx = $(`.fd-node[data-id="${n.id}"]`, world);
    bindNode(nx, n);
    drawEdges();
  };
  function openInspector(n) {
    ins.classList.remove('hidden');
    const [icon, label] = fdInfo(n.type);
    let body = '';
    if (n.type === 'trigger') body = trigFields();
    else if (n.type === 'reply')
      body = `<p class="muted small" style="margin-top:0">Put this after a message that asks something. The customer's answer picks the branch — and the bot doesn't answer it too.</p>
        ${(n.options || [])
          .map(
            (
              o,
              i,
            ) => `<div class="fd-opt" data-o="${i}"><div class="row" style="gap:6px"><input data-ok="label" value="${esc(o.label || '')}" maxlength="40" placeholder="Answer, e.g. Yes"><button class="icon-btn sm" data-orm title="Remove">${ic('x', 'sm')}</button></div>
            <input data-ok="match" value="${esc(o.match || '')}" placeholder="Other words that mean the same, e.g. yes, haan, ok"></div>`,
          )
          .join('')}
        ${(n.options || []).length < 10 ? `<button class="btn sm" id="fdOptAdd">${ic('plus', 'sm')} Add answer</button>` : ''}
        <div class="field" style="margin-top:12px"><span>Wait up to</span><div class="row" style="gap:6px"><input data-k="amount" type="number" min="1" max="10000" value="${esc(n.amount || 24)}" style="width:90px"><select data-k="unit">${['minutes', 'hours', 'days'].map((u) => `<option ${u === (n.unit || 'hours') ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div>
        <small class="hint">Outputs: one per answer, <b>Something else</b> (any other reply — leave it unconnected to let the bot answer as usual) and <b>No answer</b> (nothing in time). Tapped button titles count as answers; {{answer}} has their words.</small>`;
    else if (n.type === 'split')
      body = `<label class="field"><span>Share that gets A: <b id="fdPct">${n.percent || 50}%</b></span><input type="range" min="1" max="99" data-k="percent" value="${n.percent || 50}"></label>
        <small class="hint">Try two messages and compare them in History. Each customer gets A or B at random.</small>`;
    else if (n.type === 'condition')
      body = wfStepFields(n).replace(
        /Otherwise the workflow stops for this customer\.[^<]*/,
        'Two outputs: Yes and No — connect each to what should happen.',
      );
    else body = wfStepFields(n);
    ins.innerHTML = `<div class="fd-ins-h">${ic(icon, 'sm')}<b class="grow">${label}</b><button class="icon-btn sm" id="fdInsX" title="Close">${ic('x', 'sm')}</button></div>
      <div class="fd-ins-b a-body">${body}</div>
      ${n.type !== 'trigger' ? `<div class="fd-ins-f"><button class="btn sm" id="fdDup">${ic('copy', 'sm')} Duplicate</button><button class="btn sm danger" id="fdDel">${ic('trash', 'sm')} Delete</button></div>` : ''}`;
    $('#fdInsX', ins).onclick = () => select(null);
    if (n.type === 'trigger') return bindTrig(n);
    if (n.type === 'reply') {
      $$('.fd-opt', ins).forEach((o) => {
        const opt = n.options[Number(o.dataset.o)];
        $$('[data-ok]', o).forEach(
          (inp) =>
            (inp.oninput = () => {
              opt[inp.dataset.ok] = inp.value;
              mark();
              refreshNode(n);
            }),
        );
        $('[data-orm]', o).onclick = () => {
          const i = Number(o.dataset.o);
          n.options.splice(i, 1);
          // later answers move up one output
          g.edges = g.edges
            .filter((e) => !(e.from === n.id && e.port === 'o' + i))
            .map((e) =>
              e.from === n.id && /^o\d+$/.test(e.port) && Number(e.port.slice(1)) > i
                ? { ...e, port: 'o' + (Number(e.port.slice(1)) - 1) }
                : e,
            );
          mark();
          draw();
          openInspector(n);
        };
      });
      if ($('#fdOptAdd', ins))
        $('#fdOptAdd', ins).onclick = () => {
          n.options.push({ label: '', match: '' });
          mark();
          draw();
          openInspector(n);
        };
    }
    const redraw = () => {
      mark();
      openInspector(n);
      refreshNode(n);
    };
    wfBindFields(ins, n, redraw);
    $$('[data-k], [data-b]', ins).forEach((inp) =>
      inp.addEventListener('input', () => {
        if (n.type === 'split') {
          n.percent = Number(inp.value);
          $('#fdPct', ins).textContent = n.percent + '%';
        }
        if (n.type === 'reply' && inp.dataset.k === 'amount') n.amount = Number(inp.value);
        mark();
        refreshNode(n);
      }),
    );
    const dup = $('#fdDup', ins);
    if (dup)
      dup.onclick = () => {
        const c = { ...JSON.parse(JSON.stringify(n)), id: newId(), x: n.x + 40, y: n.y + 40 };
        g.nodes.push(c);
        mark();
        selected = c.id;
        draw();
        openInspector(c);
      };
    const del = $('#fdDel', ins);
    if (del) del.onclick = () => removeNode(n.id);
  }
  function removeNode(id) {
    const n = g.nodes.find((k) => k.id === id);
    if (!n || n.type === 'trigger') return;
    g.nodes = g.nodes.filter((k) => k.id !== id);
    g.edges = g.edges.filter((e) => e.from !== id && e.to !== id);
    mark();
    select(null);
    draw();
  }

  // start box: trigger, who, options
  function trigFields() {
    const t = w.trigger || { type: 'manual' };
    const a = w.audience || {};
    return `<label class="field"><span>Starts when</span><select data-t="type">${WF_GROUPS.map(
      ([gr, keys]) =>
        `<optgroup label="${gr}">${keys.map((k) => `<option value="${k}" ${k === t.type ? 'selected' : ''}>${esc(WF.triggers[k])}</option>`).join('')}</optgroup>`,
    ).join('')}</select></label>
      ${t.type === 'keyword' ? `<label class="field"><span>Words or button IDs <em>commas = any</em></span><input data-t="value" value="${esc(t.value || '')}" placeholder="price list, offer"></label>` : ''}
      ${t.type === 'tag.added' ? `<label class="field"><span>Tag</span><input data-t="value" value="${esc(t.value || '')}" placeholder="empty = any tag"></label>` : ''}
      ${t.type === 'stage.changed' ? `<label class="field"><span>Stage</span><select data-t="value"><option value="">Any</option>${STAGES.map((x) => `<option ${x === t.value ? 'selected' : ''}>${x}</option>`).join('')}</select></label>` : ''}
      ${t.type === 'appointment.before' || t.type === 'no_reply' ? `<label class="field"><span>Hours</span><input data-t="hours" type="number" min="1" value="${esc(t.hours || 24)}"></label>` : ''}
      ${t.type === 'inactive' ? `<label class="field"><span>Days without a message</span><input data-t="days" type="number" min="1" value="${esc(t.days || 30)}"></label>` : ''}
      ${t.type === 'chat.waiting' ? `<label class="field"><span>Minutes waiting</span><input data-t="minutes" type="number" min="1" value="${esc(t.minutes || 15)}"></label>` : ''}
      ${
        t.type === 'schedule'
          ? `<label class="field"><span>Date and time</span><input data-t="at" type="datetime-local" value="${esc(t.at || '')}"></label><label class="field"><span>Repeat</span><select data-t="repeat">${[
              ['', 'Once'],
              ['daily', 'Every day'],
              ['weekly', 'Every week'],
              ['monthly', 'Every month'],
            ]
              .map(([k, l]) => `<option value="${k}" ${k === (t.repeat || '') ? 'selected' : ''}>${l}</option>`)
              .join('')}</select></label>`
          : ''
      }
      ${WF.outside_window.includes(t.type) ? `<div class="note">${ic('info', 'sm')}<span>Usually outside WhatsApp's 24-hour window: give message boxes an approved template, or use a Template box.</span></div>` : ''}
      <div class="fd-sec">Who</div>
      <label class="field"><span>Only customers with any of these tags</span><input data-a="tags_any" value="${esc(a.tags_any || '')}" placeholder="e.g. vip"></label>
      <label class="field"><span>Not customers with these tags</span><input data-a="tags_none" value="${esc(a.tags_none || '')}"></label>
      <div class="row wrap" style="gap:6px">${STAGES.map((st) => `<label class="chk-pill"><input type="checkbox" data-stage="${st}" ${(a.stages || []).includes(st) ? 'checked' : ''}><span>${st}</span></label>`).join('')}</div>
      <div class="fd-sec">Options</div>
      <label class="switch"><input type="checkbox" data-o="stop_on_reply" ${w.stop_on_reply ? 'checked' : ''}><span>Stop when the customer replies <small>except to a “Wait for the answer”</small></span></label>
      <label class="switch"><input type="checkbox" data-o="once" ${w.once ? 'checked' : ''}><span>Only once per customer</span></label>`;
  }
  function bindTrig(n) {
    $$('[data-t]', ins).forEach(
      (inp) =>
        (inp.oninput = inp.onchange =
          (e) => {
            w.trigger = w.trigger || {};
            const k = inp.dataset.t;
            w.trigger[k] = inp.type === 'number' ? Number(inp.value) : inp.value;
            mark();
            refreshNode(n);
            if (k === 'type' && e.type === 'change') openInspector(n);
          }),
    );
    $$('[data-a]', ins).forEach(
      (inp) =>
        (inp.oninput = () => {
          w.audience[inp.dataset.a] = inp.value;
          mark();
        }),
    );
    $$('[data-stage]', ins).forEach(
      (inp) =>
        (inp.onchange = () => {
          w.audience.stages = $$('[data-stage]', ins)
            .filter((x) => x.checked)
            .map((x) => x.dataset.stage);
          mark();
        }),
    );
    $$('[data-o]', ins).forEach(
      (inp) =>
        (inp.onchange = () => {
          w[inp.dataset.o] = inp.checked;
          mark();
        }),
    );
  }

  // ---------- tidy: arrange in rows by distance from the start ----------
  function tidy() {
    const depth = { [trig().id]: 0 };
    const queue = [trig().id];
    while (queue.length) {
      const id = queue.shift();
      for (const e of g.edges.filter((k) => k.from === id))
        if (depth[e.to] === undefined) {
          depth[e.to] = depth[id] + 1;
          queue.push(e.to);
        }
    }
    const rows = {};
    const maxD = Math.max(0, ...Object.values(depth));
    for (const n of g.nodes) {
      const d = depth[n.id] ?? maxD + 1;
      (rows[d] = rows[d] || []).push(n);
    }
    // each row starts below the tallest box of the row above
    const h = (n) => ($(`.fd-node[data-id="${n.id}"]`, world) || { offsetHeight: 120 }).offsetHeight;
    let y = 0;
    for (const d of Object.keys(rows)
      .map(Number)
      .sort((p, q) => p - q)) {
      const list = rows[d];
      list.forEach((n, i) => {
        n.x = Math.round((i - (list.length - 1) / 2) * (FD_W + 50));
        n.y = y;
      });
      y += Math.max(...list.map(h)) + 90;
    }
    mark();
    draw();
    fit();
  }
  $('#fdTidy', el).onclick = tidy;

  // ---------- save / test / close ----------
  const body = () => ({
    id: w.id,
    name: $('#fdName', el).value.trim(),
    description: w.description || '',
    category: w.category || '',
    active: $('#fdOn', el).checked,
    trigger: w.trigger || { type: 'manual' },
    audience: w.audience,
    stop_on_reply: Boolean(w.stop_on_reply),
    once: Boolean(w.once),
    graph: {
      nodes: g.nodes.map(({ _trigger, ...n }) => n),
      edges: g.edges,
    },
  });
  $('#fdName', el).oninput = mark;
  $('#fdOn', el).onchange = mark;
  $('#fdTest', el).onclick = () => wfTest({ ...body(), name: body().name || 'Flow' }, true);
  async function save() {
    const b = body();
    if (!b.name) {
      $('#fdName', el).focus();
      return toast('Give the workflow a name', true);
    }
    try {
      const r = await api('workflow_save', { body: b });
      w.id = r.workflow.id;
      dirty = false;
      toast('Flow saved');
      if (root) workflowsPanel(root);
    } catch (e) {
      fail(e);
    }
  }
  $('#fdSave', el).onclick = save;
  async function close() {
    if (
      dirty &&
      !(await ask('Leave without saving?', 'Your changes to this flow will be lost.', { ok: 'Leave', danger: true }))
    )
      return;
    document.removeEventListener('keydown', keys);
    document.body.classList.remove('fd-open');
    el.remove();
  }
  $('#fdClose', el).onclick = close;
  function keys(e) {
    if (!document.body.contains(el) || !$('#modal').classList.contains('hidden')) return;
    const typing = e.target.closest('input, textarea, select');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    } else if (!typing && (e.key === 'Delete' || e.key === 'Backspace') && selected) {
      e.preventDefault();
      removeNode(selected);
    } else if (e.key === 'Escape' && !typing) select(null);
  }
  document.addEventListener('keydown', keys);

  applyView();
  draw();
  requestAnimationFrame(() => {
    fit();
    drawEdges();
    if (!w.graph) select(trig().id); // new flow: start with what starts it
  });
  return el;
}

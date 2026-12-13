// Contacts: list, search, filters, tags and stages, import and stats.
'use strict';

views.contacts = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Contacts',
      'Everyone who has messaged your WhatsApp number.',
      `<a class="btn" href="${window.DEMO_API ? '#contacts' : '/api/export_contacts'}">${ic('download', 'sm')} Export CSV</a>`,
    ),
    `<div class="stats" id="stats"></div>
     <div class="row wrap" style="margin-bottom:14px"><div class="input-icon grow" style="min-width:200px">${ic('search', 'sm')}<input id="cSearch" placeholder="Search name, number, tag or note"></div>
       <select id="cStage" style="width:auto;min-width:160px"><option value="">All stages</option>${STAGES.map((s) => `<option>${s}</option>`).join('')}</select></div>
     <div id="cTable">${loading()}</div><div id="cPager"></div>`,
  );
  api('stats')
    .then((s) => {
      const tiles = [
        ['users', 'Contacts', s.contacts, '#e7f7f2', '#00a884'],
        ['flame', 'Hot leads', s.hot, '#feecec', '#e5484d'],
        ['in', 'Received (24h)', s.in_24h, '#eaf1ff', '#2563eb'],
        ['bot', 'Bot replies (24h)', s.bot_24h, '#f1eaff', '#7c3aed'],
        ['alert', 'Failed (24h)', s.failed_24h, '#fff6e6', '#d97706'],
      ];
      $('#stats').innerHTML = tiles
        .map(
          ([i, t, v, bg, fg]) =>
            `<div class="stat"><div class="ico" style="background:color-mix(in srgb, ${fg} 14%, transparent);color:${fg}">${ic(i)}</div><div><b>${v}</b><span>${t}</span></div></div>`,
        )
        .join('');
    })
    .catch(() => {});
  let all = [];
  let pg = 1;
  const PER = 25;
  const draw = () => {
    const q = $('#cSearch').value.toLowerCase(),
      st = $('#cStage').value;
    const list = all.filter(
      (c) =>
        (!st || c.stage === st) &&
        (!q || [c.name, c.profile_name, c.wa_id, c.tags, c.notes].join(' ').toLowerCase().includes(q)),
    );
    pg = Math.min(pg, Math.max(1, Math.ceil(list.length / PER)));
    pager($('#cPager'), {
      total: list.length,
      page: pg,
      per: PER,
      label: 'contacts',
      onPage: (n) => {
        pg = n;
        draw();
      },
    });
    $('#cTable').innerHTML = list.length
      ? `<div class="tbl-wrap"><table><thead><tr><th>Contact</th><th class="hide-sm">Stage</th><th class="hide-sm">Tags</th><th class="hide-sm">Last message</th><th></th></tr></thead><tbody>
      ${pageSlice(list, pg, PER)
        .map(
          (
            c,
          ) => `<tr><td><div class="cell-user">${avatar(c, 'sm')}<div class="grow"><b>${esc(displayName(c))}</b> ${c.opted_out ? '<span class="pill red">opted out</span>' : ''}<div class="muted small">+${esc(c.wa_id)}</div></div></div></td>
        <td class="hide-sm">${stagePill(c.stage)}</td><td class="hide-sm muted">${esc(c.tags || '—')}</td><td class="hide-sm muted">${fmtTime(c.last_message_at)}</td>
        <td style="white-space:nowrap;text-align:right"><button class="btn sm" data-open="${c.id}">${ic('chat', 'sm')}<span class="hide-sm">Chat</span></button>
        ${me.workspace_id ? '' : `<button class="icon-btn sm" data-del="${c.id}" title="Delete">${ic('trash', 'sm')}</button>`}</td></tr>`,
        )
        .join('')}</tbody></table></div>`
      : `<div class="card empty"><div><div class="bubble-ico">${ic('users', 'lg')}</div><p>No contacts ${q || st ? 'match' : 'yet'}.</p></div></div>`;
    $$('[data-open]').forEach(
      (b) =>
        (b.onclick = () => {
          chat.id = Number(b.dataset.open);
          go('inbox');
        }),
    );
    $$('[data-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (
            !(await ask(
              'Delete contact?',
              'This deletes the contact and the whole chat history. It cannot be undone.',
              { ok: 'Delete', danger: true },
            ))
          )
            return;
          try {
            await api('contact_delete', { body: { id: Number(b.dataset.del) } });
            all = all.filter((c) => c.id !== Number(b.dataset.del));
            draw();
            toast('Contact deleted');
          } catch (e) {
            fail(e);
          }
        }),
    );
  };
  $('#cSearch').oninput = $('#cStage').onchange = () => {
    pg = 1;
    draw();
  };
  try {
    all = (await api('conversations')).contacts;
    draw();
  } catch (e) {
    fail(e);
  }
};

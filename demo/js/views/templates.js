/* Message templates (from Meta). */
'use strict';

views.templates = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Message templates',
      'Approved templates are the only way to message someone first, or after 24 hours.',
      `<a class="btn" href="https://business.facebook.com/wa/manage/message-templates/" target="_blank" rel="noopener">${ic('external', 'sm')} WhatsApp Manager</a>
       <button class="btn primary" id="newT">${ic('new-chat', 'sm')} New chat</button>`,
    ),
    `<div id="tlist">${loading()}</div>`,
  );
  $('#newT').onclick = () => templateModal(null);
  try {
    const t = (await api('templates')).templates;
    templateCache = t.filter((x) => x.status === 'APPROVED');
    $('#tlist').innerHTML = t.length
      ? `<div class="tbl-wrap"><table><thead><tr><th>Template</th><th class="hide-sm">Category</th><th>Status</th><th class="hide-sm">Text</th></tr></thead><tbody>${t
          .map(
            (x) => `
      <tr><td><b>${esc(x.name)}</b><div class="muted small">${esc(x.language)}</div></td><td class="hide-sm">${esc(x.category)}</td>
      <td><span class="pill ${x.status === 'APPROVED' ? '' : x.status === 'REJECTED' ? 'red' : 'amber'}">${esc(x.status.toLowerCase())}</span></td>
      <td class="hide-sm muted" style="white-space:pre-wrap;max-width:420px">${esc(((x.components || []).find((c) => c.type === 'BODY') || {}).text || '')}</td></tr>`,
          )
          .join('')}</tbody></table></div>`
      : `<div class="card empty"><div><div class="bubble-ico">${ic('template', 'lg')}</div><h2>No templates yet</h2><p>Create one in WhatsApp Manager. Approval usually takes a few minutes.</p></div></div>`;
  } catch (e) {
    $('#tlist').innerHTML = `<div class="note warn">${ic('alert', 'sm')}<span>${esc(e.message)}</span></div>`;
  }
};

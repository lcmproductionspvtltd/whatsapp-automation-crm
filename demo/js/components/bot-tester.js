/* "Test your bot": a pretend WhatsApp chat. Nothing is sent. */
'use strict';

// Test your bot — a pretend WhatsApp chat, nothing is sent
async function botTester() {
  const s = modal({
    title: `${ic('bot')} Test your bot`,
    body: `<div class="sim">
        <div class="sim-head">${avatar({ wa_id: 'bot', name: meInfo.business_name || 'Bot' }, 'sm')}<div class="grow"><b>${esc(meInfo.business_name || 'Your business')}</b><span id="simStatus">online</span></div>
          <button class="btn sm" id="simReset">${ic('refresh', 'sm')} Restart</button></div>
        <div class="sim-ctx" id="simCtx"></div>
        <div class="msgs sim-msgs" id="simMsgs"><div class="day">Type like a customer would — try “hi”, “saree price?”, “delivery kab tak”</div></div>
        <form class="composer" id="simForm" style="padding-bottom:10px"><div class="comp-box"><textarea id="simIn" rows="1" placeholder="Message as a customer"></textarea></div><button class="send-btn">${ic('send')}</button></form>
      </div>`,
    wide: true,
  });
  const box = $('#simMsgs', s);
  let busy = false,
    done = 0;
  const speed = 0.35;
  const add = (html) => {
    box.insertAdjacentHTML('beforeend', html);
    box.scrollTop = box.scrollHeight;
  };
  const time = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const bubble = (r) => {
    let inner = '';
    if (r.type === 'text') inner = wfmt(r.text);
    else if (r.type === 'image')
      inner = `<div class="media"><img src="${media(r.file)}" alt=""></div>${wfmt(r.caption || '')}`;
    else if (r.type === 'audio') inner = voicePlayer(media(r.file), r.file + Math.random());
    else if (r.type === 'video') inner = `<div class="media"><video controls src="${media(r.file)}"></video></div>`;
    else if (r.type === 'document')
      inner = `<a class="doc" href="${media(r.file)}" target="_blank">${ic('file', 'lg')}<span class="grow">${esc(r.filename || 'Document')}</span></a>`;
    else if (r.type === 'buttons')
      inner = `${wfmt(r.text)}<div class="sim-btns">${r.buttons.map((b) => `<button type="button" data-btn="${esc(b.id)}" data-t="${esc(b.title)}">${esc(b.title)}</button>`).join('')}</div>`;
    else if (r.type === 'list')
      inner = `${r.header ? `<b>${esc(r.header)}</b><br>` : ''}${wfmt(r.body)}<div class="sim-btns"><button type="button" data-list>${ic('list', 'sm')} ${esc(r.button || 'View')}</button></div>
        <div class="sim-list hidden">${r.sections.map((sec) => sec.rows.map((row) => `<button type="button" data-btn="${esc(row.id)}" data-t="${esc(row.title)}"><b>${esc(row.title)}</b>${row.description ? `<span>${esc(row.description)}</span>` : ''}</button>`).join('')).join('')}</div>`;
    else if (r.type === 'product') {
      const p = products.find((x) => x.retailer_id === r.retailer_id);
      inner = `<div class="cat-item">${p && p.image_file ? `<div class="media"><img src="${media(p.image_file)}" alt=""></div>` : `<div class="cat-ico">${ic('grid', 'lg')}</div>`}<b>${esc(r.name || r.retailer_id)}</b>${p && p.price ? `<span>${esc(p.price)}</span>` : ''}${r.text ? `<span class="muted small">${esc(r.text)}</span>` : ''}<div class="sim-btns"><button type="button" disabled>${ic('bag', 'sm')} View · Add to cart</button></div></div>`;
    } else if (r.type === 'catalog')
      inner = `${wfmt(r.text || '')}<div class="sim-btns"><button type="button" disabled>${ic('grid', 'sm')} View catalog</button></div>`;
    else inner = `<i>${esc(r.text || r.type)}</i>`;
    return `<div class="bubble in">${inner}<span class="foot">${time()}</span><div class="clear"></div></div>`;
  };
  const showCtx = (c) => {
    if (!c) return;
    $('#simCtx', s).innerHTML = [
      c.product ? `<span class="pill">${ic('bag')}Talking about: ${esc(c.product)}</span>` : '',
      c.stage && c.stage !== 'new' ? stagePill(c.stage) : '',
      c.needs_reply ? `<span class="pill amber">${ic('headset')}Flagged for you</span>` : '',
      c.bot_paused ? `<span class="pill red">Bot paused — a person takes over</span>` : '',
      c.opted_out ? '<span class="pill red">Opted out</span>' : '',
    ].join('');
  };
  let chain = Promise.resolve();
  function send(payload, shown) {
    // show the customer's message right away; replies are processed in order, like real WhatsApp
    add(
      `<div class="bubble out">${esc(shown)}<span class="foot">${time()} ${ic('check2')}</span><div class="clear"></div></div>`,
    );
    chain = chain.then(() => process(payload)).catch(fail);
  }
  async function process(payload) {
    busy = true;
    let r;
    try {
      r = await api('simulate', { body: payload });
    } catch (e) {
      busy = false;
      return fail(e);
    }
    for (const rep of r.replies) {
      $('#simStatus', s).textContent = rep.type === 'audio' ? 'recording audio…' : 'typing…';
      add('<div class="bubble in typing-b" id="simTyping"><span></span><span></span><span></span></div>');
      await new Promise((res) => setTimeout(res, Math.min(2500, (rep.delay || 800) * speed)));
      $('#simTyping', s)?.remove();
      add(bubble(rep));
    }
    $('#simStatus', s).textContent = 'online';
    if (!r.replies.length)
      add(
        `<div class="day">No reply — ${r.contact && r.contact.bot_paused ? 'a person has taken over this chat' : 'the bot stays quiet here'}</div>`,
      );
    showCtx(r.contact);
    busy = false;
    box.dataset.done = ++done;
  }
  box.addEventListener('click', (e) => {
    const l = e.target.closest('[data-list]');
    if (l) {
      l.closest('.bubble').querySelector('.sim-list').classList.toggle('hidden');
      return;
    }
    const b = e.target.closest('[data-btn]');
    if (b) send({ button: b.dataset.btn, text: b.dataset.t }, b.dataset.t);
  });
  const inp = $('#simIn', s);
  $('#simForm', s).onsubmit = (e) => {
    e.preventDefault();
    const t = inp.value.trim();
    if (!t) return;
    inp.value = '';
    send({ text: t }, t);
  };
  inp.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('#simForm', s).requestSubmit();
    }
  };
  $('#simReset', s).onclick = async () => {
    await api('simulate', { body: { reset: true } });
    box.innerHTML = '<div class="day">New conversation</div>';
    $('#simCtx', s).innerHTML = '';
  };
  await api('simulate', { body: { reset: true } });
  setTimeout(() => inp.focus(), 60);
}

window.openBotTester = () => {
  if (me) botTester();
};

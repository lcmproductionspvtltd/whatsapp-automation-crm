// Products and services (with media, answers and voice notes) and the WhatsApp catalog.
'use strict';

let productsTab = recall('products', 'list');
let productFilter = 'all';

/** What a product still needs to sound great, e.g. ['Photo', 'Voice note']. */
function productGaps(p) {
  const gaps = [];
  if (!p.image_file && !p.retailer_id) gaps.push('Photo');
  if (!p.price) gaps.push('Price');
  if (!p.audio_file && !(p.answers || []).some((a) => a.voice)) gaps.push('Voice note');
  if (!(p.answers || []).length) gaps.push('Answers');
  return gaps;
}

views.products = async () => {
  $('#view').innerHTML = page(
    pageHead(
      PSB('Products', 'Services', 'Products & services'),
      PSB(
        'What the bot sends when a customer asks: photo, price, details, your voice note and order buttons.',
        'Your treatments and services with their fees. The bot answers questions about them and takes appointment requests.',
        'What you sell and what you offer. Products get “Order now”; services get “Book now” and appointment slots.',
      ),
      isAgent()
        ? ''
        : `<button class="btn primary" id="addP">${ic('plus', 'sm')} ${PS('Add product', 'Add service')}</button>`,
    ),
    `${tabBar(
      [
        ['list', 'bag', PSB('Products', 'Services', 'Products & services')],
        ['catalog', 'grid', 'WhatsApp Catalog'],
      ],
      productsTab,
    )}
    <div data-panel="list">
      <div class="toolbar">
        <div class="input-icon grow">${ic('search', 'sm')}<input id="pSearch" type="search" placeholder="Search products, prices, keywords"></div>
        <div class="chips" id="pFilters"></div>
      </div>
      <div class="pgrid" id="plist">${loading()}</div>
      <div id="pPager"></div>
    </div>
    <div data-panel="catalog"><div id="catPanel">${loading()}</div></div>`,
  );
  const root = $('#view');
  bindTabs(root, (id) => {
    remember('products', (productsTab = id));
    if (id === 'catalog') drawCatalog();
  })(productsTab);
  if ($('#addP')) $('#addP').onclick = () => productModal({ active: true, answers: [] });
  if (isAgent()) $('.tabs', root).classList.add('hidden'); // agents: view products only

  try {
    products = (await api('products')).products;
  } catch (e) {
    return fail(e);
  }
  const filters = [
    ['all', 'All', () => true],
    ['shown', 'Shown', (p) => p.active],
    ['hidden', 'Hidden', (p) => !p.active],
    ['todo', 'Needs work', (p) => productGaps(p).length > 0],
    ['catalog', 'From catalog', (p) => Boolean(p.retailer_id)],
  ];
  let pg = 1;
  const drawList = () => {
    const PER = matchMedia('(min-width: 1600px)').matches ? 15 : 12;
    const q = $('#pSearch').value.toLowerCase().trim();
    const fn = (filters.find((f) => f[0] === productFilter) || filters[0])[2];
    $('#pFilters').innerHTML = filters
      .filter(([id, , f]) => id === 'all' || products.some(f))
      .map(
        ([id, label, f]) =>
          `<button class="chip ${id === productFilter ? 'on' : ''}" data-f="${id}">${label} <em>${products.filter(f).length}</em></button>`,
      )
      .join('');
    $$('[data-f]', root).forEach(
      (b) =>
        (b.onclick = () => {
          productFilter = b.dataset.f;
          pg = 1;
          drawList();
        }),
    );
    const list = products
      .filter(fn)
      .filter((p) => !q || [p.name, p.price, p.keywords, p.sku, p.description].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
    pg = Math.min(pg, Math.max(1, Math.ceil(list.length / PER)));
    pager($('#pPager'), {
      total: list.length,
      page: pg,
      per: PER,
      label: 'products',
      onPage: (n) => {
        pg = n;
        drawList();
      },
    });
    $('#plist').innerHTML =
      (products.length && !list.length
        ? `<div class="card empty" style="grid-column:1/-1"><div><h2>No matches</h2><p>Try another word or filter.</p></div></div>`
        : '') +
      pageSlice(list, pg, PER)
        .map((p) => {
          const gaps = productGaps(p);
          return `
      <div class="pcard ${p.active ? '' : 'off'}">
        <div class="pimg" style="${p.image_file ? `background-image:url('${media(p.image_file)}')` : ''}">${p.image_file ? '' : ic('image', 'xl')}
          <div class="pflags">${isBoth() ? (p.kind === 'service' ? `<span class="pill violet">${ic('calendar')}Service</span>` : `<span class="pill">${ic('bag')}Product</span>`) : ''}${p.active ? '' : '<span class="pill gray">Hidden</span>'}${p.retailer_id ? `<span class="pill blue">${ic('grid')}Catalog</span>` : ''}${p.in_stock === false ? '<span class="pill red">Out of stock</span>' : ''}</div></div>
        <div class="pbody">
          <div class="prow"><div class="pname grow">${esc(p.name)}</div>${p.price ? `<div class="price">${esc(p.price)}</div>` : ''}</div>
          ${p.description ? `<div class="pdesc">${esc(p.description)}</div>` : ''}
          <div class="media-row">${p.audio_file ? `<span class="pill">${ic('mic')}Voice</span>` : ''}${p.video_file ? `<span class="pill blue">${ic('video')}Video</span>` : ''}${p.document_file ? `<span class="pill amber">${ic('file')}Brochure</span>` : ''}${(p.answers || []).length ? `<span class="pill gray">${ic('chat')}${p.answers.length} answer${p.answers.length > 1 ? 's' : ''}</span>` : ''}</div>
          ${gaps.length ? `<div class="gaps">${ic('info', 'xs')} Add: ${gaps.join(', ')}</div>` : `<div class="gaps ok">${ic('check', 'xs')} Ready</div>`}
          ${isAgent() ? '' : `<div class="acts"><button class="btn sm grow" data-edit="${p.id}">${ic('edit', 'sm')} Edit</button><button class="icon-btn sm" data-del="${p.id}" title="Delete">${ic('trash', 'sm')}</button></div>`}
        </div></div>`;
        })
        .join('') +
      (isAgent()
        ? ''
        : `<button class="add-card" id="addP2"><div>${ic('plus', 'xl')}${PS('Add a product', 'Add a service')}</div></button>`);
    if ($('#addP2')) $('#addP2').onclick = () => productModal({ active: true, answers: [] });
    $$('[data-edit]', root).forEach(
      (b) => (b.onclick = () => productModal(products.find((p) => p.id === Number(b.dataset.edit)))),
    );
    $$('[data-del]', root).forEach(
      (b) =>
        (b.onclick = async () => {
          const p = products.find((x) => x.id === Number(b.dataset.del));
          if (
            !(await ask(PS('Delete product?', 'Delete service?'), `The bot will stop sending <b>${esc(p.name)}</b>.`, {
              ok: 'Delete',
              danger: true,
            }))
          )
            return;
          try {
            await api('product_delete', { body: { id: p.id } });
            views.products();
          } catch (e) {
            fail(e);
          }
        }),
    );
  };
  $('#pSearch').oninput = () => {
    pg = 1;
    drawList();
  };
  drawList();
};

// ---------- WhatsApp Catalog tab ----------
async function drawCatalog(flash = '') {
  const el = $('#catPanel');
  if (!el) return;
  let c;
  try {
    c = await api('catalog_info');
  } catch (e) {
    el.innerHTML = '';
    return fail(e);
  }
  const step = (n, t, d) => `<li><span class="rm-n">${n}</span><div><b>${t}</b><span>${d}</span></div></li>`;
  const how = `<ol class="how-list">
      ${step(1, 'Create a catalog', 'In <a class="link" href="https://business.facebook.com/commerce" target="_blank" rel="noopener">Commerce Manager</a> → <b>Add catalog</b> → <b>E-commerce</b> → add your products with photo, price and a <b>Content ID</b> (SKU).')}
      ${step(2, 'Connect it to WhatsApp', 'In <a class="link" href="https://business.facebook.com/wa/manage/" target="_blank" rel="noopener">WhatsApp Manager</a> → your account → <b>Catalog</b> → <b>Choose a catalog</b>.')}
      ${step(3, 'Allow access', 'Your token needs the <b>catalog_management</b> permission (Business settings → System users → Generate token).')}
      ${step(4, 'Import here', 'Press <b>Find my catalog</b>, then <b>Import products</b>. Your own voice notes, answers and keywords are kept on every sync.')}
    </ol>`;

  if (!c.connected) {
    el.innerHTML = `<div class="card empty"><div><div class="bubble-ico">${ic('plug', 'lg')}</div><h2>Connect WhatsApp first</h2><p>The catalog belongs to your WhatsApp Business Account. Connect your number, then come back here.</p><p style="margin-top:12px"><button class="btn primary" data-go="connect">${ic('plug', 'sm')} Connect WhatsApp</button></p></div></div>`;
    $$('[data-go]', el).forEach((b) => (b.onclick = () => go(b.dataset.go)));
    return;
  }

  const linked = Boolean(c.catalog_id);
  const commerce = c.commerce && !c.commerce.error ? c.commerce : null;
  el.innerHTML = `
    <div class="card cat-status ${linked ? 'on' : ''}">
      <div class="card-head"><div class="ico">${ic('grid')}</div>
        <div class="grow"><h3>${linked ? esc(c.catalog_name || 'WhatsApp catalog') : 'No catalog linked'}</h3>
          <p class="muted small">${linked ? `Catalog ID ${esc(c.catalog_id)} · ${c.linked_products} product${c.linked_products === 1 ? '' : 's'} linked${c.synced_at ? ` · last import ${fmtDay(c.synced_at)} ${fmtTime(c.synced_at)}` : ''}` : 'Show your Meta catalog right inside WhatsApp: customers browse, see prices and send you a cart.'}</p></div>
        ${linked ? `<span class="pill">${ic('check')}Linked</span>` : ''}</div>
      <div class="row wrap" style="margin-top:14px;gap:8px">
        ${linked ? `<button class="btn primary" id="catSync">${ic('refresh', 'sm')} Import / update products</button><button class="btn" id="catUnlink">${ic('x', 'sm')} Unlink</button>` : `<button class="btn primary" id="catFind">${ic('search', 'sm')} Find my catalog</button>`}
      </div>
      <div id="catMsg">${flash}</div>
      ${linked ? '' : `<details class="manual"><summary>Enter the catalog ID yourself</summary><div class="row" style="margin-top:10px;gap:8px"><input id="catId" placeholder="e.g. 1234567890123456" inputmode="numeric"><button class="btn" id="catSave">Link</button></div>${hint('Commerce Manager → your catalog → Settings → Catalog ID.')}</details>`}
    </div>

    ${
      linked
        ? `<div class="card"><div class="card-head"><div class="ico">${ic('send')}</div><div class="grow"><h3>How the bot shows products</h3><p class="muted small">Choose what customers get when they ask about a product.</p></div></div>
      <div class="radio-cards">
        <label class="radio-card"><input type="radio" name="csend" value="card" ${c.catalog_send !== 'catalog' ? 'checked' : ''}><span><b>Photo + details</b><small>Your photo with name, price and description as the caption. Works for every product.</small></span></label>
        <label class="radio-card"><input type="radio" name="csend" value="catalog" ${c.catalog_send === 'catalog' ? 'checked' : ''}><span><b>WhatsApp catalog item</b><small>The native catalog card with “View” and “Add to cart”. Used for products imported from the catalog; others still get photo + details.</small></span></label>
      </div>
      <label class="switch"><input type="checkbox" id="cmenu" ${c.catalog_menu === '1' ? 'checked' : ''}><span>“View catalog” button instead of the product list<small>When customers ask for the menu or products, they get a button that opens your whole catalog.</small></span></label>
      <div class="row" style="margin-top:16px"><button class="btn primary" id="catPrefs">${ic('check', 'sm')} Save</button></div></div>

    <div class="card"><div class="card-head"><div class="ico">${ic('bag')}</div><div class="grow"><h3>Shopping on WhatsApp</h3><p class="muted small">Buttons customers see in your chat.</p></div></div>
      ${
        commerce
          ? `<label class="switch"><input type="checkbox" id="cvis" ${commerce.is_catalog_visible ? 'checked' : ''}><span>Show the catalog icon in your chat<small>Customers can open your catalog any time from the chat header.</small></span></label>
      <label class="switch"><input type="checkbox" id="ccart" ${commerce.is_cart_enabled ? 'checked' : ''}><span>Allow cart<small>Customers can add items and send you a cart. The bot thanks them, marks a <b>hot lead</b> and flags the chat for you.</small></span></label>
      <div class="row" style="margin-top:16px"><button class="btn" id="comSave">${ic('check', 'sm')} Update WhatsApp</button></div>`
          : `<p class="muted small">${esc((c.commerce && c.commerce.error) || 'Not available for this number.')}</p>`
      }
    </div>`
        : ''
    }

    <div class="card"><div class="card-head"><div class="ico">${ic('help')}</div><div class="grow"><h3>Set up your WhatsApp catalog</h3><p class="muted small">Once, in Meta — about 10 minutes.</p></div></div>${how}</div>`;

  const msg = (html, cls = '') => ($('#catMsg').innerHTML = `<div class="note ${cls}">${html}</div>`);
  const toList = $('#toList');
  if (toList)
    toList.onclick = () => {
      productsTab = 'list';
      views.products();
    };
  const busy = (btn, on) => {
    btn.disabled = on;
    btn.classList.toggle('loading', on);
  };
  const find = $('#catFind');
  if (find)
    find.onclick = async () => {
      busy(find, true);
      try {
        const r = await api('catalog_detect', { body: {} });
        if (r.catalog_id) {
          toast('Catalog linked');
          return drawCatalog();
        }
        if (!r.catalogs.length)
          msg(
            `${ic('info', 'sm')}<span>No catalog is connected to this WhatsApp Business Account yet. Follow the steps below.</span>`,
            'warn',
          );
        else
          msg(
            `${ic('info', 'sm')}<span>Several catalogs found — pick one:<br>${r.catalogs.map((k) => `<button class="btn sm" style="margin:6px 6px 0 0" data-pick="${esc(k.id)}" data-name="${esc(k.name || '')}">${esc(k.name || k.id)} (${k.product_count ?? '?'})</button>`).join('')}</span>`,
          );
        $$('[data-pick]', el).forEach(
          (b) =>
            (b.onclick = async () => {
              await api('catalog_set', { body: { catalog_id: b.dataset.pick, catalog_name: b.dataset.name } });
              drawCatalog();
            }),
        );
      } catch (e) {
        msg(`${ic('alert', 'sm')}<span>${esc(e.message)}</span>`, 'warn');
      }
      busy(find, false);
    };
  const save = $('#catSave');
  if (save)
    save.onclick = async () => {
      try {
        await api('catalog_set', { body: { catalog_id: $('#catId').value } });
        toast('Catalog linked');
        drawCatalog();
      } catch (e) {
        fail(e);
      }
    };
  const sync = $('#catSync');
  if (sync)
    sync.onclick = async () => {
      busy(sync, true);
      msg(`<span class="spin"></span><span>Importing products from your catalog…</span>`);
      try {
        const r = await api('catalog_sync', { body: {} });
        products = (await api('products')).products;
        // redraw so the linked-products count and import time are fresh, keeping the result message
        await drawCatalog(
          `<div class="note">${ic('check', 'sm')}<span><b>${r.total}</b> catalog products: ${r.added} added, ${r.updated} updated, ${r.images} photo${r.images === 1 ? '' : 's'} downloaded.${r.errors.length ? `<br><span class="muted">${r.errors.map(esc).join('<br>')}</span>` : ''} <a class="link" id="toList">See products</a></span></div>`,
        );
        return;
      } catch (e) {
        msg(`${ic('alert', 'sm')}<span>${esc(e.message)}</span>`, 'warn');
      }
      busy(sync, false);
    };
  const unlink = $('#catUnlink');
  if (unlink)
    unlink.onclick = async () => {
      if (
        !(await ask('Unlink catalog?', 'Products stay in the CRM. The bot goes back to sending photo + details.', {
          ok: 'Unlink',
        }))
      )
        return;
      await api('catalog_set', { body: { catalog_id: '' } }).catch(fail);
      drawCatalog();
    };
  const prefs = $('#catPrefs');
  if (prefs)
    prefs.onclick = async () => {
      try {
        await api('catalog_set', {
          body: {
            catalog_id: c.catalog_id,
            catalog_name: c.catalog_name,
            catalog_send: $('[name=csend]:checked', el).value,
            catalog_menu: $('#cmenu').checked ? '1' : '0',
          },
        });
        toast('Saved');
      } catch (e) {
        fail(e);
      }
    };
  const com = $('#comSave');
  if (com)
    com.onclick = async () => {
      try {
        await api('commerce_save', { body: { cart: $('#ccart').checked, visible: $('#cvis').checked } });
        toast('WhatsApp updated');
      } catch (e) {
        fail(e);
      }
    };
}

// ---------- product editor ----------
function productModal(p) {
  const files = {
    image: p.image_file || null,
    video: p.video_file || null,
    document: p.document_file || null,
    audio: p.audio_file || null,
  };
  const s = modal({
    wide: true,
    title: p.id ? `Edit · ${esc(p.name)}` : PS('New product', 'New service'),
    body: `${tabBar(
      [
        ['details', 'edit', 'Details'],
        ['media', 'image', 'Photo & voice'],
        ['answers', 'chat', 'Answers'],
      ],
      'details',
    )}
    <form id="pForm" novalidate>
      <div data-panel="details">
        ${
          isBoth()
            ? `<div class="field"><span>This is a</span><div class="radio-cards two">
                <label class="radio-card"><input type="radio" name="kind" value="product" ${p.kind !== 'service' ? 'checked' : ''}><span><b>${ic('bag', 'sm')} Product</b><small>Customers order it (“Order now”)</small></span></label>
                <label class="radio-card"><input type="radio" name="kind" value="service" ${p.kind === 'service' ? 'checked' : ''}><span><b>${ic('calendar', 'sm')} Service</b><small>Customers book a time (“Book now”)</small></span></label></div></div>`
            : ''
        }
        <div class="grid2">
          <label class="field"><span>Name</span><input name="name" required value="${esc(p.name || '')}" placeholder="${PS('e.g. Kasavu Saree', 'e.g. Back & Neck Pain Therapy')}">${hint('Shown in the product list and in bold on the photo caption.')}</label>
          <label class="field"><span>${PS('Price', 'Fee')}</span><input name="price" value="${esc(p.price || '')}" placeholder="${PS('e.g. ₹2,499', 'e.g. ₹800 per session')}">${hint('Exactly as customers should see it. Leave empty if it varies.')}</label>
        </div>
        <label class="field"><span>Description</span><textarea name="description" rows="3" placeholder="Pure silk · 6.3 m with blouse piece · free delivery">${esc(p.description || '')}</textarea>${hint('Sent with the photo: material, size, what is included.')}</label>
        <label class="field"><span>Keywords <em>comma separated</em></span><input name="keywords" value="${esc(p.keywords || '')}" placeholder="${PS('red saree, silk saree, സാരി, साड़ी, ساري', 'back pain, neck pain, നടുവേദന, कमर दर्द')}">${hint('Other names customers use for this product — in any language. The name and SKU are always matched.')}</label>
        <div class="grid2">
          <label class="field"><span>SKU / code <em>optional</em></span><input name="sku" value="${esc(p.sku || '')}">${hint('Your product code. Customers can type it too.')}</label>
          <label class="field"><span>Link <em>optional</em></span><input name="link" value="${esc(p.link || '')}" placeholder="https://">${hint('Product page or payment link, added under the description.')}</label>
        </div>
        <div class="grid2">
          <label class="field"><span>Position in list</span><input name="sort" type="number" value="${esc(p.sort || 0)}">${hint('Lower numbers appear first.')}</label>
          <label class="field"><span>WhatsApp catalog item <em>optional</em></span><input name="retailer_id" value="${esc(p.retailer_id || '')}" placeholder="Content ID / SKU in Commerce Manager">${hint('Links this product to your WhatsApp catalog. Filled in automatically on import.')}</label>
        </div>
        <label class="switch"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}><span>Show to customers<small>Hidden products are never sent by the bot.</small></span></label>
      </div>
      <div data-panel="media">
        <div class="mtile voice-tile"><div class="t">${ic('mic', 'sm')} Voice note <small>sent with the product — the most personal touch</small></div><div id="vIn"></div></div>
        <div class="media-tiles">
          <div class="mtile" data-kind="image"><div class="t">${ic('image', 'sm')} Photo <small>JPG/PNG · 5 MB</small></div><div class="slot"></div></div>
          <div class="mtile" data-kind="video"><div class="t">${ic('video', 'sm')} Video <small>MP4 · 16 MB</small></div><div class="slot"></div></div>
          <div class="mtile" data-kind="document"><div class="t">${ic('file', 'sm')} Brochure <small>PDF</small></div><div class="slot"></div></div>
        </div>
        <p class="muted small" style="margin-top:12px">Sent in this order: photo with details → video → voice note → brochure → Order / More / Agent buttons.</p>
      </div>
      <div data-panel="answers">
        <p class="muted small">When someone asks about this product, the bot replies with your text and/or voice note — in the customer's language. Price and availability are answered automatically.</p>
        <div id="ansEd" style="margin-top:8px"></div>
      </div>
      <p class="err" id="pErr"></p>
    </form>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="pSave">${ic('check', 'sm')} ${PS('Save product', 'Save service')}</button>`,
  });
  $('.tabs', s).classList.add('in-modal');
  bindTabs(s)('details');
  const vi = voiceInput($('#vIn', s), {
    file: files.audio,
    onChange: (f) => {
      files.audio = f;
    },
  });
  const answers = JSON.parse(JSON.stringify(p.answers || []));
  let ae = { stop() {} };
  loadIntents()
    .then(() => {
      ae = answersEditor($('#ansEd', s), answers, PRODUCT_Q);
    })
    .catch(fail);
  onModalClose = () => {
    vi.stop();
    ae.stop();
  };
  const accept = {
    image: 'image/jpeg,image/png',
    video: 'video/mp4,video/3gpp',
    document: '.pdf,.doc,.docx,.xls,.xlsx',
  };
  const drawTile = (tile) => {
    const kind = tile.dataset.kind,
      f = files[kind],
      slot = $('.slot', tile);
    slot.innerHTML = `${f ? `<div class="prev">${kind === 'image' ? `<img src="${media(f)}" alt="">` : `<div class="file">${ic(kind === 'video' ? 'video' : 'file', 'sm')}<span class="truncate">${esc(f)}</span></div>`}</div>` : ''}
      <div class="bar"><label class="btn sm">${ic('upload', 'sm')} ${f ? 'Replace' : 'Upload'}<input type="file" hidden accept="${accept[kind]}"></label>${f ? `<button type="button" class="btn sm danger" data-rm>${ic('trash', 'sm')}</button>` : ''}</div>`;
    $('input', slot).onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      slot.innerHTML = '<div class="rec-inline"><span class="spin"></span> Uploading…</div>';
      try {
        files[kind] = await upload(file, { kind });
      } catch (err) {
        fail(err);
      }
      drawTile(tile);
    };
    const rm = $('[data-rm]', slot);
    if (rm)
      rm.onclick = () => {
        files[kind] = null;
        drawTile(tile);
      };
  };
  $$('.mtile[data-kind]', s).forEach(drawTile);
  $('#pSave', s).onclick = async () => {
    const form = $('#pForm', s);
    if (!form.name.value.trim()) {
      $('.tabs [data-tab=details]', s).click();
      form.name.focus();
      $('#pErr', s).textContent = PS('Give the product a name.', 'Give the service a name.');
      return;
    }
    const fd = new FormData(form);
    const body = { id: p.id, active: Boolean(fd.get('active')) };
    for (const k of ['name', 'price', 'sku', 'link', 'description', 'keywords', 'sort', 'retailer_id'])
      body[k] = fd.get(k);
    if (isBoth()) body.kind = fd.get('kind') === 'service' ? 'service' : 'product';
    for (const k of ['image', 'audio', 'video', 'document']) body[k + '_file'] = files[k];
    body.answers = answers.filter(answerFilled);
    try {
      await api('product_save', { body });
      closeModal();
      toast('Product saved');
      views.products();
    } catch (err) {
      $('#pErr', s).textContent = err.message;
    }
  };
}

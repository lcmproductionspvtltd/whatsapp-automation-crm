/* Products and their media + answers. */
'use strict';

views.products = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Products',
      'When a customer asks about a product, the bot replies with its photo, details, video, your voice note and order buttons.',
      `<button class="btn primary" id="addP">${ic('plus', 'sm')} Add product</button>`,
    ),
    `<div class="pgrid" id="plist">${loading()}</div>`,
  );
  $('#addP').onclick = () => productModal({ active: true });
  try {
    products = (await api('products')).products;
    $('#plist').innerHTML =
      products
        .map(
          (p) => `
      <div class="pcard">
        <div class="pimg" style="${p.image_file ? `background-image:url('${media(p.image_file)}')` : ''}">${p.image_file ? '' : ic('image', 'xl')}${p.active ? '' : '<span class="pill gray">Hidden</span>'}</div>
        <div class="pbody">
          <div class="pname">${esc(p.name)}</div>
          ${p.price ? `<div class="price">${esc(p.price)}</div>` : ''}
          <div class="kw truncate">${ic('tag', 'xs')} ${esc(p.keywords || 'no keywords')}</div>
          <div class="media-row">${p.audio_file ? `<span class="pill">${ic('mic')}Voice note</span>` : ''}${p.video_file ? `<span class="pill blue">${ic('video')}Video</span>` : ''}${p.document_file ? `<span class="pill amber">${ic('file')}Brochure</span>` : ''}</div>
          ${p.audio_file ? voicePlayer(media(p.audio_file), p.audio_file) : ''}
          <div class="acts"><button class="btn sm grow" data-edit="${p.id}">${ic('edit', 'sm')} Edit</button><button class="icon-btn sm" data-del="${p.id}" title="Delete">${ic('trash', 'sm')}</button></div>
        </div></div>`,
        )
        .join('') + `<button class="add-card" id="addP2"><div>${ic('plus', 'xl')}Add a product</div></button>`;
    $('#addP2').onclick = () => productModal({ active: true });
    $$('[data-edit]').forEach(
      (b) => (b.onclick = () => productModal(products.find((p) => p.id === Number(b.dataset.edit)))),
    );
    $$('[data-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (!(await ask('Delete product?', 'The bot will stop sending it.', { ok: 'Delete', danger: true }))) return;
          try {
            await api('product_delete', { body: { id: Number(b.dataset.del) } });
            views.products();
          } catch (e) {
            fail(e);
          }
        }),
    );
  } catch (e) {
    fail(e);
  }
};

function productModal(p) {
  const files = {
    image: p.image_file || null,
    video: p.video_file || null,
    document: p.document_file || null,
    audio: p.audio_file || null,
  };
  const s = modal({
    wide: true,
    title: p.id ? 'Edit product' : 'New product',
    body: `<form id="pForm">
      <div class="grid2">
        <label class="field"><span>Name</span><input name="name" required value="${esc(p.name || '')}" placeholder="e.g. Silk Saree">${hint('Shown in the product list and in bold on the photo caption.')}</label>
        <label class="field"><span>Price</span><input name="price" value="${esc(p.price || '')}" placeholder="e.g. ₹2,499">${hint('Write it exactly as customers should see it. Leave empty if it varies.')}</label>
      </div>
      <label class="field"><span>Description</span><textarea name="description" rows="3" placeholder="Pure silk · 6.3 m with blouse piece · free delivery">${esc(p.description || '')}</textarea>${hint('Sent as the photo caption: material, size, what is included.')}</label>
      <label class="field"><span>Keywords <em>words customers type — comma separated</em></span><input name="keywords" value="${esc(p.keywords || '')}" placeholder="red saree, silk saree, saree price, സാരി">${hint('Words customers type to ask for this product, separated by commas. Add Malayalam names too (e.g. സാരി).')}</label>
      <div class="grid2">
        <label class="field"><span>SKU / code <em>optional</em></span><input name="sku" value="${esc(p.sku || '')}">${hint('Your own product code. Customers can type it to find the product.')}</label>
        <label class="field"><span>Link <em>website or payment</em></span><input name="link" value="${esc(p.link || '')}" placeholder="https://">${hint('Optional: product page or payment link, added under the description.')}</label>
      </div>
      <div class="media-tiles">
        <div class="mtile" style="grid-column:1/-1"><div class="t">${ic('mic', 'sm')} Voice note <small>sent with the product details</small></div><div id="vIn"></div></div>
        <div class="mtile" data-kind="image"><div class="t">${ic('image', 'sm')} Photo <small>JPG/PNG · 5 MB</small></div><div class="slot"></div></div>
        <div class="mtile" data-kind="video"><div class="t">${ic('video', 'sm')} Video <small>MP4 · 16 MB</small></div><div class="slot"></div></div>
        <div class="mtile" data-kind="document"><div class="t">${ic('file', 'sm')} Brochure <small>PDF</small></div><div class="slot"></div></div>
        <div class="mtile"><div class="t">${ic('list', 'sm')} Menu</div>
          <label class="field" style="margin-top:0"><span>Position in product list</span><input name="sort" type="number" value="${esc(p.sort || 0)}">${hint('Lower numbers appear first in the WhatsApp product list.')}</label>
          <label class="switch"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}><span>Show to customers</span></label></div>
      </div>
      <h3 style="margin-top:24px;display:flex;gap:8px;align-items:center">${ic('chat', 'sm')} Answers to customer questions</h3>
      <p class="muted small" style="margin-top:4px">When someone asks about this product, the bot replies with your text and/or voice. Price and availability are answered automatically; anything it doesn't know is flagged for you.</p>
      <div id="ansEd" style="margin-top:8px"></div>
      <p class="err" id="pErr"></p>
    </form>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="pSave">${ic('check', 'sm')} Save product</button>`,
  });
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
      ae = answersEditor($('#ansEd', s), answers, PRODUCT_Q, { placeholderProduct: true });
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
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const body = { id: p.id, active: Boolean(fd.get('active')) };
    for (const k of ['name', 'price', 'sku', 'link', 'description', 'keywords', 'sort']) body[k] = fd.get(k);
    for (const k of ['image', 'audio', 'video', 'document']) body[k + '_file'] = files[k];
    body.answers = answers.filter((a) => a.text || a.text_ml || a.voice);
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

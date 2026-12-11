/* "Record or upload a voice note" control used in forms. */
'use strict';

/** Small "record or upload a voice note" control used in product & flow forms. */
function voiceInput(el, { file, onChange, compact = false }) {
  let rec = null,
    timer = null;
  const render = () => {
    if (rec) {
      el.innerHTML = `<div class="rec-inline"><span class="rec-dot"></span><b class="rec-time">0:00</b><span class="grow muted small">Recording…</span>
        <button type="button" class="icon-btn sm" data-a="cancel" title="Discard">${ic('trash', 'sm')}</button>
        <button type="button" class="btn sm primary" data-a="stop">${ic('stop', 'sm')} Stop</button></div>`;
    } else if (file) {
      el.innerHTML = `${voicePlayer(media(file), file)}<div class="bar">
        <button type="button" class="btn sm" data-a="rec">${ic('mic', 'sm')} Re-record</button>
        <label class="btn sm">${ic('upload', 'sm')} Replace<input type="file" hidden accept="audio/*,.mp3,.m4a,.ogg,.opus,.aac,.amr"></label>
        <button type="button" class="btn sm danger" data-a="remove">${ic('trash', 'sm')}</button></div>`;
    } else {
      el.innerHTML = `<div class="bar" style="margin-top:0">
        <button type="button" class="btn sm ${compact ? '' : 'primary'}" data-a="rec">${ic('mic', 'sm')} ${compact ? 'Add voice reply' : 'Record voice note'}</button>
        <label class="btn sm">${ic('upload', 'sm')} Upload audio<input type="file" hidden accept="audio/*,.mp3,.m4a,.ogg,.opus,.aac,.amr"></label></div>`;
    }
    $$('[data-a]', el).forEach((b) => (b.onclick = act));
    const inp = $('input[type=file]', el);
    if (inp)
      inp.onchange = async () => {
        if (!inp.files[0]) return;
        toast('Uploading…');
        try {
          file = await upload(inp.files[0], { kind: 'audio' });
          onChange(file);
          render();
        } catch (e) {
          fail(e);
        }
      };
  };
  async function act(e) {
    const a = e.currentTarget.dataset.a;
    if (a === 'rec') {
      try {
        rec = await Voice.start();
      } catch (err) {
        return fail(err);
      }
      render();
      timer = setInterval(() => {
        const t = $('.rec-time', el);
        if (t && rec) t.textContent = mmss(rec.elapsed());
      }, 250);
    } else if (a === 'cancel') {
      clearInterval(timer);
      rec.cancel();
      rec = null;
      render();
    } else if (a === 'stop') {
      clearInterval(timer);
      const r = await rec.stop();
      rec = null;
      el.innerHTML = '<div class="rec-inline"><span class="spin"></span> Saving voice note…</div>';
      try {
        file = await upload(r.blob, { kind: 'audio', name: r.name, voice: true });
        onChange(file);
      } catch (err) {
        fail(err);
      }
      render();
    } else if (a === 'remove') {
      file = null;
      onChange(null);
      render();
    }
  }
  render();
  return {
    stop: () => {
      if (rec) {
        clearInterval(timer);
        rec.cancel();
        rec = null;
      }
    },
  };
}

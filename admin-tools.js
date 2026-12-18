/* ============================================================
   The Spartan Booster Club - admin editing tools
   Shared by admin.html (dashboard) and index.html (edit mode).
   Only loaded for signed-in admins.
   ============================================================ */
(function () {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function errMsg(e) { return (e && e.friendly) ? e.message : (e && e.message) || 'Something went wrong. Please try again.'; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function to12(t) { if (!/^\d{2}:\d{2}$/.test(t)) return t; var h = +t.slice(0, 2), m = t.slice(3); return ((h % 12) || 12) + ':' + m + ' ' + (h < 12 ? 'AM' : 'PM'); }
  function to24(t) { var m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(t || '').trim()); if (!m) return ''; var h = +m[1] % 12 + (/pm/i.test(m[3]) ? 12 : 0); return (h < 10 ? '0' : '') + h + ':' + m[2]; }

  /* ---------- styles for editors (both pages) ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.photos{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px}' +
    '.photo{position:relative;width:96px;height:96px;border-radius:10px;overflow:hidden;background:var(--bg);border:1px solid var(--line)}' +
    '.photo img{width:100%;height:100%;object-fit:cover}' +
    '.photo .tools{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;background:rgba(6,24,64,.7)}' +
    '.photo .tools button{border:0;background:none;color:#fff;cursor:pointer;padding:4px 7px;font-size:.9rem}' +
    '.photo .first{position:absolute;top:4px;left:4px;background:var(--red);color:#fff;font-size:.65rem;font-weight:700;padding:1px 6px;border-radius:6px}' +
    '.upload{display:inline-flex}.upload input{display:none}' +
    '.opt-row{display:grid;grid-template-columns:1fr 110px 40px;gap:8px;margin-bottom:8px;align-items:center}' +
    '.opt-row.nocap{grid-template-columns:1fr 40px}' +
    '.opt-row .rm,.ch-row .rm{width:40px;height:44px;border:1.5px solid var(--line);background:#fff;border-radius:10px;cursor:pointer;color:var(--red-d);font-size:1.1rem}' +
    '.ch-row{display:grid;grid-template-columns:1fr 84px auto 40px;gap:8px;margin-bottom:8px;align-items:center}' +
    '.ch-head{display:grid;grid-template-columns:1fr 84px 44px 40px;gap:8px;font-size:.78rem;font-weight:700;color:var(--muted);margin-bottom:4px}' +
    '.ch-pic{width:44px;height:44px;border-radius:8px;border:1.5px dashed var(--line);background:#fff;cursor:pointer;overflow:hidden;padding:0;display:grid;place-items:center;font-size:1.1rem;color:var(--muted)}' +
    '.ch-pic img{width:100%;height:100%;object-fit:cover}' +
    '.actions{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-top:18px;padding-top:16px;border-top:1px solid var(--line)}' +
    '.actions .r{display:flex;gap:10px;margin-left:auto}' +
    '.linkbtn{border:0;background:none;color:var(--red-d);cursor:pointer;font-weight:600;text-decoration:underline;padding:2px;font-size:.88rem}' +
    '.subhead{font-weight:700;margin:6px 0 8px;font-size:.95rem}';
  document.head.appendChild(css);

  /* ---------- modal, toast, confirm ---------- */
  function openModal(title, html, wide) {
    $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html;
    $('.modal-box').classList.toggle('wide', !!wide);
    $('#modal').hidden = false; document.body.style.overflow = 'hidden';
    var f = $('#modalBody input:not([type=file]), #modalBody textarea'); if (f) f.focus();
  }
  function closeModal() { $('#modal').hidden = true; document.body.style.overflow = ''; $('#modalBody').innerHTML = ''; $('#modalBody').onclick = null; }
  function toast(m, bad) { var t = $('#toast'); if (!t) return; t.textContent = m; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(t._h); t._h = setTimeout(function () { t.className = 'toast'; }, 3000); }
  function ask(title, text, yes) {
    return new Promise(function (res) {
      openModal(title, '<p>' + esc(text) + '</p><div class="actions"><div class="r"><button class="btn btn-ghost" type="button" id="askNo">Keep it</button>' +
        '<button class="btn btn-red" type="button" id="askYes">' + esc(yes) + '</button></div></div>');
      $('#askNo').onclick = function () { closeModal(); res(false); };
      $('#askYes').onclick = function () { closeModal(); res(true); };
      $('#askYes').focus();
    });
  }
  async function run(fn, okMsg) {
    try { var r = await fn(); if (okMsg) toast(okMsg); return r; }
    catch (e) { toast(errMsg(e), true); throw e; }
  }

  /* Open a file picker, upload the chosen picture, return its address. */
  function pickImage(cb) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
    document.body.appendChild(inp);
    inp.onchange = async function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      toast('Uploading picture...');
      try { cb(await SB.uploadPhoto(f)); } catch (e) { toast(errMsg(e), true); }
    };
    inp.click();
  }

  /* ---------- photo list editor ---------- */
  function photoEditor(list, single) {
    return '<div class="photos">' + list.map(function (u, i) {
      return '<div class="photo"><img src="' + esc(SB.safeImg(u)) + '" alt="">' + (!single && i === 0 ? '<span class="first">Main</span>' : '') +
        '<div class="tools">' + (single ? '<span></span>' : '<button type="button" data-pl="' + i + '" aria-label="Move left">◀</button>') +
        '<button type="button" data-pd="' + i + '" aria-label="Remove photo">✕</button>' + (single ? '<span></span>' : '<button type="button" data-pr="' + i + '" aria-label="Move right">▶</button>') + '</div></div>';
    }).join('') + '</div><label class="btn btn-ghost btn-sm upload">📷 ' + (single ? (list.length ? 'Change picture' : 'Upload picture') : 'Upload photos') +
      '<input type="file" accept="image/*" data-photoin' + (single ? '' : ' multiple') + '></label> <span class="hint" data-upmsg>' + (single ? '' : 'The first photo is the main one. Big photos are shrunk automatically.') + '</span>';
  }
  function bindPhotos(wrap, state, key, single) {
    function draw() { wrap.innerHTML = photoEditor(single ? (state[key] ? [state[key]] : []) : state[key], single); hook(); }
    function hook() {
      $('[data-photoin]', wrap).onchange = async function () {
        var files = Array.prototype.slice.call(this.files || []); if (!files.length) return;
        $('[data-upmsg]', wrap).textContent = 'Uploading ' + files.length + ' photo' + (files.length > 1 ? 's' : '') + '...';
        for (var i = 0; i < files.length; i++) {
          try { var url = await SB.uploadPhoto(files[i]); if (single) state[key] = url; else if (state[key].length < 10) state[key].push(url); }
          catch (e) { toast(errMsg(e), true); }
        }
        draw();
      };
      wrap.onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return; var L = state[key];
        if (b.dataset.pd) { if (single) state[key] = ''; else L.splice(+b.dataset.pd, 1); }
        else if (b.dataset.pl && +b.dataset.pl > 0) { var i = +b.dataset.pl; L.splice(i - 1, 0, L.splice(i, 1)[0]); }
        else if (b.dataset.pr && +b.dataset.pr < L.length - 1) { var j = +b.dataset.pr; L.splice(j + 1, 0, L.splice(j, 1)[0]); }
        else return;
        draw();
      };
    }
    draw();
  }

  /* ========== SWAG ITEM ========== */
  function editProduct(p, done) {
    var st = p ? clone(p) : { name: '', price: '', description: '', stock: 0, photos: [], visible: true, allow_preorder: false, option_label: 'Size', options: [] };
    st.options = (st.options || []).map(function (o) { return { label: o.label || '', photo: o.photo || '', stock: typeof o.stock === 'number' ? o.stock : '' }; });
    st.option_label = st.option_label || 'Size';
    openModal(p ? 'Edit swag item' : 'Add a swag item', '<form id="pForm" novalidate><div id="fErr"></div>' +
      '<div class="field"><label for="pName">Item name *</label><input id="pName" type="text" value="' + esc(st.name) + '" placeholder="e.g. Spartan Hoodie"></div>' +
      '<div class="row2"><div class="field"><label for="pPrice">Price ($) *</label><input id="pPrice" type="number" min="0" step="0.01" inputmode="decimal" value="' + esc(st.price) + '" placeholder="20.00"></div>' +
      '<div class="field"><label for="pStock">How many do you have?</label><input id="pStock" type="number" min="0" step="1" value="' + esc(st.stock) + '"><div class="hint" id="pStockHint"></div></div></div>' +
      '<div class="field"><label for="pDesc">Description</label><textarea id="pDesc" placeholder="Color, material, what makes it great...">' + esc(st.description) + '</textarea></div>' +
      '<div class="field"><label>Photos</label><div id="photoWrap"></div></div>' +
      '<div class="field"><label for="pOptLabel">Customers pick a... <span class="hint">(Size, Team, Color, or type your own)</span></label>' +
      '<input id="pOptLabel" type="text" list="optLabels" value="' + esc(st.option_label) + '"><datalist id="optLabels"><option>Size</option><option>Team</option><option>Color</option><option>Style</option></datalist></div>' +
      '<div class="field"><div class="subhead">Choices <span class="hint">(leave empty if there is nothing to pick. Type how many you have of each one. Add a photo to a choice and the picture changes when someone picks it.)</span></div>' +
      '<div id="chList"></div><button class="btn btn-ghost btn-sm" type="button" id="chAdd">＋ Add choice</button> <button class="btn btn-ghost btn-sm" type="button" id="chSizes">Add sizes S to 2XL</button></div>' +
      '<div class="field"><label class="check"><input type="checkbox" id="pVis"' + (st.visible !== false ? ' checked' : '') + '> Show this item in the shop</label></div>' +
      '<div class="field"><label class="check"><input type="checkbox" id="pPre"' + (st.allow_preorder ? ' checked' : '') + '> Allow preorders <span class="hint">(lists it in Shop → Preorders, and lets people preorder when it is sold out)</span></label></div>' +
      '<div class="field"><label class="check"><input type="checkbox" id="pCust"' + (st.customizable ? ' checked' : '') + '> Customers can customize it <span class="hint">(on a preorder they type how they want it, e.g. a name and number)</span></label>' +
      '<input id="pCustQ" type="text" maxlength="200" style="margin-top:8px" value="' + esc(st.custom_prompt || '') + '" placeholder="What should they tell you? e.g. Name and number for the back"></div>' +
      '<div class="actions">' + (p ? '<button class="linkbtn" type="button" id="pDel">Delete this item</button>' : '<span></span>') +
      '<div class="r"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-red" type="submit">Save item</button></div></div></form>');
    bindPhotos($('#photoWrap'), st, 'photos', false);
    function syncCh() {
      $$('[data-chl]').forEach(function (i) { st.options[+i.dataset.chl].label = i.value; });
      $$('[data-chq]').forEach(function (i) { st.options[+i.dataset.chq].stock = i.value; });
      totalCh();
    }
    function totalCh() {
      var has = st.options.length > 0, inp = $('#pStock'), hint = $('#pStockHint');
      if (!inp) return;
      if (has) {
        var t = st.options.reduce(function (a, o) { return a + (parseInt(o.stock, 10) || 0); }, 0);
        inp.value = t; inp.readOnly = true; inp.style.background = 'var(--bg)';
        hint.textContent = 'Adds up the choices below.';
      } else { inp.readOnly = false; inp.style.background = ''; hint.textContent = ''; }
    }
    function drawCh() {
      $('#chList').innerHTML = (st.options.length ? '<div class="ch-head"><span>Choice</span><span>How many</span><span>Photo</span><span></span></div>' : '') + st.options.map(function (o, i) {
        var u = SB.safeImg(o.photo);
        return '<div class="ch-row"><input type="text" data-chl="' + i + '" value="' + esc(o.label) + '" placeholder="e.g. ' + (/team/i.test(st.option_label) ? 'Football' : /color/i.test(st.option_label) ? 'Red' : 'M') + '" aria-label="Choice ' + (i + 1) + '">' +
          '<input type="number" min="0" step="1" data-chq="' + i + '" value="' + esc(o.stock) + '" placeholder="0" aria-label="How many of choice ' + (i + 1) + '">' +
          '<button class="ch-pic" type="button" data-chp="' + i + '" title="' + (u ? 'Change photo (Shift-click to remove)' : 'Add a photo for this choice') + '">' + (u ? '<img src="' + esc(u) + '" alt="">' : '📷') + '</button>' +
          '<button class="rm" type="button" data-chx="' + i + '" aria-label="Remove choice">✕</button></div>';
      }).join('');
      totalCh();
    }
    drawCh();
    $('#chList').oninput = function (e) { if (e.target.dataset.chq !== undefined) syncCh(); };
    $('#chList').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; syncCh();
      if (b.dataset.chx) { st.options.splice(+b.dataset.chx, 1); drawCh(); }
      else if (b.dataset.chp) {
        var i = +b.dataset.chp;
        if (e.shiftKey && st.options[i].photo) { st.options[i].photo = ''; drawCh(); return; }
        pickImage(function (url) { st.options[i].photo = url; drawCh(); });
      }
    };
    $('#chAdd').onclick = function () { syncCh(); st.options.push({ label: '', photo: '', stock: '' }); drawCh(); var l = $$('[data-chl]'); l[l.length - 1].focus(); };
    $('#chSizes').onclick = function () { syncCh(); ['S', 'M', 'L', 'XL', '2XL'].forEach(function (z) { if (!st.options.some(function (o) { return o.label === z; })) st.options.push({ label: z, photo: '', stock: '' }); }); $('#pOptLabel').value = 'Size'; drawCh(); };
    $('#pOptLabel').oninput = function () { st.option_label = this.value; };
    $('#pForm').onsubmit = async function (e) {
      e.preventDefault(); syncCh();
      if (!$('#pName').value.trim()) { $('#fErr').innerHTML = '<div class="err">Please give the item a name.</div>'; return; }
      if ($('#pPrice').value === '' || +$('#pPrice').value < 0) { $('#fErr').innerHTML = '<div class="err">Please enter a price.</div>'; return; }
      st.options.forEach(function (o) { o.stock = Math.max(0, parseInt(o.stock, 10) || 0); });
      Object.assign(st, { name: $('#pName').value, price: $('#pPrice').value, stock: $('#pStock').value, description: $('#pDesc').value,
        option_label: $('#pOptLabel').value.trim() || 'Size', visible: $('#pVis').checked, allow_preorder: $('#pPre').checked, customizable: $('#pCust').checked, custom_prompt: $('#pCustQ').value.trim() });
      try { await run(function () { return SB.saveProduct(st); }, 'Saved! It is live in the shop.'); closeModal(); if (done) done(); } catch (err) {}
    };
    if (p) $('#pDel').onclick = async function () {
      if (await ask('Delete ' + p.name + '?', 'This removes it from the shop. Past orders keep their details. Tip: you can also just uncheck "Show this item in the shop" to hide it.', 'Delete item')) {
        try { await run(function () { return SB.deleteProduct(p.id); }, 'Item deleted'); if (done) done(); } catch (e) {}
      }
    };
  }

  /* ========== EVENT ========== */
  function editEvent(e, done, cat) {
    var st = e ? clone(e) : { title: '', category: cat === 'community' ? 'community' : 'booster', starts_on: '', date_text: '', start_time: '', end_time: '', location: '', description: '', photo: '', rsvp: true };
    openModal(e ? 'Edit event' : 'Add an event', '<form id="eForm" novalidate><div id="fErr"></div>' +
      '<div class="field"><label for="eTitle">Event name *</label><input id="eTitle" type="text" value="' + esc(st.title) + '" placeholder="e.g. Homecoming Tailgate"></div>' +
      '<div class="field"><label for="eCat">Section</label><select id="eCat"><option value="booster"' + (st.category !== 'community' ? ' selected' : '') + '>Booster Club Events</option><option value="community"' + (st.category === 'community' ? ' selected' : '') + '>Community Events</option></select></div>' +
      '<div class="row2"><div class="field"><label for="eDate">Date <span class="hint">(used to sort events; optional)</span></label><input id="eDate" type="date" value="' + esc(st.starts_on || '') + '"></div>' +
      '<div class="field"><label for="eDateTxt">Or show this instead <span class="hint">(e.g. TBD)</span></label><input id="eDateTxt" type="text" maxlength="120" value="' + esc(st.date_text || '') + '" placeholder="TBD"></div></div>' +
      '<div class="row2"><div class="field"><label for="eStart">Start time <span class="hint">(or any text)</span></label><input id="eStart" type="text" maxlength="120" value="' + esc(st.start_time) + '" placeholder="6:00 PM or TBD"></div>' +
      '<div class="field"><label for="eEnd">End time <span class="hint">(or any text)</span></label><input id="eEnd" type="text" maxlength="120" value="' + esc(st.end_time) + '" placeholder="8:00 PM"></div></div>' +
      '<p class="hint" style="margin:-6px 0 14px">Tip: you can type things like "See official communication channels for more info".</p>' +
      '<div class="field"><label for="eLoc">Location</label><input id="eLoc" type="text" value="' + esc(st.location) + '" placeholder="e.g. Main Gym"></div>' +
      '<div class="field"><label for="eDesc">Details</label><textarea id="eDesc">' + esc(st.description) + '</textarea></div>' +
      '<div class="field"><label>Picture <span class="hint">(optional)</span></label><div id="photoWrap"></div></div>' +
      '<div class="field"><label class="check"><input type="checkbox" id="eRsvp"' + (st.rsvp ? ' checked' : '') + '> Let people RSVP to this event</label></div>' +
      '<div class="actions">' + (e ? '<button class="linkbtn" type="button" id="eDel">Delete this event</button>' : '<span></span>') +
      '<div class="r"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-red" type="submit">Save event</button></div></div></form>');
    bindPhotos($('#photoWrap'), st, 'photo', true);
    $('#eForm').onsubmit = async function (ev) {
      ev.preventDefault();
      Object.assign(st, { title: $('#eTitle').value, category: $('#eCat').value, starts_on: $('#eDate').value, date_text: $('#eDateTxt').value, start_time: $('#eStart').value, end_time: $('#eEnd').value, location: $('#eLoc').value, description: $('#eDesc').value, rsvp: $('#eRsvp').checked });
      try { await SB.saveEvent(st); toast('Event saved!'); closeModal(); if (done) done(); }
      catch (err) { $('#fErr').innerHTML = '<div class="err">' + esc(errMsg(err)) + '</div>'; }
    };
    if (e) $('#eDel').onclick = async function () {
      if (await ask('Delete "' + e.title + '"?', 'This also deletes its RSVPs. This cannot be undone.', 'Delete event')) { try { await run(function () { return SB.deleteEvent(e.id); }, 'Event deleted'); if (done) done(); } catch (x) {} }
    };
  }

  /* ========== POLL / VOLUNTEER SIGN-UP ========== */
  function editPoll(p, kind, done) {
    var su = kind === 'signup';
    var st = p ? clone(p) : { kind: kind, title: '', description: '', options: su ? [{ label: '', capacity: 2 }, { label: '', capacity: 2 }] : [{ label: '' }, { label: '' }, { label: '' }], allow_other: false, open: true };
    function optsHtml() {
      return st.options.map(function (o, i) {
        return '<div class="opt-row' + (su ? '' : ' nocap') + '"><input type="text" data-ol="' + i + '" value="' + esc(o.label) + '" placeholder="' + (su ? 'e.g. Concession stand, 6-7 PM' : 'Choice ' + (i + 1)) + '" aria-label="' + (su ? 'Spot' : 'Choice') + ' ' + (i + 1) + '">' +
          (su ? '<input type="number" min="1" data-oc="' + i + '" value="' + esc(o.capacity || 1) + '" aria-label="People needed" title="People needed">' : '') +
          '<button class="rm" type="button" data-orm="' + i + '" aria-label="Remove">✕</button></div>';
      }).join('');
    }
    openModal((p ? 'Edit ' : 'New ') + (su ? 'volunteer sign-up' : 'poll'), '<form id="plForm" novalidate><div id="fErr"></div>' +
      '<div class="field"><label for="plTitle">' + (su ? 'Sign-up title' : 'Question') + ' *</label><input id="plTitle" type="text" value="' + esc(st.title) + '" placeholder="' + (su ? 'e.g. Volunteers needed: Homecoming' : 'e.g. What should our next fundraiser be?') + '"></div>' +
      '<div class="field"><label for="plDesc">Short description <span class="hint">(optional)</span></label><input id="plDesc" type="text" value="' + esc(st.description) + '"></div>' +
      '<div class="field"><label>' + (su ? 'Volunteer spots <span class="hint">(and how many people you need for each)</span>' : 'Choices') + '</label><div id="opts">' + optsHtml() + '</div>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="addOpt">＋ Add ' + (su ? 'spot' : 'choice') + '</button></div>' +
      (su ? '' : '<div class="field"><label class="check"><input type="checkbox" id="plOther"' + (st.allow_other ? ' checked' : '') + '> Let people type their own "Other" idea</label></div>') +
      '<div class="field"><label class="check"><input type="checkbox" id="plOpen"' + (st.open ? ' checked' : '') + '> Show it on the website (open)</label></div>' +
      '<div class="actions">' + (p ? '<button class="linkbtn" type="button" id="plDel">Delete</button>' : '<span></span>') +
      '<div class="r"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-red" type="submit">Save</button></div></div></form>');
    function sync() {
      $$('[data-ol]').forEach(function (i) { st.options[+i.dataset.ol].label = i.value; });
      $$('[data-oc]').forEach(function (i) { st.options[+i.dataset.oc].capacity = i.value; });
    }
    $('#addOpt').onclick = function () { sync(); st.options.push(su ? { label: '', capacity: 2 } : { label: '' }); $('#opts').innerHTML = optsHtml(); $$('[data-ol]').pop().focus(); };
    $('#opts').onclick = function (e) { var b = e.target.closest('[data-orm]'); if (!b) return; sync(); st.options.splice(+b.dataset.orm, 1); $('#opts').innerHTML = optsHtml(); };
    $('#plForm').onsubmit = async function (e) {
      e.preventDefault(); sync();
      Object.assign(st, { title: $('#plTitle').value, description: $('#plDesc').value, allow_other: su ? false : $('#plOther').checked, open: $('#plOpen').checked });
      try { await SB.savePoll(st); toast('Saved!'); closeModal(); if (done) done(); }
      catch (err) { $('#fErr').innerHTML = '<div class="err">' + esc(errMsg(err)) + '</div>'; }
    };
    if (p) $('#plDel').onclick = async function () {
      if (await ask('Delete "' + p.title + '"?', 'This also deletes all of its answers. This cannot be undone. Tip: close it instead to keep the results.', 'Delete')) { try { await run(function () { return SB.deletePoll(p.id); }, 'Deleted'); if (done) done(); } catch (x) {} }
    };
  }

  /* ========== BOARD MEMBER / REP ========== */
  function editPerson(person, kind, done) {
    var board = kind === 'board';
    var st = person ? clone(person) : { name: '', role: '', email: '', phone: '', photo: '' };
    openModal((person ? 'Edit ' : 'Add ') + (board ? 'board member' : 'team rep'), '<form id="psForm" novalidate><div id="fErr"></div>' +
      '<div class="row2"><div class="field"><label for="psName">Name *</label><input id="psName" type="text" value="' + esc(st.name) + '"></div>' +
      '<div class="field"><label for="psRole">' + (board ? 'Position' : 'Team or role') + '</label><input id="psRole" type="text" value="' + esc(st.role) + '" placeholder="' + (board ? 'e.g. Treasurer' : 'e.g. Football Rep') + '"></div></div>' +
      '<div class="row2"><div class="field"><label for="psEmail">Email</label><input id="psEmail" type="email" value="' + esc(st.email) + '"></div>' +
      '<div class="field"><label for="psPhone">Phone</label><input id="psPhone" type="tel" value="' + esc(st.phone) + '"></div></div>' +
      (board ? '<div class="field"><label>Photo <span class="hint">(optional)</span></label><div id="photoWrap"></div></div>' : '') +
      '<div class="actions">' + (person ? '<button class="linkbtn" type="button" id="psDel">Remove</button>' : '<span></span>') +
      '<div class="r"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-red" type="submit">Save</button></div></div></form>');
    if (board) bindPhotos($('#photoWrap'), st, 'photo', true);
    $('#psForm').onsubmit = function (e) {
      e.preventDefault();
      if (!$('#psName').value.trim()) { $('#fErr').innerHTML = '<div class="err">Please enter a name.</div>'; return; }
      Object.assign(st, { name: $('#psName').value.trim(), role: $('#psRole').value.trim(), email: $('#psEmail').value.trim(), phone: $('#psPhone').value.trim() });
      closeModal(); done(st);
    };
    if (person) $('#psDel').onclick = async function () {
      if (await ask('Remove ' + (person.name || 'this person') + '?', 'They will no longer show on the Contact Us page.', 'Remove')) done(null);
    };
  }

  /* ========== TAB NAMES & SHOW/HIDE ========== */
  /* items: [{ key, def, label, toggle }] - key is used for text "tab.<key>" and show.<key> */
  function editTabNames(settings, items, done) {
    openModal('Tabs & menu', '<form id="tnForm"><p class="muted small">Rename a tab, or uncheck Show to hide it until you are ready.</p>' + items.map(function (n) {
      var cur = settings.text && settings.text['tab.' + n.key] != null ? settings.text['tab.' + n.key] : n.def;
      return '<div class="field" style="margin-bottom:10px"><label for="tn_' + n.key + '">' + esc(n.label) + '</label><div class="opt-row nocap" style="grid-template-columns:1fr auto;margin:0">' +
        '<input id="tn_' + n.key + '" type="text" data-tn="' + n.key + '" value="' + esc(cur) + '">' +
        (n.toggle ? '<label class="check" style="margin:0"><input type="checkbox" data-tsh="' + n.key + '"' + (settings.show[n.key] !== false ? ' checked' : '') + '> Show</label>' : '<span class="hint">Always shown</span>') + '</div></div>';
    }).join('') + '<div class="actions"><div class="r"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-red" type="submit">Save</button></div></div></form>');
    $('#tnForm').onsubmit = function (e) {
      e.preventDefault(); var s = clone(settings); s.text = s.text || {};
      $$('[data-tn]').forEach(function (i) { s.text['tab.' + i.dataset.tn] = i.value.trim(); });
      $$('[data-tsh]').forEach(function (c) { s.show[c.dataset.tsh] = c.checked; });
      closeModal(); done(s);
    };
  }

  /* ========== READ AN EXCEL / CSV TABS FILE ========== */
  var xlsxReady = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve();
    if (!xlsxReady) xlsxReady = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.onload = res; s.onerror = function () { xlsxReady = null; rej(new Error('Could not load the Excel reader. Check your internet connection.')); };
      document.head.appendChild(s);
    });
    return xlsxReady;
  }
  async function readTabsFile(file) {
    await loadXlsx();
    var wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    var rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
    rows = rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
    if (!rows.length) throw new Error('That sheet looks empty.');
    var head = rows[0].map(function (c) { return String(c).toLowerCase().trim(); });
    function find(re) { for (var i = 0; i < head.length; i++) if (re.test(head[i])) return i; return -1; }
    var iTeam = find(/team|sport|group|squad/), iFirst = find(/^first/), iLast = find(/^last/),
      iName = find(/name|player|student|athlete|member|family/), iAmt = find(/price|amount|owe|balance|due|total|cost|\$/);
    var hasHeader = iAmt > -1 || iName > -1 || iTeam > -1;
    if (!hasHeader) { iTeam = 0; iName = 1; iAmt = 2; } else {
      if (iName === iFirst || iName === iLast) iName = -1;
      if (iTeam < 0) iTeam = -1;
      if (iAmt < 0) iAmt = head.length - 1;
    }
    var out = [];
    rows.slice(hasHeader ? 1 : 0).forEach(function (r) {
      var name = iName > -1 ? String(r[iName]).trim() : [iFirst > -1 ? r[iFirst] : '', iLast > -1 ? r[iLast] : ''].join(' ').trim();
      if (!name) return;
      var raw = r[iAmt]; var amt = typeof raw === 'number' ? raw : parseFloat(String(raw).replace(/[$,\s]/g, ''));
      out.push({ team: iTeam > -1 ? String(r[iTeam]).trim() : '', name: name, amount: isFinite(amt) ? Math.round(amt * 100) / 100 : 0 });
    });
    if (!out.length) throw new Error('No names found. The sheet needs columns for Team, Name and Price.');
    return out;
  }

  window.AT = { esc: esc, openModal: openModal, closeModal: closeModal, toast: toast, ask: ask, pickImage: pickImage,
    editProduct: editProduct, editEvent: editEvent, editPoll: editPoll, editPerson: editPerson, editTabNames: editTabNames, readTabsFile: readTabsFile };
})();

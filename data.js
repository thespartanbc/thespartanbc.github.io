/* ============================================================
   The Spartan Booster Club - data layer
   LIVE mode: Supabase (database, admin login, photo storage).
   DEMO mode: everything is kept in this browser only.
   Both modes offer the same functions on window.SB.
   ============================================================ */
(function () {
  'use strict';
  var C = window.SPARTAN_CONFIG || {};
  var LIVE = !!(C.SUPABASE_URL && C.SUPABASE_KEY);

  /* ---------- helpers ---------- */
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function oops(msg) { var e = new Error(msg); e.friendly = true; return e; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 500); }
  function ymd(d) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function daysFromNow(n) { var d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
  function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }

  var DEFAULT_SETTINGS = {
    clubName: 'The Spartan Booster Club',
    tagline: 'Strength. Honor. Spartan Pride.',
    announcement: 'New Spartan hoodies are here! Grab yours in the Shop before they sell out.',
    bannerImage: '',
    aboutTitle: 'About Us',
    about: 'The Spartan Booster Club is a team of parents, families, alumni and neighbors who show up for our students. We raise money, volunteer at events and cheer the loudest in the stands.\n\nEvery dollar we raise goes straight back to Spartan students: equipment, uniforms, travel, scholarships and celebrations.',
    mission: 'To support, encourage and celebrate every Spartan, on and off the field.',
    highlights: [
      { title: 'We Fund', text: 'Equipment, uniforms, travel costs and senior scholarships.' },
      { title: 'We Volunteer', text: 'Concessions, ticket tables, setup crews and game-day help.' },
      { title: 'We Celebrate', text: 'Spirit nights, banquets and senior recognition all year long.' }
    ],
    zelleTo: 'spartanboosters@example.com',
    zelleName: 'The Spartan Booster Club',
    pickupInfo: 'We do not ship. Pick up your order at the booster table at any home game, or at our monthly meeting.',
    email: 'info@spartanboosters.example',
    phone: '(555) 123-4567',
    meetingInfo: 'Monthly meetings: first Tuesday at 7:00 PM in the school library. Everyone is welcome!',
    facebook: '',
    instagram: '',
    logo: '',
    text: {},
    board: [
      { name: 'Board Member Name', role: 'President', email: 'president@example.com', phone: '(555) 123-0001', photo: '' },
      { name: 'Board Member Name', role: 'Vice President', email: 'vp@example.com', phone: '(555) 123-0002', photo: '' },
      { name: 'Board Member Name', role: 'Treasurer', email: 'treasurer@example.com', phone: '(555) 123-0003', photo: '' },
      { name: 'Board Member Name', role: 'Secretary', email: 'secretary@example.com', phone: '(555) 123-0004', photo: '' },
      { name: 'Board Member Name', role: 'Member at Large', email: 'board@example.com', phone: '(555) 123-0005', photo: '' }
    ],
    reps: [
      { name: 'Rep Name', role: 'Football Rep', email: 'football@example.com', phone: '' },
      { name: 'Rep Name', role: 'Basketball Rep', email: 'basketball@example.com', phone: '' },
      { name: 'Rep Name', role: 'Soccer Rep', email: 'soccer@example.com', phone: '' },
      { name: 'Rep Name', role: 'Volleyball Rep', email: 'volleyball@example.com', phone: '' },
      { name: 'Rep Name', role: 'Cheer Rep', email: 'cheer@example.com', phone: '' }
    ],
    show: { shop: true, tabs: true, events: true, polls: true, feedback: true, contact: true }
  };

  function mergeSettings(s) {
    var out = clone(DEFAULT_SETTINGS);
    s = s || {};
    Object.keys(s).forEach(function (k) { if (k !== 'show' && s[k] !== undefined) out[k] = s[k]; });
    out.show = Object.assign({}, DEFAULT_SETTINGS.show, s.show || {});
    if (!Array.isArray(out.highlights)) out.highlights = clone(DEFAULT_SETTINGS.highlights);
    while (out.highlights.length < 3) out.highlights.push({ title: '', text: '' });
    if (!out.text || typeof out.text !== 'object' || Array.isArray(out.text)) out.text = {};
    if (!Array.isArray(out.board)) out.board = clone(DEFAULT_SETTINGS.board);
    if (!Array.isArray(out.reps)) out.reps = clone(DEFAULT_SETTINGS.reps);
    return out;
  }

  function normProduct(p) {
    var price = Math.round(Math.max(0, parseFloat(p.price) || 0) * 100) / 100;
    var row = {
      id: p.id || undefined,
      name: str(p.name, 120),
      description: str(p.description, 2000),
      price: price,
      stock: Math.max(0, parseInt(p.stock, 10) || 0),
      sizes: '',
      option_label: str(p.option_label, 40) || 'Size',
      options: (Array.isArray(p.options) ? p.options : []).map(function (o) {
        var r = { label: str(o && o.label, 60), photo: str(o && o.photo, 2000000) };
        if (o && o.stock !== undefined && o.stock !== null && o.stock !== '') r.stock = Math.max(0, parseInt(o.stock, 10) || 0);
        return r;
      }).filter(function (o) { return o.label; }).slice(0, 40),
      photos: Array.isArray(p.photos) ? p.photos.slice(0, 10) : [],
      allow_preorder: !!p.allow_preorder,
      customizable: !!p.customizable,
      custom_prompt: str(p.custom_prompt, 200),
      visible: p.visible !== false,
      sort: parseInt(p.sort, 10) || 0
    };
    if (!row.name) throw oops('Please give the item a name.');
    if (perChoice(row)) row.stock = row.options.reduce(function (a, o) { return a + o.stock; }, 0);
    return row;
  }
  /* True when every choice (size, team, color...) has its own stock count. */
  function perChoice(p) {
    return !!(p && Array.isArray(p.options) && p.options.length && p.options.every(function (o) { return typeof o.stock === 'number'; }));
  }
  /* Events with no date (or a future date) count as upcoming. */
  function isUpcoming(e) { return !e.starts_on || e.starts_on >= ymd(new Date()); }
  function dateLabel(e, opts) {
    if (e.date_text) return e.date_text;
    if (!e.starts_on) return 'TBD';
    var d = String(e.starts_on).split('-');
    return new Date(+d[0], +d[1] - 1, +d[2]).toLocaleDateString(undefined, opts || { month: 'short', day: 'numeric' });
  }
  /* Older items kept choices in a "sizes" text field; turn that into the new choices list. */
  function fixProduct(p) {
    p = Object.assign({}, p);
    if (!Array.isArray(p.options) || !p.options.length) {
      p.options = String(p.sizes || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { return { label: x, photo: '' }; });
    }
    p.option_label = p.option_label || 'Size';
    p.price = Number(p.price);
    return p;
  }
  function normTab(t) {
    var amt = typeof t.amount === 'number' ? t.amount : parseFloat(String(t.amount == null ? '' : t.amount).replace(/[$,\s]/g, ''));
    return { id: t.id || undefined, team: str(t.team, 80), name: str(t.name, 120), amount: Math.round((isFinite(amt) ? amt : 0) * 100) / 100 };
  }
  function teeSVG(fill, ink, word) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F6FB"/><stop offset="1" stop-color="#DDE3EF"/></linearGradient></defs>' +
      '<rect width="200" height="200" fill="url(#g)"/><path d="M62 38 L84 28 Q100 46 116 28 L138 38 L172 66 L152 90 L136 79 L136 172 L64 172 L64 79 L48 90 L28 66 Z" fill="' + fill + '" stroke="rgba(0,0,0,.15)" stroke-width="2"/>' +
      '<text x="100" y="118" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="17" fill="' + ink + '">' + word + '</text></svg>';
    return 'data:image/svg+xml;base64,' + btoa(svg);
  }

  function normEvent(e) {
    var row = {
      id: e.id || undefined,
      title: str(e.title, 150),
      starts_on: str(e.starts_on, 10) || null,
      date_text: str(e.date_text, 120),
      category: e.category === 'community' ? 'community' : 'booster',
      start_time: str(e.start_time, 120),
      end_time: str(e.end_time, 120),
      location: str(e.location, 200),
      description: str(e.description, 3000),
      photo: str(e.photo, 600000),
      rsvp: !!e.rsvp
    };
    if (!row.title) throw oops('Please give the event a name.');
    if (row.starts_on && !/^\d{4}-\d{2}-\d{2}$/.test(row.starts_on)) throw oops('That date does not look right.');
    if (!row.starts_on && !row.date_text) throw oops('Pick a date, or type something like TBD.');
    return row;
  }
  function normPoll(p) {
    var kind = p.kind === 'signup' ? 'signup' : 'poll';
    var opts = (p.options || []).map(function (o) {
      return { label: str(o.label, 150), capacity: Math.max(1, parseInt(o.capacity, 10) || 1) };
    }).filter(function (o) { return o.label; });
    var row = {
      id: p.id || undefined,
      kind: kind,
      title: str(p.title, 200),
      description: str(p.description, 2000),
      options: opts,
      allow_other: kind === 'poll' && !!p.allow_other,
      open: p.open !== false,
      sort: parseInt(p.sort, 10) || 0
    };
    if (!row.title) throw oops('Please give it a title.');
    if (!opts.length) throw oops(kind === 'signup' ? 'Add at least one volunteer spot.' : 'Add at least one choice.');
    return row;
  }

  /* Shrink photos before saving so big phone pictures upload fast. */
  function resizeImage(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) return reject(oops('Please choose a picture file.'));
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, maxSide / Math.max(img.width, img.height));
        var cv = document.createElement('canvas');
        cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
        var cx = cv.getContext('2d');
        cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        cx.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? resolve(b) : reject(oops('Could not read that picture.')); }, 'image/jpeg', quality);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(oops('Could not read that picture. Try a JPG or PNG.')); };
      img.src = url;
    });
  }
  function blobToDataURL(b) {
    return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.readAsDataURL(b); });
  }
  async function sha256(t) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return Array.from(new Uint8Array(buf)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }

  /* ============================================================
     DEMO MODE (browser only)
     ============================================================ */
  var KEY = 'spartan_demo_v2';
  var fallback = null;

  function seed() {
    var now = new Date().toISOString();
    var ev1 = uid(), ev2 = uid(), poll1 = uid(), poll2 = uid();
    var p = [
      { name: 'Spartan Pride Tee', price: 20, stock: 24, option_label: 'Color', description: 'Soft cotton tee with SPARTANS across the front. Pick your color and the picture changes.',
        options: [{ label: 'Red', photo: teeSVG('#C8102E', '#fff', 'SPARTANS') }, { label: 'Navy', photo: teeSVG('#0B2A6B', '#fff', 'SPARTANS') }, { label: 'White', photo: teeSVG('#fff', '#C8102E', 'SPARTANS') }] },
      { name: 'Spartan Team Shirt', price: 22, stock: 30, option_label: 'Team', options: [{ label: 'Football' }, { label: 'Basketball' }, { label: 'Soccer' }, { label: 'Volleyball' }, { label: 'Cheer' }], description: 'Show your team pride. Choose your team.' },
      { name: 'Spartan Hoodie', price: 40, stock: 12, sizes: 'S, M, L, XL, 2XL', description: 'Heavyweight navy hoodie, perfect for cold Friday nights in the stands.' },
      { name: 'Spartan Beanie', price: 15, stock: 3, sizes: '', description: 'Red knit beanie with a white Spartan patch. One size.' },
      { name: 'Stadium Seat Cushion', price: 25, stock: 0, sizes: '', description: 'Padded bleacher seat with a back rest. Folds flat to carry.' },
      { name: 'Spartan Car Decal', price: 5, stock: 50, sizes: '', description: '5-inch weatherproof Spartan shield decal for your car window.' },
      { name: 'Spartan Warm-up Jacket', price: 55, stock: 0, sizes: 'S, M, L, XL, 2XL', description: 'Full-zip team-style jacket. Preorder now, ships to our booster table in about 4 weeks.', allow_preorder: true }
    ].map(function (x, i) {
      return Object.assign({ id: uid(), photos: [], allow_preorder: false, visible: true, sort: i, created_at: now }, x);
    });
    return {
      settings: clone(DEFAULT_SETTINGS),
      products: p,
      events: [
        { id: ev1, title: 'Winter Spirit Night & Pep Rally', starts_on: daysFromNow(12), start_time: '6:00 PM', end_time: '8:00 PM', location: 'Main Gym', description: 'Wear red and blue! Games, music and a pep rally for our winter teams.', photo: '', rsvp: true, created_at: now },
        { id: ev2, title: 'Monthly Booster Meeting', starts_on: daysFromNow(23), start_time: '7:00 PM', end_time: '8:00 PM', location: 'School Library', description: 'Plan the spring fundraiser and vote on new equipment requests.', photo: '', rsvp: true, created_at: now },
        { id: uid(), title: 'Spring Fundraiser Kickoff', starts_on: daysFromNow(48), start_time: '10:00 AM', end_time: '1:00 PM', location: 'Front parking lot', description: 'Kickoff for our biggest fundraiser of the year. More details soon!', photo: '', rsvp: false, created_at: now },
        { id: uid(), title: 'Fall Sports Awards Banquet', starts_on: daysFromNow(-21), start_time: '6:30 PM', end_time: '', location: 'Cafeteria', description: 'Thank you to everyone who came out to celebrate our fall athletes!', photo: '', rsvp: false, created_at: now }
      ],
      polls: [
        { id: poll1, kind: 'poll', title: 'What should our next fundraiser be?', description: 'Vote for your favorite. The board reviews the results at the next meeting.', options: [{ label: 'Car wash', capacity: 1 }, { label: 'Restaurant spirit night', capacity: 1 }, { label: 'Spartan fun run', capacity: 1 }, { label: 'Silent auction', capacity: 1 }], allow_other: true, open: true, sort: 0, created_at: now },
        { id: poll2, kind: 'signup', title: 'Volunteer Sign-up: Winter Spirit Night', description: 'Pick a spot that works for you. Thank you for helping!', options: [{ label: 'Concession stand, 5:30-7:00 PM', capacity: 4 }, { label: 'Concession stand, 7:00-8:30 PM', capacity: 4 }, { label: 'Ticket table', capacity: 2 }, { label: 'Setup crew, 4:30 PM', capacity: 3 }, { label: 'Cleanup crew, 8:00 PM', capacity: 3 }], allow_other: false, open: true, sort: 1, created_at: now }
      ],
      responses: [
        { target_type: 'poll', target_id: poll1, choice: 'Car wash' },
        { target_type: 'poll', target_id: poll1, choice: 'Restaurant spirit night' },
        { target_type: 'poll', target_id: poll1, choice: 'Restaurant spirit night' },
        { target_type: 'poll', target_id: poll1, choice: 'Spartan fun run' },
        { target_type: 'poll', target_id: poll1, choice: 'Restaurant spirit night' },
        { target_type: 'poll', target_id: poll1, choice: 'Other: Trivia night' },
        { target_type: 'poll', target_id: poll2, choice: 'Ticket table', name: 'Sample Parent', email: 'parent@example.com', phone: '' },
        { target_type: 'poll', target_id: poll2, choice: 'Ticket table', name: 'Sample Alum', email: 'alum@example.com', phone: '' },
        { target_type: 'poll', target_id: poll2, choice: 'Setup crew, 4:30 PM', name: 'Sample Coach', email: 'coach@example.com', phone: '' },
        { target_type: 'event', target_id: ev1, name: 'Sample Family', email: 'family@example.com', headcount: 4, note: '' },
        { target_type: 'event', target_id: ev2, name: 'Sample Parent', email: 'parent@example.com', headcount: 1, note: 'Will bring snacks' }
      ].map(function (r) { return Object.assign({ id: uid(), created_at: now, headcount: 1, note: '', name: '', email: '', phone: '' }, r); }),
      messages: [
        { id: uid(), kind: 'feedback', name: 'Sample Parent', email: '', rating: 5, category: 'Events', message: 'The fall banquet was wonderful. Thank you, volunteers!', created_at: now },
        { id: uid(), kind: 'feedback', name: '', email: '', rating: 4, category: 'Shop', message: 'Love the hoodies. Could you add youth sizes?', created_at: now },
        { id: uid(), kind: 'contact', name: 'Sample Business', email: 'owner@example.com', phone: '', message: 'Our shop would like to sponsor the spring fundraiser. Who should we talk to?', created_at: now }
      ],
      orders: [
        { id: 1001, created_at: now, name: 'Sample Parent', email: 'parent@example.com', phone: '(555) 555-0101', items: [{ id: p[0].id, name: 'Spartan Pride Tee', size: 'M', qty: 2, price: 20, preorder: false }], total: 40, status: 'paid', note: '' },
        { id: 1002, created_at: now, name: 'Sample Grandparent', email: 'gp@example.com', phone: '', items: [{ id: p[1].id, name: 'Spartan Hoodie', size: 'L', qty: 1, price: 40, preorder: false }, { id: p[4].id, name: 'Spartan Car Decal', size: '', qty: 2, price: 5, preorder: false }], total: 50, status: 'awaiting_payment', note: 'Pick up at Friday game' }
      ],
      tabs: [
        { id: uid(), team: 'Football', name: 'Sample Player One', amount: 45 },
        { id: uid(), team: 'Football', name: 'Sample Player Two', amount: 0 },
        { id: uid(), team: 'Basketball', name: 'Sample Player Three', amount: 120.5 },
        { id: uid(), team: 'Volleyball', name: 'Sample Player Four', amount: 30 }
      ],
      nextOrder: 1003
    };
  }
  function read() {
    try {
      var s = localStorage.getItem(KEY);
      if (s) return JSON.parse(s);
    } catch (e) { /* storage blocked */ }
    if (!fallback) { fallback = seed(); try { localStorage.setItem(KEY, JSON.stringify(fallback)); } catch (e) {} }
    return clone(fallback);
  }
  function write(db) {
    fallback = db;
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw oops('The demo ran out of browser storage. Try a smaller photo, or reset the demo in Site settings.'); }
  }
  function isDemoAdmin() { try { return sessionStorage.getItem('spartan_demo_admin') === '1'; } catch (e) { return false; } }
  function needAdmin() { if (!isDemoAdmin()) throw oops('Please sign in again.'); }
  function bySort(a, b) { return (a.sort || 0) - (b.sort || 0) || String(a.created_at).localeCompare(String(b.created_at)); }
  function upsert(list, row) {
    var i = list.findIndex(function (x) { return x.id === row.id; });
    if (i >= 0) list[i] = Object.assign({}, list[i], row); else list.push(row);
    return i >= 0 ? list[i] : row;
  }

  var Demo = {
    mode: 'demo',
    async session() { return isDemoAdmin() ? { user: C.DEMO_USERNAME } : null; },
    async signIn(username, password) {
      var u = str(username, 200).toLowerCase();
      var ok = u === String(C.DEMO_USERNAME || '').toLowerCase() && (await sha256(password || '')) === C.DEMO_PASSWORD_SHA256;
      if (!ok) throw oops('That username or password is not right.');
      try { sessionStorage.setItem('spartan_demo_admin', '1'); } catch (e) {}
      return { user: u };
    },
    async signOut() { try { sessionStorage.removeItem('spartan_demo_admin'); } catch (e) {} },
    async resetDemo() { needAdmin(); fallback = null; try { localStorage.removeItem(KEY); } catch (e) {} read(); },

    async getSettings() { return mergeSettings(read().settings); },
    async saveSettings(s) { needAdmin(); var db = read(); db.settings = mergeSettings(s); write(db); },

    async listProducts(all) { return read().products.filter(function (p) { return all || p.visible; }).sort(bySort).map(fixProduct); },
    async saveProduct(p) {
      needAdmin(); var db = read(); var row = normProduct(p);
      if (!row.id) { row.id = uid(); row.created_at = new Date().toISOString(); row.sort = db.products.length; }
      row = upsert(db.products, row); write(db); return clone(row);
    },
    async setStock(id, n) { needAdmin(); var db = read(); var p = db.products.find(function (x) { return x.id === id; }); if (p) p.stock = Math.max(0, parseInt(n, 10) || 0); write(db); },
    async deleteProduct(id) { needAdmin(); var db = read(); db.products = db.products.filter(function (x) { return x.id !== id; }); write(db); },
    async moveProduct(id, dir) {
      needAdmin(); var db = read(); var list = db.products.sort(bySort);
      var i = list.findIndex(function (x) { return x.id === id; }); var j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      var t = list[i]; list[i] = list[j]; list[j] = t;
      list.forEach(function (x, k) { x.sort = k; }); write(db);
    },

    async reorder(table, ids) {
      needAdmin(); if (table !== 'products' && table !== 'polls') return;
      var db = read(); var list = db[table].slice().sort(bySort);
      list.sort(function (a, b) { var i = ids.indexOf(a.id), j = ids.indexOf(b.id); return (i < 0 ? 1e6 : i) - (j < 0 ? 1e6 : j); });
      list.forEach(function (x, k) { x.sort = k; }); write(db);
    },

    async listEvents() { return read().events.slice().sort(function (a, b) { return (a.starts_on || '9999').localeCompare(b.starts_on || '9999'); }); },
    async saveEvent(e) {
      needAdmin(); var db = read(); var row = normEvent(e);
      if (!row.id) { row.id = uid(); row.created_at = new Date().toISOString(); }
      row = upsert(db.events, row); write(db); return clone(row);
    },
    async deleteEvent(id) {
      needAdmin(); var db = read();
      db.events = db.events.filter(function (x) { return x.id !== id; });
      db.responses = db.responses.filter(function (r) { return r.target_id !== id; }); write(db);
    },

    async listPolls(all) { return read().polls.filter(function (p) { return all || p.open; }).sort(bySort); },
    async savePoll(p) {
      needAdmin(); var db = read(); var row = normPoll(p);
      if (!row.id) { row.id = uid(); row.created_at = new Date().toISOString(); row.sort = db.polls.length; }
      row = upsert(db.polls, row); write(db); return clone(row);
    },
    async deletePoll(id) {
      needAdmin(); var db = read();
      db.polls = db.polls.filter(function (x) { return x.id !== id; });
      db.responses = db.responses.filter(function (r) { return r.target_id !== id; }); write(db);
    },

    async submitResponse(r) {
      var db = read();
      var row = { id: uid(), created_at: new Date().toISOString(), target_type: r.target_type, target_id: r.target_id,
        choice: str(r.choice, 200), name: str(r.name, 100), email: str(r.email, 200), phone: str(r.phone, 40),
        headcount: Math.min(20, Math.max(1, parseInt(r.headcount, 10) || 1)), note: str(r.note, 1000) };
      if (row.target_type === 'event') {
        var ev = db.events.find(function (x) { return x.id === row.target_id; });
        if (!ev || !ev.rsvp) throw oops('RSVPs are closed for this event.');
        if (!row.name) throw oops('Please enter your name.');
      } else {
        var pl = db.polls.find(function (x) { return x.id === row.target_id; });
        if (!pl || !pl.open) throw oops('This is closed now.');
        var opt = pl.options.find(function (o) { return o.label === row.choice; });
        if (pl.kind === 'signup') {
          if (!opt) throw oops('Please pick a spot.');
          if (!row.name) throw oops('Please enter your name.');
          var taken = db.responses.filter(function (x) { return x.target_id === pl.id && x.choice === opt.label; }).length;
          if (taken >= opt.capacity) throw oops('Sorry, that spot just filled up. Please pick another.');
        } else if (!opt && !(pl.allow_other && /^Other: .+/.test(row.choice))) throw oops('Please pick a choice.');
      }
      db.responses.push(row); write(db); return true;
    },
    async slotCounts(pollId) {
      var out = {};
      read().responses.forEach(function (r) { if (r.target_id === pollId) out[r.choice] = (out[r.choice] || 0) + 1; });
      return out;
    },
    async listResponses(type, id) {
      needAdmin();
      return read().responses.filter(function (r) { return r.target_type === type && r.target_id === id; })
        .sort(function (a, b) { return b.created_at.localeCompare(a.created_at); });
    },
    async deleteResponse(id) { needAdmin(); var db = read(); db.responses = db.responses.filter(function (r) { return r.id !== id; }); write(db); },

    async submitMessage(m) {
      var db = read();
      var row = { id: uid(), created_at: new Date().toISOString(), kind: m.kind === 'contact' ? 'contact' : 'feedback',
        name: str(m.name, 100), email: str(m.email, 200), phone: str(m.phone, 40),
        rating: m.rating ? Math.min(5, Math.max(1, parseInt(m.rating, 10))) : null, category: str(m.category, 50), message: str(m.message, 5000) };
      if (!row.message) throw oops('Please write a message.');
      db.messages.push(row); write(db); return true;
    },
    async listMessages(kind) {
      needAdmin();
      return read().messages.filter(function (m) { return m.kind === kind; }).sort(function (a, b) { return b.created_at.localeCompare(a.created_at); });
    },
    async deleteMessage(id) { needAdmin(); var db = read(); db.messages = db.messages.filter(function (m) { return m.id !== id; }); write(db); },

    async placeOrder(items, buyer) {
      var db = read();
      if (!str(buyer.name)) throw oops('Please enter your name.');
      if (!Array.isArray(items) || !items.length) throw oops('Your cart is empty.');
      var lines = [], total = 0;
      for (var k = 0; k < items.length; k++) {
        var it = items[k], q = parseInt(it.qty, 10);
        if (!(q >= 1 && q <= 50)) throw oops('Please check the quantities in your cart.');
        var p = db.products.find(function (x) { return x.id === it.id && x.visible; });
        if (!p) throw oops('An item in your cart is no longer available.');
        var pre = false;
        if (perChoice(p)) {
          var ch = p.options.find(function (o) { return o.label === it.size; });
          if (!ch) throw oops('Please pick a ' + String(p.option_label || 'size').toLowerCase() + ' for ' + p.name + '.');
          if (ch.stock >= q) { ch.stock -= q; p.stock -= q; }
          else if (p.allow_preorder && ch.stock === 0) pre = true;
          else throw oops(ch.stock === 0 ? p.name + ' (' + ch.label + ') just sold out.' : p.name + ' (' + ch.label + ') only has ' + ch.stock + ' left.');
        }
        else if (p.stock >= q) p.stock -= q;
        else if (p.allow_preorder && p.stock === 0) pre = true;
        else throw oops(p.stock === 0 ? p.name + ' just sold out.' : p.name + ' only has ' + p.stock + ' left.');
        lines.push({ id: p.id, name: p.name, size: str(it.size, 60), option_label: p.option_label || 'Size', qty: q, price: p.price, preorder: pre });
        total += p.price * q;
      }
      var order = { id: db.nextOrder++, created_at: new Date().toISOString(), name: str(buyer.name, 100), email: str(buyer.email, 200),
        phone: str(buyer.phone, 40), items: lines, total: Math.round(total * 100) / 100, status: 'awaiting_payment', note: str(buyer.note, 1000) };
      db.orders.push(order); write(db);
      return { id: order.id, total: order.total, items: lines };
    },
    async placePreorder(r) {
      var db = read();
      var p = db.products.find(function (x) { return x.id === r.id && x.visible && x.allow_preorder; });
      if (!p) throw oops('Preorders are closed for this item.');
      var q = parseInt(r.qty, 10); if (!(q >= 1 && q <= 50)) throw oops('Please pick how many you want.');
      if (!str(r.name)) throw oops('Please enter your name.');
      var fp = fixProduct(p);
      if (fp.options.length && !fp.options.some(function (o) { return o.label === r.size; })) throw oops('Please pick a ' + String(fp.option_label).toLowerCase() + '.');
      var custom = p.customizable ? str(r.custom, 300) : '';
      if (p.customizable && !custom) throw oops('Please tell us how you want it customized.');
      var line = { id: p.id, name: p.name, size: str(r.size, 60), option_label: fp.option_label, qty: q, price: p.price, preorder: true, custom: custom };
      var order = { id: db.nextOrder++, created_at: new Date().toISOString(), name: str(r.name, 100), email: str(r.email, 200), phone: str(r.phone, 40),
        items: [line], total: Math.round(p.price * q * 100) / 100, status: 'awaiting_payment', note: 'Preorder' + (r.note ? ': ' + str(r.note, 900) : '') };
      db.orders.push(order); write(db);
      return { id: order.id, total: order.total, items: [line] };
    },
    async listOrders() { needAdmin(); return read().orders.slice().sort(function (a, b) { return b.id - a.id; }); },
    async setOrderStatus(id, status) { needAdmin(); var db = read(); var o = db.orders.find(function (x) { return x.id === id; }); if (o && o.status !== 'cancelled') o.status = status; write(db); },
    async cancelOrder(id) {
      needAdmin(); var db = read(); var o = db.orders.find(function (x) { return x.id === id; });
      if (!o || o.status === 'cancelled') return;
      o.items.forEach(function (l) {
        if (l.preorder) return;
        var p = db.products.find(function (x) { return x.id === l.id; }); if (!p) return;
        p.stock += l.qty;
        if (perChoice(p)) { var ch = p.options.find(function (o) { return o.label === l.size; }); if (ch) ch.stock += l.qty; }
      });
      o.status = 'cancelled'; write(db);
    },
    async deleteOrder(id) { needAdmin(); var db = read(); db.orders = db.orders.filter(function (x) { return x.id !== id; }); write(db); },

    async uploadPhoto(file) { needAdmin(); return blobToDataURL(await resizeImage(file, 900, 0.78)); },

    async searchTabs(q) {
      q = str(q, 80).toLowerCase(); if (q.length < 3) return [];
      return (read().tabs || []).filter(function (t) { return t.name.toLowerCase().indexOf(q) > -1; }).slice(0, 20)
        .map(function (t) { return { team: t.team, name: t.name, amount: t.amount }; });
    },
    async listTabs() { needAdmin(); return (read().tabs || []).slice().sort(function (a, b) { return a.team.localeCompare(b.team) || a.name.localeCompare(b.name); }); },
    async saveTabs(rows, replace) {
      needAdmin(); var db = read(); var list = replace ? [] : (db.tabs || []);
      rows.map(normTab).filter(function (t) { return t.name; }).forEach(function (t) { t.id = uid(); list.push(t); });
      db.tabs = list; write(db); return list.length;
    },
    async saveTab(t) { needAdmin(); var db = read(); var row = normTab(t); if (!row.name) throw oops('Please enter a name.'); if (!row.id) row.id = uid(); db.tabs = db.tabs || []; upsert(db.tabs, row); write(db); },
    async deleteTab(id) { needAdmin(); var db = read(); db.tabs = (db.tabs || []).filter(function (t) { return t.id !== id; }); write(db); }
  };

  /* ============================================================
     LIVE MODE (Supabase)
     ============================================================ */
  var client = null;
  var libReady = null;
  function loadLib() {
    if (window.supabase) return Promise.resolve();
    if (!libReady) libReady = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.onload = res; s.onerror = function () { rej(oops('Could not reach the database. Check your internet connection.')); };
      document.head.appendChild(s);
    });
    return libReady;
  }
  async function sb() {
    await loadLib();
    if (!client) client = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);
    return client;
  }
  function chk(res) {
    if (res.error) {
      var m = res.error.message || String(res.error);
      if (/JWT|permission denied|row-level security|not authorized/i.test(m)) throw oops('You are not signed in as an admin, or your sign-in expired. Please sign in again.');
      throw oops(m);
    }
    return res.data;
  }

  var Live = {
    mode: 'live',
    async session() {
      var c = await sb(); var s = (await c.auth.getSession()).data.session;
      if (!s) return null;
      var ok = chk(await c.rpc('is_admin'));
      return ok ? { user: s.user.email } : null;
    },
    async signIn(username, password) {
      var c = await sb(); var u = str(username, 200).toLowerCase();
      var email = u.indexOf('@') > -1 ? u : u + '@' + C.ADMIN_EMAIL_DOMAIN;
      var r = await c.auth.signInWithPassword({ email: email, password: password || '' });
      if (r.error) throw oops('That username or password is not right.');
      if (!chk(await c.rpc('is_admin'))) { await c.auth.signOut(); throw oops('This account is not on the admin list.'); }
      return { user: email };
    },
    async signOut() { var c = await sb(); await c.auth.signOut(); },
    async resetDemo() {},

    async getSettings() { var c = await sb(); var r = chk(await c.from('settings').select('data').eq('id', 1).maybeSingle()); return mergeSettings(r ? r.data : {}); },
    async saveSettings(s) { var c = await sb(); chk(await c.from('settings').upsert({ id: 1, data: mergeSettings(s), updated_at: new Date().toISOString() })); },

    async listProducts(all) {
      var c = await sb(); var q = c.from('products').select('*').order('sort').order('created_at');
      if (!all) q = q.eq('visible', true);
      return chk(await q).map(fixProduct);
    },
    async saveProduct(p) {
      var c = await sb(); var row = normProduct(p); if (!row.id) delete row.id;
      return chk(await c.from('products').upsert(row).select().single());
    },
    async setStock(id, n) { var c = await sb(); chk(await c.from('products').update({ stock: Math.max(0, parseInt(n, 10) || 0) }).eq('id', id)); },
    async deleteProduct(id) { var c = await sb(); chk(await c.from('products').delete().eq('id', id)); },
    async moveProduct(id, dir) {
      var list = await Live.listProducts(true);
      var i = list.findIndex(function (x) { return x.id === id; }); var j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      var t = list[i]; list[i] = list[j]; list[j] = t;
      var c = await sb();
      for (var k = 0; k < list.length; k++) if (list[k].sort !== k) chk(await c.from('products').update({ sort: k }).eq('id', list[k].id));
    },

    async reorder(table, ids) {
      if (table !== 'products' && table !== 'polls') return;
      var c = await sb(); var rows = chk(await c.from(table).select('id, sort').order('sort').order('created_at'));
      rows.sort(function (a, b) { var i = ids.indexOf(a.id), j = ids.indexOf(b.id); return (i < 0 ? 1e6 : i) - (j < 0 ? 1e6 : j); });
      await Promise.all(rows.map(function (r, k) { return r.sort === k ? null : c.from(table).update({ sort: k }).eq('id', r.id).then(chk); }));
    },

    async listEvents() { var c = await sb(); return chk(await c.from('events').select('*').order('starts_on')); },
    async saveEvent(e) { var c = await sb(); var row = normEvent(e); if (!row.id) delete row.id; return chk(await c.from('events').upsert(row).select().single()); },
    async deleteEvent(id) {
      var c = await sb();
      chk(await c.from('responses').delete().eq('target_id', id));
      chk(await c.from('events').delete().eq('id', id));
    },

    async listPolls(all) {
      var c = await sb(); var q = c.from('polls').select('*').order('sort').order('created_at');
      if (!all) q = q.eq('open', true);
      return chk(await q);
    },
    async savePoll(p) { var c = await sb(); var row = normPoll(p); if (!row.id) delete row.id; return chk(await c.from('polls').upsert(row).select().single()); },
    async deletePoll(id) {
      var c = await sb();
      chk(await c.from('responses').delete().eq('target_id', id));
      chk(await c.from('polls').delete().eq('id', id));
    },

    async submitResponse(r) {
      var c = await sb();
      chk(await c.rpc('submit_response', { p_type: r.target_type, p_target: r.target_id, p_choice: r.choice || '', p_name: r.name || '',
        p_email: r.email || '', p_phone: r.phone || '', p_headcount: parseInt(r.headcount, 10) || 1, p_note: r.note || '' }));
      return true;
    },
    async slotCounts(pollId) {
      var c = await sb(); var rows = chk(await c.rpc('slot_counts', { p_poll: pollId })) || [];
      var out = {}; rows.forEach(function (r) { out[r.choice] = Number(r.n); }); return out;
    },
    async listResponses(type, id) {
      var c = await sb();
      return chk(await c.from('responses').select('*').eq('target_type', type).eq('target_id', id).order('created_at', { ascending: false }));
    },
    async deleteResponse(id) { var c = await sb(); chk(await c.from('responses').delete().eq('id', id)); },

    async submitMessage(m) {
      var c = await sb();
      var row = { kind: m.kind === 'contact' ? 'contact' : 'feedback', name: str(m.name, 100), email: str(m.email, 200), phone: str(m.phone, 40),
        rating: m.rating ? parseInt(m.rating, 10) : null, category: str(m.category, 50), message: str(m.message, 5000) };
      if (!row.message) throw oops('Please write a message.');
      chk(await c.from('messages').insert(row)); return true;
    },
    async listMessages(kind) { var c = await sb(); return chk(await c.from('messages').select('*').eq('kind', kind).order('created_at', { ascending: false })); },
    async deleteMessage(id) { var c = await sb(); chk(await c.from('messages').delete().eq('id', id)); },

    async placeOrder(items, buyer) {
      var c = await sb();
      var r = chk(await c.rpc('place_order', { p_items: items, p_name: buyer.name || '', p_email: buyer.email || '', p_phone: buyer.phone || '', p_note: buyer.note || '' }));
      r.total = Number(r.total); return r;
    },
    async placePreorder(r) {
      var c = await sb();
      var res = chk(await c.rpc('place_preorder', { p_id: r.id, p_size: r.size || '', p_qty: parseInt(r.qty, 10) || 0, p_name: r.name || '',
        p_email: r.email || '', p_phone: r.phone || '', p_custom: r.custom || '', p_note: r.note || '' }));
      res.total = Number(res.total); return res;
    },
    async listOrders() { var c = await sb(); return chk(await c.from('orders').select('*').order('id', { ascending: false })).map(function (o) { o.total = Number(o.total); return o; }); },
    async setOrderStatus(id, status) { var c = await sb(); chk(await c.from('orders').update({ status: status }).eq('id', id).neq('status', 'cancelled')); },
    async cancelOrder(id) { var c = await sb(); chk(await c.rpc('cancel_order', { p_id: id })); },
    async deleteOrder(id) { var c = await sb(); chk(await c.from('orders').delete().eq('id', id)); },

    async uploadPhoto(file) {
      var c = await sb(); var blob = await resizeImage(file, 1400, 0.82);
      var path = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      chk(await c.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
      return c.storage.from('photos').getPublicUrl(path).data.publicUrl;
    },

    async searchTabs(q) {
      q = str(q, 80); if (q.length < 3) return [];
      var c = await sb(); return (chk(await c.rpc('search_tabs', { q: q })) || []).map(function (t) { t.amount = Number(t.amount); return t; });
    },
    async listTabs() { var c = await sb(); return chk(await c.from('tabs').select('*').order('team').order('name')).map(function (t) { t.amount = Number(t.amount); return t; }); },
    async saveTabs(rows, replace) {
      var c = await sb(); var clean = rows.map(normTab).filter(function (t) { return t.name; }).map(function (t) { delete t.id; return t; });
      if (replace) chk(await c.from('tabs').delete().not('id', 'is', null));
      for (var i = 0; i < clean.length; i += 500) chk(await c.from('tabs').insert(clean.slice(i, i + 500)));
      return clean.length;
    },
    async saveTab(t) { var c = await sb(); var row = normTab(t); if (!row.name) throw oops('Please enter a name.'); if (!row.id) delete row.id; chk(await c.from('tabs').upsert(row)); },
    async deleteTab(id) { var c = await sb(); chk(await c.from('tabs').delete().eq('id', id)); }
  };

  /* ---------- shared display helpers ---------- */
  var HELMET = '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M18 44C16 16 50 6 50 6s34 10 32 38l-7 1C76 24 62 15 50 13 38 15 24 24 25 45z" fill="#C8102E"/>' +
    '<path d="M50 13c-3 0-5 1-5 1v24h10V14s-2-1-5-1z" fill="#9E0B23"/>' +
    '<path d="M27 46c0-15 10-25 23-25s23 10 23 25v22c0 9-5 15-13 19V68l-4-8h-12l-4 8v19c-8-4-13-10-13-19z" fill="#0B2A6B"/>' +
    '<path d="M33 49h13v6l-13-2zM54 49h13v4l-13 2z" fill="#fff"/>' +
    '<path d="M44 60h12l-2 27h-8z" fill="#071C4A"/></svg>';

  function safeImg(u) {
    u = String(u || '');
    if (/^https:\/\//i.test(u) || /^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(u)) return u;
    return '';
  }
  function safeLink(u) { u = String(u || '').trim(); return /^https:\/\//i.test(u) ? u : ''; }

  window.SB = Object.assign(LIVE ? Live : Demo, {
    isLive: LIVE,
    helmetSVG: HELMET,
    safeImg: safeImg,
    safeLink: safeLink,
    isEmail: isEmail,
    perChoice: perChoice,
    isUpcoming: isUpcoming,
    dateLabel: dateLabel,
    defaultSettings: function () { return clone(DEFAULT_SETTINGS); }
  });
})();

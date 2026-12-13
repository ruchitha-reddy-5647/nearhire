// NearHire - find and book nearby workers.
// Two modes:
//   DEMO  - no setup, data saved in this browser (localStorage). Open 2 windows to play both sides.
//   LIVE  - config.js has Supabase URL + key, data shared across phones in real time.
{
/* ---------------- 1. Settings & helpers ---------------- */
const CFG = window.NEARHIRE_CONFIG || {};
const LIVE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase);
// Login is kept per browser window/tab (sessionStorage), so one laptop can show customer + worker side by side
const sb = LIVE ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { storage: window.sessionStorage, persistSession: true } }) : null;

const HOME = { lat: 17.4486, lng: 78.3908, name: 'Madhapur, Hyderabad (demo area)' };
const SECTORS = { Electrician:'#ffd23f', Plumber:'#7cc6fe', Carpenter:'#e0a46a', Painter:'#f497c4', Mason:'#c9c2b6', Cleaning:'#9be7c4', Gardener:'#b5e48c', 'AC technician':'#a0c4ff', Driver:'#ffb38a', Cook:'#ffd6a5', Welder:'#d0b8ff' };
const SLOTS = [ {id:'morning',n:'Morning',t:'8 am–12 pm'}, {id:'afternoon',n:'Afternoon',t:'12–4 pm'}, {id:'evening',n:'Evening',t:'4–8 pm'} ];
// Bookings that still hold the slot: new request, counter-offer, or confirmed
const ACTIVE = b => b.status === 'pending' || b.status === 'countered' || b.status === 'accepted';
// Keep the last 10 digits of a phone number (Indian mobile)
const tel10 = p => String(p || '').replace(/\D/g, '').slice(-10);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const msg = e => (e && e.message) || String(e);
const initials = n => String(n || '?').split(' ').filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
const color = sec => SECTORS[sec] || '#ddd';

const today = new Date(); today.setHours(0, 0, 0, 0);
const DAYS = [...Array(7)].map((_, i) => {
  const d = new Date(today); d.setDate(d.getDate() + i);
  return { key: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
           label: (i == 0 ? 'Today, ' : i == 1 ? 'Tomorrow, ' : '') + d.toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short' }) };
});
const dayLabel = k => { const d = DAYS.find(x => x.key == k); if (d) return d.label; const p = String(k).split('-'); return p.length == 3 ? new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short' }) : k; };
const slotOf = id => SLOTS.find(s => s.id == id) || SLOTS[0];

// Distance in km between two {lat,lng} points (haversine formula)
const km = (a, b) => {
  const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

let toastT, installEvt = null;
const toast = m => { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', 3500); };

/* ---------------- 2. Sample workers (same as setup.sql) ---------------- */
const SEED = [
 ['Ravi Kumar','Electrician',['House wiring','Fan & light fitting','MCB / switchboard'],260,1.2,4.8,312,9,'Telugu, Hindi'],
 ['Salma Begum','Cleaning',['Deep cleaning','Kitchen cleaning','Bathroom cleaning'],180,0.8,4.9,540,6,'Urdu, Telugu'],
 ['Suresh Yadav','Plumber',['Leak repair','Tap & fitting','Pipeline work'],240,2.4,4.6,198,11,'Hindi, Telugu'],
 ['Anil Reddy','Carpenter',['Furniture repair','Modular kitchen','Door & lock fitting'],320,3.1,4.7,260,14,'Telugu, English'],
 ['Lakshmi Devi','Cook',['South Indian','North Indian','Party cooking'],220,1.9,4.8,410,8,'Telugu, Tamil'],
 ['Imran Shaikh','AC technician',['AC servicing','Gas refill','Installation'],350,4.2,4.5,175,7,'Hindi, Urdu'],
 ['Venkatesh N','Painter',['Interior painting','Texture walls','Waterproofing'],230,5.6,4.4,132,12,'Telugu, Kannada'],
 ['Raju Naik','Mason',['Brickwork','Tiling','Plastering'],210,6.3,4.6,220,15,'Telugu, Hindi'],
 ['Priya Sharma','Gardener',['Lawn care','Plant care','Terrace garden'],170,2.8,4.7,96,5,'Hindi, English'],
 ['Mohan Lal','Driver',['Car driving','Outstation trips','Airport drop'],200,3.7,4.6,380,10,'Hindi, Telugu'],
 ['Kiran Goud','Welder',['Gate & grill work','Arc welding','Fabrication'],300,7.9,4.3,88,9,'Telugu'],
 ['Farhan Ali','Electrician',['Inverter setup','House wiring','CCTV fitting'],290,4.9,4.7,150,6,'Urdu, Hindi, English'],
 ['Sunita Bai','Cleaning',['Sofa cleaning','Deep cleaning','Move-out cleaning'],200,3.3,4.5,265,4,'Hindi, Marathi'],
 ['Ganesh P','Plumber',['Bathroom fitting','Water tank cleaning','Leak repair'],220,8.6,4.4,140,8,'Telugu'],
 ['Joseph Thomas','Carpenter',['Wardrobes','Polishing','Furniture repair'],340,9.4,4.9,305,18,'Malayalam, English'],
 ['Srinivas Rao','Painter',['Exterior painting','Interior painting','Wood polish'],250,11.2,4.6,190,13,'Telugu, English'],
 ['Bhavani K','Cook',['Tiffin & breakfast','Diet meals','South Indian'],190,0.6,4.7,233,7,'Telugu'],
 ['Arjun Singh','Mason',['Tiling','Granite fitting','Repair work'],240,12.8,4.5,118,10,'Hindi, Punjabi'],
 ['Nagaraju M','AC technician',['AC servicing','Fridge repair','Washing machine'],280,2.1,4.4,160,6,'Telugu, Hindi'],
 ['Deepa R','Gardener',['Landscaping','Plant care','Pest control (organic)'],210,6.8,4.8,74,9,'Telugu, Kannada']
];
// Suggested skills per sector, for the worker profile form
const SKILLS = {};
SEED.forEach(a => { SKILLS[a[1]] = [...new Set([...(SKILLS[a[1]] || []), ...a[2]])]; });
// Place a seed worker d km from HOME at a fixed angle
const place = (d, i) => ({ lat: HOME.lat + d / 111 * Math.sin(i * 2.4), lng: HOME.lng + d / (111 * Math.cos(HOME.lat * Math.PI / 180)) * Math.cos(i * 2.4) });

/* ---------------- 3. Demo storage (used when Supabase is not configured) ---------------- */
const DK = 'nearhire.demo.v2', SK = 'nearhire.session';
let cache = null, memSess = '';
function seedDemo() {
  return {
    users: [ { id:'u-priya', email:'priya@demo.in', pw:'demo123', name:'Priya', role:'customer', phone:'9876555501' },
             { id:'u-suresh', email:'suresh@demo.in', pw:'demo123', name:'Suresh Yadav', role:'worker', phone:'9876555502' } ],
    workers: SEED.map((a, i) => ({ id:'w' + i, user_id: i == 2 ? 'u-suresh' : null, name:a[0], sector:a[1], skills:a[2], rate:a[3], ...place(a[4], i), rating:a[5], jobs:a[6], experience:a[7], languages:a[8], verified: i % 3 != 1 })),
    bookings: []
  };
}
function db() {
  try { const d = JSON.parse(localStorage.getItem(DK)); if (d && d.workers) return cache = d; } catch (e) {}
  return cache || (cache = seedDemo());
}
function commit(d) { cache = d; try { localStorage.setItem(DK, JSON.stringify(d)); } catch (e) {} }
// The login is kept per browser TAB, so two windows can be two different people.
const getSess = () => { try { return sessionStorage.getItem(SK) || ''; } catch (e) { return memSess; } };
const setSess = v => { memSess = v; try { sessionStorage.setItem(SK, v); } catch (e) {} };

/* ---------------- 4. Data layer: one function per action, for both modes ---------------- */
const api = {
  async me() {
    if (LIVE) {
      const { data } = await sb.auth.getSession();
      const u = data.session && data.session.user;
      if (!u) return null;
      const { data: p } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
      return p ? { id:u.id, name:p.name, role:p.role, email:u.email } : { id:u.id, name:u.email, role:'customer', email:u.email };
    }
    const u = db().users.find(x => x.id == getSess());
    return u ? { id:u.id, name:u.name, role:u.role, email:u.email } : null;
  },
  async signUp({ name, email, pw, role, phone }) {
    if (LIVE) {
      const { data, error } = await sb.auth.signUp({ email, password: pw });
      if (error) throw error;
      if (!data.session) throw new Error('Account created, but Supabase is asking for email confirmation. In Supabase go to Authentication → Sign In / Providers → Email, turn OFF "Confirm email", then log in.');
      const { error: e2 } = await sb.from('profiles').insert({ id: data.user.id, name, role });
      if (e2) throw e2;
      try { await api.savePhone(phone, { id: data.user.id }); } catch (e) {}
      return;
    }
    const d = db();
    if (d.users.some(u => u.email == email)) throw new Error('That email is already registered. Log in instead.');
    const id = 'u' + Date.now();
    d.users.push({ id, email, pw, name, role, phone }); commit(d); setSess(id);
  },
  // My own phone number (private; only shared with the other person after a booking is confirmed)
  async myPhone(me) {
    if (LIVE) { const { data } = await sb.from('phones').select('phone').eq('user_id', me.id).maybeSingle(); return data ? data.phone : ''; }
    const u = db().users.find(x => x.id == me.id); return (u && u.phone) || '';
  },
  async savePhone(phone, me) {
    if (LIVE) { const { error } = await sb.from('phones').upsert({ user_id: me.id, phone }); if (error) throw error; return; }
    const d = db(), u = d.users.find(x => x.id == me.id); if (u) { u.phone = phone; commit(d); }
  },
  // The other person's phone for a confirmed booking (empty if not allowed)
  async contact(b, me) {
    if (LIVE) { const { data } = await sb.rpc('booking_contact', { bid: b.id }); return data || ''; }
    if (b.status != 'accepted' && b.status != 'completed') return '';
    const d = db(), w = d.workers.find(x => x.id == b.worker_id);
    const other = d.users.find(u => u.id == (b.customer_id == me.id ? w && w.user_id : b.customer_id));
    return (other && other.phone) || '';
  },
  // Customer marks the job done and rates the worker (1-5 stars)
  async rate(id, stars, review) {
    if (LIVE) { const { error } = await sb.rpc('rate_booking', { bid: id, s: stars, r: review }); if (error) throw error; return; }
    const d = db(), b = d.bookings.find(x => x.id == id); if (!b || b.status != 'accepted') throw new Error('Only a confirmed booking can be rated.');
    Object.assign(b, { status: 'completed', stars, review: review.slice(0, 300) });
    const w = d.workers.find(x => x.id == b.worker_id);
    if (w) { w.rating = Math.round(((w.rating || 0) * (w.jobs || 0) + stars) / ((w.jobs || 0) + 1) * 10) / 10; w.jobs = (w.jobs || 0) + 1; }
    commit(d);
  },
  async signIn(email, pw) {
    if (LIVE) { const { error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; return; }
    const u = db().users.find(x => x.email == email && x.pw == pw);
    if (!u) throw new Error('Wrong email or password.');
    setSess(u.id);
  },
  async signOut() { if (LIVE) await sb.auth.signOut(); else setSess(''); },
  async workers() {
    if (LIVE) { const { data, error } = await sb.from('workers').select('*'); if (error) throw error; return data || []; }
    return db().workers;
  },
  async saveWorker(w, me) {
    if (LIVE) {
      const row = { name:w.name, sector:w.sector, skills:w.skills, rate:w.rate, experience:w.experience, languages:w.languages, lat:w.lat, lng:w.lng, user_id:me.id };
      const { error } = w.id ? await sb.from('workers').update(row).eq('id', w.id) : await sb.from('workers').insert(row);
      if (error) throw error;
      return;
    }
    const d = db();
    const ex = w.id && d.workers.find(x => x.id == w.id);
    if (ex) Object.assign(ex, w); else d.workers.push({ ...w, id:'w' + Date.now(), user_id:me.id, rating:0, jobs:0, verified:false });
    commit(d);
  },
  // Bookings I'm part of (as customer or as worker)
  async bookings(me) {
    if (LIVE) { const { data, error } = await sb.from('bookings').select('*').order('date'); if (error) throw error; return data || []; }
    const d = db(), mine = new Set(d.workers.filter(w => w.user_id == me.id).map(w => w.id));
    return d.bookings.filter(b => b.customer_id == me.id || mine.has(b.worker_id));
  },
  // Every slot that is already taken (by anyone) - used to show who is free
  async taken() {
    if (LIVE) { const { data, error } = await sb.rpc('taken_slots'); if (error) throw error; return data || []; }
    return db().bookings.filter(ACTIVE).map(b => ({ worker_id:b.worker_id, date:b.date, slot:b.slot }));
  },
  async book(b, me) {
    const clash = 'Someone just booked that slot. Please pick another one.';
    if (LIVE) {
      const { error } = await sb.from('bookings').insert(b);
      if (error) { if (error.code == '23505') throw new Error(clash); throw error; }
      return;
    }
    const d = db();
    if (d.bookings.some(x => x.worker_id == b.worker_id && x.date == b.date && x.slot == b.slot && ACTIVE(x))) throw new Error(clash);
    d.bookings.push({ ...b, id:'b' + Date.now(), customer_id:me.id, status:'pending', created_at:new Date().toISOString() });
    commit(d);
  },
  // Change a booking: e.g. { status:'accepted' } or { status:'countered', counter_offer:260 }
  async update(id, fields) {
    if (LIVE) { const { error } = await sb.from('bookings').update(fields).eq('id', id); if (error) throw error; return; }
    const d = db(), b = d.bookings.find(x => x.id == id);
    if (b) { Object.assign(b, fields); commit(d); }
  },
  // Call cb whenever bookings change (another phone / another window)
  listen(cb) {
    if (LIVE) { sb.channel('bookings-feed').on('postgres_changes', { event:'*', schema:'public', table:'bookings' }, cb).subscribe(); return; }
    addEventListener('storage', e => { if (e.key == DK) { cache = null; cb(); } });
  }
};

/* ---------------- 5. App state ---------------- */
const st = {
  me:null, view:'auth', am:'in', workers:[], bk:[], taken:[], busy:false,
  q:'', sec:new Set(), wage:700, dist:10, date:DAYS[0].key, slot:'afternoon', onlyFree:true, sort:'dist', hl:null,
  here:{ lat:HOME.lat, lng:HOME.lng }, hereName:HOME.name,
  wLoc:null,
  myPhone:'', contacts:{}, counterFor:null, rateFor:null, stars:0,
  mapFor:null, trip:null
};
const myWorker = () => st.me && st.workers.find(w => w.user_id == st.me.id);
const workerById = id => st.workers.find(w => w.id == id);
const isFree = (w, dk, sl) => !st.taken.some(t => t.worker_id == w.id && t.date == dk && t.slot == sl);

async function refresh() {
  try {
    const [w, b, t] = await Promise.all([api.workers(), st.me ? api.bookings(st.me) : [], api.taken()]);
    st.workers = w; st.bk = b; st.taken = t;
    // Phone numbers for confirmed bookings (for the Call / WhatsApp buttons)
    const need = b.filter(x => x.status == 'accepted' || x.status == 'completed');
    const phones = await Promise.all(need.map(x => api.contact(x, st.me).catch(() => '')));
    st.contacts = {}; need.forEach((x, i) => { if (phones[i]) st.contacts[x.id] = phones[i]; });
  } catch (e) { toast('Could not load data: ' + msg(e)); }
  render();
}

/* ---------------- 6. Screens ---------------- */
function render() {
  renderNav();
  const v = st.view;
  $('view').innerHTML = v == 'auth' ? vAuth() : v == 'find' ? vFind() : v == 'mine' ? vMine() : v == 'jobs' ? vJobs() : vProfile();
  if (v == 'find') fillResults();
  if (v == 'mine' || v == 'jobs') drawBookingMaps();
}

function renderNav() {
  const me = st.me, n = $('nav'), inst = installEvt ? `<button data-act="install">Install app</button>` : '';
  if (!me) { n.innerHTML = inst; return; }
  const items = me.role == 'worker'
    ? [['jobs', 'Job requests' + cnt(st.bk.filter(b => b.status == 'pending').length)], ['profile', 'My profile']]
    : [['find', 'Find workers'], ['mine', 'My bookings' + cnt(st.bk.filter(b => b.status == 'countered' || b.status == 'accepted').length)]];
  n.innerHTML = `<span class="who">${esc(me.name)} · ${me.role}</span>` +
    items.map(([k, t]) => `<button data-go="${k}" aria-pressed="${st.view == k}">${t}</button>`).join('') +
    inst + `<button data-act="logout">Log out</button>`;
}
const cnt = n => n ? ` (${n})` : '';

function vAuth() {
  const up = st.am == 'up';
  return `<section class="hero"><div><h1>Book skilled workers near you, by the hour</h1>
    <p>Electricians, plumbers, cooks, cleaners and more. See who is free in your time slot, offer your wage, and book in a minute. Workers get jobs nearby without a middleman.</p></div></section>
  <main class="one"><div class="box auth">
    <div class="seg"><button data-am="in" aria-pressed="${!up}">Log in</button><button data-am="up" aria-pressed="${up}">Sign up</button></div>
    <form id="af">
      ${up ? `<label for="aName">Your name</label><input id="aName" class="f" required autocomplete="name">
        <label for="aPhone">Mobile number <span class="note">(shared only after a booking is confirmed)</span></label><input id="aPhone" class="f" type="tel" inputmode="tel" required autocomplete="tel" placeholder="98765 43210">` : ''}
      <label for="aEmail">Email</label><input id="aEmail" class="f" type="email" required autocomplete="email">
      <label for="aPw">Password</label><input id="aPw" class="f" type="password" minlength="6" required autocomplete="${up ? 'new-password' : 'current-password'}">
      ${up ? `<label>I want to</label><div class="roles">
        <label><input type="radio" name="role" value="customer" checked> Hire workers</label>
        <label><input type="radio" name="role" value="worker"> Find work</label></div>` : ''}
      <p class="err" id="aErr"></p>
      <button class="btn" style="width:100%">${up ? 'Create account' : 'Log in'}</button>
    </form>
    ${LIVE ? '' : `<p class="note">Demo logins, one per window:</p><div class="quick">
      <button class="btn g" data-demo="priya">Priya (customer)</button><button class="btn g" data-demo="suresh">Suresh (plumber)</button></div>`}
  </div></main>`;
}

function filtered() {
  const q = st.q.trim().toLowerCase();
  return st.workers
    .map(w => ({ ...w, dist: Math.round(km(st.here, w) * 10) / 10 }))
    .filter(w => (!st.sec.size || st.sec.has(w.sector)) && w.rate <= st.wage && w.dist <= st.dist
      && (!q || (w.name + ' ' + w.sector + ' ' + (w.skills || []).join(' ')).toLowerCase().includes(q))
      && (!st.onlyFree || isFree(w, st.date, st.slot))
      && w.user_id != st.me.id)
    .sort((a, b) => st.sort == 'rate' ? a.rate - b.rate : st.sort == 'rating' ? b.rating - a.rating : a.dist - b.dist);
}

// Fills only the results part of the Find screen (so sliders/search keep working while you drag/type)
function fillResults() {
  const L = filtered(), sl = slotOf(st.slot), q = st.q.trim().toLowerCase(), day = dayLabel(st.date).split(',')[0].toLowerCase();
  st.list = L;
  $('wageV').textContent = '₹' + st.wage + '/hr';
  $('distV').textContent = st.dist + ' km';
  $('count').textContent = `${L.length} worker${L.length == 1 ? '' : 's'} ${st.onlyFree ? 'free ' + day + ' ' + sl.n.toLowerCase() : 'nearby'}`;
  $('list').innerHTML = L.length ? L.map(w => {
    const f = isFree(w, st.date, st.slot);
    return `<article class="card${st.hl == w.id ? ' hl' : ''}" id="c-${esc(w.id)}">
      <div class="av" style="background:${color(w.sector)}">${esc(initials(w.name))}</div>
      <div><h3>${esc(w.name)}</h3>
        <div class="meta"><span>${esc(w.sector)}</span><span>${w.dist} km away</span>${w.jobs ? `<span>★ ${esc(w.rating)} (${esc(w.jobs)} jobs)</span>` : '<span>New on NearHire</span>'}<span>${esc(w.experience)} yrs exp</span>${w.languages ? `<span>${esc(w.languages)}</span>` : ''}${w.verified ? '<span class="ver">✓ ID verified</span>' : ''}</div>
        <div class="tags">${(w.skills || []).map(s => `<span class="tag${q && s.toLowerCase().includes(q) ? ' m' : ''}">${esc(s)}</span>`).join('')}</div>
        <p class="${f ? 'free' : 'busy'}">${f ? '● Free' : 'Booked'} ${esc(day)}, ${sl.n.toLowerCase()} (${sl.t})</p>
      </div>
      <div class="price"><div><b>₹${esc(w.rate)}</b><span>per hour</span></div><button class="btn" data-book="${esc(w.id)}">Book</button></div>
    </article>`;
  }).join('') : `<div class="empty"><b>No one matches yet.</b><br>Try another slot, a higher wage or a wider distance.</div>`;
  drawFindMap();
}

function vFind() {
  const day = dayLabel(st.date).split(',')[0].toLowerCase();
  return `<section class="hero"><div>
    <h1>Who can work for you ${esc(day)}?</h1>
    <div class="q"><input id="q" type="search" value="${esc(st.q)}" placeholder="Search a skill or name: wiring, tiling, deep cleaning…" aria-label="Search workers">
    <select id="sort" aria-label="Sort by">${[['dist','Nearest first'],['rate','Lowest wage'],['rating','Top rated']].map(([v, t]) => `<option value="${v}"${st.sort == v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
  </div></section>
  <main>
    <aside>
      <div class="box"><h2>When do you need them?</h2>
        <label for="date">Date</label>
        <select id="date" class="f">${DAYS.map(d => `<option value="${d.key}"${d.key == st.date ? ' selected' : ''}>${d.label}</option>`).join('')}</select>
        <label>Time slot</label>
        <div class="slots">${SLOTS.map(s => `<button class="chip" data-sl="${s.id}" aria-pressed="${st.slot == s.id}">${s.n}<small>${s.t}</small></button>`).join('')}</div>
        <label class="inl"><input type="checkbox" id="onlyFree"${st.onlyFree ? ' checked' : ''}> Only show workers free then</label>
      </div>
      <div class="box"><h2>Sector</h2>
        <div class="chips">${Object.keys(SECTORS).map(s => `<button class="chip" data-s="${esc(s)}" aria-pressed="${st.sec.has(s)}">${esc(s)}</button>`).join('')}</div>
        <label for="wage">Your max wage <span class="val" id="wageV">₹${st.wage}/hr</span></label>
        <input id="wage" type="range" min="100" max="700" step="10" value="${st.wage}">
        <label for="dist">Within distance <span class="val" id="distV">${st.dist} km</span></label>
        <input id="dist" type="range" min="1" max="25" step="1" value="${st.dist}">
      </div>
      <div class="box"><h2>Where is the work?</h2>
        <p style="margin:0">Job location: <b id="hereName">${esc(st.hereName)}</b></p>
        <div class="srch"><input id="addrQ" class="f" maxlength="200" autocomplete="street-address" placeholder="Type an address or landmark" value="${esc(st.addrQ || '')}" aria-label="Address or landmark"><button class="btn k" data-act="findaddr">Find</button></div>
        <p class="note">Or tap the map, or drag the orange pin to the exact place. Workers get directions to it.</p>
        <button class="link" data-act="gps">Use my current location</button>${st.here.lat != HOME.lat ? ` · <button class="link" data-act="home">Back to demo area</button>` : ''}
      </div>
    </aside>
    <section>
      <div id="fmap" class="ph mapbox">Loading map…</div>
      <div class="bar" style="margin-top:14px"><h2 id="count"></h2></div>
      <div class="list" id="list"></div>
    </section>
  </main>`;
}

/* ---------------- Maps (Leaflet + OpenStreetMap, free, no key needed) ---------------- */
// Each map is created once and kept, then moved into its placeholder every time the screen is redrawn.
const maps = {};
function useMap(phId, key, height, onCreate) {
  if (!window.L) { const ph = $(phId); if (ph) ph.textContent = 'The map could not load. Check your internet connection.'; return null; }
  let m = maps[key];
  const ph = $(phId);
  if (ph && ph.classList.contains('ph')) {
    if (!m) { const el = document.createElement('div'); el.className = 'lmap'; m = maps[key] = { el, fitted:false }; }
    m.el.style.height = height;
    ph.replaceWith(m.el);
    if (!m.map) {
      m.map = L.map(m.el, { scrollWheelZoom:false, zoomSnap:0.5 }).setView([HOME.lat, HOME.lng], 13);
      // Esri World Street Map tiles: free to use with attribution, no key, work from a file and from the website
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom:19, attribution:'Tiles © Esri, HERE, Garmin, © OpenStreetMap contributors' }).addTo(m.map);
      m.layer = L.layerGroup().addTo(m.map);
      if (onCreate) onCreate(m.map);
    } else m.map.invalidateSize();
  }
  return m && m.map && document.body.contains(m.el) ? m : null;
}
// A round map marker with initials (no image files needed)
const pin = (label, bg, cls) => L.divIcon({ className:'pin ' + (cls || ''), html:`<span style="background:${bg}">${esc(label)}</span>`, iconSize:[38, 38], iconAnchor:[19, 19], popupAnchor:[0, -18] });

function setHere(p, name) {
  st.here = { lat:p.lat, lng:p.lng }; st.hereName = name || 'pinned on the map'; st.pinSet = true;
  const n = $('hereName'); if (n) n.textContent = st.hereName;
  fillResults();
}

// Address search: turns a typed address or landmark into a map position.
// Free services, no key, tried in order: Esri World Geocoder (same provider as the map tiles, prefers places
// near the current pin), then Photon, then OpenStreetMap Nominatim. Each gets 6 seconds, so one slow or
// broken service never freezes the search.
// Full addresses like "Flat 302, Sai Residency, near Image Hospital" often fail, so it retries with the
// first part dropped each time, ending with just the landmark.
const getJSON = url => fetch(url, window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(6000) } : {}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
async function geocode(text) {
  const parts = text.split(',').map(s => s.replace(/^\s*(near|opp\.?|opposite|beside|behind|next to)\s+/i, '').trim()).filter(Boolean);
  const tries = [];
  for (let i = 0; i < parts.length && tries.length < 3; i++) tries.push(parts.slice(i).join(', '));
  if (!tries.length) return null;
  const near = f => km(st.here, { lat:f.geometry.coordinates[1], lng:f.geometry.coordinates[0] });
  for (const q of tries) {
    try {
      const r = await getJSON(`https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&maxLocations=1&countryCode=IND&outFields=PlaceName,Place_addr&location=${st.here.lng},${st.here.lat}&SingleLine=${encodeURIComponent(q)}`);
      const c = (r.candidates || [])[0];
      if (c && c.score >= 75) { const a = c.attributes || {}; return { lat:c.location.y, lng:c.location.x, label:[a.PlaceName, a.Place_addr || c.address].filter(Boolean).join(', ').split(',').map(s => s.trim()).filter((s, i, all) => s && all.indexOf(s) == i).slice(0, 3).join(', ') }; }
    } catch (e) {}
    try {
      const r = await getJSON(`https://photon.komoot.io/api/?limit=5&lat=${st.here.lat}&lon=${st.here.lng}&q=${encodeURIComponent(q)}`);
      const inIndia = (r.features || []).filter(f => f.properties.countrycode == 'IN');
      const f = inIndia.find(f => near(f) < 40) || inIndia[0];
      if (f) { const p = f.properties; return { lat:f.geometry.coordinates[1], lng:f.geometry.coordinates[0], label:[p.name, p.street, p.locality || p.district, p.city].filter(Boolean).slice(0, 3).join(', ') }; }
    } catch (e) {}
    try {
      const r = await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`);
      if (r[0]) return { lat:+r[0].lat, lng:+r[0].lon, label:r[0].display_name.split(',').slice(0, 3).join(',') };
    } catch (e) {}
  }
  return null;
}
// Move the job pin to a found place or GPS position, on the find screen and in the booking form
function placeJob(p, label) {
  st.here = { lat:p.lat, lng:p.lng }; st.hereName = label; st.pinSet = true;
  if (maps.find) maps.find.fitted = false;
  if ($('dlg').open) {
    $('bWhere').textContent = whereText();
    if (st.view == 'find') { const n = $('hereName'); if (n) n.textContent = label; fillResults(); }
  }
  else render();
}
// The "pin placed" tip shows once. After that (or once a booking is sent) the pin and the
// "Job location" text just update, without a pop-up every time.
async function findAddress(text, btn) {
  text = (text || '').trim();
  if (text.length < 3) return toast('Type an address or landmark first.');
  const label = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = 'Finding…'; }
  const p = await geocode(text);
  if (btn) { btn.disabled = false; btn.textContent = label; }
  if (!p) return toast('Could not find that address. Try a nearby landmark or area name, or tap the map.');
  st.addrQ = text;
  placeJob(p, p.label);
  if (!st.pinTipShown) { st.pinTipShown = true; toast('Pin placed at ' + p.label + '. Drag it if it is not exact.'); }
  return p;
}
function whereText() {
  return `Job location: ${st.hereName} (${km(st.here, cur).toFixed(1)} km from ${cur.name.split(' ')[0]}). Not right? Use the buttons above, or drag the pin on the map.`;
}

// Find screen: workers as pins, you (the job location) as a draggable orange pin
function drawFindMap() {
  const m = useMap('fmap', 'find', 'clamp(260px,45vh,420px)', map => {
    map.on('click', e => setHere(e.latlng));
    map.on('popupopen', e => { const b = e.popup.getElement().querySelector('[data-book]'); if (b) b.onclick = () => openBook(b.dataset.book); });
  });
  if (!m) return;
  m.layer.clearLayers();
  const here = [st.here.lat, st.here.lng];
  const ring = L.circle(here, { radius: st.dist * 1000, color:'#ff5a1f', weight:1.5, fillOpacity:.06 }).addTo(m.layer);
  L.marker(here, { draggable:true, zIndexOffset:1000, icon: pin('Job', '#ff5a1f', 'you') }).addTo(m.layer)
    .bindTooltip('Job location: drag me').on('dragend', e => setHere(e.target.getLatLng()));
  st.list.forEach(w => {
    L.marker([w.lat, w.lng], { icon: pin(initials(w.name), color(w.sector)) }).addTo(m.layer)
      .bindPopup(`<b>${esc(w.name)}</b><br>${esc(w.sector)} · ${w.dist} km · ₹${esc(w.rate)}/hr<br>${w.jobs ? '★ ' + esc(w.rating) : 'New'}<br><button class="btn" style="margin-top:8px;min-height:36px;padding:6px 14px" data-book="${esc(w.id)}">Book</button>`);
  });
  if (!m.fitted) { m.map.fitBounds(ring.getBounds(), { padding:[10, 10] }); m.fitted = true; }
}

/* Road routes from OSRM (free open-source routing on OpenStreetMap roads, no key).
   Each route is fetched once and remembered; if the service is down we fall back to a straight dotted line. */
const routes = {};
const TRAFFIC = 1.5; // OSRM assumes empty roads; city traffic is slower
function route(a, b) {
  const k = [a[0], a[1], b[0], b[1]].map(x => (+x).toFixed(4)).join(',');
  if (!routes[k]) {
    const o = routes[k] = { r:null };
    o.p = fetch(`https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`)
      .then(res => res.json())
      .then(j => { const x = j.routes && j.routes[0]; if (!x) return null; return o.r = { pts: x.geometry.coordinates.map(c => [c[1], c[0]]), km: x.distance / 1000, min: x.duration / 60 * TRAFFIC }; })
      .catch(() => null)
      .then(r => { if (r && (st.view == 'mine' || st.view == 'jobs') && !formOpen() && !$('dlg').open) render(); return r; });
  }
  return routes[k];
}
// The point a fraction f (0 to 1) of the way along a route
function along(pts, f) {
  const seg = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const d = km({ lat:pts[i - 1][0], lng:pts[i - 1][1] }, { lat:pts[i][0], lng:pts[i][1] }); seg.push(d); tot += d; }
  let t = f * tot;
  for (let i = 0; i < seg.length; i++) {
    if (t <= seg[i]) { const g = seg[i] ? t / seg[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * g, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * g]; }
    t -= seg[i];
  }
  return pts[pts.length - 1];
}

// Booking card map: job location, the worker, and the road route between them
function drawBookingMaps() {
  st.bk.forEach(b => {
    if (!$('bmap-' + b.id)) return;
    const m = useMap('bmap-' + b.id, 'b' + b.id, '260px'); if (!m) return;
    m.layer.clearLayers();
    const w = workerById(b.worker_id) || {}, live = b.worker_lat != null;
    const job = b.job_lat != null ? [b.job_lat, b.job_lng] : null;
    const wp = live ? [b.worker_lat, b.worker_lng] : (w.lat != null ? [w.lat, w.lng] : null);
    let fit = [job, wp].filter(Boolean);
    if (job && wp) {
      const r = route(wp, job).r;
      if (r) { L.polyline(r.pts, { color:'#ff5a1f', weight:5, opacity:.9 }).addTo(m.layer); fit = r.pts; }
      else L.polyline([wp, job], { color:'#151515', weight:2, dashArray:'6 6' }).addTo(m.layer);
    }
    if (job) L.marker(job, { icon: pin('Job', '#ff5a1f', 'you') }).addTo(m.layer).bindTooltip(b.job_address || 'Job location');
    if (wp) L.marker(wp, { icon: pin(initials(w.name), color(w.sector), live && b.tracking ? 'live' : '') }).addTo(m.layer).bindTooltip(live ? (b.tracking ? 'Live location' : 'Last shared location') : 'Usual work area');
    if (fit.length && (!m.fitted || b.tracking)) { m.map.fitBounds(fit, { padding:[30, 30], maxZoom:16, animate:false }); m.fitted = true; }
  });
}

// "Suresh is 2.1 km away by road · about 7 min" for the customer
function tripLine(b, w) {
  if (b.worker_lat == null || b.job_lat == null) return '';
  const wp = [b.worker_lat, b.worker_lng], job = [b.job_lat, b.job_lng];
  const straight = km({ lat:wp[0], lng:wp[1] }, { lat:job[0], lng:job[1] }), first = String(w.name || 'Worker').split(' ')[0];
  const r = straight >= 0.15 ? route(wp, job).r : null;
  const d = r ? r.km : straight, how = r ? ' by road' : '';
  const eta = Math.max(1, Math.round(r ? r.min : straight / 20 * 60)); // fallback: about 20 km/h in city traffic
  const ago = b.worker_loc_at ? Math.max(0, Math.round((Date.now() - new Date(b.worker_loc_at)) / 1000)) : null;
  const when = ago == null ? '' : ago < 60 ? ` · updated ${ago} s ago` : ` · updated ${Math.round(ago / 60)} min ago`;
  const self = w.self;
  if (straight < 0.15) return `<p class="trip">${self ? 'You have arrived' : esc(first) + ' has arrived'}${when}</p>`;
  if (!b.tracking) return `<p class="trip off">Last shared location: ${d.toFixed(1)} km${how} from the job${when}</p>`;
  return self
    ? `<p class="trip">Sharing live location: <b>${d.toFixed(1)} km</b>${how} to the job, about <b>${eta} min</b>${when}</p>`
    : `<p class="trip">${esc(first)} is on the way: <b>${d.toFixed(1)} km</b>${how}, about <b>${eta} min</b>${when}</p>`;
}

/* Worker trip: share live location (real GPS) or a simulated drive for the demo */
async function startTrip(b, simulate) {
  stopTrip(false);
  // Live mode: the realtime feed redraws both screens. Demo mode: redraw this screen ourselves.
  const send = (lat, lng) => api.update(b.id, { worker_lat:lat, worker_lng:lng, worker_loc_at:new Date().toISOString(), tracking:true })
    .then(() => { if (!LIVE && !formOpen()) refresh(); }).catch(e => toast(msg(e)));
  if (simulate) {
    const w = myWorker() || HOME, to = b.job_lat != null ? [b.job_lat, b.job_lng] : [HOME.lat, HOME.lng], from = [w.lat, w.lng];
    toast('Finding the road route…');
    const r = await route(from, to).p;               // drive along real roads if we have a route
    const path = r ? r.pts : [from, to];
    let i = 0; const n = 15;
    const tick = () => {
      const p = along(path, i / n); send(p[0], p[1]);
      if (i++ >= n) { stopTrip(false); toast('Arrived at the job (simulated trip)'); }
    };
    st.trip = { id:b.id, timer:setInterval(tick, 4000) }; tick();
    toast(`Simulated trip started: ${r ? r.km.toFixed(1) + ' km by road, ' : ''}your pin reaches the job in about 1 minute`);
  } else {
    if (!navigator.geolocation) return toast('Location is not available on this device. Try the simulated trip.');
    let last = 0;
    st.trip = { id:b.id, watch: navigator.geolocation.watchPosition(p => {
      if (Date.now() - last < 8000) return; last = Date.now(); send(p.coords.latitude, p.coords.longitude);
    }, () => { toast('Could not get your location. Allow location access, or use the simulated trip.'); stopTrip(false); }, { enableHighAccuracy:true, maximumAge:5000 }) };
    toast('Sharing your live location with the customer');
  }
  st.mapFor = b.id; render();
}
function stopTrip(save) {
  if (!st.trip) return;
  const id = st.trip.id;
  if (st.trip.watch != null) navigator.geolocation.clearWatch(st.trip.watch);
  if (st.trip.timer) clearInterval(st.trip.timer);
  st.trip = null;
  api.update(id, { tracking:false }).then(() => { if (!LIVE && st.me) refresh(); }).catch(() => {});
  if (save !== false) toast('Stopped sharing your location');
  render();
}

// Call + WhatsApp buttons, shown only for confirmed bookings
function contactBtns(b) {
  const p = tel10(st.contacts[b.id]);
  if (p.length != 10) return `<span class="note" style="margin:0">Phone number not added yet</span>`;
  return `<a class="btn k" href="tel:+91${p}">Call ${p.slice(0, 5)} ${p.slice(5)}</a><a class="btn g" href="https://wa.me/91${p}" target="_blank" rel="noopener">WhatsApp</a>`;
}
const starText = n => '★'.repeat(n) + '☆'.repeat(5 - n);

function bookingRow(b, side) {
  const w = workerById(b.worker_id) || { name:'Worker', sector:'' }, s = slotOf(b.slot), id = esc(b.id);
  const first = String(side == 'customer' ? w.name : (b.customer_name || 'Customer')).split(' ')[0];
  const who = side == 'customer' ? `<b>${esc(w.name)}</b> · ${esc(w.sector)}` : `<b>${esc(b.customer_name || 'Customer')}</b>`;
  const rate = b.status == 'countered' ? +b.counter_offer : +b.offer;
  const priceTxt = b.status == 'countered'
    ? `<s>₹${esc(b.offer)}</s> → <b>₹${esc(b.counter_offer)}/hr</b>`
    : `₹${esc(b.offer)}/hr`;
  const cancel = `<button class="btn g" data-st="cancelled" data-id="${id}">Cancel</button>`;
  let btns = '', more = '';

  const hasLoc = b.job_lat != null;
  const showMap = ACTIVE(b) && (st.mapFor == b.id || (b.status == 'accepted' && b.tracking));
  const mapBtn = hasLoc && ACTIVE(b) ? `<button class="btn g" data-map="${id}">${showMap ? 'Hide map' : side == 'customer' && b.tracking ? 'Track ' + esc(first) : 'Map'}</button>` : '';
  const dirBtn = hasLoc ? `<a class="btn k" href="https://www.google.com/maps/dir/?api=1&destination=${b.job_lat},${b.job_lng}" target="_blank" rel="noopener">Directions</a>` : '';
  const onTrip = st.trip && st.trip.id == b.id;

  if (side == 'worker') {
    if (b.status == 'pending') btns = `<button class="btn" data-st="accepted" data-id="${id}">Accept</button><button class="btn g" data-counter="${id}">Counter-offer</button><button class="btn g" data-st="declined" data-id="${id}">Decline</button>` + mapBtn;
    else if (b.status == 'countered') btns = `<span class="note" style="margin:0">Waiting for ${esc(first)} to reply</span>` + mapBtn;
    else if (b.status == 'accepted') btns = contactBtns(b) + dirBtn
      + (onTrip ? `<button class="btn" data-trip="stop">Stop sharing location</button>` : `<button class="btn" data-trip="${id}">Start trip</button><button class="btn g" data-sim="${id}">Simulate trip (demo)</button>`)
      + mapBtn + cancel;
  } else {
    if (b.status == 'pending') btns = mapBtn + cancel;
    else if (b.status == 'countered') btns = `<button class="btn" data-acceptco="${id}">Accept ₹${esc(b.counter_offer)}/hr</button><button class="btn g" data-st="cancelled" data-id="${id}">Decline</button>`;
    else if (b.status == 'accepted') btns = contactBtns(b) + mapBtn + `<button class="btn" data-rate="${id}">Job done</button>` + cancel;
  }
  if (b.job_address) more += `<p class="note" style="margin:6px 0 0">Address: ${esc(b.job_address)}</p>`;
  if (b.status == 'accepted') more += tripLine(b, side == 'customer' ? w : { name:'You', self:true });
  if (showMap) more += `<div id="bmap-${id}" class="ph mapbox" style="margin-top:10px">Loading map…</div>`;
  if (b.status == 'completed') more = b.stars
    ? `<p class="rated"><span class="stars">${starText(+b.stars)}</span>${b.review ? ` “${esc(b.review)}”` : ''}</p>`
    : `<p class="note" style="margin:8px 0 0">Not rated</p>`;

  // Worker typing a counter-offer
  if (side == 'worker' && st.counterFor == b.id) more += `<div class="inline">
      <label for="co-${id}">Your price (₹ / hour)</label>
      <div class="quick"><input id="co-${id}" class="f" style="max-width:160px" type="number" min="50" step="10" value="${esc(Math.max(w.rate || 0, b.offer))}">
      <button class="btn" data-cosend="${id}">Send counter-offer</button><button class="btn g" data-act="closeform">Back</button></div></div>`;
  // Customer rating the job
  if (side == 'customer' && st.rateFor == b.id) more += `<div class="inline">
      <label>Is the job finished? Rate ${esc(first)}'s work (optional)</label>
      <div class="quick">${[1, 2, 3, 4, 5].map(n => `<button class="star" data-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}" aria-pressed="${n <= st.stars}">★</button>`).join('')}</div>
      <label for="rv-${id}">Review (optional)</label><textarea id="rv-${id}" class="f" rows="2" maxlength="300" placeholder="On time, fixed the leak quickly…"></textarea>
      <div class="quick"><button class="btn" data-ratesend="${id}">Submit rating</button><button class="btn g" data-done="${id}">Mark done without rating</button><button class="btn g" data-act="closeform">Back</button></div></div>`;

  const lbl = {
    pending: side == 'worker' ? 'New request' : 'Waiting for worker',
    countered: side == 'worker' ? 'Counter-offer sent' : 'Counter-offer',
    accepted:'Confirmed', completed:'Completed', declined:'Declined', cancelled:'Cancelled'
  }[b.status] || b.status;
  return `<div class="bk"><div class="bkm">${who} · ${esc(b.skill || '')}<br>
    <span class="note" style="font-size:15px">${esc(dayLabel(b.date))}, ${s.n} ${s.t} · ${esc(b.hours)} h at ${priceTxt} = <b>₹${(+b.hours) * rate}</b>${side == 'worker' && b.status == 'pending' && w.rate && b.offer < w.rate ? ` (your rate ₹${esc(w.rate)})` : ''}</span>
    ${b.note ? `<br><span class="note">“${esc(b.note)}”</span>` : ''}${more}</div>
    <div class="r"><span class="st ${esc(b.status)}">${esc(lbl)}</span>${btns}</div></div>`;
}
const byWhen = (a, b) => (a.date + SLOTS.findIndex(s => s.id == a.slot)).localeCompare(b.date + SLOTS.findIndex(s => s.id == b.slot));

function vMine() {
  const L = [...st.bk].sort(byWhen), act = L.filter(ACTIVE), done = L.filter(b => b.status == 'completed'), old = L.filter(b => b.status == 'declined' || b.status == 'cancelled');
  return `<main class="one"><section>
    <div class="bar"><h2>My bookings</h2><button class="btn" data-go="find">Book a worker</button></div>
    <div class="list">${act.length ? act.map(b => bookingRow(b, 'customer')).join('') : `<div class="empty"><b>No upcoming bookings.</b><br>Find a worker and send a booking request.</div>`}</div>
    ${done.length ? `<h3 class="sec">Completed jobs</h3><div class="list">${done.map(b => bookingRow(b, 'customer')).join('')}</div>` : ''}
    ${old.length ? `<h3 class="sec">Declined and cancelled</h3><div class="list">${old.map(b => bookingRow(b, 'customer')).join('')}</div>` : ''}
  </section></main>`;
}

function vJobs() {
  const w = myWorker();
  if (!w) return `<main class="one"><div class="empty"><b>Set up your worker profile first</b><br>Customers can only find you once you add your skills and rate.<br><br><button class="btn" data-go="profile">Create my profile</button></div></main>`;
  const L = [...st.bk].sort(byWhen), by = s => L.filter(b => b.status == s);
  const pend = by('pending'), co = by('countered'), up = by('accepted'), done = by('completed'), old = L.filter(b => b.status == 'declined' || b.status == 'cancelled');
  const sum = a => a.reduce((s, b) => s + b.hours * b.offer, 0);
  return `<main class="one"><section>
    <div class="stats">
      <div><b>₹${sum(up)}</b><span>Upcoming confirmed work</span></div>
      <div><b>₹${sum(done)}</b><span>Earned on NearHire</span></div>
      <div><b>${w.jobs ? '★ ' + esc(w.rating) : 'New'}</b><span>${esc(w.jobs || 0)} rated jobs</span></div>
    </div>
    <div class="bar"><h2>Job requests</h2></div>
    <div class="list">${pend.length ? pend.map(b => bookingRow(b, 'worker')).join('') : `<div class="empty">No new requests right now. They appear here instantly.</div>`}</div>
    ${co.length ? `<h3 class="sec">Waiting for the customer</h3><div class="list">${co.map(b => bookingRow(b, 'worker')).join('')}</div>` : ''}
    <h3 class="sec">Upcoming confirmed jobs</h3>
    <div class="list">${up.length ? up.map(b => bookingRow(b, 'worker')).join('') : `<div class="empty">Nothing confirmed yet.</div>`}</div>
    ${done.length ? `<h3 class="sec">Completed jobs and reviews</h3><div class="list">${done.map(b => bookingRow(b, 'worker')).join('')}</div>` : ''}
    ${old.length ? `<h3 class="sec">Declined and cancelled</h3><div class="list">${old.map(b => bookingRow(b, 'worker')).join('')}</div>` : ''}
  </section></main>`;
}

function vProfile() {
  const w = myWorker() || { name: st.me.name, sector:'Electrician', skills:[], rate:250, experience:1, languages:'' };
  const sec = st.pSec || w.sector, sugg = SKILLS[sec] || [], extra = (w.skills || []).filter(s => !sugg.includes(s)).join(', ');
  const loc = st.wLoc || (w.lat ? { lat:w.lat, lng:w.lng } : null);
  return `<main class="one"><div class="box auth" style="max-width:560px">
    <h2 style="font-size:22px">${myWorker() ? 'My worker profile' : 'Create your worker profile'}</h2>
    <form id="pf">
      <label for="pName">Name shown to customers</label><input id="pName" class="f" required value="${esc(w.name)}">
      <label for="pSec">Sector</label><select id="pSec" class="f">${Object.keys(SECTORS).map(s => `<option${s == sec ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
      <label>Skills</label><div class="chips">${sugg.map(s => `<label class="inl chip"><input type="checkbox" name="sk" value="${esc(s)}"${(w.skills || []).includes(s) ? ' checked' : ''}> ${esc(s)}</label>`).join('')}</div>
      <label for="pExtra">Other skills (comma separated)</label><input id="pExtra" class="f" value="${esc(extra)}">
      <div class="row2">
        <div><label for="pRate">Expected wage (₹ / hour)</label><input id="pRate" class="f" type="number" min="50" step="10" required value="${esc(w.rate)}"></div>
        <div><label for="pExp">Experience (years)</label><input id="pExp" class="f" type="number" min="0" max="60" value="${esc(w.experience)}"></div>
      </div>
      <label for="pLang">Languages</label><input id="pLang" class="f" placeholder="Telugu, Hindi" value="${esc(w.languages)}">
      <label for="pPhone">Mobile number <span class="note">(customers see it only after you accept)</span></label><input id="pPhone" class="f" type="tel" inputmode="tel" required placeholder="98765 43210" value="${esc(st.myPhone)}">
      <label>Work location</label>
      <p style="margin:0">${loc ? 'Set (' + loc.lat.toFixed(4) + ', ' + loc.lng.toFixed(4) + ')' : 'Not set yet'}</p>
      <div class="quick"><button type="button" class="btn g" data-act="wgps">Use my current location</button><button type="button" class="btn g" data-act="wdemo">Use demo area</button></div>
      <p class="err" id="pErr"></p>
      <button class="btn" style="width:100%">Save profile</button>
    </form></div></main>`;
}

/* ---------------- 7. Booking dialog ---------------- */
let cur = null;
function openBook(id) {
  cur = st.list.find(w => w.id == id) || workerById(id);
  if (!cur) return;
  $('bTitle').textContent = 'Book ' + cur.name;
  $('bSub').textContent = `${cur.sector} · ${cur.dist ?? ''} km away · asks ₹${cur.rate}/hr`;
  $('bDate').innerHTML = DAYS.map(d => `<option value="${d.key}"${d.key == st.date ? ' selected' : ''}>${d.label}</option>`).join('');
  $('bSkill').innerHTML = (cur.skills || []).map(s => `<option>${esc(s)}</option>`).join('') || '<option>General work</option>';
  $('bOffer').value = Math.min(cur.rate, st.wage); $('bNote').value = ''; $('bPhone').value = st.myPhone || '';
  $('bAddr').value = st.lastAddr || st.addrQ || '';
  $('bWhere').textContent = whereText();
  fillSlots(st.slot); upd(); $('dlg').showModal();
}
function fillSlots(pref) {
  const dk = $('bDate').value;
  $('bSlot').innerHTML = SLOTS.map(s => { const f = isFree(cur, dk, s.id); return `<option value="${s.id}"${f ? '' : ' disabled'}${s.id == pref ? ' selected' : ''}>${s.n} ${s.t}${f ? '' : ' (booked)'}</option>`; }).join('');
  const sel = $('bSlot').selectedOptions[0];
  if (!sel || sel.disabled) { const o = [...$('bSlot').options].find(o => !o.disabled); if (o) o.selected = true; }
}
function upd() {
  const o = +$('bOffer').value || 0, h = +$('bHrs').value, fee = Math.round(o * h * 0.05), ok = [...$('bSlot').options].some(x => !x.disabled);
  $('bSum').innerHTML = `<div><span>${h} h × ₹${o}</span><span>₹${o * h}</span></div><div><span>Platform fee (5%)</span><span>₹${fee}</span></div><div class="t"><span>You pay after the job</span><span>₹${o * h + fee}</span></div>`;
  const first = cur.name.split(' ')[0];
  $('bWarn').textContent = !ok ? 'Fully booked on this date. Pick another day.'
    : o < cur.rate * 0.8 ? `Your offer is well below ₹${cur.rate}/hr, so ${first} may decline.`
    : o < cur.rate ? `A little below the asking rate. ${first} decides.` : '';
  $('bOk').disabled = !ok || o < 50;
}

/* ---------------- 8. Events (one listener for all buttons) ---------------- */
function go(v) { st.view = v; st.hl = null; render(); scrollTo(0, 0); }

document.addEventListener('click', async e => {
  const t = e.target.closest('button,[data-w]'); if (!t) return;
  const d = t.dataset;
  if (d.go) return go(d.go);
  if (d.am) { st.am = d.am; return render(); }
  if (d.s) { st.sec.has(d.s) ? st.sec.delete(d.s) : st.sec.add(d.s); return render(); }
  if (d.sl) { st.slot = d.sl; return render(); }
  if (d.book) return openBook(d.book);
  if (d.w) { st.hl = d.w; render(); const c = $('c-' + d.w); if (c) c.scrollIntoView({ block:'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
  if (d.demo) { await api.signIn(d.demo + '@demo.in', 'demo123'); return boot(); }
  if (d.st) {
    if (d.st == 'cancelled' && !t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Tap again to confirm'; return; }
    try { await api.update(d.id, { status: d.st }); toast({ accepted:'Job accepted. The customer can see it now.', declined:'Request declined', cancelled:'Booking cancelled' }[d.st]); } catch (err) { toast(msg(err)); }
    return refresh();
  }
  // Worker: open the counter-offer box / send it
  if (d.counter) { st.counterFor = d.counter; st.rateFor = null; return render(); }
  if (d.cosend) {
    const v = +($('co-' + d.cosend) || {}).value;
    if (!(v >= 50)) return toast('Enter a price of at least ₹50 per hour.');
    try { await api.update(d.cosend, { status:'countered', counter_offer: v }); st.counterFor = null; toast(`Counter-offer of ₹${v}/hr sent`); } catch (err) { toast(msg(err)); }
    return refresh();
  }
  // Customer: accept the worker's counter-offer
  if (d.acceptco) {
    const b = st.bk.find(x => x.id == d.acceptco); if (!b) return;
    try { await api.update(b.id, { status:'accepted', offer: b.counter_offer }); toast(`Booked at ₹${b.counter_offer}/hr`); } catch (err) { toast(msg(err)); }
    return refresh();
  }
  // Customer: rate a finished job
  if (d.rate) { st.rateFor = d.rate; st.counterFor = null; st.stars = 0; return render(); }
  if (d.star) { st.stars = +d.star; document.querySelectorAll('[data-star]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.star <= st.stars)); return; }
  if (d.ratesend) {
    if (!st.stars) return toast('Tap the stars to rate, or choose "Mark done without rating".');
    try { await api.rate(d.ratesend, st.stars, (($('rv-' + d.ratesend) || {}).value || '').trim()); st.rateFor = null; toast('Thanks! Job marked done and your rating is saved.'); } catch (err) { toast(msg(err)); }
    return refresh();
  }
  // Rating is optional: finish the job without stars
  if (d.done) {
    try { await api.update(d.done, { status:'completed' }); st.rateFor = null; toast('Job marked as done.'); } catch (err) { toast(msg(err)); }
    return refresh();
  }
  if (d.act == 'closeform') { st.counterFor = st.rateFor = null; return render(); }
  // Maps and trips
  if (d.map) { st.mapFor = st.mapFor == d.map ? null : d.map; return render(); }
  if (d.trip) { if (d.trip == 'stop') return stopTrip(true); const b = st.bk.find(x => x.id == d.trip); return b && startTrip(b, false); }
  if (d.sim) { const b = st.bk.find(x => x.id == d.sim); return b && startTrip(b, true); }
  if (d.act == 'install' && installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderNav(); }); return; }
  if (d.act == 'logout') { stopTrip(false); await api.signOut(); st.me = null; st.view = 'auth'; return refresh(); }
  if (d.act == 'home') { st.here = { lat:HOME.lat, lng:HOME.lng }; st.hereName = HOME.name; st.pinSet = false; st.addrQ = ''; if (maps.find) maps.find.fitted = false; return render(); }
  if (d.act == 'findaddr') return findAddress(($('addrQ') || {}).value, t);
  if (d.act == 'baddr') return findAddress($('bAddr').value, t);
  if (d.act == 'gps' || d.act == 'wgps' || d.act == 'bgps') {
    if (!navigator.geolocation) return toast('Location is not available on this device.');
    toast('Getting your location…');
    navigator.geolocation.getCurrentPosition(p => {
      const loc = { lat:p.coords.latitude, lng:p.coords.longitude };
      if (d.act == 'wgps') { st.wLoc = loc; toast('Location set'); return render(); }
      placeJob(loc, 'your current location');
      toast(d.act == 'gps' ? 'Showing workers near you' : 'Job pin set to your current location');
    }, () => toast('Could not get location. Allow location access, or type the address.'), { timeout:15000, enableHighAccuracy:true, maximumAge:30000 });
    return;
  }
  if (d.act == 'wdemo') { const i = Math.random() * 6.28, r = 1 + Math.random() * 4; st.wLoc = { lat: HOME.lat + r / 111 * Math.sin(i), lng: HOME.lng + r / 106 * Math.cos(i) }; return render(); }
});

// Enter in the address search box finds the address (and doesn't submit anything)
document.addEventListener('keydown', e => {
  if (e.key == 'Enter' && e.target.id == 'addrQ') { e.preventDefault(); findAddress(e.target.value); }
});
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id == 'q') { st.q = e.target.value; fillResults(); }
  if (id == 'wage') { st.wage = +e.target.value; fillResults(); }
  if (id == 'dist') { st.dist = +e.target.value; if (maps.find) maps.find.fitted = false; fillResults(); }
});
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id == 'sort') { st.sort = e.target.value; render(); }
  if (id == 'date') { st.date = e.target.value; render(); }
  if (id == 'onlyFree') { st.onlyFree = e.target.checked; render(); }
  if (id == 'pSec') { st.pSec = e.target.value; keepProfileInputs(); }
});
function keepProfileInputs() {
  const keep = ['pName', 'pRate', 'pExp', 'pLang', 'pExtra', 'pPhone'].map(i => [i, $(i).value]);
  render(); keep.forEach(([i, v]) => { $(i).value = v; });
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id == 'af') {
    const err = $('aErr'); err.textContent = '';
    try {
      const email = $('aEmail').value.trim().toLowerCase(), pw = $('aPw').value;
      if (st.am == 'up') {
        const phone = tel10($('aPhone').value);
        if (phone.length != 10) throw new Error('Enter a 10-digit mobile number.');
        await api.signUp({ name: $('aName').value.trim(), email, pw, phone, role: document.querySelector('input[name=role]:checked').value });
      }
      else await api.signIn(email, pw);
      await boot();
    } catch (x) { err.textContent = msg(x); }
  }
  if (e.target.id == 'pf') {
    const err = $('pErr'); err.textContent = '';
    const old = myWorker(), loc = st.wLoc || (old && old.lat ? { lat:old.lat, lng:old.lng } : null);
    if (!loc) { err.textContent = 'Set your work location so nearby customers can find you.'; return; }
    const skills = [...document.querySelectorAll('input[name=sk]:checked')].map(c => c.value).concat($('pExtra').value.split(',').map(s => s.trim()).filter(Boolean));
    if (!skills.length) { err.textContent = 'Pick at least one skill.'; return; }
    const phone = tel10($('pPhone').value);
    if (phone.length != 10) { err.textContent = 'Enter a 10-digit mobile number.'; return; }
    try {
      if (phone != tel10(st.myPhone)) { await api.savePhone(phone, st.me); st.myPhone = phone; }
      await api.saveWorker({ id: old && old.id, name: $('pName').value.trim(), sector: $('pSec').value, skills, rate: +$('pRate').value, experience: +$('pExp').value || 0, languages: $('pLang').value.trim(), lat: loc.lat, lng: loc.lng }, st.me);
      st.wLoc = null; st.pSec = null; toast('Profile saved. Customers nearby can now book you.');
      st.view = 'jobs'; await refresh();
    } catch (x) { err.textContent = msg(x); }
  }
  if (e.target.id == 'bf') {
    if ($('bOk').disabled) return;
    const b = { worker_id: cur.id, date: $('bDate').value, slot: $('bSlot').value, hours: +$('bHrs').value, offer: +$('bOffer').value, skill: $('bSkill').value, note: $('bNote').value.trim().slice(0, 200), customer_name: st.me.name,
      job_lat: st.here.lat, job_lng: st.here.lng, job_address: $('bAddr').value.trim().slice(0, 200) };
    if (!b.job_address) { $('bWarn').textContent = 'Add the address or a landmark so the worker can find the place.'; return; }
    // The customer never placed the pin: try to place it from the written address, and let them check it first
    if (!st.pinSet) {
      $('bOk').disabled = true; $('bWarn').textContent = 'Finding the address on the map…';
      const p = await geocode(b.job_address);
      $('bOk').disabled = false; $('bWarn').textContent = '';
      st.pinSet = true;
      if (p) { placeJob(p, p.label); $('bWarn').textContent = 'We placed the job pin from your address (see below). Check it, then tap the button again.'; return; }
    }
    st.lastAddr = b.job_address; st.pinTipShown = true;
    const phone = tel10($('bPhone').value);
    if (phone.length != 10) { $('bWarn').textContent = 'Enter your 10-digit mobile number so the worker can reach you.'; return; }
    $('bOk').disabled = true;
    try {
      if (phone != tel10(st.myPhone)) { try { await api.savePhone(phone, st.me); st.myPhone = phone; } catch (x) {} }
      await api.book(b, st.me);
      $('dlg').close();
      toast(`Request sent to ${cur.name}. You'll see it here when they accept.`);
      await refresh();
    } catch (x) { $('bWarn').textContent = msg(x); await refresh(); fillSlots(b.slot); upd(); }
  }
});
['bDate'].forEach(i => $(i).addEventListener('change', () => { fillSlots($('bSlot').value); upd(); }));
['bSlot', 'bHrs', 'bOffer'].forEach(i => $(i).addEventListener('input', upd));
$('bX').onclick = $('bCancel').onclick = () => $('dlg').close();

/* ---------------- 9. Live updates: show a popup when something changes ---------------- */
const formOpen = () => st.counterFor || st.rateFor;
api.listen(async () => {
  if (!st.me || formOpen()) return;
  const before = Object.fromEntries(st.bk.map(b => [b.id, b.status]));
  const dlgOpen = $('dlg').open;
  await refresh();
  if (dlgOpen && cur) { fillSlots($('bSlot').value); upd(); }
  st.bk.forEach(b => {
    const was = before[b.id], wn = (workerById(b.worker_id) || {}).name || 'The worker', cn = b.customer_name || 'The customer';
    if (st.me.role == 'worker') {
      if (!was && b.status == 'pending') toast(`New request from ${cn}!`);
      else if (was == 'countered' && b.status == 'accepted') toast(`${cn} accepted your price of ₹${b.offer}/hr`);
      else if (was && was != b.status && b.status == 'cancelled') toast(`${cn} cancelled the booking`);
      else if (was && was != b.status && b.status == 'completed') toast(b.stars ? `${cn} rated you ${b.stars} ★` : `${cn} marked the job as done`);
    } else if (was && was != b.status) {
      toast({ countered:`${wn} sent a counter-offer: ₹${b.counter_offer}/hr`, accepted:`${wn} accepted your booking!`, declined:`${wn} declined your request`, cancelled:`${wn} cancelled the booking` }[b.status] || `${wn} updated your booking`);
    }
  });
});

// When you come back to this window, reload workers/bookings so new sign-ups show up
let lastFocus = 0;
addEventListener('focus', () => {
  if (!st.me || $('dlg').open || st.view == 'profile' || formOpen() || Date.now() - lastFocus < 3000) return;
  lastFocus = Date.now(); refresh();
});

/* ---------------- 10. Start ---------------- */
async function boot() {
  try { st.me = await api.me(); } catch (e) { st.me = null; }
  st.myPhone = ''; st.counterFor = st.rateFor = null;
  if (st.me) { try { st.myPhone = await api.myPhone(st.me); } catch (e) {} }
  st.view = !st.me ? 'auth' : st.me.role == 'worker' ? 'jobs' : 'find';
  await refresh();
  if (st.me && st.me.role == 'worker' && !myWorker()) { st.view = 'profile'; render(); }
}
if (!LIVE) { const b = $('banner'); b.hidden = false; b.textContent = 'Demo mode: data stays in this browser. Open a second window to play the worker side.'; }

// Install as a phone app (Android / Chrome / Edge show an "Install app" button; iPhone: Share → Add to Home Screen)
if ('serviceWorker' in navigator && location.protocol == 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; renderNav(); });
addEventListener('appinstalled', () => { installEvt = null; renderNav(); toast('NearHire is installed. Open it from your home screen.'); });

boot();
}

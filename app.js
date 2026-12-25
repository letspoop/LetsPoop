// Supabase settings live in config.js
const db = supabase.createClient(URL_, KEY);
const view = document.getElementById('view');
let me = null;

// Builds elements with textContent only, so user text can't inject code
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null && k !== false));
  return n;
}
const button = (text, onclick, className = '') => el('button', { textContent: text, onclick, className });
const link = (text, href) => el('a', { textContent: text, href });
const show = (...kids) => view.replaceChildren(...kids.filter(Boolean));
const check = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };

async function report(kind, target) {
  const reason = prompt('What’s wrong with this?');
  if (reason === null) return;
  const { error } = await db.from('reports').insert({ kind, target: String(target), reason: reason.slice(0, 300) });
  alert(error ? (error.code === '23505' ? 'You already reported this.' : error.message) : 'Reported. Thank you.');
}

// Our own popup, because the browser's confirm() can't rename its buttons
function confirmDelete() {
  return new Promise(done => {
    const close = yes => { box.remove(); done(yes); };
    const box = el('dialog', { oncancel: () => close(false) },
      el('p', {}, 'Are you sure you want to delete this Log?'),
      button('Yes, I’m sure', () => close(true)),
      button('No, keep it Logged', () => close(false)));
    document.body.append(box);
    box.showModal();
  });
}

// True (and explains why) if the user has to wait before posting
async function tooSoon() {
  const wait = check(await db.rpc('poop_wait'));
  if (!wait) return false;
  const last = check(await db.from('logs').select('created_at').order('created_at', { ascending: false }).limit(1))[0];
  const tenLeft = last ? Math.ceil((Date.parse(last.created_at) + 600000 - Date.now()) / 60000) : 0;
  const time = wait + (wait === 1 ? ' minute' : ' minutes');
  // A longer wait than the 10-minute timer means the hourly cap, which deleting can't reset
  alert(wait > tenLeft + 1
    ? `Slow down! You’ve posted 3 times in the past hour. You need to wait ${time} until you can drop another.`
    : `Slow down! You just posted a Log. You need to wait ${time} until you can drop another.\nYou can also delete your freshest Log to reset the timer.`);
  return true;
}

function entry(l, mine) {
  return el('div', { className: 'entry' },
    l.username === 'anonymous Pooper' ? el('b', {}, l.username) : link(l.username || me.username, '#u/' + (l.username || me.username)),
    ' · ' + new Date(l.created_at).toLocaleString() + ' · ',
    link((l.label || l.places?.label) + ' (' + l.zip + ')', '#all/' + encodeURIComponent(l.label || l.places?.label)),
    el('p', {}, l.comment || ''),
    mine ? button('Delete', async () => { if (!await confirmDelete()) return; check(await db.from('logs').delete().eq('id', l.id)); route(); }, 'small')
         : button('Report', () => report('log', l.id), 'small'));
}

function auth() {
  const user = el('input', { placeholder: 'Username (a–z, 0–9, _)', autocapitalize: 'none', autocomplete: 'username' });
  const pass = el('input', { placeholder: 'Password (8+ characters)', type: 'password' });
  const adult = el('input', { type: 'checkbox', style: 'width:auto' });
  const creds = () => ({ email: user.value.trim().toLowerCase() + '@' + DOMAIN, password: pass.value });
  show(el('p', {}, 'Who is pooping now, and where?'), user, pass,
    button('Log in', async () => { check(await db.auth.signInWithPassword(creds())); route(); }),
    el('label', {}, adult, ' I’m 18+ and I agree to the terms: no sexual or graphic content.'),
    el('p', {}, link('Terms and privacy', 'privacy.html')),
    button('Create account', async () => {
      if (!adult.checked) return alert('Please check the box first.');
      if (pass.value.length < 8) return alert('Password needs 8+ characters.');
      check(await db.auth.signUp(creds())); route();
    }),
    el('p', {}, 'There is no password reset, so save yours.'));
}

let timer, map;
async function home() {
  const day = new Date(Date.now() - 864e5).toISOString();
  const logs = check(await db.from('feed').select().gte('created_at', day).order('created_at', { ascending: false }).limit(100));
  const recent = logs.filter(l => Date.now() - new Date(l.created_at) < 15 * 60000);
  const latest = check(await db.from('feed').select().order('created_at', { ascending: false }).limit(5));
  const own = new Set(check(await db.from('logs').select('id').in('id', latest.map(l => l.id))).map(l => l.id));
  const mapBox = el('div', { id: 'map' });
  show(mapBox, button('I’m pooping now!', pick, 'big'),
    button('I’m only peeing', () => location.hash = 'wepee', 'small'),
    el('h2', {}, 'Fresh Logs'),
    ...(latest.length ? latest.map(l => entry(l, own.has(l.id))) : [el('p', {}, 'All stalls quiet. Be the first.')]),
    button('View all Logs', () => location.hash = 'all'),
    el('p', {}, link('My profile', '#u/' + me.username), ' | ', link('Terms', 'privacy.html'), ' | ', button('Log out', async () => { await db.auth.signOut(); route(); }, 'small')));
  map = L.map(mapBox).setView([44.97, -93.26], 10);
  // Center on the user. Minneapolis stays if location is off.
  const thisMap = map;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    if (map === thisMap) { thisMap.setView([coords.latitude, coords.longitude], 12); }
  });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(map);
  if (!logs.length) return;
  logs.forEach(l => L.circleMarker([l.lat, l.lng], { color: '#44280f', fillColor: '#f4e99b', fillOpacity: 1, radius: 8 }).addTo(map));
  // Busy (5+ pooping now): each shows once, 3 s apart. Quiet: repeat, one every 15 s.
  const busy = recent.length >= 5;
  const queue = [...(busy ? recent : logs)];
  const bubble = () => {
    const at = queue.findIndex(l => map.getBounds().contains([l.lat, l.lng]));
    if (at < 0) return;
    const [l] = queue.splice(at, 1);
    if (!busy) queue.push(l);
    const html = el('div', { className: 'bubble', textContent: 'Someone pooped in ' + l.label + '!' });
    const m = L.marker([l.lat, l.lng], { icon: L.divIcon({ html, className: '', iconSize: [0, 0] }), interactive: false }).addTo(map);
    setTimeout(() => m.remove(), 4000);
  };
  bubble();
  timer = setInterval(bubble, busy ? 3000 : 15000);
}

// Coordinates are rounded (about 100 m), used once to find the ZIP, and never saved
async function pick() {
  if (await tooSoon()) return;
  clearInterval(timer);
  show(el('p', {}, 'Finding your ZIP…'));
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${coords.latitude.toFixed(3)}&lon=${coords.longitude.toFixed(3)}`);
      form((await r.json()).address?.postcode?.slice(0, 5));
    } catch { form(); }
  }, () => form(), { timeout: 10000 });
}

async function form(found) {
  const zip = el('input', { placeholder: 'ZIP code', inputMode: 'numeric', maxLength: 5, value: found || '' });
  const where = el('p');
  const name = async () => {
    const { data } = await db.from('places').select('label').eq('zip', zip.value).maybeSingle();
    where.textContent = data ? 'Pooping in ' + data.label : 'Enter a US ZIP code.';
  };
  zip.oninput = name;
  const comment = el('textarea', { placeholder: 'How’s it going? (200 characters)', maxLength: 200 });
  const post = button('Post Poop Log', async () => {
    post.disabled = true;
    const { error } = await db.from('logs').insert({ zip: zip.value, comment: comment.value.trim() });
    if (error) { post.disabled = false; if (await tooSoon()) return; return alert(error.code === '23503' ? 'Unknown ZIP code.' : error.message); }
    location.hash = 'home';
    route();
  });
  show(el('h2', {}, 'Where are you?'), where, zip, comment, post, button('Cancel', route, 'small'));
  name();
}

let oldestFirst = false;
async function allLogs(query) {
  const search = el('input', { placeholder: 'Neighborhood, city or ZIP', value: query, type: 'search' });
  const go = () => {
    const next = '#all' + (search.value.trim() ? '/' + encodeURIComponent(search.value.trim()) : '');
    if (location.hash === next) route(); else location.hash = next;
  };
  search.onkeydown = e => { if (e.key === 'Enter') go(); };
  const list = el('div');
  let last = null;
  const more = button('Load more', load);
  async function load() {
    more.disabled = true;
    let q = db.from('feed').select().order('id', { ascending: oldestFirst }).limit(25);
    if (query) q = /^\d+$/.test(query) ? q.like('zip', query + '%') : q.ilike('label', '%' + query + '%');
    if (last) q = oldestFirst ? q.gt('id', last) : q.lt('id', last);
    const logs = check(await q);
    const own = new Set(check(await db.from('logs').select('id').in('id', logs.map(l => l.id))).map(l => l.id));
    list.append(...logs.map(l => entry(l, own.has(l.id))));
    if (logs.length) last = logs.at(-1).id;
    if (!list.children.length) list.append(el('p', {}, 'No Logs here yet.'));
    more.disabled = false;
    more.hidden = logs.length < 25;
  }
  show(el('h2', {}, 'All Logs'), search, button('Search', go, 'small'),
    query && button('Clear search', () => location.hash = 'all', 'small'),
    button(oldestFirst ? 'Sorted: oldest first' : 'Sorted: newest first', () => { oldestFirst = !oldestFirst; route(); }, 'small'),
    list, more);
  await load();
}

async function profile(name) {
  const mine = name === me.username;
  const logs = mine
    ? check(await db.from('logs').select('*, places(label)').order('created_at', { ascending: false }))
    : check(await db.from('feed').select().eq('username', name).order('created_at', { ascending: false }).limit(50));
  show(el('h2', {}, name),
    mine && el('p', {}, el('b', {}, me.is_public ? 'Profile is public' : 'Profile is private')),
    mine ? button(me.is_public ? 'Make private' : 'Make public', async () => {
      if (!me.is_public && !confirm('Make your profile public?\n\nLogs you post from now on will show your username, neighborhood and time. Any signed-in user can see your history of them on your profile. People can also find them by searching an area in All Logs. Earlier private Logs stay anonymous. You can switch back anytime, which removes your name from all Logs.')) return;
      check(await db.from('profiles').update({ is_public: !me.is_public }).eq('id', me.id)); route();
    }) : button('Report this user', () => report('profile', name), 'small'),
    mine && el('p', {}, 'Public shows your name on your Logs. Earlier private Logs stay private.'),
    ...logs.map(l => entry(l, mine)),
    mine && button('Delete my account', async () => {
      if (!confirm('Delete your account and all your Logs? This can’t be undone.')) return;
      check(await db.rpc('delete_me'));
      await db.auth.signOut({ scope: 'local' });
      location.hash = 'home'; route();
    }, 'small'));
}

async function route() {
  clearInterval(timer);
  map?.remove(); map = null;
  const [page, arg] = location.hash.slice(1).split('/');
  document.querySelector('h1').hidden = page === 'wepee';
  if (page === 'wepee') return show(el('p', {}, 'Check out our sister site, ', link('WePee', 'wepee.html'), '!'),
    button('LetsPoop', () => location.hash = 'home', 'logo'));
  const { data: { session } } = await db.auth.getSession();
  if (!session) return auth();
  me = check(await db.from('profiles').select().eq('id', session.user.id).single());
  if (page === 'u') return profile(arg);
  if (page === 'all') return allLogs(decodeURIComponent(arg || ''));
  home();
}
addEventListener('hashchange', route);
route();
// Every lookup on the page: how to recognise its input, where its data comes from, how to read the reply.
// Rule for adding one: it may describe a place, an organisation, a network or the input itself.
// It must not turn an identifier (phone, plate, UPI, email, ID number) into a private person's details.

export class LookupError extends Error {}
const bad = m => { throw new LookupError(m); };
const squash = s => s.replace(/[\s-]/g, '').toUpperCase();
const date = d => { const t = new Date(d); return d && !isNaN(t) ? t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
const yes = v => v === true ? 'Yes' : v === false ? 'No' : '';

async function get(url, { missing = 'Nothing found.', text = false } = {}) {
  let r;
  try { r = await fetch(url, { signal: AbortSignal.timeout(12000) }); }
  catch (e) {
    const host = new URL(url).hostname;
    bad(e.name === 'TimeoutError' ? `${host} took too long to answer. Try again.` : `Could not reach ${host}. Check your connection, or the service may be down.`);
  }
  if (r.status === 404) bad(missing);
  if (r.status === 429 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0')) bad('This free service has hit its request limit for your connection. Try again later.');
  if (!r.ok) bad(`${new URL(url).hostname} answered with an error (${r.status}).`);
  try { return await (text ? r.text() : r.json()); } catch { bad('The service sent a reply that could not be read.'); }
}

/* ---------- Reference tables ---------- */
const GST_STATES = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 25: 'Daman and Diu (before 2020)', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 28: 'Andhra Pradesh (before 2014)', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh', 97: 'Other territory', 99: 'Centre jurisdiction' };
const HOLDERS = { P: 'Individual', C: 'Company', H: 'Hindu undivided family', F: 'Firm or LLP', A: 'Association of persons', T: 'Trust', B: 'Body of individuals', L: 'Local authority', J: 'Artificial juridical person', G: 'Government' };
const PLATES = { AN: 'Andaman and Nicobar Islands', AP: 'Andhra Pradesh', AR: 'Arunachal Pradesh', AS: 'Assam', BR: 'Bihar', CG: 'Chhattisgarh', CH: 'Chandigarh', DD: 'Dadra and Nagar Haveli and Daman and Diu', DL: 'Delhi', DN: 'Dadra and Nagar Haveli', GA: 'Goa', GJ: 'Gujarat', HP: 'Himachal Pradesh', HR: 'Haryana', JH: 'Jharkhand', JK: 'Jammu and Kashmir', KA: 'Karnataka', KL: 'Kerala', LA: 'Ladakh', LD: 'Lakshadweep', MH: 'Maharashtra', ML: 'Meghalaya', MN: 'Manipur', MP: 'Madhya Pradesh', MZ: 'Mizoram', NL: 'Nagaland', OD: 'Odisha', OR: 'Odisha (older series)', PB: 'Punjab', PY: 'Puducherry', RJ: 'Rajasthan', SK: 'Sikkim', TG: 'Telangana', TN: 'Tamil Nadu', TR: 'Tripura', TS: 'Telangana (older series)', UA: 'Uttarakhand (older series)', UK: 'Uttarakhand', UP: 'Uttar Pradesh', WB: 'West Bengal' };
const SKY = [[0, 'Clear'], [2, 'Partly cloudy'], [3, 'Overcast'], [48, 'Fog'], [57, 'Drizzle'], [67, 'Rain'], [77, 'Snow'], [82, 'Rain showers'], [86, 'Snow showers'], [99, 'Thunderstorm']];
const sky = c => (SKY.find(([max]) => c <= max) || [0, 'Unknown'])[1];
const LINES = { MOBILE: 'Mobile', FIXED_LINE: 'Landline', FIXED_LINE_OR_MOBILE: 'Landline or mobile', TOLL_FREE: 'Toll free', PREMIUM_RATE: 'Premium rate', VOIP: 'Internet (VoIP)', SHARED_COST: 'Shared cost', UAN: 'Company number', PERSONAL_NUMBER: 'Personal number', PAGER: 'Pager', VOICEMAIL: 'Voicemail' };

/* ---------- Checksums ---------- */
export function gstCheck(first14) {
  const set = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'; let sum = 0;
  [...first14].forEach((c, i) => { const n = set.indexOf(c) * (i % 2 ? 2 : 1); sum += Math.floor(n / 36) + n % 36; });
  return set[(36 - sum % 36) % 36];
}
export function luhn(digits) {
  let sum = 0;
  [...digits].reverse().forEach((c, i) => { let n = +c; if (i % 2 && (n *= 2) > 9) n -= 9; sum += n; });
  return sum % 10 === 0;
}

const dns = async (name, type) => {
  const r = await get(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`);
  const code = { A: 1, NS: 2, MX: 15, TXT: 16, AAAA: 28 }[type];
  return { status: r.Status, data: (r.Answer || []).filter(a => a.type === code).map(a => a.data.replace(/^"|"$/g, '').replace(/" "/g, '').replace(/^(\d+ )?(\S+)\.$/, '$1$2')) };
};
export function host(s) {
  let h; try { h = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'http://' + s).hostname.replace(/^www\./, '').replace(/\.$/, ''); } catch { h = ''; }
  return /^([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/i.test(h) ? h : bad('Enter a domain such as example.com.');
}
const isIPv4 = s => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(n => +n < 256);
const isIPv6 = s => { if (!s.includes(':') || !/^[0-9a-f:.]+$/i.test(s)) return false; try { return !!new URL(`http://[${s}]`); } catch { return false; } };
let loadPhone = () => new Promise((ok, no) => {
  if (globalThis.libphonenumber) return ok(globalThis.libphonenumber);
  const s = document.createElement('script'); s.src = new URL('vendor/libphonenumber-max.js', import.meta.url);
  s.onload = () => ok(globalThis.libphonenumber); s.onerror = () => { s.remove(); no(new LookupError('The phone number rules could not load. Try again.')); };
  document.head.append(s);
});
export const setPhoneLoader = f => { loadPhone = f; };

/* ---------- Lookups. `match` drives auto-detect, in this order ---------- */
export const LOOKUPS = [
  {
    id: 'ifsc', group: 'India', name: 'IFSC code', hint: 'HDFC0000001', about: 'Bank, branch address and payment support',
    gives: 'The bank and branch behind an IFSC, its address, MICR code, and whether it takes UPI, NEFT, RTGS and IMPS.', source: 'Razorpay IFSC', url: 'https://ifsc.razorpay.com/',
    match: s => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(squash(s)),
    async run(s) {
      const c = squash(s); if (!this.match(c)) bad('An IFSC has 11 characters: four letters, a zero, then six more. Example: HDFC0000001.');
      const d = await get('https://ifsc.razorpay.com/' + c, { missing: `No branch uses ${c}.` });
      return { title: d.BANK, sub: d.BRANCH, rows: [['IFSC', d.IFSC], ['Address', d.ADDRESS], ['City', d.CITY], ['District', d.DISTRICT], ['State', d.STATE], ['MICR', d.MICR], ['SWIFT', d.SWIFT], ['UPI', yes(d.UPI)], ['NEFT', yes(d.NEFT)], ['RTGS', yes(d.RTGS)], ['IMPS', yes(d.IMPS)]] };
    }
  },
  {
    id: 'gstin', group: 'India', name: 'GSTIN check', hint: '27AAPFU0939F1ZV', about: 'Validity, state and type of business',
    gives: 'Whether a GSTIN is well formed and its check digit is right, plus the state, PAN and business type written into it. It does not confirm that the registration is active.', source: 'Worked out in your browser',
    match: s => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(squash(s)),
    async run(s) {
      const c = squash(s); if (!this.match(c)) bad('A GSTIN has 15 characters. Example: 27AAPFU0939F1ZV.');
      const ok = gstCheck(c.slice(0, 14)) === c[14] && !!GST_STATES[c.slice(0, 2)];
      return { title: ok ? 'Valid GSTIN format' : 'Not a valid GSTIN', sub: c, tone: ok ? 'good' : 'bad',
        rows: [['State', GST_STATES[c.slice(0, 2)] || 'Unknown state code'], ['PAN', c.slice(2, 12)], ['Business type', HOLDERS[c[5]] || 'Unknown'], ['Registration', `No. ${parseInt(c[12], 36)} for this PAN in the state`], ['Check digit', gstCheck(c.slice(0, 14)) === c[14] ? 'Correct' : 'Wrong']],
        note: 'To confirm that it is active, search it on the GST portal.', link: ['Open the GST portal', 'https://services.gst.gov.in/services/searchtp'] };
    }
  },
  {
    id: 'pin', group: 'India', name: 'PIN code', hint: '110014', about: 'Post offices, district and state',
    gives: 'Every post office under a PIN code, with the district, state, postal circle and whether each one delivers.', source: 'India Post, via postalpincode.in', url: 'https://www.postalpincode.in/Api-Details',
    match: s => /^[1-9]\d{5}$/.test(s.replace(/\s/g, '')),
    async run(s) {
      const c = s.replace(/\s/g, ''); if (!this.match(c)) bad('A PIN code has six digits and does not start with 0.');
      const [d] = await get('https://api.postalpincode.in/pincode/' + c).then(r => Array.isArray(r) ? r : [{}]);
      const list = d?.PostOffice; if (!list?.length) bad(`No post office uses PIN ${c}.`);
      const p = list[0];
      return { title: `${p.District}, ${p.State}`, sub: 'PIN ' + c, rows: [['Postal circle', p.Circle], ['Region', p.Region], ['Division', p.Division], ['Post offices', list.length]], table: { head: ['Post office', 'Type', 'Delivery'], rows: list.map(o => [o.Name, o.BranchType, o.DeliveryStatus]) } };
    }
  },
  {
    id: 'plate', group: 'India', name: 'Vehicle plate', hint: 'MH12AB1234', about: 'State and series, never the owner',
    gives: 'The state and RTO code a number plate belongs to, or the year for a BH plate. It never shows the owner.', source: 'Worked out in your browser',
    match: s => { const c = squash(s); return /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(c) || (/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(c) && !!PLATES[c.slice(0, 2)]); },
    async run(s) {
      const c = squash(s), bh = c.match(/^(\d{2})BH(\d{4})([A-Z]{1,2})$/);
      if (bh) return { title: 'Bharat (BH) series', sub: c, rows: [['First registered', '20' + bh[1]], ['Number', bh[2]], ['Category', bh[3]], ['Valid in', 'All of India']] };
      const m = c.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/);
      if (!m || !PLATES[m[1]]) bad('Enter a plate such as MH12AB1234 or 22BH1234AA.');
      return { title: PLATES[m[1]], sub: c, rows: [['RTO code', `${m[1]}-${m[2].padStart(2, '0')}`], ['Series', m[3] || 'None'], ['Number', m[4].padStart(4, '0')]], note: 'Owner details are private. For your own vehicle, use the Parivahan portal.', link: ['Open Parivahan', 'https://parivahan.gov.in/'] };
    }
  },
  {
    id: 'imei', group: 'Checks', name: 'IMEI check', hint: '490154203237518', about: 'Whether an IMEI is genuine in form',
    gives: 'Whether a 15-digit IMEI passes its check digit, and the parts it is made of. To see if a phone is blocked or stolen, use the government site linked in the result.', source: 'Worked out in your browser',
    match: s => /^\d{15}$/.test(squash(s)),
    async run(s) {
      const c = squash(s); if (!this.match(c)) bad('An IMEI has 15 digits. Dial *#06# to see yours.');
      const ok = luhn(c);
      return { title: ok ? 'Valid IMEI format' : 'Not a valid IMEI', sub: c, tone: ok ? 'good' : 'bad', rows: [['Model code (TAC)', c.slice(0, 8)], ['Serial', c.slice(8, 14)], ['Check digit', `${c[14]} (${ok ? 'correct' : 'wrong'})`]], note: 'Buying a used phone? Check its blocked status on Sanchar Saathi first.', link: ['Open Sanchar Saathi', 'https://www.sancharsaathi.gov.in/'] };
    }
  },
  {
    id: 'ip', group: 'Internet', name: 'IP address', hint: '8.8.8.8', about: 'Network, city and time zone', blank: 'Use my IP',
    gives: 'The network that owns an IP address and its approximate location. Leave the box empty to look up your own.', source: 'GeoJS', url: 'https://www.geojs.io/',
    match: s => isIPv4(s) || isIPv6(s),
    async run(s) {
      if (s && !this.match(s)) bad('Enter an IPv4 or IPv6 address, such as 8.8.8.8.');
      const d = await get(`https://get.geojs.io/v1/ip/geo${s ? '/' + encodeURIComponent(s) : ''}.json`);
      if (!d.country && !d.organization_name) bad('No public record for this address. It may be a private or reserved IP.');
      return { title: d.organization_name || d.ip, sub: d.ip, rows: [['Network', d.asn ? `AS${d.asn}` : ''], ['City', d.city], ['Region', d.region], ['Country', d.country], ['Time zone', d.timezone]], note: 'The location is the network’s, often a city or more away from the device.' };
    }
  },
  {
    id: 'email', group: 'Internet', name: 'Email domain', hint: 'hello@example.com', about: 'Can it receive mail, is it spoof-proof',
    gives: 'Whether the domain after the @ can receive mail, and whether it uses SPF and DMARC against spoofing. It says nothing about the mailbox or its owner.', source: 'Google Public DNS', url: 'https://developers.google.com/speed/public-dns',
    match: s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
    async run(s) {
      if (!this.match(s)) bad('Enter an email address such as hello@example.com.');
      const h = host(s.split('@')[1]);
      const [mx, txt, dm] = await Promise.all([dns(h, 'MX'), dns(h, 'TXT'), dns('_dmarc.' + h, 'TXT')]);
      const servers = mx.data.map(x => x.split(' ')[1]).filter(x => x && x !== '.'), spf = txt.data.find(x => /^v=spf1/i.test(x)), dmarc = dm.data.find(x => /^v=DMARC1/i.test(x)), pol = dmarc?.match(/;\s*p=(\w+)/i)?.[1]?.toLowerCase();
      const gone = mx.status === 3, ok = servers.length > 0;
      return { title: gone ? 'This domain does not exist' : ok ? 'Can receive mail' : 'Not set up for mail', sub: h, tone: ok ? 'good' : 'bad',
        rows: [['Mail servers', servers.slice(0, 5).join('\n') || 'None'], ['SPF', spf ? 'Set' : 'Missing'], ['DMARC', dmarc ? { reject: 'Set: rejects fakes', quarantine: 'Set: sends fakes to spam', none: 'Set, but only monitors' }[pol] || 'Set' : 'Missing']], note: 'Only the domain was sent to the DNS service, not the full address.' };
    }
  },
  {
    id: 'phone', group: 'Checks', name: 'Phone number', hint: '+91 98765 43210', about: 'Validity, country and line type',
    gives: 'Whether a phone number is valid, its country, and whether it is a mobile, landline or toll-free line. Numbers without a country code are read as Indian. It never shows whose number it is.', source: 'Worked out in your browser with libphonenumber', url: 'https://gitlab.com/catamphetamine/libphonenumber-js',
    match: s => /^\+[\d\s()-]{7,20}$/.test(s) || /^0?[6-9]\d{9}$/.test(s.replace(/[\s-]/g, '')),
    async run(s) {
      const lib = await loadPhone(); let p; try { p = lib.parsePhoneNumber(s, 'IN'); } catch { bad('Enter a full phone number, with the country code if it is not Indian.'); }
      const ok = p.isValid(), cc = p.country;
      return { title: ok ? 'Valid number' : 'Not a valid number', sub: p.formatInternational(), tone: ok ? 'good' : 'bad', rows: [['Country', cc ? new Intl.DisplayNames('en', { type: 'region' }).of(cc) : `Code +${p.countryCallingCode}`], ['Line type', ok ? LINES[p.getType()] || 'Unknown' : ''], ['Dial locally', p.formatNational()], ['Dial from abroad', p.number]], note: 'The number was not sent anywhere. To report a scam call, use Chakshu.', link: ['Report on Chakshu', 'https://www.sancharsaathi.gov.in/sfc/'] };
    }
  },
  {
    id: 'github', group: 'Internet', name: 'GitHub user', hint: '@octocat', about: 'Public profile and latest repositories',
    gives: 'A public GitHub profile and its most recently updated repositories. Start with @ to have it detected.', source: 'GitHub API', url: 'https://docs.github.com/rest',
    match: s => /^@[a-z\d](?:[a-z\d-]{0,38})$/i.test(s),
    async run(s) {
      const u = s.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/\/.*$/, ''); if (!/^[a-z\d][a-z\d-]{0,38}$/i.test(u)) bad('Enter a GitHub username such as octocat.');
      const [d, repos] = await Promise.all([get('https://api.github.com/users/' + u, { missing: `No GitHub account is called ${u}.` }), get(`https://api.github.com/users/${u}/repos?sort=pushed&per_page=6`, { missing: `No GitHub account is called ${u}.` })]);
      return { title: d.name || d.login, sub: '@' + d.login, rows: [['Bio', d.bio], ['Public repos', d.public_repos], ['Followers', d.followers], ['Joined', date(d.created_at)]], table: repos.length && { head: ['Repository', 'Language', 'Stars'], rows: repos.map(r => [r.name, r.language || '', r.stargazers_count]) }, link: ['Open profile', 'https://github.com/' + d.login] };
    }
  },
  {
    id: 'domain', group: 'Internet', name: 'Domain registration', hint: 'example.com', about: 'Registrar, age and expiry',
    gives: 'Who a domain is registered through, when it was created and when it expires. A very new domain is a common sign of a scam site.', source: 'RDAP, the official successor to WHOIS', url: 'https://about.rdap.org/',
    match: s => { try { return /\./.test(s) && !/\s|@/.test(s) && !!host(s); } catch { return false; } },
    async run(s) {
      const full = host(s); let h = full, d;
      // A subdomain has no record of its own, so step up to the registered name.
      for (;;) {
        try { d = await get('https://rdap.org/domain/' + h, { missing: 'missing' }); break; }
        catch (e) { if (e.message !== 'missing') throw e; if (h.split('.').length < 3) bad(`No registration record for ${full}. Some country domains do not publish one.`); h = h.replace(/^[^.]+\./, ''); }
      }
      const on = k => d.events?.find(e => e.eventAction === k)?.eventDate, made = on('registration'), days = made ? Math.floor((Date.now() - new Date(made)) / 864e5) : null;
      const reg = d.entities?.find(e => e.roles?.includes('registrar'))?.vcardArray?.[1]?.find(x => x[0] === 'fn')?.[3];
      return { title: (d.ldhName || h).toLowerCase(), sub: days === null ? '' : days < 60 ? `Registered only ${days} days ago` : `${days < 730 ? Math.floor(days / 30.4) + ' months' : Math.floor(days / 365.25) + ' years'} old`, tone: days !== null && days < 60 ? 'bad' : '', rows: [['Registrar', reg], ['Created', date(made)], ['Expires', date(on('expiration'))], ['Last changed', date(on('last changed'))], ['Name servers', d.nameservers?.map(n => n.ldhName?.toLowerCase()).filter(Boolean).join('\n')], ['Status', d.status?.slice(0, 6).join(', ')]] };
    }
  },
  {
    id: 'dns', group: 'Internet', name: 'DNS records', hint: 'example.com', about: 'A, AAAA, MX, NS and TXT',
    gives: 'The live DNS records of a domain: A, AAAA, MX, NS and TXT.', source: 'Google Public DNS', url: 'https://developers.google.com/speed/public-dns', match: () => false,
    async run(s) {
      const h = host(s), types = ['A', 'AAAA', 'MX', 'NS', 'TXT'], all = await Promise.all(types.map(t => dns(h, t)));
      if (all[0].status === 3) bad(`${h} does not exist.`);
      const rows = types.flatMap((t, i) => all[i].data.map(v => [t, v]));
      return { title: h, sub: rows.length ? `${rows.length} records` : 'No records of these types', table: rows.length && { head: ['Type', 'Value'], rows } };
    }
  },
  {
    id: 'password', group: 'Checks', name: 'Password leak check', hint: 'A password you use', about: 'Has yours appeared in a breach', secret: true,
    gives: 'How many times a password appears in known data breaches. It is hashed in your browser and only the first five characters of the hash are sent, so the password never leaves your device.', source: 'Have I Been Pwned', url: 'https://haveibeenpwned.com/Passwords', match: () => false,
    async run(s) {
      if (!s) bad('Enter a password to check.');
      const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      const body = await get('https://api.pwnedpasswords.com/range/' + hash.slice(0, 5), { text: true });
      const n = +(body.split(/\r?\n/).find(l => l.startsWith(hash.slice(5) + ':'))?.split(':')[1] || 0);
      return { title: n ? 'Found in breaches' : 'Not found in known breaches', sub: n ? `Seen ${n.toLocaleString('en-IN')} times` : '', tone: n ? 'bad' : 'good', rows: [], note: n ? 'Stop using this password everywhere, and turn on two-step login.' : 'That does not make it strong. Use a long, unique password for each account.' };
    }
  },
  {
    id: 'weather', group: 'Places', name: 'Weather', hint: 'Mumbai', about: 'Now and the next five days',
    gives: 'Current conditions and a five-day forecast for a town or city. Any plain words you type are treated as a place name.', source: 'Open-Meteo', url: 'https://open-meteo.com/',
    match: s => /^[\p{L}\p{M}][\p{L}\p{M}\s.,'’-]+$/u.test(s),
    async run(s) {
      if (!s) bad('Enter a town or city.');
      const g = (await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(s.split(',')[0].trim())}&count=1&language=en`)).results?.[0]; if (!g) bad(`No place called “${s}” was found.`);
      const w = await get(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`);
      const c = w.current, d = w.daily, deg = n => `${Math.round(n)}°C`;
      return { title: `${deg(c.temperature_2m)}, ${sky(c.weather_code).toLowerCase()}`, sub: [...new Set([g.name, g.admin1, g.country].filter(Boolean))].join(', '), rows: [['Feels like', deg(c.apparent_temperature)], ['Humidity', c.relative_humidity_2m + '%'], ['Wind', Math.round(c.wind_speed_10m) + ' km/h']],
        table: { head: ['Day', 'Sky', 'High / low', 'Rain chance'], rows: d.time.map((t, i) => [new Date(t + 'T12:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }), sky(d.weather_code[i]), `${Math.round(d.temperature_2m_max[i])}° / ${Math.round(d.temperature_2m_min[i])}°`, d.precipitation_probability_max[i] == null ? '' : d.precipitation_probability_max[i] + '%']) } };
    }
  }
];
export const byId = id => LOOKUPS.find(l => l.id === id);
export const detect = s => { const t = s.trim(); return t ? LOOKUPS.find(l => l.match(t)) || null : null; };
export async function run(l, value) {
  const r = await l.run(l.secret ? value : value.trim());
  r.rows = (r.rows || []).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)]);
  return r;
}

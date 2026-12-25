// node --test lookup/lookups.test.mjs   (offline: replies are samples in each API's documented shape)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { detect, byId, run, host, luhn, setPhoneLoader } from './lookups.js';
setPhoneLoader(async () => createRequire(import.meta.url)('./vendor/libphonenumber-max.js'));
const row = (r, k) => r.rows.find(x => x[0] === k)?.[1];
let calls = [];
const serve = routes => { calls = []; globalThis.fetch = async u => { calls.push(String(u)); const k = Object.keys(routes).find(k => String(u).includes(k)); const v = k ? routes[k] : 404; if (v instanceof Error) throw v; return typeof v === 'number' ? new Response('', { status: v }) : new Response(typeof v === 'string' ? v : JSON.stringify(v)); }; };

test('detects each kind of input', () => {
  for (const [s, id] of Object.entries({ hdfc0000001: 'ifsc', '27AAPFU0939F1ZV': 'gstin', 110014: 'pin', '110 014': 'pin', 'MH 12 AB 1234': 'plate', '22BH1234AA': 'plate', 'dl3cab1234': 'plate', '490154203237518': 'imei', '8.8.8.8': 'ip', '2001:4860:4860::8888': 'ip', 'a@b.co': 'email', '9876543210': 'phone', '+1 202-456-1111': 'phone', '@octocat': 'github', 'https://www.example.com/x?y': 'domain', 'New Delhi': 'weather', 'São Paulo': 'weather', 'दिल्ली': 'weather' })) assert.equal(detect(s)?.id, id, s);
  for (const s of ['', '  ', '999.1.1.1', '???']) assert.equal(detect(s), null, s);
});
test('GSTIN check digit', async () => {
  const r = await run(byId('gstin'), '27aapfu0939f1zv'); assert.equal(r.tone, 'good'); assert.equal(row(r, 'State'), 'Maharashtra'); assert.equal(row(r, 'Business type'), 'Firm or LLP');
  assert.equal((await run(byId('gstin'), '27AAPFU0939F1ZW')).tone, 'bad');
});
test('IMEI check digit', () => { assert.ok(luhn('490154203237518')); assert.ok(!luhn('490154203237519')); });
test('plates', async () => {
  let r = await run(byId('plate'), 'MH12AB1234'); assert.equal(r.title, 'Maharashtra'); assert.equal(row(r, 'RTO code'), 'MH-12');
  r = await run(byId('plate'), 'DL3CAB1234'); assert.equal(row(r, 'RTO code'), 'DL-03'); assert.equal(row(r, 'Series'), 'CAB');
  await assert.rejects(run(byId('plate'), 'ZZ12AB1234'), /Enter a plate/);
});
test('phone numbers stay on the device', async () => {
  serve({}); const r = await run(byId('phone'), '9876543210'); assert.equal(r.tone, 'good'); assert.equal(row(r, 'Country'), 'India'); assert.equal(row(r, 'Line type'), 'Mobile'); assert.equal(calls.length, 0);
  assert.equal(row(await run(byId('phone'), '+1 202-456-1111'), 'Country'), 'United States');
});
test('IFSC, found and missing', async () => {
  serve({ HDFC0000001: { BANK: 'HDFC Bank', BRANCH: 'X', IFSC: 'HDFC0000001', UPI: true, SWIFT: null } });
  const r = await run(byId('ifsc'), 'hdfc0000001'); assert.equal(r.title, 'HDFC Bank'); assert.equal(row(r, 'UPI'), 'Yes'); assert.equal(row(r, 'SWIFT'), undefined);
  await assert.rejects(run(byId('ifsc'), 'HDFC0999999'), /No branch uses/);
});
test('PIN code, found and missing', async () => {
  serve({ '/110014': [{ PostOffice: [{ Name: 'Jangpura', District: 'South Delhi', State: 'Delhi', BranchType: 'Sub Post Office', DeliveryStatus: 'Delivery' }] }], '/999999': [{ Status: 'Error', PostOffice: null }] });
  assert.equal((await run(byId('pin'), '110014')).title, 'South Delhi, Delhi'); await assert.rejects(run(byId('pin'), '999999'), /No post office/);
});
test('password: only five hash characters are sent', async () => {
  serve({ '/range/5BAA6': '1E4C9B93F3F0682250B6CF8331B7EE68FD8:42\r\n00000000000000000000000000000000000:1' });
  const r = await run(byId('password'), 'password'); assert.equal(r.sub, 'Seen 42 times'); assert.deepEqual(calls, ['https://api.pwnedpasswords.com/range/5BAA6']);
});
test('email sends the domain only', async () => {
  serve({ 'name=_dmarc.b.co&type=TXT': { Status: 0, Answer: [{ type: 16, data: '"v=DMARC1; p=reject"' }] }, 'name=b.co&type=MX': { Status: 0, Answer: [{ type: 15, data: '10 mx.b.co.' }] }, 'name=b.co&type=TXT': { Status: 0 } });
  const r = await run(byId('email'), 'secret@b.co'); assert.equal(row(r, 'Mail servers'), 'mx.b.co'); assert.equal(row(r, 'DMARC'), 'Set: rejects fakes'); assert.equal(row(r, 'SPF'), 'Missing'); assert.ok(!calls.join().includes('secret'));
});
test('domain steps up from a subdomain', async () => {
  serve({ 'domain/a.example.com': 404, 'domain/example.com': { ldhName: 'EXAMPLE.COM', events: [{ eventAction: 'registration', eventDate: '1995-08-14T04:00:00Z' }] } });
  const r = await run(byId('domain'), 'https://a.example.com/p'); assert.equal(r.title, 'example.com'); assert.match(r.sub, /years old/);
  assert.throws(() => host('not a domain'), /Enter a domain/);
});
test('network failures read clearly', async () => {
  serve({ geojs: new TypeError('failed') }); await assert.rejects(run(byId('ip'), '8.8.8.8'), /Could not reach get.geojs.io/);
  serve({ geojs: 429 }); await assert.rejects(run(byId('ip'), ''), /request limit/);
});

/* Trips app: instant spends.
 * Card spends come from Capital One's purchase alert emails in Gmail, the moment they arrive.
 * Cash spends typed in the app are kept in the travel sheet's "Spends" tab, so both phones see them.
 *
 * Set up once (about 3 minutes):
 * 1. script.google.com > New project, name it "Trips spends", paste this whole file over Code.gs.
 * 2. Change SECRET below to the same secret key the app's live refresh uses.
 * 3. Deploy > New deployment > Web app: Execute as "Me", Who has access "Anyone". Allow Gmail and Sheets.
 * 4. Copy the web app address into the app: Trips tab > Settings: instant spends.
 */
const SECRET = 'CHANGE-ME';
const SHEET_ID = '1zEoeQ_ZXAXOPXDhHp_uCAPGGmEubNerQKA6pfmiGHIQ'; // ER & MD Travel
const TAB = 'Spends';
const HEAD = ['Id', 'Date', 'Amount (USD)', 'What', 'Currency', 'Local amount', 'Added'];

const out_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

function tab_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let s = ss.getSheetByName(TAB);
  if (!s) { s = ss.insertSheet(TAB); s.appendRow(HEAD); s.setFrozenRows(1); }
  return s;
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== SECRET) return out_({ error: 'key' });
  try {
    const from = p.from || Utilities.formatDate(new Date(Date.now() - 30 * 864e5), 'UTC', 'yyyy-MM-dd');
    const to = p.to || Utilities.formatDate(new Date(Date.now() + 2 * 864e5), 'UTC', 'yyyy-MM-dd');
    return out_({ ok: true, at: new Date().toISOString(), card: card_(from, to), cash: cash_() });
  } catch (err) { return out_({ error: String(err && err.message || err) }); }
}

function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ error: 'bad request' }); }
  if (b.key !== SECRET) return out_({ error: 'key' });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const s = tab_(), ids = s.getRange(1, 1, s.getLastRow(), 1).getValues().map(r => String(r[0]));
    if (b.action === 'add') {
      const c = b.entry || {};
      if (!c.id || !(Number(c.amt) > 0)) return out_({ error: 'missing amount' });
      if (ids.indexOf(String(c.id)) < 0)
        s.appendRow([String(c.id), String(c.d || ''), Number(c.amt), String(c.what || ''), String(c.cur || 'USD'), Number(c.local || c.amt), new Date()]);
      return out_({ ok: true });
    }
    if (b.action === 'delete') {
      const i = ids.indexOf(String(b.id));
      if (i > 0) s.deleteRow(i + 1);
      return out_({ ok: true });
    }
    return out_({ error: 'unknown action' });
  } finally { lock.releaseLock(); }
}

function cash_() {
  const s = tab_(), n = s.getLastRow();
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, 6).getDisplayValues()
    .filter(r => r[0] && r[2])
    .map(r => ({ id: r[0], d: r[1], amt: Number(String(r[2]).replace(/[^0-9.\-]/g, '')), what: r[3], cur: r[4] || 'USD', local: Number(String(r[5]).replace(/[^0-9.\-]/g, '')) || null }));
}

/* Capital One purchase alerts. Two shapes are read:
 *  "...on December 18, 2026, at PRET A MANGER, a pending authorization or purchase in the amount of $12.40 was placed..."
 *  "Merchant\nPRET A MANGER\nAmount\n$12.40" (the newer layout)                                                    */
// Searches all mail but spam and trash, so alerts a Gmail filter archives and marks read are still found.
function card_(from, to) {
  const q = 'from:capitalone.com after:' + from.replace(/-/g, '/') + ' before:' + to.replace(/-/g, '/');
  const seen = {}, res = [];
  for (const th of GmailApp.search(q, 0, 300)) for (const m of th.getMessages()) {
    const subj = m.getSubject() || '';
    if (/declin|payment|statement|credit (was )?posted|refund|balance|autopay|due|reward|offer|limit increase/i.test(subj)) continue;
    if (!/transaction|purchase|charged|authoriz/i.test(subj)) continue;
    const body = m.getPlainBody() || '';
    let what = '', amt = NaN;
    let x = body.match(/\bat\s+([^\n]+?),\s+a pending authorization or purchase in the amount of\s+\$([\d,]+\.\d\d)/i);
    if (x) { what = x[1]; amt = +x[2].replace(/,/g, ''); }
    if (!x) {
      x = body.match(/Merchant\s*\n+\s*(.+?)\s*\n+\s*Amount\s*\n+\s*\$([\d,]+\.\d\d)/i);
      if (x) { what = x[1]; amt = +x[2].replace(/,/g, ''); }
    }
    if (!x || !(amt > 0)) continue;
    const card = ((body.match(/ending in\s+(\d{4})/i) || [])[1]) || '';
    const at = m.getDate().toISOString();
    // The card holder's alert and the authorised user's "FYI" email can describe the same purchase.
    const k = what.toUpperCase() + '|' + amt.toFixed(2) + '|' + at.slice(0, 10);
    if (seen[k]) continue; seen[k] = 1;
    res.push({ id: m.getId(), at, amt, what: what.trim(), card });
  }
  return res;
}

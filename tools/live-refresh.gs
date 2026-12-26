/* Trips app: live refresh. Runs in Evan's Google account (script.google.com), not on the website.
   Reads the main calendar and the travel sheet's Items tab, and keeps the "App edits" tab.
   It never changes the calendar or the Items tab.
   When the refresh button is pressed it also starts the travel email check (a Claude scheduled task). It never reads email itself.
   Needs the "Google Calendar API" service (Services +). Deploy as a web app: execute as Me, access Anyone.
   Set your own SECRET and CHECK_TOKEN in the copy you deploy. Never commit them: this repository is public. */
const SECRET = 'CHANGE-ME';
const CHECK_TOKEN = ''; // from the scheduled task's API trigger; leave empty to turn email checks off
const CHECK_URL = 'https://api.anthropic.com/v1/claude_code/routines/trig_01UrwoUbG3LexJg6hqqrutfU/fire';
const CHECK_GAP = 15 * 60 * 1000; // at most one check every 15 minutes, across both phones
const SHEET_ID = '1zEoeQ_ZXAXOPXDhHp_uCAPGGmEubNerQKA6pfmiGHIQ';

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const allowed = key => SECRET !== 'CHANGE-ME' && key === SECRET;

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!allowed(p.key)) return out({ error: 'key' });
  try {
    const day = /^\d{4}-\d\d-\d\d$/;
    if (!day.test(p.from) || !day.test(p.to)) throw new Error('dates missing');
    const events = [];
    let pageToken;
    do {
      const r = Calendar.Events.list('primary', {
        timeMin: p.from + 'T00:00:00Z', timeMax: p.to + 'T23:59:59Z',
        singleEvents: true, orderBy: 'startTime', maxResults: 250, pageToken: pageToken
      });
      for (const v of r.items || []) events.push({
        summary: v.summary, description: v.description, location: v.location, start: v.start, end: v.end,
        colorId: v.colorId, transparency: v.transparency, htmlLink: v.htmlLink
      });
      pageToken = r.nextPageToken;
    } while (pageToken);
    const items = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Items').getDataRange().getDisplayValues().slice(1).filter(r => r[0]);
    return out({ events: events, items: items });
  } catch (err) { return out({ error: err.message }); }
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out({ error: 'bad request' }); }
  if (!allowed(b.key)) return out({ error: 'key' });
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    if (b.action === 'check') return out(startCheck());
    const book = SpreadsheetApp.openById(SHEET_ID);
    let tab = book.getSheetByName('App edits');
    if (b.action === 'list') {
      const edits = {};
      if (tab) for (const r of tab.getDataRange().getDisplayValues().slice(1)) {
        if (r[0]) try { edits[r[0]] = JSON.parse(r[2]); } catch (err) {}
      }
      return out({ ok: true, edits: edits });
    }
    if (!b.k || (b.action !== 'save' && b.action !== 'undo')) return out({ error: 'unknown action' });
    if (!tab) {
      tab = book.insertSheet('App edits', book.getNumSheets());
      tab.getRange('A:D').setNumberFormat('@');
      tab.getRange(1, 1, 1, 4).setValues([['Key', 'Trip', 'Edit as JSON', 'Updated']]);
    }
    const at = tab.getDataRange().getDisplayValues().findIndex((r, i) => i > 0 && r[0] === b.k) + 1;
    if (b.action === 'undo') { if (at) tab.deleteRow(at); return out({ ok: true }); }
    const n = at || tab.getLastRow() + 1;
    tab.getRange(n, 1, 1, 4).setNumberFormat('@').setValues([[b.k, b.trip || '', JSON.stringify(b.edit || {}), new Date().toISOString()]]);
    return out({ ok: true });
  } catch (err) { return out({ error: err.message }); }
  finally { lock.releaseLock(); }
}

function startCheck() {
  if (!CHECK_TOKEN) return { ok: true, off: true };
  const props = PropertiesService.getScriptProperties();
  if (Date.now() - Number(props.getProperty('lastCheck') || 0) < CHECK_GAP) return { ok: true, recent: true };
  const r = UrlFetchApp.fetch(CHECK_URL, {
    method: 'post', contentType: 'application/json', payload: '{}', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + CHECK_TOKEN, 'anthropic-version': '2023-06-01' }
  });
  const code = r.getResponseCode();
  if (code === 200) { props.setProperty('lastCheck', String(Date.now())); return { ok: true, started: true }; }
  return { error: code === 401 ? 'the check token is wrong' : code === 429 ? 'too many checks, try again later' : 'Claude answered ' + code };
}

/* Run this once in the editor: it asks for permission and checks that both sources can be read. */
function setUp() {
  const n = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Items').getLastRow() - 1;
  const c = Calendar.Events.list('primary', { maxResults: 1 }).summary;
  console.log(CHECK_TOKEN ? 'Email check token is filled in' : 'No email check token yet');
  console.log('Working: ' + n + ' travel sheet rows, calendar "' + c + '"');
}

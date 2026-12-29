const SPREADSHEET_ID = '14Yh3wkxeSuzHSfQR20d3RQzVUES4m6r3ShOfAu7uYz8';
const SHEET_GID = 1735761911;
const MAX_MESSAGE_LENGTH = 50000;

function doGet() {
  return HtmlService.createHtmlOutput('Birthday message receiver is ready.');
}

function doPost(e) {
  const params = e && e.parameter ? e.parameter : {};
  const message = String(params.message || '').trim();

  // Silently accept bot submissions without saving them.
  if (String(params.website || '').trim()) return resultPage('ok');
  if (!message || message.length > MAX_MESSAGE_LENGTH) return resultPage('invalid');

  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = spreadsheet.getSheets().find(item => item.getSheetId() === SHEET_GID);
    if (!sheet) throw new Error('Target sheet tab not found.');

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow([new Date(), message]);
    } finally {
      lock.releaseLock();
    }

    return resultPage('ok');
  } catch (error) {
    console.error(error);
    return resultPage('error');
  }
}

function resultPage(result) {
  const payload = JSON.stringify({ channel: 'birthday-message-form', result: result });
  const html = '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
    '<script>window.parent.postMessage(' + payload + ', "*");</script></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

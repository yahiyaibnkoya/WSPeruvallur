/**
 * Halava 3.0 – Registrations (Google Apps Script Web App)
 * Two-way synchronised backend for Wisdom Students, Peruvallur Zone.
 *
 * Script Properties required:
 *   APPS_SCRIPT_SECRET = <strong shared secret matching Vercel APPS_SCRIPT_SECRET>
 */

const SHEET_NAME = 'Halava 3.0 – Registrations';
const SETTINGS_SHEET_NAME = '_Settings';
const META_SHEET_NAME = '_SyncMeta';
const TIMEZONE = 'Asia/Kolkata';

const HEADERS = [
  'Registration ID',
  'Registration Date & Time',
  'Full Name',
  'Age',
  'Status (Studying/Working)',
  'Class',
  'Other Class Details',
  'Profession',
  'Unit',
  'Phone Number',
  'Parent Name'
];

const ALLOWED_STATUSES = ['Studying', 'Working'];
const ALLOWED_CLASSES = ['8', '9', '10', '+1', '+2', 'Degree', 'Other'];
const ALLOWED_UNITS = [
  'Parambil Peedika',
  'Velimukku',
  'Kadappadi',
  'Mathamkulam',
  'Super Bazar'
];

/**
 * One-time helper: run this manually from the Apps Script editor
 * to initialise sheets, headers, plain-text column formatting, and triggers.
 */
function initializeSpreadsheetAndTriggers() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureSetup_(ss);

  // Remove existing triggers for these handlers to avoid duplicates
  const existing = ScriptApp.getProjectTriggers();
  for (let i = 0; i < existing.length; i++) {
    const fn = existing[i].getHandlerFunction();
    if (fn === 'onSheetEdit' || fn === 'onSheetChange') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }

  ScriptApp.newTrigger('onSheetEdit')
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  ScriptApp.newTrigger('onSheetChange')
    .forSpreadsheet(ss)
    .onChange()
    .create();

  Logger.log('Halava 3.0 spreadsheet and two-way sync triggers initialised successfully.');
}

/**
 * Health check endpoint (does not expose any registration data).
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'Halava 3.0 – Registrations API',
    timezone: TIMEZONE
  });
}

/**
 * Main authenticated JSON API entrypoint called by the Vercel backend.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, statusCode: 400, error: 'Missing request payload.' });
    }

    const body = JSON.parse(e.postData.contents);
    const configuredSecret = PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SECRET') || '';
    if (!configuredSecret) {
      return jsonResponse_({
        ok: false,
        statusCode: 503,
        error: 'APPS_SCRIPT_SECRET is not configured in Script Properties.'
      });
    }

    if (!body.secret || String(body.secret) !== String(configuredSecret)) {
      return jsonResponse_({ ok: false, statusCode: 401, error: 'Unauthorized request.' });
    }

    const action = String(body.action || '').trim();
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'getStatus') {
      ensureSetup_(ss);
      return jsonResponse_({ ok: true, status: getRegistrationStatus_(ss) });
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      ensureSetup_(ss);

      switch (action) {
        case 'setStatus':
          return handleSetStatus_(ss, body.status);
        case 'register':
          return handleRegister_(ss, body.record, true);
        case 'create':
          return handleRegister_(ss, body.record, false);
        case 'list':
          return handleList_(ss);
        case 'update':
          return handleUpdate_(ss, body.registrationId, body.expectedVersion, body.record);
        case 'delete':
          return handleDelete_(ss, body.registrationId);
        default:
          return jsonResponse_({ ok: false, statusCode: 400, error: 'Unknown action: ' + action });
      }
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      statusCode: 500,
      error: err && err.message ? err.message : 'Internal Apps Script error.'
    });
  }
}

/**
 * Installable trigger: fires when an admin edits cells directly in Google Sheets.
 */
function onSheetEdit(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== SHEET_NAME) return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;

  try {
    const ss = sheet.getParent();
    ensureSetup_(ss);
    const startRow = e.range.getRow();
    const numRows = e.range.getNumRows();
    const metaMap = getMetaMap_(ss);

    for (let r = startRow; r < startRow + numRows; r++) {
      if (r <= 1) continue;
      const rowValues = sheet.getRange(r, 1, 1, HEADERS.length).getValues()[0];
      const hasData = rowValues.slice(2).some(function (cell) {
        return String(cell || '').trim() !== '';
      });
      if (!hasData) continue;

      let regId = String(rowValues[0] || '').trim();
      if (!regId) {
        regId = generateUniqueId_(ss);
        const idCell = sheet.getRange(r, 1);
        idCell.setNumberFormat('@');
        idCell.setValue(regId);
      }

      const regDate = String(rowValues[1] || '').trim();
      if (!regDate) {
        const dateCell = sheet.getRange(r, 2);
        dateCell.setNumberFormat('@');
        dateCell.setValue(formatNowIST_());
      }

      const currentVersion = metaMap[regId] ? Number(metaMap[regId].version) : 0;
      metaMap[regId] = {
        updatedAt: new Date().toISOString(),
        version: currentVersion + 1
      };
    }

    saveMetaMap_(ss, metaMap);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Installable trigger: handles row insertions, pastes, and deletions in Google Sheets.
 */
function onSheetChange(e) {
  const ss = (e && e.source) ? e.source : SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;

  try {
    ensureSetup_(ss);
    normalizeRowsAndMeta_(ss);
  } finally {
    lock.releaseLock();
  }
}

/* ==========================================================================
   Action Handlers
   ========================================================================== */

function handleSetStatus_(ss, nextStatus) {
  const status = String(nextStatus || '').toUpperCase().trim();
  if (status !== 'OPEN' && status !== 'CLOSED') {
    return jsonResponse_({ ok: false, statusCode: 400, error: 'Status must be OPEN or CLOSED.' });
  }

  const settingsSheet = ss.getSheetByName(SETTINGS_SHEET_NAME);
  settingsSheet.getRange('A1:B2').setValues([
    ['Key', 'Value'],
    ['registration_status', status]
  ]);

  return jsonResponse_({ ok: true, status: status });
}

function handleRegister_(ss, rawRecord, enforceOpenStatus) {
  if (enforceOpenStatus && getRegistrationStatus_(ss) !== 'OPEN') {
    return jsonResponse_({
      ok: false,
      statusCode: 403,
      error: 'Registrations are currently closed.'
    });
  }

  const validation = validateRecord_(rawRecord);
  if (!validation.valid) {
    return jsonResponse_({
      ok: false,
      statusCode: 400,
      error: validation.error
    });
  }

  const data = validation.data;
  const sheet = ss.getSheetByName(SHEET_NAME);
  const regId = generateUniqueId_(ss);
  const registeredAt = formatNowIST_();
  const nextRow = Math.max(sheet.getLastRow() + 1, 2);

  const rowValues = [
    regId,
    registeredAt,
    data.fullName,
    data.age,
    data.status,
    data.studentClass,
    data.otherClass,
    data.profession,
    data.unit,
    data.phoneNumber,
    data.parentName
  ];

  const rowRange = sheet.getRange(nextRow, 1, 1, HEADERS.length);
  sheet.getRange(nextRow, 1).setNumberFormat('@');
  sheet.getRange(nextRow, 2).setNumberFormat('@');
  sheet.getRange(nextRow, 6).setNumberFormat('@');
  sheet.getRange(nextRow, 10).setNumberFormat('@');
  rowRange.setValues([rowValues]);

  const metaMap = getMetaMap_(ss);
  const updatedAt = new Date().toISOString();
  metaMap[regId] = { updatedAt: updatedAt, version: 1 };
  saveMetaMap_(ss, metaMap);

  return jsonResponse_({
    ok: true,
    record: rowToRecord_(rowValues, metaMap[regId])
  });
}

function handleList_(ss) {
  normalizeRowsAndMeta_(ss);

  const sheet = ss.getSheetByName(SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const metaMap = getMetaMap_(ss);
  const records = [];

  if (lastRow >= 2) {
    const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const hasData = row.some(function (cell) {
        return String(cell || '').trim() !== '';
      });
      if (!hasData) continue;

      const regId = String(row[0] || '').trim();
      records.push(rowToRecord_(row, metaMap[regId]));
    }
  }

  return jsonResponse_({
    ok: true,
    status: getRegistrationStatus_(ss),
    records: records
  });
}

function handleUpdate_(ss, registrationId, expectedVersion, rawRecord) {
  const regId = String(registrationId || '').trim();
  if (!regId) {
    return jsonResponse_({ ok: false, statusCode: 400, error: 'Registration ID is required.' });
  }

  const validation = validateRecord_(rawRecord);
  if (!validation.valid) {
    return jsonResponse_({ ok: false, statusCode: 400, error: validation.error });
  }

  const sheet = ss.getSheetByName(SHEET_NAME);
  const rowIndex = findRowByRegId_(sheet, regId);
  if (rowIndex === -1) {
    return jsonResponse_({
      ok: false,
      statusCode: 404,
      error: 'Registration not found. It may have been deleted directly in Google Sheets.'
    });
  }

  const metaMap = getMetaMap_(ss);
  const currentMeta = metaMap[regId] || { updatedAt: '', version: 1 };
  const currentVersion = Number(currentMeta.version || 1);

  if (
    expectedVersion !== null &&
    expectedVersion !== undefined &&
    !isNaN(Number(expectedVersion)) &&
    currentVersion > Number(expectedVersion)
  ) {
    const latestRow = sheet.getRange(rowIndex, 1, 1, HEADERS.length).getValues()[0];
    return jsonResponse_({
      ok: false,
      conflict: true,
      statusCode: 409,
      error: 'This record was updated directly in Google Sheets. Please reload the latest data before saving.',
      latestRecord: rowToRecord_(latestRow, currentMeta)
    });
  }

  const existingDate = sheet.getRange(rowIndex, 2).getDisplayValue() || formatNowIST_();
  const data = validation.data;
  const updatedRow = [
    regId,
    existingDate,
    data.fullName,
    data.age,
    data.status,
    data.studentClass,
    data.otherClass,
    data.profession,
    data.unit,
    data.phoneNumber,
    data.parentName
  ];

  sheet.getRange(rowIndex, 6).setNumberFormat('@');
  sheet.getRange(rowIndex, 10).setNumberFormat('@');
  sheet.getRange(rowIndex, 1, 1, HEADERS.length).setValues([updatedRow]);

  const nextMeta = {
    updatedAt: new Date().toISOString(),
    version: currentVersion + 1
  };
  metaMap[regId] = nextMeta;
  saveMetaMap_(ss, metaMap);

  return jsonResponse_({
    ok: true,
    record: rowToRecord_(updatedRow, nextMeta)
  });
}

function handleDelete_(ss, registrationId) {
  const regId = String(registrationId || '').trim();
  if (!regId) {
    return jsonResponse_({ ok: false, statusCode: 400, error: 'Registration ID is required.' });
  }

  const sheet = ss.getSheetByName(SHEET_NAME);
  const rowIndex = findRowByRegId_(sheet, regId);
  if (rowIndex === -1) {
    return jsonResponse_({
      ok: false,
      statusCode: 404,
      error: 'Registration not found. It may have already been deleted.'
    });
  }

  sheet.deleteRow(rowIndex);

  const metaMap = getMetaMap_(ss);
  if (metaMap[regId]) {
    delete metaMap[regId];
    saveMetaMap_(ss, metaMap);
  }

  return jsonResponse_({ ok: true, registrationId: regId });
}

/* ==========================================================================
   Sheet Initialisation & Normalisation Helpers
   ========================================================================== */

function ensureSetup_(ss) {
  let regSheet = ss.getSheetByName(SHEET_NAME);
  if (!regSheet) {
    const firstSheet = ss.getSheets()[0];
    if (firstSheet && firstSheet.getLastRow() === 0 && firstSheet.getName() === 'Sheet1') {
      firstSheet.setName(SHEET_NAME);
      regSheet = firstSheet;
    } else {
      regSheet = ss.insertSheet(SHEET_NAME, 0);
    }
  }

  if (regSheet.getLastRow() === 0) {
    regSheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    const headerRange = regSheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#ED1C24');
    headerRange.setFontColor('#FFFFFF');
    regSheet.setFrozenRows(1);
  }

  // Ensure text format for ID, Timestamp, Class (+1/+2), and Phone (+91...)
  const maxRows = Math.max(regSheet.getMaxRows(), 2);
  regSheet.getRange(2, 1, maxRows - 1, 2).setNumberFormat('@');
  regSheet.getRange(2, 6, maxRows - 1, 1).setNumberFormat('@');
  regSheet.getRange(2, 10, maxRows - 1, 1).setNumberFormat('@');

  let settingsSheet = ss.getSheetByName(SETTINGS_SHEET_NAME);
  if (!settingsSheet) {
    settingsSheet = ss.insertSheet(SETTINGS_SHEET_NAME);
    settingsSheet.getRange('A1:B2').setValues([
      ['Key', 'Value'],
      ['registration_status', 'OPEN']
    ]);
    settingsSheet.hideSheet();
  }

  let metaSheet = ss.getSheetByName(META_SHEET_NAME);
  if (!metaSheet) {
    metaSheet = ss.insertSheet(META_SHEET_NAME);
    metaSheet.getRange('A1:C1').setValues([['Registration ID', 'Updated At', 'Version']]);
    metaSheet.hideSheet();
  }
}

function normalizeRowsAndMeta_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const metaMap = getMetaMap_(ss);
  const activeIds = {};
  let sheetChanged = false;
  let metaChanged = false;

  if (lastRow >= 2) {
    const range = sheet.getRange(2, 1, lastRow - 1, HEADERS.length);
    const rows = range.getValues();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const hasUserContent = row.slice(2).some(function (cell) {
        return String(cell || '').trim() !== '';
      });
      if (!hasUserContent) continue;

      let regId = String(row[0] || '').trim();
      if (!regId) {
        regId = generateUniqueId_(ss, activeIds);
        rows[i][0] = regId;
        sheetChanged = true;
      }

      if (!String(row[1] || '').trim()) {
        rows[i][1] = formatNowIST_();
        sheetChanged = true;
      }

      activeIds[regId] = true;
      if (!metaMap[regId]) {
        metaMap[regId] = { updatedAt: new Date().toISOString(), version: 1 };
        metaChanged = true;
      }
    }

    if (sheetChanged) {
      range.setValues(rows);
    }
  }

  // Clean up metadata for rows deleted directly in Google Sheets
  const metaKeys = Object.keys(metaMap);
  for (let k = 0; k < metaKeys.length; k++) {
    if (!activeIds[metaKeys[k]]) {
      delete metaMap[metaKeys[k]];
      metaChanged = true;
    }
  }

  if (metaChanged) {
    saveMetaMap_(ss, metaMap);
  }
}

function getRegistrationStatus_(ss) {
  const settingsSheet = ss.getSheetByName(SETTINGS_SHEET_NAME);
  if (!settingsSheet) return 'OPEN';
  const val = String(settingsSheet.getRange('B2').getValue() || 'OPEN').toUpperCase().trim();
  return val === 'CLOSED' ? 'CLOSED' : 'OPEN';
}

function getMetaMap_(ss) {
  const metaSheet = ss.getSheetByName(META_SHEET_NAME);
  const map = {};
  if (!metaSheet || metaSheet.getLastRow() < 2) return map;

  const rows = metaSheet.getRange(2, 1, metaSheet.getLastRow() - 1, 3).getValues();
  for (let i = 0; i < rows.length; i++) {
    const id = String(rows[i][0] || '').trim();
    if (!id) continue;
    map[id] = {
      updatedAt: String(rows[i][1] || ''),
      version: Number(rows[i][2] || 1)
    };
  }
  return map;
}

function saveMetaMap_(ss, metaMap) {
  const metaSheet = ss.getSheetByName(META_SHEET_NAME);
  metaSheet.clearContents();
  const keys = Object.keys(metaMap);
  const out = [['Registration ID', 'Updated At', 'Version']];

  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    out.push([id, metaMap[id].updatedAt || new Date().toISOString(), Number(metaMap[id].version || 1)]);
  }

  metaSheet.getRange(1, 1, out.length, 3).setValues(out);
}

function findRowByRegId_(sheet, regId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === regId) {
      return i + 2;
    }
  }
  return -1;
}

function generateUniqueId_(ss, extraReserved) {
  const sheet = ss.getSheetByName(SHEET_NAME);
  const existing = extraReserved ? Object.assign({}, extraReserved) : {};
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      const id = String(ids[i][0] || '').trim();
      if (id) existing[id] = true;
    }
  }

  let candidate = '';
  do {
    candidate = 'HAL3-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  } while (existing[candidate]);

  return candidate;
}

function formatNowIST_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd hh:mm:ss a') + ' IST';
}

function extractIsoDate_(dateVal) {
  if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
    return Utilities.formatDate(dateVal, TIMEZONE, 'yyyy-MM-dd');
  }
  const str = String(dateVal || '').trim();
  const isoMatch = str.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[0];
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    const dd = ('0' + dmyMatch[1]).slice(-2);
    const mm = ('0' + dmyMatch[2]).slice(-2);
    return dmyMatch[3] + '-' + mm + '-' + dd;
  }
  return '';
}

function rowToRecord_(row, meta) {
  const regDateRaw = row[1] instanceof Date
    ? Utilities.formatDate(row[1], TIMEZONE, 'yyyy-MM-dd hh:mm:ss a') + ' IST'
    : String(row[1] || '').trim();

  return {
    registrationId: String(row[0] || '').trim(),
    registeredAt: regDateRaw,
    registrationDateISO: extractIsoDate_(row[1]),
    fullName: String(row[2] || '').trim(),
    age: row[3] !== '' && row[3] !== null ? Number(row[3]) : '',
    status: String(row[4] || '').trim(),
    studentClass: String(row[5] || '').trim(),
    otherClass: String(row[6] || '').trim(),
    profession: String(row[7] || '').trim(),
    unit: String(row[8] || '').trim(),
    phoneNumber: String(row[9] || '').trim(),
    parentName: String(row[10] || '').trim(),
    updatedAt: meta && meta.updatedAt ? String(meta.updatedAt) : '',
    version: meta && meta.version ? Number(meta.version) : 1
  };
}

function validateRecord_(raw) {
  const r = raw || {};
  const fullName = String(r.fullName || '').trim();
  if (fullName.length < 2) {
    return { valid: false, error: 'Full Name is required.' };
  }

  const ageStr = String(r.age === undefined || r.age === null ? '' : r.age).trim();
  if (!/^\d+$/.test(ageStr)) {
    return { valid: false, error: 'Age must contain digits only.' };
  }
  const age = parseInt(ageStr, 10);
  if (age < 5 || age > 99) {
    return { valid: false, error: 'Age must be between 5 and 99.' };
  }

  const status = String(r.status || '').trim();
  if (ALLOWED_STATUSES.indexOf(status) === -1) {
    return { valid: false, error: 'Status must be Studying or Working.' };
  }

  let studentClass = '';
  let otherClass = '';
  let profession = '';

  if (status === 'Studying') {
    studentClass = String(r.studentClass || '').trim();
    if (ALLOWED_CLASSES.indexOf(studentClass) === -1) {
      return { valid: false, error: 'Please select a valid Class.' };
    }
    if (studentClass === 'Other') {
      otherClass = String(r.otherClass || '').trim();
      if (otherClass.length < 2) {
        return { valid: false, error: 'Please specify your Class / Course.' };
      }
    }
  } else {
    profession = String(r.profession || '').trim();
    if (profession.length < 2) {
      return { valid: false, error: 'Profession is required.' };
    }
  }

  const unit = String(r.unit || '').trim();
  if (ALLOWED_UNITS.indexOf(unit) === -1) {
    return { valid: false, error: 'Please select a valid Unit.' };
  }

  const phoneNumber = String(r.phoneNumber || '').trim();
  const digits = phoneNumber.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return { valid: false, error: 'Please enter a valid Phone Number.' };
  }

  const parentName = String(r.parentName || '').trim();
  if (parentName.length < 2) {
    return { valid: false, error: 'Parent Name is required.' };
  }

  return {
    valid: true,
    data: {
      fullName: fullName,
      age: age,
      status: status,
      studentClass: studentClass,
      otherClass: otherClass,
      profession: profession,
      unit: unit,
      phoneNumber: phoneNumber,
      parentName: parentName
    }
  };
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

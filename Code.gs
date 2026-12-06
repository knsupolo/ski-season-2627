/**
 * ============================================================
 *  26/27 가족 스키 작전본부 - 구글 Apps Script 백엔드 (Code.gs)
 * ============================================================
 *  웹앱(app.js)이 보내는 모든 action 요청을 처리합니다.
 *    - STATUS          : 비밀번호가 설정되어 있는지 / 잠금 상태 확인
 *    - CREATE_PASSWORD : 최초 1회 가족 공용 비밀번호 만들기
 *    - LOGIN           : 비밀번호로 로그인 → 토큰 발급
 *    - LOGOUT          : 현재 기기 토큰 폐기
 *    - CHANGE_PASSWORD : 비밀번호 변경 (다른 기기는 모두 로그아웃)
 *    - GET_STATE       : 시트에 저장된 앱 데이터 불러오기
 *    - SYNC_STATE      : 앱 데이터를 시트에 저장하기
 *
 *  ※ 비밀번호는 원문이 아니라 '소금(salt) + SHA-256 해시'로만 저장됩니다.
 *  ※ 비밀번호/토큰은 [프로젝트 설정 > 스크립트 속성]에, 앱 데이터는 시트 "APP_STATE" 탭에 저장됩니다.
 * ============================================================
 */

// ▼ 시트에 '확장 프로그램 > Apps Script'로 만든 스크립트라면 비워 두세요.
//   (독립 스크립트라면 스프레드시트 주소의 /d/ 와 /edit 사이 ID를 넣으세요.)
const SPREADSHEET_ID = '';

const STATE_SHEET_NAME = 'APP_STATE';          // 앱 데이터 저장용 탭 이름
const CHUNK_SIZE = 45000;                      // 셀 1칸 최대 50,000자 → 45,000자씩 나눠 저장
const TOKEN_DAYS = 30;                         // 로그인 유지 기간(일)
const MAX_FAIL = 5;                            // 비밀번호 연속 오류 허용 횟수
const LOCK_MINUTES = 10;                       // 5회 오류 시 잠금 시간(분)

const PROPS = PropertiesService.getScriptProperties();

/* ---------------- 진입점 ---------------- */

// 앱은 POST(text/plain, JSON 문자열)로 요청합니다.
function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonOut({ ok: false, error: '요청 형식이 올바르지 않습니다.' });
  }
  return jsonOut(route(body));
}

// 브라우저로 주소를 직접 열었을 때 서버가 살아 있는지 확인용
function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (action === 'STATUS') return jsonOut(route({ action: 'STATUS' }));
  return jsonOut({ ok: true, message: '스키 작전본부 서버 정상 동작 중', hasPassword: hasPassword() });
}

/* ---------------- action 분기 ---------------- */

function route(body) {
  const action = String(body.action || '').toUpperCase();
  try {
    switch (action) {
      case 'STATUS':          return handleStatus();
      case 'CREATE_PASSWORD': return handleCreatePassword(body);
      case 'LOGIN':           return handleLogin(body);
      case 'LOGOUT':          return handleLogout(body);
      case 'CHANGE_PASSWORD': return handleChangePassword(body);
      case 'GET_STATE':       return handleGetState(body);
      case 'SYNC_STATE':      return handleSyncState(body);
      default:                return { ok: false, error: '알 수 없는 Action 요청: ' + action };
    }
  } catch (err) {
    return { ok: false, error: '서버 오류: ' + (err && err.message ? err.message : err) };
  }
}

/* ---------------- 인증 관련 ---------------- */

function handleStatus() {
  const lock = getLockInfo();
  return { ok: true, hasPassword: hasPassword(), locked: lock.locked, remainSeconds: lock.remainSeconds };
}

function handleCreatePassword(body) {
  const pw = String(body.password || '').trim();
  if (pw.length < 6) return { ok: false, error: '비밀번호는 6자 이상으로 입력해 주세요.' };

  return withLock(function () {
    // 이미 누가 만들었다면 덮어쓰지 않음 (외부인이 비번을 새로 만드는 것 방지)
    if (hasPassword()) return { ok: false, error: '이미 가족 비밀번호가 설정되어 있습니다. 새로고침 후 로그인해 주세요.' };
    savePassword(pw);
    resetFailCount();
    return Object.assign({ ok: true }, issueToken());
  });
}

function handleLogin(body) {
  const pw = String(body.password || '').trim();
  if (!hasPassword()) return { ok: false, error: '아직 비밀번호가 설정되지 않았습니다. 새로고침해 주세요.' };

  return withLock(function () {
    const lock = getLockInfo();
    if (lock.locked) return { ok: false, locked: true, remainSeconds: lock.remainSeconds, error: '잠금 상태입니다.' };

    if (!checkPassword(pw)) {
      const fails = addFailCount();
      if (fails >= MAX_FAIL) {
        PROPS.setProperty('LOCK_UNTIL', String(Date.now() + LOCK_MINUTES * 60 * 1000));
        resetFailCount();
        return { ok: false, locked: true, remainSeconds: LOCK_MINUTES * 60, error: '비밀번호 5회 오류로 잠겼습니다.' };
      }
      return { ok: false, error: '비밀번호가 일치하지 않습니다. (' + fails + '/' + MAX_FAIL + ')' };
    }
    resetFailCount();
    return Object.assign({ ok: true }, issueToken());
  });
}

function handleLogout(body) {
  return withLock(function () {
    const tokens = loadTokens();
    delete tokens[String(body.token || '')];
    saveTokens(tokens);
    return { ok: true };
  });
}

function handleChangePassword(body) {
  const cur = String(body.currentPassword || '').trim();
  const next = String(body.newPassword || '').trim();
  if (next.length < 6) return { ok: false, error: '새 비밀번호는 6자 이상이어야 합니다.' };

  return withLock(function () {
    const lock = getLockInfo();
    if (lock.locked) return { ok: false, error: '잠금 상태입니다. 잠시 후 다시 시도해 주세요.' };
    if (!checkPassword(cur)) { addFailCount(); return { ok: false, error: '현재 비밀번호가 일치하지 않습니다.' }; }
    savePassword(next);
    resetFailCount();
    saveTokens({});                 // 모든 기기 로그아웃
    return Object.assign({ ok: true }, issueToken());   // 현재 기기만 새 토큰
  });
}

/* ---------------- 데이터 저장/불러오기 ---------------- */

function handleGetState(body) {
  if (!isValidToken(body.token)) return { ok: false, status: 'unauthorized', error: '인증이 필요합니다' };
  return { ok: true, payload: readState() };   // 저장된 게 없으면 payload: null
}

function handleSyncState(body) {
  if (!isValidToken(body.token)) return { ok: false, status: 'unauthorized', error: '인증이 필요합니다' };
  if (!body.payload || typeof body.payload !== 'object') return { ok: false, error: '저장할 데이터가 없습니다.' };
  return withLock(function () {
    writeState(body.payload);
    return { ok: true, savedAt: Date.now() };
  });
}

// 시트 "APP_STATE" 탭의 A열에 JSON을 45,000자씩 잘라 저장
function writeState(obj) {
  const sh = getStateSheet();
  const json = JSON.stringify(obj);
  const rows = [];
  for (let i = 0; i < json.length; i += CHUNK_SIZE) rows.push([json.substring(i, i + CHUNK_SIZE)]);
  sh.clearContents();
  sh.getRange(1, 2).setValue('저장 시각: ' + new Date().toLocaleString('ko-KR') + ' / 조각 수: ' + rows.length);
  if (rows.length) sh.getRange(1, 1, rows.length, 1).setValues(rows);
}

function readState() {
  const sh = getStateSheet();
  const last = sh.getLastRow();
  if (last < 1) return null;
  const json = sh.getRange(1, 1, last, 1).getValues().map(function (r) { return r[0]; }).join('');
  if (!json) return null;
  try { return JSON.parse(json); } catch (e) { return null; }
}

function getStateSheet() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(STATE_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(STATE_SHEET_NAME);
    sh.getRange('A:A').setNumberFormat('@');   // 숫자/날짜로 자동 변환되지 않게 '일반 텍스트'
  }
  return sh;
}

/* ---------------- 비밀번호 / 토큰 도우미 ---------------- */

function hasPassword() { return !!PROPS.getProperty('PW_HASH'); }

function savePassword(pw) {
  const salt = Utilities.getUuid();
  PROPS.setProperty('PW_SALT', salt);
  PROPS.setProperty('PW_HASH', sha256(salt + pw));
}

function checkPassword(pw) {
  const salt = PROPS.getProperty('PW_SALT') || '';
  const hash = PROPS.getProperty('PW_HASH') || '';
  return !!hash && sha256(salt + pw) === hash;
}

function sha256(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

// 새 토큰 발급 (기기마다 1개)
function issueToken() {
  const tokens = loadTokens();
  const now = Date.now();
  Object.keys(tokens).forEach(function (k) { if (tokens[k] < now) delete tokens[k]; });   // 만료 토큰 정리
  const token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  const expiresAt = now + TOKEN_DAYS * 24 * 60 * 60 * 1000;
  tokens[token] = expiresAt;
  saveTokens(tokens);
  return { token: token, expiresAt: expiresAt };
}

function isValidToken(token) {
  if (!token) return false;
  const exp = loadTokens()[String(token)];
  return !!exp && exp > Date.now();
}

function loadTokens() {
  try { return JSON.parse(PROPS.getProperty('TOKENS') || '{}'); } catch (e) { return {}; }
}
function saveTokens(t) { PROPS.setProperty('TOKENS', JSON.stringify(t)); }

/* ---------------- 5회 오류 잠금 ---------------- */

function getLockInfo() {
  const until = Number(PROPS.getProperty('LOCK_UNTIL') || 0);
  const remain = Math.ceil((until - Date.now()) / 1000);
  return remain > 0 ? { locked: true, remainSeconds: remain } : { locked: false, remainSeconds: 0 };
}
function addFailCount() {
  const n = Number(PROPS.getProperty('FAIL_COUNT') || 0) + 1;
  PROPS.setProperty('FAIL_COUNT', String(n));
  return n;
}
function resetFailCount() { PROPS.setProperty('FAIL_COUNT', '0'); }

/* ---------------- 공통 ---------------- */

// 여러 기기가 동시에 저장해도 꼬이지 않도록 잠금
function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * [비상용] 비밀번호를 잊었을 때: Apps Script 편집기에서 이 함수를 선택 후 ▶실행
 *  → 비밀번호·토큰이 초기화되고, 앱을 새로고침하면 '비밀번호 만들기' 화면이 다시 나옵니다.
 *  (APP_STATE 탭의 데이터는 지워지지 않습니다.)
 */
function resetFamilyPassword() {
  ['PW_HASH', 'PW_SALT', 'TOKENS', 'FAIL_COUNT', 'LOCK_UNTIL'].forEach(function (k) { PROPS.deleteProperty(k); });
  Logger.log('가족 비밀번호가 초기화되었습니다.');
}

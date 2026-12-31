// =========================================================================
// 스키 시즌 정복 v7.1 - app.js (12-29: 빠르게 열기·기기 먼저 저장 + 💾 저장 버튼) (통합 출격 기록 + 활동별 시간 누적 + 시즌패스 앞/뒷면 전체화면 뷰어)
// =========================================================================
const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbxz_f7IDUyKD6kBcRuRNhygIrbe0Sls40q2Jb4VbT0kpZGJ4Y78DBjpm6zheZJqt3_q/exec';
const STORAGE_KEY = 'VIVALDI_2627_FAMILY_SKI_APP_V66';
const SNAPSHOT_KEY = 'VIVALDI_2627_AUTO_SNAPSHOTS_V66';
const AUTH_TOKEN_KEY = 'VIVALDI_2627_AUTH_TOKEN';
const AUTH_EXP_KEY = 'VIVALDI_2627_AUTH_EXPIRES';

const memStore = {};
const safeStorage = {
  get(k) { try { return window.localStorage.getItem(k); } catch (e) { return memStore[k] || null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { memStore[k] = v; } },
  remove(k) { try { window.localStorage.removeItem(k); } catch (e) { delete memStore[k]; } }
};

const safeSession = {
  get(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} },
  remove(k) { try { window.sessionStorage.removeItem(k); } catch (e) {} }
};

function getStoredSessionToken() {
  const sTok = safeSession.get(AUTH_TOKEN_KEY);
  if (sTok) return sTok;
  const lTok = safeStorage.get(AUTH_TOKEN_KEY);
  const lExp = Number(safeStorage.get(AUTH_EXP_KEY)) || 0;
  if (lTok && (lExp === 0 || lExp > Date.now())) return lTok;
  if (lTok && lExp > 0 && lExp <= Date.now()) clearStoredSessionToken();
  return '';
}

function saveStoredSessionToken(token, expiresAt, rememberDevice) {
  clearStoredSessionToken();
  if (!token) return;
  if (rememberDevice) {
    safeStorage.set(AUTH_TOKEN_KEY, token);
    if (expiresAt) safeStorage.set(AUTH_EXP_KEY, String(expiresAt));
  } else {
    safeSession.set(AUTH_TOKEN_KEY, token);
  }
}

function clearStoredSessionToken() {
  safeStorage.remove(AUTH_TOKEN_KEY);
  safeStorage.remove(AUTH_EXP_KEY);
  safeSession.remove(AUTH_TOKEN_KEY);
}

let isAppUnlocked = false;
let lockCountdownTimer = null;
let liveClockTimer = null;

// =========================================================================
// 1. 통합 출격 활동 정의 (스키·오션월드·스노위랜드·케이블카)
// =========================================================================
const ACTIVITY_TYPES = [
  { id: 'ski', icon: '🎿', label: '스키·보드', shortLabel: '스키', badgeCls: 'bg-sky-500/20 text-sky-300 border-sky-400/50', activeCls: 'bg-sky-500 text-slate-950 border-sky-300 font-black' },
  { id: 'oceanworld', icon: '🏊', label: '오션월드·찜질', shortLabel: '오션', badgeCls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50', activeCls: 'bg-cyan-500 text-slate-950 border-cyan-300 font-black' },
  { id: 'snowyland', icon: '❄️', label: '스노위랜드', shortLabel: '스노위', badgeCls: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50', activeCls: 'bg-indigo-500 text-white border-indigo-300 font-black' },
  { id: 'cablecar', icon: '🚡', label: '삼악산케이블카', shortLabel: '케이블카', badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50', activeCls: 'bg-emerald-500 text-slate-950 border-emerald-300 font-black' }
];

function getActivityMeta(id) {
  return ACTIVITY_TYPES.find(a => a.id === id) || ACTIVITY_TYPES[0];
}

function normalizeEntryActivities(entry) {
  if (Array.isArray(entry.activities) && entry.activities.length > 0) return entry.activities;
  if (Array.isArray(entry.slopes) && entry.slopes.includes('스노위랜드') && entry.slopes.length === 1) return ['snowyland'];
  return ['ski'];
}

function getEntryActivityHoursMap(entry) {
  const acts = normalizeEntryActivities(entry);
  const totalH = Number(entry.hours) || 4;
  if (entry.activityHours && typeof entry.activityHours === 'object') {
    const out = {};
    acts.forEach(a => { out[a] = Number(entry.activityHours[a]) || 0; });
    const sum = Object.values(out).reduce((s, v) => s + v, 0);
    if (sum > 0) return out;
  }
  const each = Math.round((totalH / acts.length) * 10) / 10;
  const out = {};
  acts.forEach((a, idx) => {
    out[a] = idx === acts.length - 1 ? Math.max(0.5, Math.round((totalH - each * (acts.length - 1)) * 10) / 10) : each;
  });
  return out;
}

// =========================================================================
// 2. 홈 화면 대형 멀티 시계 위젯 (5종 + 가로모드 꽉 찬 확대 + 한글 초 단위 표기)
// =========================================================================
const CLOCK_STYLES = [
  { id: 'digital', label: '전자시계' },
  { id: 'analog', label: '아날로그' },
  { id: 'hybrid', label: '혼합형' },
  { id: 'korean', label: '한글초시계' },
  { id: 'dual', label: '듀얼바늘' }
];

function cycleClockWidgetStyle() {
  const curId = state.clockStyle || 'digital';
  const idx = CLOCK_STYLES.findIndex(x => x.id === curId);
  const next = CLOCK_STYLES[(idx + 1) % CLOCK_STYLES.length];
  state.clockStyle = next.id;
  saveState(false);
  renderMultiClockWidget();
  showToast(`🕒 시계 위젯: [${next.label}] 스타일로 변경되었습니다.`);
}

function numberToKoreanNum(n) {
  if (n === 0) return '영';
  const tensWords = ['', '십', '이십', '삼십', '사십', '오십'];
  const onesWords = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  return `${tensWords[Math.floor(n / 10)]}${onesWords[n % 10]}`;
}

function formatKoreanTime(h24, m, s) {
  const hourWords = ['열두', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한'];
  const period = h24 < 12 ? '오전' : '오후';
  const hStr = hourWords[h24 % 12] + ' 시';
  const mStr = m === 0 ? '정각' : `${numberToKoreanNum(m)} 분`;
  const sStr = `${numberToKoreanNum(s)} 초`;
  return { period, mainText: `${hStr} ${mStr} ${sStr}` };
}

function buildAnalogClockSvg(h24, m, s, sizePx = 56, showSecond = true, extraCls = '') {
  const hDeg = ((h24 % 12) + m / 60) * 30;
  const mDeg = (m + s / 60) * 6;
  const sDeg = s * 6;
  let ticks = '';
  for (let i = 0; i < 12; i++) {
    const isMain = i % 3 === 0;
    ticks += `<line x1="50" y1="${isMain ? 6 : 8}" x2="50" y2="13" stroke="currentColor" stroke-width="${isMain ? 2.5 : 1.5}" stroke-linecap="round" transform="rotate(${i * 30} 50 50)" opacity="${isMain ? 0.95 : 0.45}" />`;
  }
  return `
    <svg viewBox="0 0 100 100" style="width:${sizePx}px;height:${sizePx}px;" class="text-t-main shrink-0 ${extraCls}">
      <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="3" opacity="0.25" />
      ${ticks}
      <line x1="50" y1="50" x2="50" y2="24" stroke="currentColor" stroke-width="4" stroke-linecap="round" transform="rotate(${hDeg} 50 50)" />
      <line x1="50" y1="50" x2="50" y2="14" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" transform="rotate(${mDeg} 50 50)" />
      ${showSecond ? `<line x1="50" y1="58" x2="50" y2="11" stroke="#fb7185" stroke-width="1.6" stroke-linecap="round" transform="rotate(${sDeg} 50 50)" />` : ''}
      <circle cx="50" cy="50" r="3.5" fill="var(--accent)" />
    </svg>`;
}

function buildSecondOnlySvg(s, sizePx = 46, extraCls = '') {
  const sDeg = s * 6;
  let ticks = '';
  for (let i = 0; i < 12; i++) {
    ticks += `<line x1="50" y1="8" x2="50" y2="13" stroke="currentColor" stroke-width="1.6" transform="rotate(${i * 30} 50 50)" opacity="0.5" />`;
  }
  return `
    <svg viewBox="0 0 100 100" style="width:${sizePx}px;height:${sizePx}px;" class="text-t-sub shrink-0 ${extraCls}">
      <circle cx="50" cy="50" r="45" fill="none" stroke="#fb7185" stroke-width="2.5" opacity="0.4" />
      ${ticks}
      <text x="50" y="72" text-anchor="middle" font-size="18" font-weight="900" fill="currentColor">${String(s).padStart(2, '0')}s</text>
      <line x1="50" y1="56" x2="50" y2="12" stroke="#fb7185" stroke-width="2.5" stroke-linecap="round" transform="rotate(${sDeg} 50 50)" />
      <circle cx="50" cy="50" r="3" fill="#fb7185" />
    </svg>`;
}

function renderMultiClockWidget() {
  const container = document.getElementById('multiClockContainer');
  const badge = document.getElementById('clockStyleBadge');
  if (!container) return;
  const styleId = state.clockStyle || 'digital';
  const meta = CLOCK_STYLES.find(x => x.id === styleId) || CLOCK_STYLES[0];
  if (badge) badge.textContent = meta.label;
  const now = new Date();
  const h = now.getHours(), m = now.getMinutes(), s = now.getSeconds();
  const hh = String(h).padStart(2, '0'), mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');

  if (styleId === 'digital') {
    container.innerHTML = `<div class="w-full text-center py-0.5 flex items-center justify-center"><div class="clock-land-digital font-mono text-2xl sm:text-3xl font-black text-t-accent tracking-wider leading-none">${hh}:${mm}<span class="clock-land-digital-sec text-lg sm:text-xl text-t-main">:${ss}</span></div></div>`;
  } else if (styleId === 'analog') {
    container.innerHTML = `<div class="flex items-center justify-center py-0.5">${buildAnalogClockSvg(h, m, s, 64, true, 'clock-land-svg-main')}</div>`;
  } else if (styleId === 'hybrid') {
    container.innerHTML = `<div class="flex items-center justify-center space-x-3 w-full">${buildAnalogClockSvg(h, m, s, 52, true, 'clock-land-svg-hybrid')}<div class="text-left"><div class="clock-land-hybrid-num font-mono text-base sm:text-lg font-black text-t-main leading-tight">${hh}:${mm}:${ss}</div><span class="text-[9px] font-bold text-t-muted">24H HYBRID</span></div></div>`;
  } else if (styleId === 'korean') {
    const ko = formatKoreanTime(h, m, s);
    container.innerHTML = `<div class="text-center w-full px-1"><span class="clock-land-ko-sub text-[10px] font-black text-t-accent block leading-none">${ko.period}</span><div class="clock-land-ko-main text-xs sm:text-sm font-black text-t-main mt-1 tracking-tight break-keep leading-snug">${ko.mainText}</div></div>`;
  } else if (styleId === 'dual') {
    container.innerHTML = `<div class="flex items-center justify-center space-x-3 w-full"><div class="flex flex-col items-center">${buildAnalogClockSvg(h, m, s, 50, false, 'clock-land-svg-dual-a')}<span class="text-[8px] font-bold text-t-muted mt-0.5">시·분</span></div><div class="flex flex-col items-center">${buildSecondOnlySvg(s, 44, 'clock-land-svg-dual-b')}<span class="text-[8px] font-bold text-rose-400 mt-0.5">초(SEC)</span></div></div>`;
  }
}

function startLiveDigitalClock() {
  renderMultiClockWidget();
  clearInterval(liveClockTimer);
  liveClockTimer = setInterval(renderMultiClockWidget, 1000);
}

// =========================================================================
// 3. 사용자 전체 바탕화면 사진 배경 & 흐릿함(Blur) · 어둡기 조절
// =========================================================================
function applyCustomWallpaperRender() {
  const bgEl = document.getElementById('customWallpaperBg');
  const ovEl = document.getElementById('customWallpaperOverlay');
  if (!bgEl || !ovEl) return;
  const blurPx = Number(state.wallpaperBlur ?? 6);
  const dimPct = Number(state.wallpaperDim ?? 55);
  document.documentElement.style.setProperty('--wp-blur', `${blurPx}px`);
  document.documentElement.style.setProperty('--wp-dim', (dimPct / 100).toFixed(2));
  const blurLbl = document.getElementById('wpBlurValLabel');
  const dimLbl = document.getElementById('wpDimValLabel');
  const blurSlider = document.getElementById('wpBlurSlider');
  const dimSlider = document.getElementById('wpDimSlider');
  if (blurLbl) blurLbl.textContent = `${blurPx}px`;
  if (dimLbl) dimLbl.textContent = `${dimPct}%`;
  if (blurSlider) blurSlider.value = blurPx;
  if (dimSlider) dimSlider.value = dimPct;
  if (state.customWallpaper) {
    bgEl.style.backgroundImage = `url('${state.customWallpaper}')`;
    bgEl.classList.remove('hidden');
    ovEl.classList.remove('hidden');
  } else {
    bgEl.classList.add('hidden');
    ovEl.classList.add('hidden');
  }
}

function updateWallpaperSliderStyle() {
  state.wallpaperBlur = Number(document.getElementById('wpBlurSlider').value);
  state.wallpaperDim = Number(document.getElementById('wpDimSlider').value);
  applyCustomWallpaperRender();
  saveState(false);
}

async function handleCustomWallpaperUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  state.customWallpaper = await compressPhotoFile(file, 1080);
  e.target.value = '';
  applyCustomWallpaperRender();
  saveState(false);
  showToast('🖼️ 앱 전체 바탕화면 배경 사진이 적용되었습니다!');
}

function clearCustomWallpaper() {
  state.customWallpaper = '';
  applyCustomWallpaperRender();
  saveState(false);
  showToast('기본 테마 단색 배경으로 복원되었습니다.');
}

// =========================================================================
// 4. 방문 횟수 & 리조트 프리셋 데이터
// =========================================================================
function getCompletedVisitDatesForMember(dObj, member = 'ALL') {
  const set = new Set();
  (dObj.diaries || []).forEach(d => {
    if (!d || !d.date) return;
    if (member === 'ALL' || member === '아빠' || (d.members || []).includes(member) || (d.companions || []).includes(member)) set.add(d.date);
  });
  Object.entries(dObj.schedules || {}).forEach(([dt, info]) => {
    if (!info || info.status !== 'done') return;
    const kids = info.kids || [];
    if (member === 'ALL' || member === '아빠' || kids.includes(member) || (info.companions || []).includes(member)) set.add(dt);
  });
  return set;
}

const RESORT_PRESETS = {
  vivaldi: {
    id: 'vivaldi', shortName: '비발디', fullName: '홍천 비발디파크',
    lat: 37.6481, lng: 127.6819, roundTripKm: 220, roundTripTollFull: 9600,
    hoursTicker: '⛷️ [비발디파크 스키장] 11/27(금) 개장 ~ 27.03.01(월) 폐장 · 주간 09:00~17:30 · 정설 17:30~19:00 · 야간 19:00~23:00 · 🌙 심야 23:00~03:00 (12/18~2/13, 월요일 제외)',
    slopes: ['발라드(초급)', '블루스(초중급)', '재즈(중급)', '힙합(중급)', '테크노(상급)', '펑키(상급)', '클래식(상급)', '레게(상급)', '락(최상급)'],
    slopeStatusItems: [
      { name: '발라드', level: '초급', colorCls: 'bg-emerald-500/20 border-emerald-500', badgeCls: 'bg-emerald-500 text-slate-950' },
      { name: '블루스', level: '초중급', colorCls: 'bg-sky-500/20 border-sky-500', badgeCls: 'bg-sky-400 text-slate-950' },
      { name: '재즈', level: '중급', colorCls: 'bg-indigo-500/20 border-indigo-500', badgeCls: 'bg-indigo-500 text-white' },
      { name: '힙합', level: '중급', colorCls: 'bg-indigo-500/20 border-indigo-500', badgeCls: 'bg-indigo-500 text-white' },
      { name: '테크노', level: '상급', colorCls: 'bg-amber-500/20 border-amber-500', badgeCls: 'bg-amber-400 text-slate-950' },
      { name: '펑키', level: '상급', colorCls: 'bg-amber-500/20 border-amber-500', badgeCls: 'bg-amber-400 text-slate-950' },
      { name: '클래식', level: '상급', colorCls: 'bg-amber-500/20 border-amber-500', badgeCls: 'bg-amber-400 text-slate-950' },
      { name: '레게', level: '상급', colorCls: 'bg-amber-500/20 border-amber-500', badgeCls: 'bg-amber-400 text-slate-950' },
      { name: '락', level: '최상급', colorCls: 'bg-rose-500/20 border-rose-500', badgeCls: 'bg-rose-500 text-white' }
    ],
    slopeDetails: [
      { lv: '초급', cls: 'bg-emerald-500/20 text-emerald-500', name: '발라드 (경사 5~7°)', desc: '폭이 넓고 완만한 메인 초급 코스. 입문자 첫 리프트 및 A자 제동 연습 최적' },
      { lv: '초중급', cls: 'bg-sky-500/20 text-sky-500', name: '블루스 (경사 8~11°)', desc: '초급 마스터 후 11자(슈템·패럴렐) 턴 연결 연습에 가장 좋은 코스' },
      { lv: '중급', cls: 'bg-indigo-500/20 text-indigo-500', name: '재즈 · 힙합 (경사 11~15°)', desc: '주력 목표 중급 코스. 경사 변화가 있어 속도 제어 필수' },
      { lv: '상급', cls: 'bg-amber-500/20 text-amber-500', name: '테크노 · 펑키 · 클래식 · 레게', desc: '상급자 전용 급경사 코스. 패럴렐 완벽 숙달 후 도전' },
      { lv: '최상급', cls: 'bg-rose-500/20 text-rose-500', name: '락 (경사 22° 이상)', desc: '최고 난이도 슬로프 (안전상 진입 제한 권장)' }
    ],
    pois: [
      { key: 'main', label: '⑫메인센터', lat: 37.6481, lng: 127.6819, desc: '매표소 · 스키학교 · 곤돌라 · 카페테리아' },
      { key: 'shuttle', label: '⑯시즌권·셔틀', lat: 37.6476, lng: 127.6801, desc: '셔틀버스 승하차장 · 시즌권발급처' },
      { key: 'medical', label: '⑬의무실', lat: 37.6484, lng: 127.6812, desc: '스키장 베이스 응급 의무실' },
      { key: 'ballad', label: '발라드(초급)', lat: 37.6462, lng: 127.6828, desc: '주력 초급 슬로프 · 4인 리프트' },
      { key: 'jazz', label: '재즈(중급)', lat: 37.6445, lng: 127.6845, desc: '중급 코스 · 온라인캠 구역' },
      { key: 'summit', label: '⑩정상휴게소', lat: 37.6388, lng: 127.6860, desc: '곤돌라 정상 · 정상휴게소' },
      { key: 'snowy', label: '⑨스노위랜드', lat: 37.6450, lng: 127.6802, desc: '곤돌라 탑승 · 눈썰매 테마파크' },
      { key: 'ocean', label: '⑧오션월드', lat: 37.6504, lng: 127.6841, desc: '오션월드 게이트 (12/5~3/1 윈터 10:30~20:00)' },
      { key: 'sikgaek', label: '⑤식객·한우관', lat: 37.6495, lng: 127.6824, desc: '숯불구이전문점 식객 · 명품한우관' }
    ]
  },
  gonjiam: { id: 'gonjiam', shortName: '곤지암', fullName: '광주 곤지암리조트', lat: 37.3368, lng: 127.2951, roundTripKm: 76, roundTripTollFull: 4200, hoursTicker: '⛷️ [곤지암리조트] 주간 09:00~17:00 · 정설 17:00~19:00 · 야간 19:00~02:00', slopes: ['휘센(초급)', '제타1(초중급)', '윈디(중급)', '씽크(상급)'], slopeStatusItems: [{ name: '휘센', level: '초급', colorCls: 'bg-emerald-500/20 border-emerald-500', badgeCls: 'bg-emerald-500 text-slate-950' }], slopeDetails: [{ lv: '초급', cls: 'bg-emerald-500/20 text-emerald-500', name: '휘센 (초급)', desc: '완만한 입문자 전용 슬로프' }], pois: [{ key: 'main', label: '스키하우스', lat: 37.3368, lng: 127.2951, desc: '메인 매표소' }] },
  jisan: { id: 'jisan', shortName: '지산', fullName: '이천 지산포레스트', lat: 37.2173, lng: 127.3446, roundTripKm: 64, roundTripTollFull: 3600, hoursTicker: '⛷️ [지산포레스트] 주간 09:00~17:00 · 정설 17:00~18:30 · 야간 18:30~04:00', slopes: ['레몬(초급)', '오렌지(초중급)', '뉴오렌지(중급)', '실버(상급)'], slopeStatusItems: [{ name: '레몬', level: '초급', colorCls: 'bg-emerald-500/20 border-emerald-500', badgeCls: 'bg-emerald-500 text-slate-950' }], slopeDetails: [{ lv: '초급', cls: 'bg-emerald-500/20 text-emerald-500', name: '레몬 (초급)', desc: '초보자 안전 연습 구간' }], pois: [{ key: 'main', label: '메인콘도', lat: 37.2173, lng: 127.3446, desc: '매표소 및 식당가' }] },
  wellihilli: { id: 'wellihilli', shortName: '웰리힐리', fullName: '횡성 웰리힐리파크', lat: 37.4859, lng: 128.2481, roundTripKm: 250, roundTripTollFull: 12400, hoursTicker: '⛷️ [웰리힐리파크] 주간 09:00~16:30 · 정설 16:30~18:30 · 야간 18:30~02:00', slopes: ['A1(초급)', 'B1(초중급)', 'C1(중급)', 'E1(상급)'], slopeStatusItems: [{ name: 'A1', level: '초급', colorCls: 'bg-emerald-500/20 border-emerald-500', badgeCls: 'bg-emerald-500 text-slate-950' }], slopeDetails: [{ lv: '초급', cls: 'bg-emerald-500/20 text-emerald-500', name: 'A1 (초급)', desc: '가족 입문용 광폭 슬로프' }], pois: [{ key: 'main', label: '스키하우스', lat: 37.4859, lng: 128.2481, desc: '메인 슬로프 베이스' }] },
  yongpyong: { id: 'yongpyong', shortName: '용평', fullName: '평창 용평리조트', lat: 37.6436, lng: 128.6806, roundTripKm: 370, roundTripTollFull: 19600, hoursTicker: '⛷️ [용평리조트] 주간 09:00~17:00 · 정설 17:00~19:00 · 야간 19:00~02:30', slopes: ['옐로우(초급)', '핑크(초중급)', '레드파라다이스(중급)', '골드(상급)'], slopeStatusItems: [{ name: '옐로우', level: '초급', colorCls: 'bg-emerald-500/20 border-emerald-500', badgeCls: 'bg-emerald-500 text-slate-950' }], slopeDetails: [{ lv: '초급', cls: 'bg-emerald-500/20 text-emerald-500', name: '옐로우 (초급)', desc: '초보자 전용 완만 코스' }], pois: [{ key: 'main', label: '드래곤프라자', lat: 37.6436, lng: 128.6806, desc: '메인 매표소' }] },
  high1: { id: 'high1', shortName: '하이원', fullName: '정선 하이원리조트', lat: 37.2067, lng: 128.8385, roundTripKm: 430, roundTripTollFull: 23400, hoursTicker: '⛷️ [하이원리조트] 주간 09:00~16:00 · 정설 16:00~18:00 · 야간 18:00~22:00', slopes: ['제우스2(초급)', '아테나2(초중급)', '헤라2(중급)', '빅토리아(상급)'], slopeStatusItems: [{ name: '제우스2', level: '초급', colorCls: 'bg-emerald-500/20 border-emerald-500', badgeCls: 'bg-emerald-500 text-slate-950' }], slopeDetails: [{ lv: '초급', cls: 'bg-emerald-500/20 text-emerald-500', name: '제우스 2 (초급)', desc: '국내 최장 초급 코스' }], pois: [{ key: 'main', label: '밸리허브', lat: 37.2067, lng: 128.8385, desc: '메인 중심 거점' }] }
};

const B1_MALL_DIRECTORY = [
  { cat: '🍽️ 직영·한식 식음', items: [
    { name: '미채원 (한식·직영10%할인)', loc: 'B1 타워 A 방면 (#4)', ext: '7888' },
    { name: '셰프스키친 / 쉐누 (직영10%할인)', loc: 'B1 타워 C 중앙 (#11)', ext: '7437' },
    { name: '한국집 (전주비빔밥)', loc: 'B1 중앙몰 (#14)', ext: '7341' },
    { name: '원할머니보쌈', loc: 'B1 타워 B 방면 (#10)', ext: '7892' },
    { name: '비와별 닭갈비', loc: 'B1 타워 C/D 연결 (#20)', ext: '7208' },
    { name: '속초중앙시장 해물짬뽕', loc: 'B1 중앙몰 (#17)', ext: '7491' },
    { name: '강남교자 / 국대떡볶이', loc: 'B1 중앙몰 (#15·16)', ext: '7417' },
    { name: '연안식당 / 동해 일식당', loc: 'B1 몰 (#22 / #5)', ext: '7335' }
  ]},
  { cat: '🍕 패스트푸드·간식·카페', items: [
    { name: '도미노피자', loc: 'B1 타워 B 방면 (#2)', ext: '7370' },
    { name: '베스킨라빈스 31', loc: 'B1 타워 B 방면 (#6)', ext: '7321' },
    { name: '달콤커피 / 시나본 / 베이커리', loc: 'B1 몰 (#21 / #3 / #7)', ext: '7404' },
    { name: '스트릿츄러스 / 와플바 / 던킨', loc: 'B1 몰 (#18 / #23 / #25)', ext: '7442' }
  ]},
  { cat: '🎳 유희·액티비티 (정설시간 추천)', items: [
    { name: 'K1 스피드 (실내 카트)', loc: 'B1 소노문 방면 (#32)', ext: '7702' },
    { name: '앤트월드 (키즈 실내놀이터)', loc: 'B1 소노문 방면 (#33)', ext: '4750' },
    { name: '볼링장 / 당구·탁구장', loc: 'B1 오락존 (#29 / #27)', ext: '7300' },
    { name: '4D Exciting Zone / 오락실·사격', loc: 'B1 오락존 (#26 / #28)', ext: '7951' },
    { name: '비바뮤직 노래연습장 / 회전목마', loc: 'B1 중앙 오락존 (#30 / #31)', ext: '7953' }
  ]},
  { cat: '🏥 편의·비상·쇼핑 시설', items: [
    { name: '약국 (비상 상비약)', loc: 'B1 타워 A 연결통로 (#43)', ext: '7337' },
    { name: '사우나 (피로 회복)', loc: 'B1 타워 A 방면 (#46)', ext: '7955' },
    { name: '시네마 V (영화관)', loc: 'B1 타워 D 하단 (#42)', ext: '7420' },
    { name: '농협 (ATM·금융)', loc: 'B1 타워 A 방면 (#44)', ext: '7376' },
    { name: 'Good&Goods 편의점 (메인)', loc: 'B1 타워 D/E 방면 (#35)', ext: '7660' }
  ]}
];

const KID_STYLE_POOL = [
  { activeCls: 'bg-indigo-500 text-white border-indigo-400', badgeCls: 'bg-indigo-500 text-white' },
  { activeCls: 'bg-emerald-500 text-slate-950 border-emerald-400', badgeCls: 'bg-emerald-500 text-slate-950' },
  { activeCls: 'bg-pink-500 text-white border-pink-400', badgeCls: 'bg-pink-500 text-white' }
];

function getKidIdsList() {
  const keys = Object.keys(state.kidLevels || {});
  return keys.length > 0 ? keys : ['첫째', '둘째', '셋째'];
}
function getAllMembersList() { return ['아빠', ...getKidIdsList()]; }
function getKidsMetaList() {
  return getKidIdsList().map((id, idx) => {
    const st = KID_STYLE_POOL[idx % KID_STYLE_POOL.length];
    const prof = (state.profiles && state.profiles[id]) || {};
    const shortChar = id.length > 1 ? id[id.length - 1] : id;
    const label = prof.nickname ? `${id}(${prof.nickname})` : id;
    return { id, short: shortChar, label, activeCls: st.activeCls, badgeCls: st.badgeCls };
  });
}

const DEFAULT_KID_LEVELS = { '첫째': 3, '둘째': 2, '셋째': 1 };
const SKILL_LEVELS = [
  { level: 1, name: 'Lv.1 기초·A자 정지', slope: '발라드 (초급)' },
  { level: 2, name: 'Lv.2 A자 연속 S자 턴', slope: '발라드 → 블루스' },
  { level: 3, name: 'Lv.3 슈템 턴 (11자 모으기)', slope: '블루스 (초중급)' },
  { level: 4, name: 'Lv.4 패럴렐 중급 라이딩', slope: '재즈·힙합 (중급)' },
  { level: 5, name: 'Lv.5 카빙·상급 슬로프', slope: '테크노·펑키 (상급)' }
];

const nowDateObj = new Date();
const todayIsoGlobal = `${nowDateObj.getFullYear()}-${String(nowDateObj.getMonth() + 1).padStart(2, '0')}-${String(nowDateObj.getDate()).padStart(2, '0')}`;

const INITIAL_STATE = {
  gasUrl: DEFAULT_GAS_URL, lastUpdatedTs: 0, uiTheme: 'navy', customWallpaper: '', wallpaperBlur: 6, wallpaperDim: 55,
  clockStyle: 'digital', expenseViewMode: 'ALL', seasonLabel: '26/27 스키 시즌 정복',
  openingDate: '2026-11-27', closingDate: '2027-03-01', resortId: 'vivaldi', openSlopes: ['발라드', '재즈', '테크노'],
  currentTab: 'home', dayType: 'weekend', departureTime: '06:30', activeKids: ['첫째', '둘째', '셋째'],
  kidLevels: { ...DEFAULT_KID_LEVELS }, calYear: nowDateObj.getFullYear(), calMonth: nowDateObj.getMonth(),
  selectedCalDate: todayIsoGlobal, selectedBadgeMember: '아빠', badgeCatFilter: 'ALL', diaryFeedFilter: 'ALL', roundTripKm: 220,
  vehicleInfo: { carName: '가족용 SUV (예시)', tireInfo: '사계절 올웨더 타이어 (예시)', fuelEfficiency: 15.25, fuelPricePerLiter: 1819, tollRoundTrip: 11000, tollDiscountRate: 0.2 },
  seasonBudget: 3000000, preSeasonFixedSpend: 0, schedules: {},
  gearSpecs: [
    { member: '아빠', badgeColor: 'bg-sky-500/20 text-sky-400 border-sky-500/30', ski: '올라운드 플레이트 세트 (예시)', boot: '스키 부츠 (예시)', wear: '방한 스키복 세트', etc: '방한장갑 · 양말 · 백팩' },
    { member: '첫째', badgeColor: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30', ski: '주니어 스키 세트 (예시)', boot: '주니어 부츠 (예시)', wear: '주니어 스키복 · 헬멧', etc: '방한장갑 · 바라클라바' },
    { member: '둘째', badgeColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', ski: '주니어 스키 세트 (예시)', boot: '주니어 부츠 (예시)', wear: '주니어 스키복 · 헬멧', etc: '방한장갑 · 바라클라바' },
    { member: '셋째', badgeColor: 'bg-pink-500/20 text-pink-400 border-pink-500/30', ski: '아동 스키 세트 (예시)', boot: '아동 부츠 (예시)', wear: '아동 스키복 · 헬멧', etc: '방한장갑 · 바라클라바' }
  ],
  benefitList: [
    { id: 'drink_flower', tag: '아빠 본인 · 블랙반 2F 플라워플로우', title: '무료 음료 (아메리카노 / 핫초코)', hours: '09:00~21:00', total: 3, used: 0, unit: '잔', icon: 'coffee', theme: 'amber', locked: true },
    { id: 'drink_main', tag: '아빠 본인 · 메인센터 2F / 지하위락상가', title: '무료 음료 (아메리카노 / 핫초코)', hours: '08:30~23:00', total: 10, used: 0, unit: '잔', icon: 'coffee', theme: 'sky', locked: true },
    { id: 'snowyland', tag: '메인센터 매표소 · 1일 1회', title: '스노위랜드 무료 이용권', hours: '월~목·일 09~18시 / 금·토 09~20시', total: 5, used: 0, unit: '회', icon: 'snowflake', theme: 'indigo', locked: true },
    { id: 'paper_coupons', tag: '실물 지참 필수 (캡처 불가) · 1매 4인', title: '지류 할인쿠폰 (리프트·워터파크 45% / 객실)', hours: '매표소 08:30~22:30', total: 6, used: 0, unit: '매', icon: 'ticket', theme: 'rose', locked: true }
  ],
  unlimitedBenefits: { oceanworld: { used: 0 }, cablecar: { used: 0 } },
  expenses: [], diaries: [],
  charBadgeCounts: { '아빠': {}, '첫째': {}, '둘째': {}, '셋째': {} },
  manualSlopeBadgeCounts: { '아빠': {}, '첫째': {}, '둘째': {}, '셋째': {} },
  homeNotices: [
    { id: 'n1', text: '정설 시간(17:30~19:00) 전 슬로프 리프트 운행 중단 · 야간 19:00~23:00 운영', pinned: true },
    { id: 'n2', text: '오션월드 12/5(토)~27.03.01(월) 윈터 10:30~20:00 연장운영 (아쿠아슈즈 필수)', pinned: false }
  ],
  nextSeasonMemos: [
    { id: 'm1', text: '자녀 시즌패스 최초 발급 시 신분증 + 가족관계증명서 + 발급비(1인 5만원) 지참 필수', done: false },
    { id: 'm2', text: '지류 할인쿠폰 6매는 분실/훼손 시 재발급 불가, 사진 캡처 사용 불가', done: false }
  ],
  profiles: {
    '아빠': { nickname: '캡틴 아빠', experience: '가족 스키 총괄', passType: '비발디 프리미엄+전일권', passCardPhoto: '', passCardBackPhoto: '', veinRegistered: false, avatarPhoto: '', albumPhotos: [] },
    '첫째': { nickname: '첫째', experience: '초중급 슈템/패럴렐', passType: '자녀 프리미엄 전일권', passCardPhoto: '', passCardBackPhoto: '', veinRegistered: false, avatarPhoto: '', albumPhotos: [] },
    '둘째': { nickname: '둘째', experience: '초급 S자 턴 마스터', passType: '자녀 프리미엄 전일권', passCardPhoto: '', passCardBackPhoto: '', veinRegistered: false, avatarPhoto: '', albumPhotos: [] },
    '셋째': { nickname: '셋째', experience: '스키 입문', passType: '자녀 프리미엄 전일권', passCardPhoto: '', passCardBackPhoto: '', veinRegistered: false, avatarPhoto: '', albumPhotos: [] }
  },
  archivedSeasons: [], weatherCache: null
};

let state = JSON.parse(JSON.stringify(INITIAL_STATE));
let viewingArchiveIndex = null, pendingDiaryPhotos = [], editingDiaryId = null, currentEditingProfileId = '아빠';
let selectedDiaryActivities = ['ski'];
let currentPassSide = 'front';
let isPassBrightBoosted = false;

function loadLocalCachedState() {
  const raw = safeStorage.get(STORAGE_KEY) || safeStorage.get('VIVALDI_2627_FAMILY_SKI_APP_V65') || safeStorage.get('VIVALDI_2627_FAMILY_SKI_APP_V64');
  if (!raw) return JSON.parse(JSON.stringify(INITIAL_STATE));
  try { return mergeRemoteOrCachedState(JSON.parse(raw)); } catch (e) { return JSON.parse(JSON.stringify(INITIAL_STATE)); }
}

function mergeRemoteOrCachedState(p) {
  const kidKeys = (p.kidLevels && Object.keys(p.kidLevels).length > 0) ? Object.keys(p.kidLevels) : ['첫째', '둘째', '셋째'];
  const allKeys = ['아빠', ...kidKeys];
  const migratedCounts = {}, migratedSlopeCounts = {}, mergedProfiles = {};
  allKeys.forEach(k => {
    migratedCounts[k] = (p.charBadgeCounts && p.charBadgeCounts[k]) ? { ...p.charBadgeCounts[k] } : {};
    migratedSlopeCounts[k] = (p.manualSlopeBadgeCounts && p.manualSlopeBadgeCounts[k]) ? { ...p.manualSlopeBadgeCounts[k] } : {};
    mergedProfiles[k] = { nickname: '', experience: '', passType: '', passCardPhoto: '', passCardBackPhoto: '', veinRegistered: false, avatarPhoto: '', albumPhotos: [], ...(p.profiles?.[k] || {}) };
  });
  const notices = Array.isArray(p.homeNotices) && p.homeNotices.length ? p.homeNotices.map((n, i) => ({ pinned: i === 0, ...n })) : JSON.parse(JSON.stringify(INITIAL_STATE.homeNotices));
  const defaultHoursMap = { drink_flower: '09:00~21:00', drink_main: '08:30~23:00', snowyland: '월~목·일 09~18시 / 금·토 09~20시', paper_coupons: '매표소 08:30~22:30' };
  const mergedBenefits = (Array.isArray(p.benefitList) && p.benefitList.length ? p.benefitList : INITIAL_STATE.benefitList).map(b => ({ ...b, hours: b.hours || defaultHoursMap[b.id] || '운영시간 내' }));
  const selectedMemberValid = allKeys.includes(p.selectedBadgeMember) ? p.selectedBadgeMember : (allKeys.includes(p.selectedKid) ? p.selectedKid : '아빠');
  const mergedVehicle = { ...INITIAL_STATE.vehicleInfo, ...(p.vehicleInfo || {}) };
  if (!mergedVehicle.tollRoundTrip) mergedVehicle.tollRoundTrip = 11000;
  if (mergedVehicle.tollDiscountRate === undefined) mergedVehicle.tollDiscountRate = 0.2;
  if (!p.vehicleInfo || p.vehicleInfo.fuelPricePerLiter === 1650) { mergedVehicle.fuelPricePerLiter = 1819; mergedVehicle.fuelEfficiency = 15.25; }

  return {
    ...JSON.parse(JSON.stringify(INITIAL_STATE)), ...p,
    gasUrl: p.gasUrl || DEFAULT_GAS_URL, closingDate: p.closingDate || '2027-03-01',
    customWallpaper: p.customWallpaper || '', wallpaperBlur: p.wallpaperBlur !== undefined ? Number(p.wallpaperBlur) : 6,
    wallpaperDim: p.wallpaperDim !== undefined ? Number(p.wallpaperDim) : 55, clockStyle: p.clockStyle || 'digital',
    expenseViewMode: p.expenseViewMode || 'ALL', diaryFeedFilter: p.diaryFeedFilter || 'ALL',
    openSlopes: Array.isArray(p.openSlopes) ? p.openSlopes : ['발라드', '재즈', '테크노'],
    currentTab: 'home', selectedBadgeMember: selectedMemberValid,
    kidLevels: p.kidLevels && Object.keys(p.kidLevels).length > 0 ? p.kidLevels : { ...DEFAULT_KID_LEVELS },
    charBadgeCounts: migratedCounts, manualSlopeBadgeCounts: migratedSlopeCounts, homeNotices: notices,
    vehicleInfo: mergedVehicle, profiles: mergedProfiles,
    nextSeasonMemos: Array.isArray(p.nextSeasonMemos) ? p.nextSeasonMemos : JSON.parse(JSON.stringify(INITIAL_STATE.nextSeasonMemos)),
    benefitList: mergedBenefits, unlimitedBenefits: { ...INITIAL_STATE.unlimitedBenefits, ...(p.unlimitedBenefits || {}) }
  };
}

// =========================================================================
// 5. 서버 인증 & 자동 스냅샷 & 상태 저장/동기화
// =========================================================================
async function postToGasApi(bodyObj) {
  const url = (state && state.gasUrl) ? state.gasUrl : DEFAULT_GAS_URL;
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(bodyObj) });
  return await res.json();
}

function showAuthError(msg, remainSeconds = 0) {
  const errBox = document.getElementById('authErrorBox');
  errBox.classList.remove('hidden');
  clearInterval(lockCountdownTimer);
  if (remainSeconds > 0) {
    let sec = remainSeconds;
    const updateTimerText = () => { errBox.textContent = `⛔ 비밀번호 5회 오류로 잠겼습니다. ${Math.floor(sec / 60)}분 ${sec % 60}초 후에 다시 시도해 주세요.`; };
    updateTimerText();
    lockCountdownTimer = setInterval(() => { sec--; if (sec <= 0) { clearInterval(lockCountdownTimer); errBox.classList.add('hidden'); } else updateTimerText(); }, 1000);
  } else errBox.textContent = msg;
}
function hideAuthError() { clearInterval(lockCountdownTimer); document.getElementById('authErrorBox').classList.add('hidden'); }

function showLockScreen(mode, remainSeconds = 0) {
  isAppUnlocked = false;
  document.getElementById('appMainWrapper').classList.add('hidden');
  document.getElementById('authLockOverlay').classList.remove('hidden');
  document.getElementById('authLoadingBox').classList.add('hidden');
  document.getElementById('authCreateForm').classList.add('hidden');
  document.getElementById('authLoginForm').classList.add('hidden');
  document.getElementById('authOfflineFallbackBox').classList.add('hidden');
  if (mode === 'create') {
    document.getElementById('authTitleText').textContent = '가족 공용 비밀번호 만들기';
    document.getElementById('authSubtitleText').textContent = '최초 1회 가족 공용 비밀번호(6자 이상)를 설정하면 외부 접근으로부터 기록이 안전하게 보호됩니다.';
    document.getElementById('authCreateForm').classList.remove('hidden');
  } else if (mode === 'login') {
    document.getElementById('authTitleText').textContent = '가족 스키 작전본부 잠금';
    document.getElementById('authSubtitleText').textContent = '가족 앱과 같은 비밀번호를 넣어 주세요.';
    document.getElementById('authLoginForm').classList.remove('hidden');
    if (remainSeconds > 0) showAuthError('', remainSeconds);
  } else if (mode === 'offline') {
    document.getElementById('authTitleText').textContent = '서버 연결 확인 불가';
    document.getElementById('authSubtitleText').textContent = '인터넷 연결이 불안정합니다. 기존 로그인 기기 기록만 열람할 수 있습니다.';
    document.getElementById('authLoginForm').classList.remove('hidden');
    document.getElementById('authOfflineFallbackBox').classList.remove('hidden');
  }
  lucide.createIcons();
}

async function unlockAndBootApp(useRemoteFetch = true) {
  isAppUnlocked = true; state = loadLocalCachedState();
  document.getElementById('authLockOverlay').classList.add('hidden');
  document.getElementById('appMainWrapper').classList.remove('hidden');
  initRenderAll(); fetchSkiWeather(false);
  if (useRemoteFetch) await pullFromGasCloud(false);
}

function enterOfflineLocalMode() {
  hideAuthError();
  if (!getStoredSessionToken()) return showAuthError('오프라인 열람은 \'이 기기 기억하기\'로 로그인한 적이 있는 기기에서만 가능합니다.');
  unlockAndBootApp(false);
  const syncText = document.getElementById('syncText'); if (syncText) syncText.textContent = '오프라인';
  showToast('오프라인 로컬 모드로 열렸습니다.');
}

// v7.1 (2026-12-29) 빠르게 열기: 이 기기에 입장권이 있으면 서버를 기다리지 않고 기기 기록으로 바로 열고,
// 뒤에서 서버에 입장권 확인 + 최신 기록 받기 (입장권이 끝났으면 그때 잠금 화면). 서버 왕복 2번 → 기다림 0번.
async function initAuthGate() {
  const existingToken = getStoredSessionToken();
  if (existingToken) {
    isAppUnlocked = true; state = loadLocalCachedState();
    document.getElementById('authLockOverlay').classList.add('hidden');
    document.getElementById('appMainWrapper').classList.remove('hidden');
    initRenderAll(); fetchSkiWeather(false); refreshSaveBadge();
    (async () => {
      if (isDirty()) await pushToGasCloud(false);   // 지난번에 못 올린 기록부터 올림
      await pullFromGasCloud(false);
    })();
    return;
  }
  // 12-31 이 기기에서 다른 가족 앱에 들어와 있으면 비밀번호 없이 바로 열어요
  if (await trySilentFamilyLogin()) return;
  try {
    const statusRes = await postToGasApi({ action: 'STATUS' });
    if (!statusRes || statusRes.ok === false) return showLockScreen('offline');
    if (!statusRes.hasPassword) return showLockScreen('create');
    if (existingToken) {
      const checkRes = await postToGasApi({ action: 'GET_STATE', token: existingToken });
      if (checkRes && checkRes.ok) {
        const localCached = loadLocalCachedState(); state = localCached;
        if (checkRes.payload) {
          const keepWp = localCached.customWallpaper;
          state = mergeRemoteOrCachedState(checkRes.payload);
          if (!state.customWallpaper && keepWp) state.customWallpaper = keepWp;
          safeStorage.set(STORAGE_KEY, JSON.stringify(state));
        }
        isAppUnlocked = true;
        document.getElementById('authLockOverlay').classList.add('hidden');
        document.getElementById('appMainWrapper').classList.remove('hidden');
        initRenderAll(); fetchSkiWeather(false);
        return;
      } else clearStoredSessionToken();
    }
    showLockScreen('login', statusRes.locked ? statusRes.remainSeconds : 0);
  } catch (e) { showLockScreen('offline'); }
}

async function submitCreatePassword(e) {
  e.preventDefault(); hideAuthError();
  const pw1 = document.getElementById('createPwInput1').value.trim(), pw2 = document.getElementById('createPwInput2').value.trim();
  const remember = document.getElementById('rememberDeviceCreate').checked;
  if (pw1.length < 6) return showAuthError('비밀번호는 6자 이상으로 입력해 주세요.');
  if (pw1 !== pw2) return showAuthError('두 번 입력한 비밀번호가 서로 일치하지 않습니다.');
  const btn = document.getElementById('createPwSubmitBtn'); btn.disabled = true; btn.textContent = '비밀번호 생성 중...';
  try {
    const res = await postToGasApi({ action: 'CREATE_PASSWORD', password: pw1 });
    document.getElementById('createPwInput1').value = ''; document.getElementById('createPwInput2').value = '';
    if (!res || !res.ok) showAuthError(res?.error || '비밀번호 생성에 실패했습니다.');
    else { saveStoredSessionToken(res.token, res.expiresAt, remember); await unlockAndBootApp(true); showToast('🔐 가족 공용 비밀번호가 설정되었습니다!'); }
  } catch (err) { showAuthError('서버 통신 오류가 발생했습니다.'); } finally { btn.disabled = false; btn.textContent = '비밀번호 만들기 및 입장'; }
}

async function submitLoginPassword(e) {
  e.preventDefault(); hideAuthError();
  const pw = document.getElementById('loginPwInput').value.trim(), remember = document.getElementById('rememberDeviceLogin').checked;
  if (!pw) return;
  const btn = document.getElementById('loginPwSubmitBtn'); btn.disabled = true; btn.textContent = '확인 중...';
  try {
    // 12-31 가족 앱과 같은 비밀번호: 가족앱 서버에서 통행증을 받아 이 앱 서버에 내요
    let tickets;
    try { tickets = await FamSSO.withPassword('ski', pw, remember); }
    catch (err) { document.getElementById('loginPwInput').value = ''; return showAuthError(err.message || '비밀번호가 맞지 않아요.'); }
    const res = await postToGasApi({ action: 'SSO_LOGIN', ticket: tickets.ski });
    document.getElementById('loginPwInput').value = '';
    if (!res || !res.ok) showAuthError(res?.error || '들어가지 못했어요. 다시 해 주세요.');
    else { saveStoredSessionToken(res.token, res.expiresAt, remember); await unlockAndBootApp(true); showToast('🔓 잠금이 해제되었습니다.'); }
  } catch (err) { showAuthError('서버와 연결할 수 없습니다.'); } finally { btn.disabled = false; btn.textContent = '잠금 해제'; }
}
// 12-31 다른 가족 앱 입장권으로 조용히 들어가기 (없거나 끝났으면 false → 잠금 화면)
async function trySilentFamilyLogin() {
  try {
    if (!window.FamSSO) return false;
    const tickets = await FamSSO.silent('ski');
    if (!tickets || !tickets.ski) return false;
    const res = await postToGasApi({ action: 'SSO_LOGIN', ticket: tickets.ski });
    if (!res || !res.ok) return false;
    saveStoredSessionToken(res.token, res.expiresAt, true); await unlockAndBootApp(true);
    return true;
  } catch (e) { return false; }
}

function lockAppImmediately() { if (isAppUnlocked && isDirty()) pushToGasCloud(false); hideAuthError(); showLockScreen('login', 0); showToast('🔒 화면이 잠겼습니다.'); }
async function logoutCurrentDevice() {
  const tok = getStoredSessionToken(); clearStoredSessionToken(); closeSettingsModal(); showLockScreen('login', 0);
  if (tok) { try { await postToGasApi({ action: 'LOGOUT', token: tok }); } catch (e) {} }
  showToast('이 기기에서 로그아웃되었습니다.');
}
async function submitChangePassword() {
  const curPw = document.getElementById('changePwCurrentInput').value.trim(), newPw = document.getElementById('changePwNewInput').value.trim();
  if (!curPw || newPw.length < 6) return showToast('현재 비밀번호와 6자 이상의 새 비밀번호를 입력해 주세요.');
  try {
    const res = await postToGasApi({ action: 'CHANGE_PASSWORD', currentPassword: curPw, newPassword: newPw });
    document.getElementById('changePwCurrentInput').value = ''; document.getElementById('changePwNewInput').value = '';
    if (!res || !res.ok) showToast('⚠️ ' + (res?.error || '비밀번호 변경에 실패했습니다.'));
    else { saveStoredSessionToken(res.token, res.expiresAt, !!safeStorage.get(AUTH_TOKEN_KEY)); showToast('✅ 비밀번호가 변경되었으며 다른 기기는 모두 잠금 처리되었습니다.'); }
  } catch (e) { showToast('서버 통신 오류가 발생했습니다.'); }
}
function handleUnauthorizedResponse(res) {
  if (res && (res.status === 'unauthorized' || res.error === '인증이 필요합니다')) {
    clearStoredSessionToken(); closeSettingsModal(); closeProfileModal(); showLockScreen('login', 0);
    showAuthError('세션이 만료되었습니다. 다시 로그인해 주세요.'); return true;
  }
  return false;
}

function pushAutoSnapshot(reasonLabel) {
  try {
    const list = JSON.parse(safeStorage.get(SNAPSHOT_KEY) || '[]');
    list.unshift({ savedAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), reason: reasonLabel || '자동 저장', data: JSON.stringify(state) });
    if (list.length > 5) list.length = 5;
    safeStorage.set(SNAPSHOT_KEY, JSON.stringify(list));
  } catch (e) {}
}

function restoreFromAutoSnapshot() {
  const list = JSON.parse(safeStorage.get(SNAPSHOT_KEY) || '[]');
  if (list.length === 0) return showToast('복구할 직전 스냅샷이 없습니다.');
  const latest = list[0];
  if (!confirm(`[${latest.savedAt} - ${latest.reason}] 직전 상태로 되돌리시겠습니까?`)) return;
  state = JSON.parse(latest.data); list.shift(); safeStorage.set(SNAPSHOT_KEY, JSON.stringify(list));
  viewingArchiveIndex = null; document.getElementById('archiveViewBanner').classList.add('hidden');
  saveState(true); closeSettingsModal(); initRenderAll(); showToast('↩️ 직전 상태로 복구되었습니다!');
}

function getActiveData() {
  if (viewingArchiveIndex !== null && state.archivedSeasons[viewingArchiveIndex]) {
    const arch = state.archivedSeasons[viewingArchiveIndex];
    return { ...state, seasonLabel: arch.season, openingDate: arch.openingDate || state.openingDate, closingDate: arch.closingDate || state.closingDate, resortId: arch.resortId || state.resortId, roundTripKm: arch.roundTripKm || state.roundTripKm, seasonBudget: arch.seasonBudget || state.seasonBudget, preSeasonFixedSpend: arch.preSeasonFixedSpend ?? 0, schedules: arch.schedules || {}, expenses: arch.expenses || [], diaries: arch.diaries || [], benefitList: arch.benefitList || state.benefitList, unlimitedBenefits: arch.unlimitedBenefits || state.unlimitedBenefits };
  }
  return state;
}

// v7.1 (2026-12-29) 기기 먼저 저장: 고칠 때마다 이 기기에만 바로 저장하고, 서버(구글 시트)에는
//   ① 위쪽 💾 버튼 ② 앱서랍으로 나갈 때 ③ 화면을 닫거나 다른 앱으로 갈 때 ④ 5분마다 한꺼번에 올림.
//   올리지 못한 기록은 '저장 안 됨' 표시가 남고, 다음에 열 때 먼저 올림.
const DIRTY_KEY = 'VIVALDI_2627_DIRTY_V71';
let dirtyVer = 0;
function isDirty() { return !!safeStorage.get(DIRTY_KEY); }
function refreshSaveBadge(busy) {
  const t = document.getElementById('syncText'), d = document.getElementById('syncDot');
  if (!t) return;
  if (busy) { t.textContent = '저장 중..'; return; }
  const dirty = isDirty();
  t.textContent = dirty ? '💾 저장' : '저장됨';
  if (d) d.className = 'w-1.5 h-1.5 rounded-full ' + (dirty ? 'bg-amber-400' : 'bg-emerald-400');
}
function saveState(syncCloud = true) {
  if (!isAppUnlocked) return;
  if (viewingArchiveIndex !== null) { showToast('과거 시즌 열람 중입니다. 수정하려면 현재 시즌으로 복귀하세요.'); return; }
  state.lastUpdatedTs = Date.now(); safeStorage.set(STORAGE_KEY, JSON.stringify(state));
  if (syncCloud && state.gasUrl) { dirtyVer++; safeStorage.set(DIRTY_KEY, String(Date.now())); }
  refreshSaveBadge();
}
// 저절로 저장: 화면을 닫거나 다른 앱으로 갈 때, 5분마다, 인터넷이 다시 연결될 때
setInterval(() => { if (isAppUnlocked && isDirty()) pushToGasCloud(false); }, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && isAppUnlocked && isDirty()) pushToGasCloud(false, true); });
window.addEventListener('pagehide', () => { if (isAppUnlocked && isDirty()) pushToGasCloud(false, true); });
window.addEventListener('online', () => { if (isAppUnlocked && isDirty()) pushToGasCloud(false); });
// 앱서랍 버튼 메뉴로 나갈 때: 저장을 끝낸 뒤 이동 (drawer-button.js v2.1)
window.appDrawerBeforeLeave = () => (isAppUnlocked && isDirty() ? pushToGasCloud(false) : Promise.resolve());

function getCurrentResort() { const d = getActiveData(); return RESORT_PRESETS[d.resortId] || RESORT_PRESETS.vivaldi; }
function showToast(msg) {
  const box = document.getElementById('toastBox'); document.getElementById('toastMsg').textContent = msg;
  box.classList.remove('hidden'); clearTimeout(window._toastTimer); window._toastTimer = setTimeout(() => box.classList.add('hidden'), 2600);
}

// =========================================================================
// 6. 홈 대시보드 & 헤더 & 탭 전환
// =========================================================================
function editOpeningDate() {
  const val = prompt('스키장 공식 개장일(YYYY-MM-DD)을 입력하세요:', state.openingDate || '2026-11-27');
  if (val && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    state.openingDate = val.trim();
    const closeVal = prompt('스키장 공식 폐장일(YYYY-MM-DD)을 입력하세요:', state.closingDate || '2027-03-01');
    if (closeVal && /^\d{4}-\d{2}-\d{2}$/.test(closeVal.trim())) state.closingDate = closeVal.trim();
    saveState(); renderHomeDashboard(); showToast('개장일 및 폐장일이 변경되었습니다.');
  }
}
function saveSeasonDatesFromModal() {
  const openVal = document.getElementById('settingsOpenDateInput').value, closeVal = document.getElementById('settingsCloseDateInput').value;
  if (openVal) state.openingDate = openVal; if (closeVal) state.closingDate = closeVal;
  saveState(); renderHomeDashboard(); showToast('스키장 개장일 · 폐장일이 저장되었습니다.');
}
function copyResortAddress() { navigator.clipboard?.writeText('강원특별자치도 홍천군 서면 한치골길 262'); showToast('비발디파크 주소가 복사되었습니다.'); }

function openB1MallModal() {
  document.getElementById('b1MallDirectoryList').innerHTML = B1_MALL_DIRECTORY.map(sec => `
    <div class="p-3 rounded-xl sub-box space-y-1.5"><p class="text-[11px] font-black text-t-accent">${sec.cat}</p>
    ${sec.items.map(it => `<div class="flex items-center justify-between py-1 border-b border-slate-700/20 last:border-none"><div class="min-w-0 pr-2"><span class="font-bold text-t-main block truncate">${it.name}</span><span class="text-[10px] text-t-muted">${it.loc}</span></div><a href="tel:033-439-${it.ext.split('-')[0]}" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-black text-[10px] shrink-0 active:scale-95">📞 ${it.ext}</a></div>`).join('')}</div>`).join('');
  document.getElementById('b1MallModal').classList.remove('hidden'); lucide.createIcons();
}
function closeB1MallModal() { document.getElementById('b1MallModal').classList.add('hidden'); }

function openVehicleModal() {
  const v = state.vehicleInfo;
  document.getElementById('vehCarNameInput').value = v.carName || '가족용 SUV';
  document.getElementById('vehTireInput').value = v.tireInfo || '사계절 올웨더 타이어';
  document.getElementById('vehEffInput').value = v.fuelEfficiency || 15.25;
  document.getElementById('vehPriceInput').value = v.fuelPricePerLiter || 1819;
  if (document.getElementById('vehTollInput')) document.getElementById('vehTollInput').value = v.tollRoundTrip || 11000;
  document.getElementById('vehicleModal').classList.remove('hidden'); lucide.createIcons();
}
function closeVehicleModal() { document.getElementById('vehicleModal').classList.add('hidden'); }
function saveVehicleModal() {
  state.vehicleInfo.carName = document.getElementById('vehCarNameInput').value.trim() || '가족용 SUV';
  state.vehicleInfo.tireInfo = document.getElementById('vehTireInput').value.trim() || '올웨더 타이어';
  state.vehicleInfo.fuelEfficiency = Number(document.getElementById('vehEffInput').value) || 15.25;
  state.vehicleInfo.fuelPricePerLiter = Number(document.getElementById('vehPriceInput').value) || 1819;
  if (document.getElementById('vehTollInput')) state.vehicleInfo.tollRoundTrip = Number(document.getElementById('vehTollInput').value) || 11000;
  saveState(); closeVehicleModal(); renderBudget(); showToast('차량 및 연비·유류 단가가 저장되었습니다.');
}

// 공지 글 안의 인터넷 주소(https://...)를 눌러서 열 수 있는 링크로 바꿔 줌
function escapeHtmlText(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function linkifyNoticeText(s) {
  return escapeHtmlText(s).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="text-sky-400 underline break-all">${u.includes('sonohotelsresorts') ? '🔗 소노 공식 공지 열기' : '🔗 링크 열기'}</a>`);
}
function addHomeNotice() {
  const inp = document.getElementById('homeNoticeInput'), text = inp.value.trim(); if (!text) return;
  state.homeNotices.unshift({ id: 'n_' + Date.now(), text, pinned: state.homeNotices.length === 0 });
  inp.value = ''; saveState(); renderHomeDashboard(); showToast('공지사항이 등록되었습니다.');
}
function pinMainHomeNotice(id) { state.homeNotices.forEach(n => { n.pinned = (n.id === id); }); saveState(); renderHomeDashboard(); showToast('홈 화면 메인 중요 공지로 지정되었습니다.'); }
function deleteHomeNotice(id) {
  state.homeNotices = state.homeNotices.filter(n => n.id !== id);
  if (state.homeNotices.length > 0 && !state.homeNotices.some(n => n.pinned)) state.homeNotices[0].pinned = true;
  saveState(); renderHomeDashboard();
}
function quickOpenMemberPass(memberId) { currentEditingProfileId = memberId; openSeasonPassPopup('front'); }

function renderHomeDashboard() {
  const dObj = getActiveData();
  const openStr = dObj.openingDate || '2026-11-27', closeStr = dObj.closingDate || '2027-03-01';
  document.getElementById('openingDateLabel').textContent = `개장 ${openStr.slice(2).replace(/-/g, '.')} · 폐장 ${closeStr.slice(2).replace(/-/g, '.')}`;
  const openDt = new Date(openStr + 'T00:00:00'), closeDt = new Date(closeStr + 'T00:00:00'), nowDt = new Date();
  const todayMidnight = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate());
  const diffDays = Math.round((todayMidnight - openDt) / 86400000), diffClose = Math.round((closeDt - todayMidnight) / 86400000);
  const seasonPrefix = ((dObj.seasonLabel || '26/27').match(/^\d{2}\/\d{2}/) || ['26/27'])[0];
  document.getElementById('openingDdayHero').textContent = diffDays < 0 ? `${seasonPrefix} D${diffDays}` : (diffDays === 0 ? `${seasonPrefix} D-Day` : `${seasonPrefix} D-Day +${diffDays}`);
  const closeSubEl = document.getElementById('closingDdaySub');
  if (closeSubEl) closeSubEl.textContent = diffClose > 0 ? `폐장 D-${diffClose}` : (diffClose === 0 ? '오늘 폐장일' : '폐장 완료');

  document.getElementById('homeVisitSummary').textContent = `출격 ${getCompletedVisitDatesForMember(dObj, 'ALL').size}회`;

  const futurePlanned = Object.entries(dObj.schedules || {}).filter(([dt, info]) => dt >= todayIsoGlobal && info.status !== 'done' && !isTripContinuation(dObj, dt, info, todayIsoGlobal)).sort((a, b) => a[0].localeCompare(b[0])).slice(0, 3);
  const nextTripsBox = document.getElementById('homeNextTripsList');
  if (futurePlanned.length === 0) nextTripsBox.innerHTML = `<p class="text-[11px] text-t-muted py-1">예정 일정 없음 (달력 등록)</p>`;
  else {
    const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
    nextTripsBox.innerHTML = futurePlanned.map(([dt, info]) => {
      const targetDt = new Date(dt + 'T00:00:00'), dDiff = Math.round((targetDt - todayMidnight) / 86400000);
      const kidsList = info.kids || [], crewTxt = (kidsList.length === 0 ? '아빠' : `아빠+${kidsList.map(k => k[0]).join('·')}`) + (companionsOf(info).length ? '·' + companionsOf(info).join('·') : '') + (info.tripLen > 1 ? ` · ${getTripLenLabel(info.tripLen)}` : '');
      const acts = Array.isArray(info.activities) && info.activities.length ? info.activities.map(a => getActivityMeta(a).icon).join('') : '🎿';
      return `<button onclick="switchMainTab('gear')" class="w-full px-2 py-1.5 rounded-lg sub-box flex items-center justify-between text-[11px] active:scale-98"><div class="flex items-center space-x-1 min-w-0"><span class="w-1.5 h-1.5 rounded-full ${info.status === 'confirmed' ? 'bg-emerald-400' : 'bg-amber-400'} shrink-0"></span><strong class="text-t-main shrink-0">${dt.slice(5)}(${dayNames[targetDt.getDay()]})</strong><span class="text-[10px] shrink-0">${acts}</span><span class="text-[10px] text-t-sub truncate">${crewTxt}</span></div><span class="text-[10px] font-black text-t-accent shrink-0 ml-1">${dDiff === 0 ? '오늘' : 'D-' + dDiff}</span></button>`;
    }).join('');
  }

  document.getElementById('homeQuickPassBar').innerHTML = getPassMembersList().map(m => {
    const prof = state.profiles[m] || {}, hasFront = !!prof.passCardPhoto, hasBack = !!prof.passCardBackPhoto;
    const innerPhoto = prof.avatarPhoto ? `<img src="${prof.avatarPhoto}" alt="${m}" class="w-full h-full object-cover object-top" />` : `<div class="w-full h-full bg-sky-500/20 text-sky-400 font-black text-xs flex items-center justify-center">${m[0]}</div>`;
    const badgeDot = (hasFront && hasBack) ? 'bg-emerald-400' : (hasFront || hasBack ? 'bg-amber-400' : '');
    return `<button onclick="quickOpenMemberPass('${m}')" title="${m} 시즌패스 전체화면 보기" class="aspect-square w-full rounded-xl overflow-hidden border ${(hasFront || hasBack) ? 'border-emerald-400/80' : 'border-slate-700/60'} relative active:scale-95 transition">${innerPhoto}${badgeDot ? `<span class="absolute bottom-1 right-1 w-2 h-2 rounded-full ${badgeDot} ring-1 ring-black/60"></span>` : ''}</button>`;
  }).join('');

  const mainNotice = state.homeNotices.find(n => n.pinned) || state.homeNotices[0];
  document.getElementById('homeMainPinnedNoticeText').innerHTML = mainNotice ? linkifyNoticeText(mainNotice.text) : '등록된 공지사항이 없습니다.';
  document.getElementById('homeNoticeList').innerHTML = state.homeNotices.length === 0 ? `<p class="text-[11px] text-t-muted text-center py-2">등록된 공지가 없습니다.</p>` : state.homeNotices.map(n => `<div class="flex items-center justify-between text-xs sub-box px-3 py-2 rounded-xl"><button onclick="pinMainHomeNotice('${n.id}')" class="mr-2 text-sm shrink-0 ${n.pinned ? 'text-amber-400' : 'text-t-muted'}">${n.pinned ? '★' : '☆'}</button><span class="flex-1 text-t-main font-semibold pr-2 break-words">${linkifyNoticeText(n.text)}</span><button onclick="deleteHomeNotice('${n.id}')" class="text-t-muted hover:text-rose-400 text-xs shrink-0">✕</button></div>`).join('');
}

function applyUiTheme(themeName) {
  state.uiTheme = themeName; document.body.setAttribute('data-theme', themeName);
  document.querySelectorAll('.th-btn').forEach(b => { b.style.outline = b.dataset.th === themeName ? '2px solid #38bdf8' : 'none'; });
  applyCustomWallpaperRender(); saveState(); showToast('테마가 변경되었습니다.');
}
function editSeasonTitlePrompt() {
  if (viewingArchiveIndex !== null) return;
  const next = prompt('앱 상단 제목을 입력하세요:', state.seasonLabel);
  if (next && next.trim()) { state.seasonLabel = next.trim(); saveState(); applyHeaderLabels(); renderHomeDashboard(); showToast('제목이 변경되었습니다.'); }
}
function saveSeasonTitleFromModal() {
  const val = document.getElementById('settingsTitleInput').value.trim(); if (!val) return;
  state.seasonLabel = val; saveState(); applyHeaderLabels(); renderHomeDashboard(); showToast('앱 제목이 저장되었습니다.');
}
function applyHeaderLabels() {
  const d = getActiveData(), resort = getCurrentResort();
  document.getElementById('headerSeasonTitle').textContent = d.seasonLabel || '26/27 스키 시즌 정복';
  document.getElementById('headerResortBadge').textContent = resort.shortName;
  const tickerStr = resort.hoursTicker || RESORT_PRESETS.vivaldi.hoursTicker;
  if (document.getElementById('resortHoursMarqueeText1')) document.getElementById('resortHoursMarqueeText1').textContent = tickerStr;
  if (document.getElementById('resortHoursMarqueeText2')) document.getElementById('resortHoursMarqueeText2').textContent = tickerStr;
  document.getElementById('headerProfileChips').innerHTML = getAllMembersList().map(m => {
    const prof = state.profiles[m] || {}, nick = prof.nickname ? `(${prof.nickname})` : '';
    const faceIcon = prof.avatarPhoto ? `<img src="${prof.avatarPhoto}" class="w-5 h-5 rounded-full object-cover object-top border border-sky-400 shrink-0" />` : `<span class="w-5 h-5 rounded-full bg-sky-500/25 text-sky-400 font-black text-[10px] flex items-center justify-center shrink-0">${m[0]}</span>`;
    return `<button onclick="openProfileModal('${m}')" class="pl-1 pr-2 py-1 rounded-full sub-box text-[10px] font-bold text-t-sub hover:text-t-accent flex items-center space-x-1.5 shrink-0 active:scale-95">${faceIcon}<span>${m}${nick}</span></button>`;
  }).join('');
}

function toggleAccordion(id, isMap = false) {
  const el = document.getElementById(id), icon = document.getElementById(`icon-${id}`); if (!el) return;
  const willOpen = el.classList.contains('hidden'); el.classList.toggle('hidden');
  if (icon) icon.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
  if (isMap && willOpen) setTimeout(initOrRefreshMap, 120);
}
function toggleAllAccordionsInCurrentTab() {
  const activePanel = document.getElementById(`tab-${state.currentTab}`); if (!activePanel) return;
  const bodies = activePanel.querySelectorAll('.accordion-body');
  const anyHidden = Array.from(bodies).some(b => b.classList.contains('hidden'));
  bodies.forEach(b => {
    const icon = document.getElementById(`icon-${b.id}`);
    if (anyHidden) { b.classList.remove('hidden'); if (icon) icon.style.transform = 'rotate(180deg)'; if (b.id === 'acc-map') setTimeout(initOrRefreshMap, 120); }
    else { b.classList.add('hidden'); if (icon) icon.style.transform = 'rotate(0deg)'; }
  });
}
function switchMainTab(tabId) {
  state.currentTab = tabId;
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById(`tab-${tabId}`).classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach(btn => btn.className = 'nav-btn touch-btn flex flex-col items-center justify-center py-1.5 rounded-xl text-t-muted');
  const mBtn = document.getElementById(`nav-${tabId}`); if (mBtn) mBtn.className = 'nav-btn touch-btn flex flex-col items-center justify-center py-1.5 rounded-xl text-t-accent font-black';
  document.querySelectorAll('.desk-nav-btn').forEach(btn => btn.className = 'desk-nav-btn px-2.5 py-1.5 rounded-lg text-xs font-bold text-t-muted flex items-center space-x-1');
  const dBtn = document.getElementById(`desk-nav-${tabId}`); if (dBtn) dBtn.className = 'desk-nav-btn px-2.5 py-1.5 rounded-lg text-xs font-black bg-t-accent flex items-center space-x-1 shadow-sm';
  if (tabId === 'ops' && !document.getElementById('acc-map').classList.contains('hidden')) setTimeout(initOrRefreshMap, 120);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// =========================================================================
// 7. TAB 1: 날씨 + 슬로프 + 도착예측 + 실시간 GPS Follow Mode 지도
// =========================================================================
function toggleSlopeOpenStatus(slopeName) {
  if (viewingArchiveIndex !== null) return;
  const idx = state.openSlopes.indexOf(slopeName);
  if (idx >= 0) { state.openSlopes.splice(idx, 1); showToast(`[${slopeName}] 미오픈(대기) 상태로 전환되었습니다.`); }
  else { state.openSlopes.push(slopeName); showToast(`🟢 [${slopeName}] 오픈 상태로 표시되었습니다.`); }
  saveState(); renderSlopeOpenBoard();
}

function renderSlopeOpenBoard() {
  const resort = getCurrentResort(), items = resort.slopeStatusItems || [], openList = state.openSlopes || [];
  const openCount = items.filter(it => openList.includes(it.name)).length;
  const sumEl = document.getElementById('slopeOpenSummaryText');
  if (sumEl) sumEl.textContent = `전체 ${items.length}면 중 ${openCount}면 오픈 중 · 각 슬로프를 터치하면 오픈/미오픈 상태를 변경할 수 있습니다.`;
  const boardEl = document.getElementById('slopeOpenStatusBoard'); if (!boardEl) return;
  boardEl.innerHTML = items.map(it => openList.includes(it.name)
    ? `<button type="button" onclick="toggleSlopeOpenStatus('${it.name}')" class="p-2.5 rounded-xl border-2 text-left transition active:scale-95 shadow-sm ${it.colorCls}"><div class="flex items-center justify-between"><span class="px-1.5 py-0.5 rounded text-[9px] font-black ${it.badgeCls}">${it.level}</span><span class="text-[9px] font-black text-emerald-500">● 오픈</span></div><div class="text-xs font-black text-t-main mt-1.5">${it.name}</div></button>`
    : `<button type="button" onclick="toggleSlopeOpenStatus('${it.name}')" class="p-2.5 rounded-xl sub-box grayscale opacity-55 text-left transition active:scale-95"><div class="flex items-center justify-between"><span class="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-500/30 text-t-muted">${it.level}</span><span class="text-[9px] font-bold text-t-muted">미오픈</span></div><div class="text-xs font-bold text-t-muted mt-1.5">${it.name}</div></button>`
  ).join('');
}

async function fetchSkiWeather(force = false) {
  const resort = getCurrentResort();
  document.getElementById('weatherCardTitle').textContent = `${resort.fullName} 설질 & 기상`;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${resort.lat}&longitude=${resort.lng}&daily=weathercode,temperature_2m_max,temperature_2m_min,snowfall_sum,windspeed_10m_max&timezone=Asia%2FSeoul&forecast_days=4`;
  try {
    const res = await fetch(url); const data = await res.json();
    state.weatherCache = { resortId: resort.id, fetchedAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }), daily: data.daily };
    saveState(false); renderWeather();
    if (force) showToast(`${resort.fullName} 최신 기상을 반영했습니다.`);
  } catch (e) { if (state.weatherCache) renderWeather(); }
}

function renderWeather() {
  const resort = getCurrentResort();
  document.getElementById('weatherCardTitle').textContent = `${resort.fullName} 설질 & 기상`;
  if (!state.weatherCache?.daily) return;
  const d = state.weatherCache.daily, minT = Math.round(d.temperature_2m_min[0]), maxT = Math.round(d.temperature_2m_max[0]), snow = d.snowfall_sum[0], windMs = (d.windspeed_10m_max[0] / 3.6).toFixed(1);
  let badgeText = '🎿 정설 쾌적', tipText = `영하권 정설 유지(${minT}°~${maxT}°C). 아이들 연습하기 좋은 컨디션!`;
  if (snow >= 2) { badgeText = '❄️ 신설 파우더'; tipText = `눈 ${snow}cm 예보! 고글·바라클라바 및 방한 철저히 준비`; }
  else if (windMs >= 7.0) { badgeText = '💨 강풍 주의'; tipText = `최대 풍속 ${windMs}m/s! 리프트 바람막이·핫팩 2개씩 필수`; }
  else if (maxT >= 5) { badgeText = '☀️ 오전 집중'; tipText = `낮 최고 ${maxT}°C로 오후 습설 예상. 오전 스키 후 오션월드 추천!`; }
  document.getElementById('todaySnowBadge').textContent = badgeText;
  document.getElementById('todayOutfitTip').textContent = tipText;
  document.getElementById('todayTempBig').textContent = `${minT}° / ${maxT}°`;
  document.getElementById('todayWindInfo').textContent = `풍속 ${windMs}m/s · 적설 ${snow}cm`;
  document.getElementById('weatherUpdatedAt').textContent = `${resort.fullName} 기준 · 갱신 ${state.weatherCache.fetchedAt}`;

  const labels = ['오늘', '내일', '모레', '3일후'];
  const emojis = c => [71,73,75,77,85,86].includes(c) ? '🌨️' : [51,53,55,61,63,65,80,81,82].includes(c) ? '🌧️' : [1,2,3].includes(c) ? '⛅' : '☀️';
  const home2Grid = document.getElementById('homeTwoDayWeatherGrid');
  if (home2Grid) {
    home2Grid.innerHTML = d.time.slice(0, 2).map((dtStr, i) => {
      const dt = new Date(dtStr), sSum = d.snowfall_sum[i];
      return `<button onclick="switchMainTab('ops')" class="p-1.5 rounded-xl sub-box flex flex-col items-center justify-center text-center active:scale-95"><span class="text-[9px] font-black ${i === 0 ? 'text-t-accent' : 'text-t-muted'}">${labels[i]} ${dt.getMonth()+1}/${dt.getDate()}</span><span class="text-base leading-none my-1">${emojis(d.weathercode[i])}</span><span class="text-[11px] font-black text-t-main">${Math.round(d.temperature_2m_min[i])}°/${Math.round(d.temperature_2m_max[i])}°</span><span class="text-[8px] text-t-sub mt-0.5">${sSum > 0 ? `눈 ${sSum}cm` : (Math.round(d.temperature_2m_max[i]) <= 2 ? '정설최적' : '영상')}</span></button>`;
    }).join('');
  }
  document.getElementById('weatherForecastGrid').innerHTML = d.time.map((dtStr, i) => {
    const dt = new Date(dtStr);
    return `<div class="p-2 rounded-xl sub-box text-center"><div class="text-[10px] font-black ${i === 0 ? 'text-t-accent' : 'text-t-muted'}">${labels[i]} ${dt.getMonth()+1}/${dt.getDate()}</div><div class="text-lg my-0.5">${emojis(d.weathercode[i])}</div><div class="text-xs font-black text-t-main">${Math.round(d.temperature_2m_min[i])}°/${Math.round(d.temperature_2m_max[i])}°</div><div class="text-[10px] text-t-muted mt-0.5">${d.snowfall_sum[i] > 0 ? `눈 ${d.snowfall_sum[i]}cm` : `풍 ${(d.windspeed_10m_max[i]/3.6).toFixed(0)}m/s`}</div></div>`;
  }).join('');
}

function setDayType(t) { state.dayType = t; saveState(); renderArrivalPredictor(); }
function setDepartureTime(t) { if (!t || state.departureTime === t) return; state.departureTime = t; saveState(); renderArrivalPredictor(); }
function setDepartureTimeNow() {
  const now = new Date(), hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  document.getElementById('customDepartureTimeInput').value = hhmm; setDepartureTime(hhmm);
}
function renderArrivalPredictor() {
  const resort = getCurrentResort();
  ['weekday', 'weekend'].forEach(k => { document.getElementById(`dayType-${k}`).className = state.dayType === k ? 'touch-btn rounded-xl text-xs font-black border border-amber-400 bg-amber-500/20 text-amber-400' : 'touch-btn rounded-xl text-xs font-bold sub-box text-t-muted'; });
  const timeInput = document.getElementById('customDepartureTimeInput');
  if (timeInput && document.activeElement !== timeInput) timeInput.value = state.departureTime || '06:30';
  const [hh, mm] = (state.departureTime || '06:30').split(':').map(Number);
  const baseMins = Math.round((resort.roundTripKm / 2) * 0.9);
  let travelMins = state.dayType === 'weekday' ? baseMins : baseMins + 15;
  if (state.dayType === 'weekend' && hh >= 7 && hh <= 12) travelMins += 25;
  else if (state.dayType === 'weekday' && ((hh >= 7 && hh <= 9) || (hh >= 17 && hh <= 19))) travelMins += 15;
  const arrTotal = hh * 60 + mm + travelMins, arrStr = `${String(Math.floor(arrTotal / 60) % 24).padStart(2, '0')}:${String(arrTotal % 60).padStart(2, '0')}`;
  const prepDoneTotal = arrTotal + 35, prepDoneStr = `${String(Math.floor(prepDoneTotal / 60) % 24).padStart(2, '0')}:${String(prepDoneTotal % 60).padStart(2, '0')}`;
  document.getElementById('arrivalSummaryChip').textContent = `도착 ${arrStr}`;
  const trafficComment = state.dayType === 'weekend' ? (hh < 7 ? '주말 새벽 출발로 정체 구간을 피할 수 있는 쾌적한 시간대입니다.' : '주말 오전·낮 시간대 진입로 정체가 반영되었습니다.') : (hh >= 7 && hh <= 9 ? '평일 출근 시간대 수도권 외곽 정체가 소폭 반영되었습니다.' : '평일 원활한 소통이 예상됩니다.');
  document.getElementById('arrivalPredictionBox').innerHTML = `<div class="flex items-center justify-between border-b border-slate-700/30 pb-2"><span class="text-t-muted">통상 주행 소요시간 (${resort.shortName} · ${state.dayType === 'weekend' ? '주말' : '평일'})</span><strong class="text-t-main">약 ${Math.floor(travelMins/60)}시간 ${travelMins%60}분</strong></div><div class="flex items-center justify-between border-b border-slate-700/30 pb-2"><span class="text-t-muted">리조트 도착 ➔ 장비 착용 후 탑승</span><strong class="text-t-accent">${arrStr} 도착 ➔ ${prepDoneStr} 입성</strong></div><p class="text-[11px] text-t-sub leading-relaxed pt-1">• ${trafficComment}</p>`;
}

function changeKidSkillLevel(kid, delta) { state.kidLevels[kid] = Math.max(1, Math.min(5, (state.kidLevels[kid] || 1) + delta)); saveState(); renderSlopeGuide(); showToast(`${kid} 레벨이 Lv.${state.kidLevels[kid]}로 조정되었습니다.`); }
function resetKidLevelsToDefault() { const baseVals = [3, 2, 1]; getKidIdsList().forEach((k, idx) => { state.kidLevels[k] = baseVals[idx] || 1; }); saveState(); renderSlopeGuide(); showToast('초기 권장 스키 레벨 기준으로 복원했습니다.'); }
function renderSlopeGuide() {
  const resort = getCurrentResort(), kids = getKidIdsList(), youngest = kids[kids.length - 1], banner = document.getElementById('crewStrategyBanner');
  if (state.activeKids.length === 0) banner.innerHTML = `<strong>🏂 아빠 단독 출격 작전:</strong> 개인 폼 교정 및 카빙 턴 연습에 집중할 수 있는 시간입니다.`;
  else if (youngest && state.activeKids.includes(youngest)) banner.innerHTML = `<strong>👨‍👧‍👦 아빠 + ${youngest}(포함) 동행 작전:</strong> 막내는 하단 <strong>초급(발라드) 슬로프</strong>에서 A자 제동·리프트 적응에 집중하고, 형·누나는 같은 하단/초중급 라인에서 함께 호흡을 맞추는 것이 안전합니다.`;
  else banner.innerHTML = `<strong>👦 아빠 + ${state.activeKids.join('·')} 집중 작전:</strong> 초급 하단 대기 없이 <strong>초중급 → 중급 슬로프</strong> 리프트를 함께 타며 턴 자세 교정 및 촬영을 진행할 수 있습니다.`;
  document.getElementById('kidLevelCards').innerHTML = kids.map(kid => {
    const lvNum = state.kidLevels[kid] || 1, lvObj = SKILL_LEVELS.find(s => s.level === lvNum) || SKILL_LEVELS[0];
    return `<div class="p-3 rounded-xl sub-box flex items-center justify-between"><div class="min-w-0 pr-2"><div class="flex items-center space-x-1.5"><span class="text-xs font-black text-t-main">${kid}</span><span class="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400">${lvObj.name}</span></div><p class="text-[11px] text-emerald-400 font-bold mt-1">추천 코스: ${lvObj.slope}</p></div><div class="flex items-center space-x-1.5 shrink-0"><button onclick="changeKidSkillLevel('${kid}', -1)" class="w-11 h-11 rounded-xl input-box flex items-center justify-center active:scale-90"><i data-lucide="arrow-down" class="w-4 h-4"></i></button><button onclick="changeKidSkillLevel('${kid}', 1)" class="px-3 h-11 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-black text-[11px] flex items-center space-x-0.5 active:scale-90"><i data-lucide="arrow-up" class="w-3.5 h-3.5"></i><span>UP</span></button></div></div>`;
  }).join('');
  document.getElementById('slopeCatalogBox').innerHTML = `<p class="font-black text-t-accent mb-1">🎿 ${resort.fullName} 슬로프 난이도 분류</p>` + resort.slopeDetails.map(s => `<p class="leading-relaxed"><span class="px-1.5 py-0.5 rounded ${s.cls} font-black mr-1">${s.lv}</span><strong class="text-t-main">${s.name}:</strong> ${s.desc}</p>`).join('');
  lucide.createIcons();
}

let leafletMap = null, userHeadingMarker = null, currentHeadingDeg = 0, compassListening = false, gpsWatchId = null, isMapFollowActive = false;
function renderMapPoiButtons() {
  const resort = getCurrentResort(), bar = document.getElementById('mapPoiButtonsBar'); if (!bar) return;
  const followLabel = isMapFollowActive ? '추적중(ON)' : '내 위치+방향', followCls = isMapFollowActive ? 'bg-emerald-500 text-slate-950' : 'bg-rose-500 text-white';
  bar.innerHTML = `<button onclick="locateUserWithCompass()" id="mapFollowLocBtn" class="touch-btn px-2.5 py-1.5 rounded-lg ${followCls} text-[11px] font-black shrink-0 flex items-center space-x-1 shadow-sm active:scale-95"><i data-lucide="navigation" class="w-3 h-3"></i><span>${followLabel}</span></button>` + resort.pois.map(p => `<button onclick="focusMapPoi('${p.key}')" class="touch-btn px-2.5 py-1.5 rounded-lg sub-box text-t-sub text-[11px] font-bold shrink-0 active:scale-95">${p.label}</button>`).join('');
  lucide.createIcons();
}
function initOrRefreshMap() {
  const resort = getCurrentResort(), container = document.getElementById('vivaldiMap');
  if (!container || typeof L === 'undefined') return;
  if (!leafletMap) {
    leafletMap = L.map('vivaldiMap').setView([resort.lat, resort.lng], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(leafletMap);
    leafletMap.on('dragstart', () => { if (isMapFollowActive) { isMapFollowActive = false; renderMapPoiButtons(); document.getElementById('mapStatusText').textContent = '🖐️ 지도 수동 탐색 중 — [내 위치+방향]을 다시 누르면 지도가 따라옵니다.'; } });
  }
  leafletMap.eachLayer(layer => { if (layer instanceof L.Marker && layer !== userHeadingMarker) leafletMap.removeLayer(layer); });
  resort.pois.forEach(p => { L.marker([p.lat, p.lng]).addTo(leafletMap).bindPopup(`<b>${p.label}</b><br><small>${p.desc}</small>`); });
  leafletMap.invalidateSize();
}
function focusMapPoi(key) {
  initOrRefreshMap(); isMapFollowActive = false; renderMapPoiButtons();
  const resort = getCurrentResort(), p = resort.pois.find(x => x.key === key); if (!p || !leafletMap) return;
  leafletMap.setView([p.lat, p.lng], 17); document.getElementById('mapStatusText').textContent = `📍 ${p.label}: ${p.desc}`;
}
function getCardinalDirection(deg) { const dirs = ['북(N)', '북동(NE)', '동(E)', '남동(SE)', '남(S)', '남서(SW)', '서(W)', '북서(NW)']; return dirs[Math.round(deg / 45) % 8]; }
function updateHeadingConeRotation(deg) {
  currentHeadingDeg = deg; const cone = document.getElementById('userHeadingCone'); if (cone) cone.style.transform = `rotate(${deg}deg)`;
  const chip = document.getElementById('compassHeadingChip'); if (chip) chip.textContent = `방향 ${getCardinalDirection(deg)}`;
}
function startCompassSensor() {
  if (compassListening) return;
  const handler = e => { let heading = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : (e.alpha !== null ? (360 - e.alpha) % 360 : null); if (heading !== null && !isNaN(heading)) updateHeadingConeRotation(Math.round(heading)); };
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { DeviceOrientationEvent.requestPermission().then(res => { if (res === 'granted') { window.addEventListener('deviceorientation', handler, true); compassListening = true; } }).catch(() => {}); }
  else { window.addEventListener('deviceorientationabsolute', handler, true); window.addEventListener('deviceorientation', handler, true); compassListening = true; }
}
function locateUserWithCompass() {
  initOrRefreshMap(); startCompassSensor();
  if (!navigator.geolocation) return showToast('GPS 위치 기능을 지원하지 않습니다.');
  isMapFollowActive = true; renderMapPoiButtons();
  document.getElementById('mapStatusText').textContent = '📡 실시간 GPS 위치 추적 시작 — 이동하면 지도가 함께 따라옵니다...';
  if (userHeadingMarker && leafletMap) leafletMap.setView(userHeadingMarker.getLatLng(), Math.max(leafletMap.getZoom(), 17), { animate: true });
  if (gpsWatchId === null) {
    gpsWatchId = navigator.geolocation.watchPosition(pos => {
      const { latitude, longitude, heading } = pos.coords;
      if (typeof heading === 'number' && !isNaN(heading)) currentHeadingDeg = Math.round(heading);
      const customDivIcon = L.divIcon({ className: '', html: `<div class="heading-marker-wrap"><div id="userHeadingCone" class="heading-cone" style="transform: rotate(${currentHeadingDeg}deg);"></div><div class="heading-dot"></div></div>`, iconSize: [64, 64], iconAnchor: [32, 32] });
      if (!userHeadingMarker) userHeadingMarker = L.marker([latitude, longitude], { icon: customDivIcon }).addTo(leafletMap).bindPopup(`<b>현재 내 위치</b><br><small>방향: ${getCardinalDirection(currentHeadingDeg)}</small>`);
      else { userHeadingMarker.setLatLng([latitude, longitude]); userHeadingMarker.setIcon(customDivIcon); }
      if (isMapFollowActive && leafletMap) { leafletMap.panTo([latitude, longitude], { animate: true }); document.getElementById('mapStatusText').textContent = `🟢 실시간 위치 추적 중 (${getCardinalDirection(currentHeadingDeg)}) — 이동 시 지도 자동 추적`; }
    }, () => { isMapFollowActive = false; renderMapPoiButtons(); const resort = getCurrentResort(); leafletMap.setView([resort.lat, resort.lng], 16); document.getElementById('mapStatusText').textContent = `⚠️ GPS 권한이 거부되어 ${resort.fullName} 중심으로 표시합니다.`; }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 });
  }
}

// =========================================================================
// 8. TAB 2: 통합 출격 캘린더 (예약/완료 시 활동 종류 선택 지원)
// =========================================================================
let modalEditingDate = '', modalSelectedStatus = 'planned', modalSelectedKids = [], modalSelectedActivities = ['ski'];
// v7.3: 1박 2일·2박 3일 일정 (시각 대신 날마다 오전·오후·야간·심야), 엄마도 함께 가는 사람으로
let modalTripStart = '', modalTripLen = 1, modalOldTripDates = [], modalOldTripId = '', modalDays = [], modalSelectedCompanions = [];
const COMPANION_IDS = ['엄마'];
const SESSION_TYPES = [{ id: 'am', label: '오전' }, { id: 'pm', label: '오후' }, { id: 'night', label: '야간' }, { id: 'late', label: '심야' }];
function getPassMembersList() { return [...getAllMembersList(), ...COMPANION_IDS]; }
function isoAddDays(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function shortDateLabel(iso) { const d = new Date(iso + 'T00:00:00'); return `${d.getMonth() + 1}/${d.getDate()} (${'일월화수목금토'[d.getDay()]})`; }
function getTripDates(dObj, tripId) { if (!tripId) return []; const sc = dObj.schedules || {}; return Object.keys(sc).filter(k => sc[k] && sc[k].tripId === tripId).sort(); }
function getTripLenLabel(n) { return n <= 1 ? '당일치기' : `${n - 1}박 ${n}일`; }
function sessionLabels(list) { return (list || []).map(id => (SESSION_TYPES.find(s => s.id === id) || {}).label).filter(Boolean).join('·'); }
// 여행의 둘째 날 이후인지 (앞날이 같은 여행이면 목록에서 한 줄로 묶음). minDate를 주면 그 날 이후의 앞날만 봄
function isTripContinuation(dObj, dt, info, minDate) {
  if (!info || !info.tripId) return false;
  const prev = isoAddDays(dt, -1), p = (dObj.schedules || {})[prev];
  return !!(p && p.tripId === info.tripId && (!minDate || prev >= minDate));
}
// 왕복 거리는 여행마다 한 번만 셈 (1박 2일이어도 1번)
function getCompletedTripCount(dObj) {
  const keys = new Set();
  getCompletedVisitDatesForMember(dObj, 'ALL').forEach(dt => { const sc = (dObj.schedules || {})[dt]; keys.add(sc && sc.tripId ? sc.tripId : dt); });
  return keys.size;
}
function companionsOf(info) { return info && Array.isArray(info.companions) ? info.companions : []; }

function goCalendarToday() { const now = new Date(); state.calYear = now.getFullYear(); state.calMonth = now.getMonth(); state.selectedCalDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; renderCalendar(); showToast('오늘 날짜로 이동했습니다.'); }
function changeCalMonth(delta) { state.calMonth += delta; if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; } if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; } renderCalendar(); }
function onCalendarDateTap(dateStr) { state.selectedCalDate = dateStr; if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중에는 일정을 수정할 수 없습니다.'); openCalendarScheduleModal(dateStr); }

function openCalendarScheduleModal(dateStr) {
  const tapped = state.schedules[dateStr];
  const tripDates = tapped && tapped.tripId ? getTripDates(state, tapped.tripId) : [];
  modalOldTripId = tripDates.length ? tapped.tripId : '';
  modalOldTripDates = tripDates.length ? tripDates : (tapped ? [dateStr] : []);
  modalTripStart = tripDates.length ? tripDates[0] : dateStr;
  modalTripLen = tripDates.length ? Math.max(1, Math.min(3, tripDates.length)) : 1;
  modalEditingDate = modalTripStart;
  const first = state.schedules[modalTripStart] && (!modalOldTripId || state.schedules[modalTripStart].tripId === modalOldTripId) ? state.schedules[modalTripStart] : null;
  modalSelectedStatus = first ? (first.status || 'planned') : 'planned';
  modalSelectedKids = first ? (first.kids !== undefined ? [...first.kids] : (first.members ? first.members.filter(x => x !== '아빠') : [])) : [...getKidIdsList()];
  modalSelectedCompanions = first ? [...companionsOf(first)] : [];
  modalDays = [];
  for (let i = 0; i < 3; i++) {
    const dt = isoAddDays(modalTripStart, i), sc = state.schedules[dt];
    const own = sc && (modalOldTripId ? sc.tripId === modalOldTripId : i === 0);
    modalDays.push({ activities: own && Array.isArray(sc.activities) && sc.activities.length ? [...sc.activities] : ['ski'], sessions: own && Array.isArray(sc.sessions) ? [...sc.sessions] : [] });
  }
  document.getElementById('calModalNoteInput').value = first?.note || '';
  const delBtn = document.getElementById('calModalDeleteBtn');
  if (modalOldTripDates.length) { delBtn.classList.remove('opacity-40'); delBtn.disabled = false; } else { delBtn.classList.add('opacity-40'); delBtn.disabled = true; }
  renderCalModalStatusButtons();
  renderCalModalLenButtons();
  renderCalModalDays();
  renderCalModalKidsButtons();
  document.getElementById('calendarScheduleModal').classList.remove('hidden');
  lucide.createIcons();
}

function closeCalendarScheduleModal() { document.getElementById('calendarScheduleModal').classList.add('hidden'); }
function setCalModalStatus(st) { modalSelectedStatus = st; renderCalModalStatusButtons(); }
function renderCalModalStatusButtons() {
  const styles = { planned: 'border-amber-400 bg-amber-500/25 text-amber-400', confirmed: 'border-emerald-400 bg-emerald-500/25 text-emerald-400', done: 'border-sky-400 bg-sky-500/25 text-sky-400' };
  ['planned', 'confirmed', 'done'].forEach(k => { const btn = document.getElementById(`calStBtn-${k}`); if (btn) btn.className = modalSelectedStatus === k ? `touch-btn rounded-xl text-xs font-black border-2 ${styles[k]}` : 'touch-btn rounded-xl text-xs font-bold sub-box text-t-muted border border-transparent'; });
}

function setCalModalLen(n) { modalTripLen = n; renderCalModalLenButtons(); renderCalModalDays(); }
function renderCalModalLenButtons() {
  const box = document.getElementById('calModalLenGrid'); if (!box) return;
  box.innerHTML = [1, 2, 3].map(n => `<button type="button" onclick="setCalModalLen(${n})" aria-pressed="${modalTripLen === n}" class="touch-btn rounded-xl text-xs font-black border-2 ${modalTripLen === n ? 'bg-t-accent border-transparent' : 'sub-box text-t-muted border-transparent'}">${getTripLenLabel(n)}</button>`).join('');
  const rt = document.getElementById('calModalRangeText');
  if (rt) rt.textContent = modalTripLen === 1 ? shortDateLabel(modalTripStart) : `${shortDateLabel(modalTripStart)} → ${shortDateLabel(isoAddDays(modalTripStart, modalTripLen - 1))}`;
  const title = document.getElementById('calModalDateTitle');
  if (title) title.textContent = modalTripLen === 1 ? `${modalTripStart} 출격 일정` : `${shortDateLabel(modalTripStart)}부터 ${getTripLenLabel(modalTripLen)}`;
}

function toggleCalModalDayAct(i, actId) {
  const list = modalDays[i].activities, idx = list.indexOf(actId);
  if (idx >= 0) { if (list.length === 1) return showToast('하루에 활동을 하나는 골라 주세요.'); list.splice(idx, 1); } else list.push(actId);
  renderCalModalDays();
}
function toggleCalModalDaySes(i, sesId) { const list = modalDays[i].sessions, idx = list.indexOf(sesId); if (idx >= 0) list.splice(idx, 1); else list.push(sesId); renderCalModalDays(); }
function renderCalModalDays() {
  const box = document.getElementById('calModalDaysBox'); if (!box) return;
  let html = '';
  for (let i = 0; i < modalTripLen; i++) {
    const day = modalDays[i], dt = isoAddDays(modalTripStart, i);
    const head = modalTripLen > 1 ? `<p style="font-size:13px;font-weight:900;margin-bottom:6px" class="text-t-main"><span class="text-t-accent">${i + 1}일차</span> · ${shortDateLabel(dt)}</p>` : '';
    const acts = ACTIVITY_TYPES.map(a => { const on = day.activities.includes(a.id); return `<button type="button" onclick="toggleCalModalDayAct(${i}, '${a.id}')" aria-pressed="${on}" class="touch-btn rounded-xl text-xs border transition flex items-center justify-center space-x-1.5 ${on ? a.activeCls : 'input-box text-t-muted font-bold'}"><span>${a.icon}</span><span>${a.label}</span></button>`; }).join('');
    const ses = SESSION_TYPES.map(s => { const on = day.sessions.includes(s.id); return `<button type="button" onclick="toggleCalModalDaySes(${i}, '${s.id}')" aria-pressed="${on}" class="touch-btn rounded-xl text-xs font-black border ${on ? 'bg-t-accent border-transparent' : 'input-box text-t-muted'}">${s.label}</button>`; }).join('');
    html += `<div class="p-2.5 rounded-xl sub-box">${head}<div class="grid grid-cols-2 gap-1.5">${acts}</div><div class="grid grid-cols-4 gap-1.5" style="margin-top:6px">${ses}</div></div>`;
  }
  box.innerHTML = html + `<p class="text-[10px] text-t-muted">시각은 안 적어요. 언제 탈지만 골라 두고, 탄 시간은 다녀와서 기록에 남겨요.</p>`;
}

function toggleCalModalKid(kidId) {
  const list = COMPANION_IDS.includes(kidId) ? modalSelectedCompanions : modalSelectedKids, idx = list.indexOf(kidId);
  if (idx >= 0) list.splice(idx, 1); else list.push(kidId);
  renderCalModalKidsButtons();
}
function setCalModalKidsSolo() { modalSelectedKids = []; modalSelectedCompanions = []; renderCalModalKidsButtons(); }
function setCalModalKidsAll() { modalSelectedKids = [...getKidIdsList()]; modalSelectedCompanions = [...COMPANION_IDS]; renderCalModalKidsButtons(); }
function renderCalModalKidsButtons() {
  const box = document.getElementById('calModalKidsGrid'); if (!box) return;
  const kidsHtml = getKidsMetaList().map(k => { const active = modalSelectedKids.includes(k.id); return `<button type="button" onclick="toggleCalModalKid('${k.id}')" aria-pressed="${active}" class="touch-btn rounded-xl text-xs font-black border transition flex items-center justify-center space-x-1 ${active ? `${k.activeCls} shadow-md` : 'input-box text-t-muted'}"><span class="truncate">${k.id}</span></button>`; }).join('');
  const compHtml = COMPANION_IDS.map(c => { const active = modalSelectedCompanions.includes(c); return `<button type="button" onclick="toggleCalModalKid('${c}')" aria-pressed="${active}" class="touch-btn rounded-xl text-xs font-black border transition flex items-center justify-center ${active ? 'shadow-md' : 'input-box text-t-muted'}" ${active ? 'style="background:#34D399;color:#0B1220;border-color:#34D399"' : ''}><span>${c}</span></button>`; }).join('');
  box.innerHTML = compHtml + kidsHtml;
}

function saveCalendarScheduleFromModal() {
  if (!modalTripStart || viewingArchiveIndex !== null) return;
  const len = modalTripLen, dates = [];
  for (let i = 0; i < len; i++) dates.push(isoAddDays(modalTripStart, i));
  const clash = dates.filter(dt => state.schedules[dt] && !modalOldTripDates.includes(dt));
  if (clash.length && !confirm(`${clash.map(shortDateLabel).join(', ')}에 이미 다른 일정이 있어요. 이 일정으로 바꿀까요?`)) return;
  pushAutoSnapshot('달력 일정 저장 전');
  const keepTripId = modalOldTripId && modalOldTripDates.length > 1 ? modalOldTripId : '';
  modalOldTripDates.forEach(dt => { if (!dates.includes(dt)) delete state.schedules[dt]; });   // 짧아진 날은 일정만 지움 (다녀온 기록은 그대로)
  const tripId = len > 1 ? (keepTripId || ('trip_' + modalTripStart.replace(/-/g, '') + '_' + Date.now().toString(36))) : '';
  const note = document.getElementById('calModalNoteInput').value.trim();
  dates.forEach((dt, i) => {
    const prev = state.schedules[dt] || {};
    const entry = { status: modalSelectedStatus, activities: [...modalDays[i].activities], sessions: [...modalDays[i].sessions], kids: [...modalSelectedKids], companions: [...modalSelectedCompanions], departTime: prev.departTime || '', arriveHomeTime: prev.arriveHomeTime || '', note };
    if (tripId) { entry.tripId = tripId; entry.tripDay = i + 1; entry.tripLen = len; }
    state.schedules[dt] = entry;
  });
  saveState(); closeCalendarScheduleModal(); renderHomeDashboard(); renderCalendar(); renderBudget(); renderGrowthAndBadges();
  showToast(len > 1 ? `📅 ${shortDateLabel(dates[0])}부터 ${getTripLenLabel(len)} 일정이 저장되었습니다.` : `📅 ${modalTripStart} 일정이 저장되었습니다.`);
}

function deleteCalendarScheduleFromModal() {
  const dates = modalOldTripDates.filter(dt => state.schedules[dt]);
  if (!dates.length) return;
  const msg = dates.length > 1 ? `${shortDateLabel(dates[0])} ~ ${shortDateLabel(dates[dates.length - 1])} ${getTripLenLabel(dates.length)} 일정을 모두 지울까요? (다녀온 기록은 그대로예요)` : `${dates[0]} 일정을 삭제하시겠습니까?`;
  if (!confirm(msg)) return;
  pushAutoSnapshot('달력 일정 삭제 전'); dates.forEach(dt => { delete state.schedules[dt]; });
  saveState(); closeCalendarScheduleModal(); renderHomeDashboard(); renderCalendar(); renderBudget(); renderGrowthAndBadges(); showToast('🗑️ 일정이 삭제되었습니다.');
}

function calcHoursNumber(t1, t2) { if (!t1 || !t2) return 4; const [h1, m1] = t1.split(':').map(Number), [h2, m2] = t2.split(':').map(Number); let diff = (h2 * 60 + m2) - (h1 * 60 + m1); if (diff < 0) diff += 1440; return Math.max(0.5, Math.round((diff / 60) * 10) / 10); }

function crewBadgesHtml(info, kidsMeta, small) {
  const kidsList = info.kids || [], comps = companionsOf(info), sz = small ? 'text-[8px] leading-tight px-1' : 'text-[10px] px-1.5 py-0.5';
  if (!kidsList.length && !comps.length) return `<span class="${sz} rounded font-black bg-sky-500 text-slate-950">${small ? '아빠' : '아빠 단독'}</span>`;
  return comps.map(c => `<span class="${sz} rounded font-black" style="background:#34D399;color:#0B1220">${small ? c[0] : c}</span>`).join(' ') + ' ' + kidsList.map(kId => { const km = kidsMeta.find(x => x.id === kId); return `<span class="${sz} rounded font-black ${km ? km.badgeCls : 'bg-indigo-500 text-white'}">${km ? km.short : kId[kId.length - 1]}</span>`; }).join(' ');
}

function renderCalendar() {
  const dObj = getActiveData(), y = state.calYear, m = state.calMonth;
  document.getElementById('calMonthLabel').textContent = `${y}년 ${m + 1}월`;
  const kidsMeta = getKidsMetaList(), legendEl = document.getElementById('calendarLegendKids');
  if (legendEl) legendEl.innerHTML = `<span class="px-1 rounded bg-sky-500 text-slate-950 font-black text-[9px]">아빠</span><span class="px-1 rounded font-black text-[9px]" style="background:#34D399;color:#0B1220">엄</span>` + kidsMeta.map(k => `<span class="px-1 rounded font-black text-[9px] ${k.badgeCls}">${k.short}</span>`).join('');
  const now = new Date(), todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const firstDay = new Date(y, m, 1).getDay(), lastDate = new Date(y, m + 1, 0).getDate();
  let html = '';
  for (let i = 0; i < firstDay; i++) html += `<div class="h-16 rounded-xl opacity-30 sub-box"></div>`;
  for (let d = 1; d <= lastDate; d++) {
    const dateStr = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, isToday = dateStr === todayStr, sc = (dObj.schedules || {})[dateStr];
    let cls = isToday ? 'sub-box border-2 border-sky-400 text-t-main font-black shadow-md' : 'sub-box text-t-sub';
    let statusLabel = isToday ? `<span class="text-[8px] font-black text-t-accent leading-none">오늘</span>` : '', badgesHtml = '', actIconsHtml = '', radiusStyle = '';
    if (sc) {
      const acts = Array.isArray(sc.activities) && sc.activities.length ? sc.activities : ['ski'];
      actIconsHtml = `<span class="text-[9px] leading-none">${acts.map(a => getActivityMeta(a).icon).join('')}</span>`;
      badgesHtml = `<div class="flex items-center justify-center space-x-0.5 mt-0.5">${crewBadgesHtml(sc, kidsMeta, true)}</div>`;
      const tripTag = sc.tripId && sc.tripLen > 1 ? ` ${sc.tripDay}/${sc.tripLen}` : '';
      if (sc.tripId && sc.tripLen > 1) radiusStyle = sc.tripDay === 1 ? 'border-radius:12px 3px 3px 12px' : (sc.tripDay >= sc.tripLen ? 'border-radius:3px 12px 12px 3px' : 'border-radius:3px');
      if (sc.status === 'planned') { cls = `bg-amber-500/20 border-2 ${isToday ? 'border-sky-400' : 'border-amber-400'} text-t-main font-black`; statusLabel = `<span class="text-[8px] font-black text-amber-400 leading-none">예정${tripTag}</span>`; }
      else if (sc.status === 'confirmed') { cls = `bg-emerald-500/25 border-2 ${isToday ? 'border-sky-400' : 'border-emerald-400'} text-t-main font-black`; statusLabel = `<span class="text-[8px] font-black text-emerald-400 leading-none">확정${tripTag}</span>`; }
      else if (sc.status === 'done') { cls = `bg-sky-500/25 border-2 ${isToday ? 'border-amber-400' : 'border-sky-400'} text-t-main font-black`; statusLabel = `<span class="text-[8px] font-black text-sky-400 leading-none">완료${tripTag}</span>`; }
    }
    html += `<button onclick="onCalendarDateTap('${dateStr}')" class="h-16 rounded-xl ${cls} flex flex-col items-center justify-center active:scale-90 transition px-0.5"${radiusStyle ? ` style="${radiusStyle}"` : ''}><span class="text-xs leading-none">${d}</span>${actIconsHtml}${statusLabel}${badgesHtml}</button>`;
  }
  document.getElementById('calendarGrid').innerHTML = html;
  const entries = Object.entries(dObj.schedules || {}).sort((a, b) => a[0].localeCompare(b[0])).filter(([dt, info]) => !isTripContinuation(dObj, dt, info));
  document.getElementById('upcomingScheduleList').innerHTML = entries.length === 0 ? `<p class="text-[11px] text-t-muted text-center">날짜를 탭해 출격 일정을 등록하세요.</p>` : entries.map(([dt, info]) => {
    const stBadge = info.status === 'confirmed' ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-black">확정</span>' : (info.status === 'done' ? '<span class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 text-[10px] font-black">완료</span>' : '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-black">예정</span>');
    const tripDates = info.tripId ? getTripDates(dObj, info.tripId).filter(x => x >= dt) : [];
    const days = tripDates.length > 1 ? tripDates : [dt];
    const dateTxt = days.length > 1 ? `${shortDateLabel(days[0])} ~ ${shortDateLabel(days[days.length - 1])} · ${getTripLenLabel(days.length)}` : dt;
    const actBadges = days.map((day, i) => {
      const dInfo = (dObj.schedules || {})[day] || info, acts = Array.isArray(dInfo.activities) && dInfo.activities.length ? dInfo.activities : ['ski'], ses = sessionLabels(dInfo.sessions);
      return `<span class="px-1.5 py-0.5 rounded border text-[10px] font-black ${getActivityMeta(acts[0]).badgeCls}">${days.length > 1 ? `${i + 1}일차 ` : ''}${acts.map(a => getActivityMeta(a).icon + getActivityMeta(a).shortLabel).join('+')}${ses ? ' · ' + ses : ''}</span>`;
    }).join('');
    return `<div onclick="onCalendarDateTap('${dt}')" class="flex items-center justify-between text-xs sub-box px-3 py-2 rounded-xl cursor-pointer active:scale-98"><div class="flex flex-wrap items-center gap-1">${stBadge}<span class="font-bold text-t-main">${dateTxt}</span>${actBadges}${crewBadgesHtml(info, kidsMeta, false)}</div><span class="text-[11px] text-t-accent underline shrink-0">수정</span></div>`;
  }).join('');
}

function renderGearSpecs() {
  if (!document.getElementById('gearSpecListBox')) return;   // v7.3: 장비 스펙 칸은 화면에서 뺌 (데이터는 그대로)
  document.getElementById('gearSpecListBox').innerHTML = state.gearSpecs.map(g => `<div class="p-3 rounded-xl sub-box space-y-1"><div class="flex items-center justify-between"><span class="text-xs font-black px-2 py-0.5 rounded border ${g.badgeColor}">${g.member}</span><span class="text-[11px] font-black text-t-accent">부츠: ${g.boot}</span></div><p class="text-xs font-bold text-t-main">🎿 플레이트: ${g.ski}</p><p class="text-[11px] text-t-sub">🧥 의류·헬멧: ${g.wear}</p><p class="text-[11px] text-t-muted">🧤 장갑·방한: ${g.etc}</p></div>`).join('');
}

// =========================================================================
// 9. TAB 3: 혜택 스탬프 + 실주유 연비 역산기 + 일별/월별 상세 내역 팝업
// =========================================================================
const THEME_STYLES = { amber: { tag: 'text-amber-400', count: 'text-amber-400', active: 'bg-amber-500 border-amber-300 text-slate-950 shadow-md' }, sky: { tag: 'text-sky-400', count: 'text-sky-400', active: 'bg-sky-500 border-sky-300 text-slate-950 shadow-md' }, indigo: { tag: 'text-indigo-400', count: 'text-indigo-400', active: 'bg-indigo-500 border-indigo-300 text-white shadow-md' }, rose: { tag: 'text-rose-400', count: 'text-rose-400', active: 'bg-rose-500 border-rose-300 text-white shadow-md' } };
function toggleDynamicStamp(benId, idx) {
  if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.');
  const item = state.benefitList.find(b => b.id === benId); if (!item) return;
  if (idx < item.used) { item.used = Math.max(0, item.used - 1); showToast('혜택 사용을 1회 복구했습니다.'); }
  else { item.used = Math.min(item.total, item.used + 1); showToast('혜택 1회 사용 체크되었습니다.'); }
  saveState(); renderBenefits();
}
function openAddBenefitModal() { document.getElementById('addBenefitModal').classList.remove('hidden'); }
function closeAddBenefitModal() { document.getElementById('addBenefitModal').classList.add('hidden'); }
function confirmAddBenefitCard() {
  const tag = document.getElementById('newBenTag').value.trim() || '시즌패스 추가 혜택', title = document.getElementById('newBenTitle').value.trim(), hours = document.getElementById('newBenHours').value.trim() || '운영시간 내';
  const total = Math.max(1, Math.min(30, Number(document.getElementById('newBenTotal').value) || 5)), unit = document.getElementById('newBenUnit').value.trim() || '매', icon = document.getElementById('newBenIcon').value || 'ticket';
  if (!title) return showToast('혜택 이름을 입력해 주세요.');
  state.benefitList.push({ id: 'ben_' + Date.now(), tag, title, hours, total, used: 0, unit, icon, theme: 'sky', locked: false });
  document.getElementById('newBenTag').value = ''; document.getElementById('newBenTitle').value = ''; document.getElementById('newBenHours').value = '';
  saveState(); closeAddBenefitModal(); renderBenefits(); showToast('새 시즌패스 혜택 스탬프가 추가되었습니다.');
}
function removeCustomBenefit(benId) { state.benefitList = state.benefitList.filter(b => b.id !== benId); saveState(); renderBenefits(); }
function adjustUnlimitedBenefit(key, delta) { if (viewingArchiveIndex !== null) return; const b = state.unlimitedBenefits[key]; b.used = Math.max(0, (b.used || 0) + delta); saveState(); renderBenefits(); }

function getActivityTotalCountFromLogs(dObj, actId) {
  const dates = new Set();
  (dObj.diaries || []).forEach(d => {
    if (d && d.date && normalizeEntryActivities(d).includes(actId)) dates.add(d.date);
  });
  Object.entries(dObj.schedules || {}).forEach(([dt, info]) => {
    if (info && info.status === 'done' && Array.isArray(info.activities) && info.activities.includes(actId)) dates.add(dt);
  });
  return dates.size;
}

function renderBenefits() {
  const dObj = getActiveData();
  document.getElementById('dynamicBenefitsContainer').innerHTML = (dObj.benefitList || []).map(b => {
    const st = THEME_STYLES[b.theme] || THEME_STYLES.sky, remain = b.total - b.used;
    let buttonsHtml = '';
    for (let i = 0; i < b.total; i++) { const isUsed = i < b.used; buttonsHtml += `<button onclick="toggleDynamicStamp('${b.id}', ${i})" class="h-12 w-full rounded-xl border flex flex-col items-center justify-center transition active:scale-90 ${isUsed ? st.active : 'input-box text-t-muted'}"><i data-lucide="${b.icon}" class="w-5 h-5"></i><span class="text-[9px] font-black mt-0.5">${isUsed ? '사용' : i + 1}</span></button>`; }
    return `<div class="p-3 rounded-xl sub-box"><div class="flex items-start justify-between mb-2 gap-1.5"><div class="min-w-0"><span class="text-[10px] font-black ${st.tag} block truncate">${b.tag}</span><div class="flex flex-wrap items-center gap-1.5 mt-0.5"><h3 class="text-xs font-black text-t-main">${b.title}</h3><span class="text-[10px] font-bold px-1.5 py-0.5 rounded input-box text-t-sub">⏰ ${b.hours || '운영시간 내'}</span></div></div><div class="flex items-center space-x-1.5 shrink-0"><span class="text-xs font-black ${st.count}">잔여 ${remain}/${b.total}${b.unit}</span>${!b.locked ? `<button onclick="removeCustomBenefit('${b.id}')" class="text-[10px] text-t-muted hover:text-rose-400 px-1">✕</button>` : ''}</div></div><div class="grid grid-cols-5 gap-2">${buttonsHtml}</div></div>`;
  }).join('');
  const unlim = dObj.unlimitedBenefits || { oceanworld: { used: 0 }, cablecar: { used: 0 } };
  const owLogCnt = getActivityTotalCountFromLogs(dObj, 'oceanworld');
  const ccLogCnt = getActivityTotalCountFromLogs(dObj, 'cablecar');
  document.getElementById('count-oceanworld').textContent = `누적 ${Math.max(unlim.oceanworld.used, owLogCnt)}회 이용`;
  document.getElementById('count-cablecar').textContent = `누적 ${Math.max(unlim.cablecar.used, ccLogCnt)}회 이용`;
  lucide.createIcons();
}

function addNextSeasonMemo() { const input = document.getElementById('nextSeasonMemoInput'), text = input.value.trim(); if (!text) return; state.nextSeasonMemos.unshift({ id: 'memo_' + Date.now(), text, done: false }); input.value = ''; saveState(); renderNextSeasonMemos(); showToast('다음 시즌 대비 메모에 저장되었습니다.'); }
function toggleNextSeasonMemo(id) { const m = state.nextSeasonMemos.find(x => x.id === id); if (m) { m.done = !m.done; saveState(); renderNextSeasonMemos(); } }
function deleteNextSeasonMemo(id) { state.nextSeasonMemos = state.nextSeasonMemos.filter(x => x.id !== id); saveState(); renderNextSeasonMemos(); }
function renderNextSeasonMemos() {
  const box = document.getElementById('nextSeasonMemoList');
  box.innerHTML = state.nextSeasonMemos.length === 0 ? `<p class="text-[11px] text-t-muted text-center py-2">내년 시즌권 구매 시 기억할 내용을 메모해 두세요.</p>` : state.nextSeasonMemos.map(m => `<div class="flex items-center justify-between text-xs sub-box px-3 py-2 rounded-xl"><button onclick="toggleNextSeasonMemo('${m.id}')" class="flex-1 text-left pr-2 ${m.done ? 'line-through text-t-muted' : 'text-t-main font-semibold'}">• ${m.text}</button><button onclick="deleteNextSeasonMemo('${m.id}')" class="text-t-muted hover:text-rose-400 text-xs shrink-0">✕</button></div>`).join('');
}

function editRoundTripKm() { const v = prompt('수원 자택 ↔ 스키장 왕복 거리(km)를 입력하세요:', state.roundTripKm); if (v && !isNaN(Number(v))) { state.roundTripKm = Number(v); saveState(); renderBudget(); } }
function editSeasonBudget() { const v = prompt('시즌 목표 총 예산(원)을 입력하세요:', state.seasonBudget); if (v && !isNaN(Number(v))) { state.seasonBudget = Number(v); saveState(); renderBudget(); } }
function toggleFuelCalcPanel() { const el = document.getElementById('fuelCalcPanel'); if (el) { el.classList.toggle('hidden'); previewReverseFuelEff(); } }
function previewReverseFuelEff() {
  const amt = Number(document.getElementById('fcAmount')?.value) || 70000, price = Number(document.getElementById('fcPrice')?.value) || 1819, driven = Number(document.getElementById('fcDrivenKm')?.value) || 360, rBefore = Number(document.getElementById('fcRangeBefore')?.value) || 0, rAfter = Number(document.getElementById('fcRangeAfter')?.value) || 0;
  const liters = amt / price, effectiveKm = driven + (rAfter - rBefore), eff = liters > 0 ? Math.max(1, Math.round((effectiveKm / liters) * 100) / 100) : 15.25;
  const oneTripFuel = Math.round(((Number(state.roundTripKm) || 220) / eff) * price / 10) * 10;
  const resEl = document.getElementById('fcPreviewResult'); if (resEl) { resEl.textContent = `역산 연비: ${eff} km/L (왕복 ${oneTripFuel.toLocaleString()}원)`; resEl.dataset.eff = String(eff); resEl.dataset.price = String(price); }
}
function applyReversedFuelStats() { previewReverseFuelEff(); const resEl = document.getElementById('fcPreviewResult'); state.vehicleInfo.fuelEfficiency = Number(resEl?.dataset.eff) || 15.25; state.vehicleInfo.fuelPricePerLiter = Number(resEl?.dataset.price) || 1819; saveState(); renderBudget(); showToast('✅ 실측 연비 및 단가가 반영되었습니다!'); }
// ⛽🛣️ 1회 왕복 [유류비 + 톨비] 세트 계산 (v7.1)
// - 톨비: 평일은 '일반 왕복 톨비', 토·일·공휴일은 다자녀 20% 감면 자동 적용
const KR_HOLIDAYS_2627 = ['2026-12-25', '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01'];
function isTollDiscountDay(dateStr) {
  const d = new Date((dateStr || todayIsoGlobal) + 'T00:00:00'), wd = d.getDay();
  return wd === 0 || wd === 6 || KR_HOLIDAYS_2627.includes(dateStr);
}
function calcOneTripTollCost(dateStr) {
  const v = state.vehicleInfo || {}, base = Number(v.tollRoundTrip) || 11000, rate = v.tollDiscountRate !== undefined ? Number(v.tollDiscountRate) : 0.2;
  const discount = isTollDiscountDay(dateStr);
  return { toll: discount ? Math.round(base * (1 - rate) / 100) * 100 : base, discount, label: discount ? `다자녀${Math.round(rate * 100)}%톨비` : '일반톨비' };
}
function quickAddOneTripFuelAndToll() {
  if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.');
  const resort = getCurrentResort(), date = document.getElementById('expDate').value || todayIsoGlobal;
  const fuel = calcOneTripFuelCost(), t = calcOneTripTollCost(date), total = fuel + t.toll;
  const dup = state.expenses.find(e => e.date === date && e.category === '주유·통행료');
  if (dup && !confirm(`${date}에 이미 [${dup.item}] ${Number(dup.amount).toLocaleString()}원이 있어요. 그래도 추가할까요?`)) return;
  const dayLabel = t.discount ? '주말' : '평일';
  state.expenses.unshift({ id: 'exp_' + Date.now(), date, category: '주유·통행료', item: `${resort.shortName} ${dayLabel} 왕복 유류 ${fuel.toLocaleString()} + ${t.label} ${t.toll.toLocaleString()}`, amount: total });
  state.expenses.sort((a, b) => b.date.localeCompare(a.date));
  saveState(); renderBudget(); showToast(`🚗 ${dayLabel} 왕복 유류비+톨비 ${total.toLocaleString()}원 기록 완료!`);
}
// 최근 주유 단가만 빠르게 바꾸기
function quickUpdateFuelPrice() {
  const cur = state.vehicleInfo.fuelPricePerLiter || 1819;
  const v = prompt('최근 주유한 휘발유 리터당 가격(원)을 입력하세요:', cur);
  if (v === null) return; const n = Number(String(v).replace(/[^0-9.]/g, ''));
  if (!n || n < 500 || n > 5000) return showToast('리터당 가격을 숫자로 입력해 주세요 (예: 1690).');
  state.vehicleInfo.fuelPricePerLiter = Math.round(n); saveState(); renderBudget();
  showToast(`⛽ 주유 단가 ${Math.round(n).toLocaleString()}원/L 반영 · 1회 왕복 유류비 ${calcOneTripFuelCost().toLocaleString()}원`);
}
// 평일 왕복 톨비(감면 전) 기준 바꾸기
function quickUpdateTollBase() {
  const cur = state.vehicleInfo.tollRoundTrip || 11000;
  const v = prompt('평일 기준 왕복 하이패스 톨비(원)를 입력하세요.\n(토·일·공휴일은 다자녀 20% 감면이 자동 적용됩니다)', cur);
  if (v === null) return; const n = Number(String(v).replace(/[^0-9]/g, ''));
  if (!n) return showToast('톨비를 숫자로 입력해 주세요.');
  state.vehicleInfo.tollRoundTrip = n; saveState(); renderBudget(); showToast(`🛣️ 평일 왕복 톨비 ${n.toLocaleString()}원으로 저장했어요.`);
}
function calcOneTripFuelCost() { const resort = getCurrentResort(), v = state.vehicleInfo; return Math.round(((Number(state.roundTripKm) || resort.roundTripKm || 220) / (Number(v.fuelEfficiency) || 15.25)) * (Number(v.fuelPricePerLiter) || 1819) / 10) * 10; }
function quickAddOneTripFuelOnly() { if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.'); const resort = getCurrentResort(), fuelCost = calcOneTripFuelCost(), date = document.getElementById('expDate').value || todayIsoGlobal; state.expenses.unshift({ id: 'exp_' + Date.now(), date, category: '주유·통행료', item: `${resort.shortName} 1회 왕복 유류비`, amount: fuelCost }); saveState(); renderBudget(); showToast(`⛽ 1회 왕복 유류비 (${fuelCost.toLocaleString()}원) 기록 완료!`); }
function presetTollInputFocus() { const resort = getCurrentResort(); document.getElementById('expCategory').value = '주유·통행료'; document.getElementById('expItem').value = `${resort.shortName} 하이패스 통행료`; document.getElementById('expAmount').value = ''; document.getElementById('expAmount').focus(); }
function setExpenseViewMode(mode) { state.expenseViewMode = mode; ['ALL', 'DAILY', 'MONTHLY'].forEach(m => { const btn = document.getElementById(`expView-${m}`); if (btn) btn.className = m === mode ? 'py-1.5 rounded-lg text-[11px] font-black bg-t-accent' : 'py-1.5 rounded-lg text-[11px] font-bold sub-box text-t-sub'; }); renderBudget(); }
function addExpenseRecord() {
  if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.');
  const date = document.getElementById('expDate').value || todayIsoGlobal, category = document.getElementById('expCategory').value, item = document.getElementById('expItem').value.trim(), amount = Number(document.getElementById('expAmount').value);
  if (!item || !amount) return showToast('내역과 금액을 입력해 주세요.');
  state.expenses.unshift({ id: 'exp_' + Date.now(), date, category, item, amount }); state.expenses.sort((a, b) => b.date.localeCompare(a.date));
  document.getElementById('expItem').value = ''; document.getElementById('expAmount').value = ''; saveState(); renderBudget(); showToast('가계부에 저장되었습니다.');
}
function deleteExpenseRecord(id) { if (viewingArchiveIndex !== null) return; state.expenses = state.expenses.filter(e => e.id !== id); saveState(); renderBudget(); }

let activeExpDetailFilter = null;
function openExpenseDetailModal(mode, key) { activeExpDetailFilter = { mode, key }; renderExpenseDetailModalContent(); document.getElementById('expenseDetailModal').classList.remove('hidden'); }
function closeExpenseDetailModal() { activeExpDetailFilter = null; document.getElementById('expenseDetailModal').classList.add('hidden'); }
function deleteExpenseFromDetailPopup(id) { if (viewingArchiveIndex !== null) return; deleteExpenseRecord(id); renderExpenseDetailModalContent(); showToast('해당 지출 항목이 삭제되었습니다.'); }
function renderExpenseDetailModalContent() {
  if (!activeExpDetailFilter) return;
  const { mode, key } = activeExpDetailFilter, all = getActiveData().expenses || [];
  const matched = mode === 'DAILY' ? all.filter(e => e.date === key) : all.filter(e => (e.date || '').startsWith(key));
  if (matched.length === 0) return closeExpenseDetailModal();
  const sum = matched.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
  document.getElementById('expDetailTitle').textContent = mode === 'DAILY' ? `📅 ${key} 일별 상세 지출` : `🗓️ ${key.replace('-', '년 ')}월 상세 지출`;
  document.getElementById('expDetailSub').textContent = `총 ${matched.length}건 · 합계 ${sum.toLocaleString()}원`;
  const catBox = document.getElementById('expDetailCatSummary');
  if (mode === 'MONTHLY') {
    const catMap = {}; matched.forEach(e => { catMap[e.category] = (catMap[e.category] || 0) + (Number(e.amount) || 0); });
    catBox.innerHTML = Object.entries(catMap).map(([cat, amt]) => `<span class="text-[10px] font-bold px-2 py-0.5 rounded input-box text-t-sub">${cat}: <strong class="text-emerald-400">${amt.toLocaleString()}원</strong></span>`).join('');
  } else catBox.innerHTML = '';
  document.getElementById('expDetailList').innerHTML = matched.map(e => `<div class="flex items-center justify-between text-xs sub-box px-3 py-2.5 rounded-xl"><div class="min-w-0 pr-2"><div class="flex items-center space-x-1.5"><span class="text-[10px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded">${e.category}</span>${mode === 'MONTHLY' ? `<span class="text-[10px] text-t-muted">${e.date}</span>` : ''}</div><span class="font-bold text-t-main block mt-0.5 truncate">${e.item}</span></div><div class="flex items-center space-x-2 shrink-0"><span class="font-black text-t-accent">${Number(e.amount).toLocaleString()}원</span><button type="button" onclick="deleteExpenseFromDetailPopup('${e.id}')" class="w-6 h-6 rounded-lg bg-rose-500/20 text-rose-400 font-black text-xs flex items-center justify-center">✕</button></div></div>`).join('');
}

function renderBudget() {
  const dObj = getActiveData(), resort = getCurrentResort();
  document.getElementById('kmRouteTitle').textContent = `🚗 수원 ↔ ${resort.shortName} 왕복 거리 적립`;
  const tripCount = getCompletedTripCount(dObj), roundKm = Number(dObj.roundTripKm) || 220, totalKm = tripCount * roundKm;
  document.getElementById('roundTripKmText').textContent = `${roundKm} km`; document.getElementById('tripCountForKmText').textContent = `${tripCount} 회`; document.getElementById('totalAccumulatedKmText').textContent = `${totalKm.toLocaleString()} km`;
  { const vi = state.vehicleInfo, tb = Number(vi.tollRoundTrip) || 11000, td = Math.round(tb * (1 - (vi.tollDiscountRate ?? 0.2)) / 100) * 100, fc = calcOneTripFuelCost();
    document.getElementById('fuelTollCalcInfo').innerHTML = `연비 ${vi.fuelEfficiency}km/L · ${Number(vi.fuelPricePerLiter).toLocaleString()}원/L ➔ 유류 ${fc.toLocaleString()}원<br>톨비 평일 ${tb.toLocaleString()} · 주말·공휴일 ${td.toLocaleString()}원 ➔ <span class="text-emerald-400">1회 왕복 ${(fc + tb).toLocaleString()} / ${(fc + td).toLocaleString()}원</span>`; }
  const expenses = dObj.expenses || [], varSum = expenses.reduce((s, x) => s + x.amount, 0), totalSpend = (Number(dObj.preSeasonFixedSpend) || 0) + varSum, budget = Number(dObj.seasonBudget) || 3000000;
  document.getElementById('budgetHeaderChip').textContent = `${totalKm}km · ${(totalSpend / 10000).toFixed(1)}만`;
  document.getElementById('totalSeasonSpendText').textContent = totalSpend.toLocaleString() + '원';
  document.getElementById('seasonBudgetTargetText').textContent = budget.toLocaleString() + '원';
  document.getElementById('seasonBudgetRemainText').textContent = (budget - totalSpend).toLocaleString() + '원';
  document.getElementById('budgetProgressBar').style.width = `${Math.min(100, Math.round((totalSpend / budget) * 100))}%`;
  const viewMode = state.expenseViewMode || 'ALL', listContainer = document.getElementById('expenseListContainer');
  if (expenses.length === 0) { listContainer.innerHTML = `<p class="text-[11px] text-t-muted text-center py-2">기록된 현장 지출 내역이 없습니다.</p>`; return; }
  if (viewMode === 'DAILY') {
    const dailyMap = {}; expenses.forEach(e => { const dt = e.date || '날짜미상'; if (!dailyMap[dt]) dailyMap[dt] = { total: 0, count: 0, items: [] }; dailyMap[dt].total += Number(e.amount) || 0; dailyMap[dt].count += 1; dailyMap[dt].items.push(e.item); });
    listContainer.innerHTML = Object.entries(dailyMap).sort((a, b) => b[0].localeCompare(a[0])).map(([dt, info]) => `<div onclick="openExpenseDetailModal('DAILY', '${dt}')" class="flex items-center justify-between text-xs sub-box px-3 py-2.5 rounded-xl cursor-pointer hover:border-emerald-400 active:scale-98 transition"><div class="min-w-0 pr-2"><strong class="text-t-main block">📅 ${dt} (${info.count}건)</strong><span class="text-[10px] text-t-muted block truncate">${info.items.join(', ')}</span></div><div class="flex items-center space-x-1 shrink-0"><span class="font-black text-emerald-400">${info.total.toLocaleString()}원</span><span class="text-t-muted text-xs">›</span></div></div>`).join('');
  } else if (viewMode === 'MONTHLY') {
    const monthMap = {}; expenses.forEach(e => { const ym = (e.date || '2026-11').slice(0, 7); if (!monthMap[ym]) monthMap[ym] = { total: 0, count: 0 }; monthMap[ym].total += Number(e.amount) || 0; monthMap[ym].count += 1; });
    listContainer.innerHTML = Object.entries(monthMap).sort((a, b) => b[0].localeCompare(a[0])).map(([ym, info]) => `<div onclick="openExpenseDetailModal('MONTHLY', '${ym}')" class="flex items-center justify-between text-xs sub-box px-3 py-2.5 rounded-xl cursor-pointer hover:border-sky-400 active:scale-98 transition"><div><strong class="text-t-main block">🗓️ ${ym.replace('-', '년 ')}월 합계</strong><span class="text-[10px] text-t-muted">총 ${info.count}건 지출 · 터치하여 상세보기</span></div><div class="flex items-center space-x-1 shrink-0"><span class="text-sm font-black text-t-accent">${info.total.toLocaleString()}원</span><span class="text-t-muted text-xs">›</span></div></div>`).join('');
  } else {
    listContainer.innerHTML = expenses.map(e => `<div class="flex items-center justify-between text-xs sub-box px-3 py-2 rounded-xl"><div><span class="text-[10px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded mr-1">${e.category}</span><span class="font-bold text-t-main">${e.item}</span><span class="block text-[10px] text-t-muted">${e.date}</span></div><div class="flex items-center space-x-2"><span class="font-black text-t-sub">${e.amount.toLocaleString()}원</span><button onclick="deleteExpenseRecord('${e.id}')" class="text-t-muted hover:text-rose-400">✕</button></div></div>`).join('');
  }
}

// =========================================================================
// 10. TAB 4: 통합 출격 기록 & 활동 종류별 시간 누적 & 확장 뱃지
// =========================================================================
const SHARED_BADGES_CATALOG = [
  { id: 'v1', cat: 'SKILL', type: 'milestone', target: 1, icon: '🎿', title: '시즌 첫 출격', desc: '1회 방문 달성' },
  { id: 'v3', cat: 'SKILL', type: 'milestone', target: 3, icon: '🔥', title: '열정 리조터', desc: '3회 방문 달성' },
  { id: 'v5', cat: 'SKILL', type: 'milestone', target: 5, icon: '👑', title: '비발디 단골왕', desc: '5회 방문 달성' },
  { id: 'v10', cat: 'SKILL', type: 'milestone', target: 10, icon: '🥋', title: '스키고수', desc: '10번 방문 달성' },
  { id: 'v15', cat: 'SKILL', type: 'milestone', target: 15, icon: '🐉', title: '스키전설', desc: '15번 방문 달성' },
  { id: 'v20', cat: 'SKILL', type: 'milestone', target: 20, icon: '⚡', title: '스키 신', desc: '20번 방문 달성' },
  { id: 's_beg', cat: 'SKILL', type: 'slope_count', keyword: '초급', icon: '🌱', title: '초급 코스완주', desc: '터치/기록 누적 · 5개 Lv↑' },
  { id: 's_mid1', cat: 'SKILL', type: 'slope_count', keyword: '초중급', icon: '🌊', title: '초중급 코스완주', desc: '터치/기록 누적 · 5개 Lv↑' },
  { id: 's_mid2', cat: 'SKILL', type: 'slope_count', keyword: '중급', icon: '🎷', title: '중급 코스완주', desc: '터치/기록 누적 · 5개 Lv↑' },
  { id: 's_adv', cat: 'SKILL', type: 'slope_count', keyword: '상급', icon: '🚀', title: '상급 코스완주', desc: '터치/기록 누적 · 5개 Lv↑' }
];

const ACTIVITY_AND_COMBO_BADGES = [
  { id: 'act_ocean1', cat: 'ACT', type: 'activity_milestone', actId: 'oceanworld', target: 1, icon: '🏊', title: '오션월드 첫 입수', desc: '오션월드 1회 달성' },
  { id: 'act_ocean3', cat: 'ACT', type: 'activity_milestone', actId: 'oceanworld', target: 3, icon: '🌊', title: '아쿠아 매니아', desc: '오션월드 3회 달성' },
  { id: 'act_snowy1', cat: 'ACT', type: 'activity_milestone', actId: 'snowyland', target: 1, icon: '❄️', title: '스노위 설원 탐험가', desc: '스노위랜드 1회 달성' },
  { id: 'act_cable1', cat: 'ACT', type: 'activity_milestone', actId: 'cablecar', target: 1, icon: '🚡', title: '하늘길 산책가', desc: '삼악산 케이블카 1회 달성' },
  { id: 'act_combo_so', cat: 'ACT', type: 'combo_ski_ocean', target: 1, icon: '♨️', title: '설원+물놀이 콤보', desc: '하루 스키+오션월드 달성' },
  { id: 'act_allrounder', cat: 'ACT', type: 'all_activities', target: 3, icon: '🏆', title: '리조트 올라운더', desc: '3종 이상 활동 경험' }
];

const COMMON_DAILY_CHALLENGE_BADGES = [
  { id: 'p_passion', cat: 'CHAR', type: 'char_count', icon: '🔥', title: '오늘의 열정 라이더', desc: '터치 적립 · 5개마다 Lv↑' },
  { id: 'p_nofall', cat: 'CHAR', type: 'char_count', icon: '✨', title: '무결점 노폴(No-Fall)', desc: '터치 적립 · 5개마다 Lv↑' },
  { id: 'p_onefall', cat: 'CHAR', type: 'char_count', icon: '😅', title: '아깝다! 딱 1번 엉덩방아', desc: '터치 적립 · 5개마다 Lv↑' }
];
const KID_CHAR_BADGES = [...COMMON_DAILY_CHALLENGE_BADGES, { id: 'c1', cat: 'CHAR', type: 'char_count', icon: '🤝', title: '동생·형제 지킴이', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'c2', cat: 'CHAR', type: 'char_count', icon: '🎒', title: '장비 정리왕', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'c3', cat: 'CHAR', type: 'char_count', icon: '🛡️', title: '안전 수호천사', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'c4', cat: 'CHAR', type: 'char_count', icon: '🐧', title: '질서 모범생', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'c5', cat: 'CHAR', type: 'char_count', icon: '💪', title: '오뚝이 불굴왕', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'c6', cat: 'CHAR', type: 'char_count', icon: '📣', title: '가족 응원단장', desc: '터치 적립 · 5개마다 Lv↑' }];
const DAD_CHAR_BADGES = [...COMMON_DAILY_CHALLENGE_BADGES, { id: 'd1', cat: 'CHAR', type: 'char_count', icon: '🚗', title: '안전운전 베스트드라이버', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'd2', cat: 'CHAR', type: 'char_count', icon: '📸', title: '가족 전담 포토그래퍼', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'd3', cat: 'CHAR', type: 'char_count', icon: '🧰', title: '장비 케어 마스터', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'd4', cat: 'CHAR', type: 'char_count', icon: '🏂', title: '솔로 라이딩 정복자', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'd5', cat: 'CHAR', type: 'char_count', icon: '🔋', title: '강철 체력 캡틴', desc: '터치 적립 · 5개마다 Lv↑' }, { id: 'd6', cat: 'CHAR', type: 'char_count', icon: '🛡️', title: '가족 안전 지킴이', desc: '터치 적립 · 5개마다 Lv↑' }];

function getBadgesForMember(member) {
  return [...SHARED_BADGES_CATALOG, ...ACTIVITY_AND_COMBO_BADGES, ...(member === '아빠' ? DAD_CHAR_BADGES : KID_CHAR_BADGES)];
}

function getBadgeLevelStyle(count) {
  if (count <= 0) return { lv: 0, cardCls: 'sub-box opacity-45 grayscale', pillCls: 'bg-slate-700 text-slate-400', label: '미획득' };
  const lv = Math.floor((count - 1) / 5) + 1;
  if (lv === 1) return { lv: 1, cardCls: 'bg-amber-500/15 border-amber-400/50', pillCls: 'bg-amber-500 text-slate-950', label: `Lv.1 (×${count})` };
  if (lv === 2) return { lv: 2, cardCls: 'bg-sky-500/20 border-sky-400/70 shadow-md shadow-sky-500/10', pillCls: 'bg-sky-400 text-slate-950', label: `Lv.2 (×${count})` };
  if (lv === 3) return { lv: 3, cardCls: 'bg-emerald-500/20 border-emerald-400/80 shadow-md shadow-emerald-500/15', pillCls: 'bg-emerald-400 text-slate-950', label: `Lv.3 (×${count})` };
  return { lv, cardCls: 'bg-purple-500/25 border-purple-400 shadow-lg shadow-purple-500/25', pillCls: 'bg-gradient-to-r from-amber-400 to-purple-400 text-slate-950', label: `Lv.${lv} MAX (×${count})` };
}

// 통합 출격 기록 폼: 활동 복수 선택 & 활동별 체류 시간 배분 UI
function renderDiaryActivityChips() {
  const box = document.getElementById('diaryActivityChips');
  if (!box) return;
  box.innerHTML = ACTIVITY_TYPES.map(a => {
    const active = selectedDiaryActivities.includes(a.id);
    return `<button type="button" onclick="toggleDiaryActivity('${a.id}')" class="touch-btn py-2 px-1.5 rounded-xl text-[11px] border transition flex items-center justify-center space-x-1 ${active ? a.activeCls : 'input-box text-t-muted font-bold'}"><span>${a.icon}</span><span>${a.shortLabel}</span></button>`;
  }).join('');

  const slopeSec = document.getElementById('diarySlopeSection');
  if (slopeSec) {
    if (selectedDiaryActivities.includes('ski')) slopeSec.classList.remove('hidden');
    else slopeSec.classList.add('hidden');
  }
  recalcDiaryActivityTimeSplit();
}

function toggleDiaryActivity(actId) {
  const idx = selectedDiaryActivities.indexOf(actId);
  if (idx >= 0) {
    if (selectedDiaryActivities.length === 1) return showToast('최소 1개 이상의 활동을 선택해 주세요.');
    selectedDiaryActivities.splice(idx, 1);
  } else {
    selectedDiaryActivities.push(actId);
  }
  renderDiaryActivityChips();
}

function recalcDiaryActivityTimeSplit(presetHoursMap = null) {
  const box = document.getElementById('diaryActivityHoursBox');
  if (!box) return;
  const arrT = document.getElementById('diaryArriveTime')?.value || '10:30';
  const depT = document.getElementById('diaryDepartSkiTime')?.value || '16:30';
  const totalH = calcHoursNumber(arrT, depT);

  if (selectedDiaryActivities.length === 1) {
    const meta = getActivityMeta(selectedDiaryActivities[0]);
    box.innerHTML = `
      <div class="flex items-center justify-between text-xs">
        <span class="font-bold text-t-sub">⏱️ 활동별 누적 시간 (${meta.icon} ${meta.label})</span>
        <div class="flex items-center space-x-1">
          <input type="number" step="0.5" min="0.5" max="24" data-act-hour="${meta.id}" value="${presetHoursMap?.[meta.id] ?? totalH}" class="act-hour-input w-16 input-box rounded-lg px-2 py-1 text-right text-xs font-black text-t-accent" />
          <span class="text-[11px] font-bold text-t-muted">시간</span>
        </div>
      </div>
    `;
  } else {
    const each = Math.round((totalH / selectedDiaryActivities.length) * 10) / 10;
    box.innerHTML = `
      <div class="flex items-center justify-between mb-1">
        <span class="text-[10px] font-black text-amber-400">⏱️ 복합 출격 활동별 시간 배분 (총 체류 ${totalH}시간)</span>
      </div>
      <div class="grid grid-cols-2 gap-1.5">
        ${selectedDiaryActivities.map((actId, idx) => {
          const meta = getActivityMeta(actId);
          const defVal = presetHoursMap?.[actId] ?? (idx === selectedDiaryActivities.length - 1 ? Math.max(0.5, Math.round((totalH - each * (selectedDiaryActivities.length - 1)) * 10) / 10) : each);
          return `
            <div class="flex items-center justify-between px-2 py-1.5 rounded-lg input-box">
              <span class="text-[11px] font-bold text-t-main">${meta.icon} ${meta.shortLabel}</span>
              <div class="flex items-center space-x-1">
                <input type="number" step="0.5" min="0.5" max="24" data-act-hour="${actId}" value="${defVal}" class="act-hour-input w-12 bg-transparent text-right text-xs font-black text-t-accent outline-none border-b border-sky-500/40" />
                <span class="text-[10px] text-t-muted">h</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }
}

function renderDiarySlopeChips() { document.getElementById('diarySlopeChips').innerHTML = getCurrentResort().slopes.map(sl => `<button type="button" onclick="toggleSlopeChip(this)" data-slope="${sl}" class="slope-chip px-2.5 py-1.5 rounded-lg text-[11px] font-bold input-box text-t-sub">${sl}</button>`).join(''); }
function renderDiaryMemberChips() { const box = document.getElementById('diaryMembersChips'); if (box) box.innerHTML = getKidsMetaList().map(k => `<button type="button" onclick="toggleDiaryMember(this)" data-kid="${k.id}" class="d-kid-chip touch-btn py-2 rounded-xl text-xs font-black bg-t-accent">${k.label} ✓</button>`).join(''); }
function compressPhotoFile(file, maxW = 640) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = ev => { const img = new Image(); img.onload = () => { let w = img.width, h = img.height; if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; } const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; canvas.getContext('2d').drawImage(img, 0, 0, w, h); resolve(canvas.toDataURL('image/jpeg', 0.68)); }; img.src = ev.target.result; };
    reader.readAsDataURL(file);
  });
}
async function handleDiaryPhotoUpload(e) { const files = Array.from(e.target.files || []).slice(0, 3 - pendingDiaryPhotos.length); for (const f of files) pendingDiaryPhotos.push(await compressPhotoFile(f, 680)); e.target.value = ''; renderPendingDiaryPhotos(); }
function removePendingPhoto(idx) { pendingDiaryPhotos.splice(idx, 1); renderPendingDiaryPhotos(); }
function renderPendingDiaryPhotos() { document.getElementById('diaryPhotoPreviewGrid').innerHTML = pendingDiaryPhotos.map((src, idx) => `<div class="relative aspect-square rounded-lg overflow-hidden border border-slate-700"><img src="${src}" class="w-full h-full object-cover" /><button type="button" onclick="removePendingPhoto(${idx})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white text-[10px] font-black flex items-center justify-center">✕</button></div>`).join(''); }
function openLightboxPhoto(src) { if (!src) return; document.getElementById('lightboxImg').src = src; document.getElementById('photoLightboxModal').classList.remove('hidden'); }

function renderKidProfileTabsRow() {
  const row = document.getElementById('kidProfileTabsRow'); if (!row) return;
  const allTabs = [{ id: '아빠', label: '아빠' }, ...getKidsMetaList().map(k => ({ id: k.id, label: k.label }))];
  row.innerHTML = allTabs.map(t => `<button onclick="selectBadgeMember('${t.id}')" id="kidTab-${t.id}" class="kid-tab-btn touch-btn rounded-xl text-xs px-1 truncate ${state.selectedBadgeMember === t.id ? 'font-black bg-t-accent' : 'font-bold sub-box text-t-sub'}">${t.label}</button>`).join('');
}
function selectBadgeMember(member) { state.selectedBadgeMember = member; renderKidProfileTabsRow(); document.getElementById('awardTargetKidLabel').textContent = member; renderCharBadgeAwardChips(); renderGrowthAndBadges(); }
function setBadgeCategoryFilter(cat) { state.badgeCatFilter = cat; ['ALL', 'SKILL', 'ACT', 'CHAR'].forEach(c => { const b = document.getElementById(`bCat-${c}`); if (b) b.className = c === cat ? 'bcat-btn px-2.5 py-1 rounded-lg text-[11px] font-black bg-amber-400 text-slate-950' : 'bcat-btn px-2.5 py-1 rounded-lg text-[11px] font-bold sub-box text-t-sub'; }); renderGrowthAndBadges(); }
function incrementBadgeDirect(badgeId, badgeType) {
  if (viewingArchiveIndex !== null) return; const member = state.selectedBadgeMember || '아빠';
  if (badgeType === 'slope_count') { if (!state.manualSlopeBadgeCounts[member]) state.manualSlopeBadgeCounts[member] = {}; state.manualSlopeBadgeCounts[member][badgeId] = (state.manualSlopeBadgeCounts[member][badgeId] || 0) + 1; }
  else { if (!state.charBadgeCounts[member]) state.charBadgeCounts[member] = {}; state.charBadgeCounts[member][badgeId] = (state.charBadgeCounts[member][badgeId] || 0) + 1; }
  saveState(); renderCharBadgeAwardChips(); renderGrowthAndBadges(); showToast(`🎉 ${member} 뱃지 +1 적립 완료!`);
}
function decrementBadgeDirect(e, badgeId, badgeType) {
  e.stopPropagation(); if (viewingArchiveIndex !== null) return; const member = state.selectedBadgeMember || '아빠';
  if (badgeType === 'slope_count') { if (!state.manualSlopeBadgeCounts[member]) return; const cur = state.manualSlopeBadgeCounts[member][badgeId] || 0; if (cur > 0) state.manualSlopeBadgeCounts[member][badgeId] = cur - 1; }
  else { if (!state.charBadgeCounts[member]) return; const cur = state.charBadgeCounts[member][badgeId] || 0; if (cur > 0) state.charBadgeCounts[member][badgeId] = cur - 1; }
  saveState(); renderCharBadgeAwardChips(); renderGrowthAndBadges(); showToast(`${member} 수동 적립 뱃지 1개 차감되었습니다.`);
}
// v7.1: 원터치 수여 칩은 '이번에 직접 누른 횟수'만 표시 (누적값으로 미리 채워 보이지 않음)
let todayCharAwardTaps = {};   // { 멤버: { 뱃지id: 이번에 누른 횟수 } } · 일기 저장/취소 시 0으로 초기화
function awardCharBadgeTap(badgeId) {
  const member = state.selectedBadgeMember || '아빠';
  if (!todayCharAwardTaps[member]) todayCharAwardTaps[member] = {};
  todayCharAwardTaps[member][badgeId] = (todayCharAwardTaps[member][badgeId] || 0) + 1;
  incrementBadgeDirect(badgeId, 'char_count');
}
function undoCharBadgeTap(e, badgeId) {
  const member = state.selectedBadgeMember || '아빠', taps = todayCharAwardTaps[member] || {};
  if (!taps[badgeId]) return; taps[badgeId]--;
  decrementBadgeDirect(e, badgeId, 'char_count'); renderCharBadgeAwardChips(); showToast('방금 수여한 뱃지 1개를 취소했어요.');
}
function renderCharBadgeAwardChips() {
  const member = state.selectedBadgeMember || '아빠', counts = state.charBadgeCounts[member] || {}, taps = todayCharAwardTaps[member] || {};
  document.getElementById('charBadgeAwardChips').innerHTML = getBadgesForMember(member).filter(b => b.type === 'char_count').map(b => { const t = taps[b.id] || 0, total = counts[b.id] || 0; return `<button type="button" onclick="awardCharBadgeTap('${b.id}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition flex items-center space-x-1 ${t > 0 ? 'bg-amber-400 text-slate-950 border-amber-300 font-black' : 'input-box text-t-sub'}"><span>${b.icon} ${b.title}</span>${t > 0 ? `<span class="px-1 rounded bg-black/20 text-[10px]">+${t}</span><span onclick="undoCharBadgeTap(event, '${b.id}')" class="px-1 rounded bg-black/30 text-[10px]">↺</span>` : `<span class="text-[9px] opacity-60">(누적 ${total})</span>`}</button>`; }).join('');
}
function toggleDiaryMember(btn) {
  const active = btn.classList.contains('bg-t-accent'), km = getKidsMetaList().find(x => x.id === btn.dataset.kid), lbl = km ? km.label : btn.dataset.kid;
  if (active) { btn.className = 'd-kid-chip touch-btn py-2 rounded-xl text-xs font-bold input-box text-t-muted'; btn.textContent = lbl; }
  else { btn.className = 'd-kid-chip touch-btn py-2 rounded-xl text-xs font-black bg-t-accent'; btn.textContent = lbl + ' ✓'; }
}
function toggleSlopeChip(btn) { btn.classList.toggle('bg-t-accent'); btn.classList.toggle('input-box'); }

function editVisitDiary(diaryId) {
  if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.');
  const target = state.diaries.find(d => d.id === diaryId); if (!target) return;
  editingDiaryId = diaryId; const formBody = document.getElementById('acc-diary-form'); if (formBody.classList.contains('hidden')) toggleAccordion('acc-diary-form');
  document.getElementById('diaryEditModeBanner').classList.remove('hidden'); document.getElementById('diaryFormHeaderTitle').textContent = '통합 출격 기록 수정 모드'; document.getElementById('saveDiarySubmitBtn').textContent = '기록 수정 저장하기';
  document.getElementById('diaryDate').value = target.date || todayIsoGlobal; document.getElementById('diaryArriveTime').value = target.arriveTime || '10:30'; document.getElementById('diaryDepartSkiTime').value = target.departSkiTime || '16:30'; document.getElementById('diaryNote').value = target.note || '';

  selectedDiaryActivities = [...normalizeEntryActivities(target)];
  renderDiaryActivityChips();
  recalcDiaryActivityTimeSplit(getEntryActivityHoursMap(target));

  const kidsMeta = getKidsMetaList();
  document.querySelectorAll('.d-kid-chip').forEach(btn => { const kidId = btn.dataset.kid, km = kidsMeta.find(x => x.id === kidId), lbl = km ? km.label : kidId; if ((target.members || []).includes(kidId)) { btn.className = 'd-kid-chip touch-btn py-2 rounded-xl text-xs font-black bg-t-accent'; btn.textContent = lbl + ' ✓'; } else { btn.className = 'd-kid-chip touch-btn py-2 rounded-xl text-xs font-bold input-box text-t-muted'; btn.textContent = lbl; } });
  document.querySelectorAll('.slope-chip').forEach(btn => { if ((target.slopes || []).includes(btn.dataset.slope)) { btn.classList.add('bg-t-accent'); btn.classList.remove('input-box'); } else { btn.classList.remove('bg-t-accent'); btn.classList.add('input-box'); } });
  pendingDiaryPhotos = Array.isArray(target.photos) ? [...target.photos] : []; renderPendingDiaryPhotos(); formBody.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelDiaryForm() {
  todayCharAwardTaps = {}; if (document.getElementById('charBadgeAwardChips')) renderCharBadgeAwardChips();
  editingDiaryId = null; document.getElementById('diaryEditModeBanner').classList.add('hidden'); document.getElementById('diaryFormHeaderTitle').textContent = '통합 출격 기록 쓰기 & 사진 등록'; document.getElementById('saveDiarySubmitBtn').textContent = '출격 기록 저장 & 시간·뱃지 적립';
  document.getElementById('diaryDate').value = todayIsoGlobal; document.getElementById('diaryArriveTime').value = '10:30'; document.getElementById('diaryDepartSkiTime').value = '16:30'; document.getElementById('diaryNote').value = '';
  selectedDiaryActivities = ['ski'];
  renderDiaryActivityChips();
  document.querySelectorAll('.slope-chip.bg-t-accent').forEach(el => { el.classList.remove('bg-t-accent'); el.classList.add('input-box'); });
  pendingDiaryPhotos = []; renderPendingDiaryPhotos();
}

function deleteVisitDiary(diaryId) {
  if (viewingArchiveIndex !== null || !confirm('이 통합 출격 기록을 삭제(취소)하시겠습니까?')) return;
  pushAutoSnapshot('기록 삭제 전'); const target = state.diaries.find(d => d.id === diaryId);
  state.diaries = state.diaries.filter(d => d.id !== diaryId);
  if (target && state.schedules[target.date]?.status === 'done') delete state.schedules[target.date];
  saveState(); renderHomeDashboard(); renderCalendar(); renderBenefits(); renderBudget(); renderGrowthAndBadges(); showToast('출격 기록이 삭제되었습니다.');
}

function saveVisitDiary() {
  if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.');
  pushAutoSnapshot(editingDiaryId ? '출격 기록 수정 전' : '출격 기록 저장 전');
  const date = document.getElementById('diaryDate').value || todayIsoGlobal;
  const arriveTime = document.getElementById('diaryArriveTime').value || '';
  const departSkiTime = document.getElementById('diaryDepartSkiTime').value || '';

  const activityHours = {};
  let sumHours = 0;
  document.querySelectorAll('.act-hour-input').forEach(inp => {
    const aId = inp.dataset.actHour;
    const val = Math.max(0.5, Number(inp.value) || 0.5);
    activityHours[aId] = val;
    sumHours += val;
  });
  const hours = Math.round(sumHours * 10) / 10 || calcHoursNumber(arriveTime, departSkiTime);

  const members = Array.from(document.querySelectorAll('.d-kid-chip.bg-t-accent')).map(el => el.dataset.kid);
  const slopes = selectedDiaryActivities.includes('ski')
    ? Array.from(document.querySelectorAll('.slope-chip.bg-t-accent')).map(el => el.dataset.slope)
    : [];
  const note = document.getElementById('diaryNote').value.trim();

  const entry = {
    id: editingDiaryId || ('diary_' + Date.now()),
    date,
    activities: [...selectedDiaryActivities],
    activityHours,
    arriveTime,
    departSkiTime,
    hours,
    members,
    resortName: getCurrentResort().shortName,
    slopes: selectedDiaryActivities.includes('ski') ? (slopes.length ? slopes : [getCurrentResort().slopes[0]]) : [],
    photos: [...pendingDiaryPhotos],
    note
  };

  if (editingDiaryId) {
    const oldIdx = state.diaries.findIndex(d => d.id === editingDiaryId);
    if (oldIdx >= 0) { const oldDate = state.diaries[oldIdx].date; if (oldDate !== date && state.schedules[oldDate]?.status === 'done') delete state.schedules[oldDate]; state.diaries[oldIdx] = entry; }
    else state.diaries.unshift(entry);
  } else {
    const sameDateIdx = state.diaries.findIndex(d => d.date === date);
    if (sameDateIdx >= 0) state.diaries[sameDateIdx] = entry; else state.diaries.unshift(entry);
  }
  state.diaries.sort((a, b) => b.date.localeCompare(a.date));

  const actSummary = selectedDiaryActivities.map(a => getActivityMeta(a).shortLabel).join('+');
  const prevSc = state.schedules[date] || {};
  const keepTrip = {}; ['tripId', 'tripDay', 'tripLen', 'sessions', 'companions'].forEach(k => { if (prevSc[k] !== undefined) keepTrip[k] = prevSc[k]; });
  state.schedules[date] = {
    ...keepTrip,
    status: 'done',
    activities: [...selectedDiaryActivities],
    kids: [...members],
    departTime: prevSc.departTime || state.departureTime || '06:30',
    arriveHomeTime: prevSc.arriveHomeTime || '',
    note: `${actSummary} (${arriveTime}~${departSkiTime})`
  };

  const wasEdit = !!editingDiaryId;
  cancelDiaryForm(); saveState(); renderHomeDashboard(); renderCalendar(); renderBenefits(); renderBudget(); renderGrowthAndBadges();
  showToast(wasEdit ? '✏️ 출격 기록 수정이 저장되었습니다!' : `✅ [${actSummary}] 기록 저장 및 활동별 시간이 누적되었습니다!`);
}

function setDiaryFeedFilter(fId) {
  state.diaryFeedFilter = fId;
  renderGrowthAndBadges();
}

function calcMemberActivityStats(dObj, member) {
  const allDiaries = dObj.diaries || [];
  const memberDiaries = member === '아빠' ? allDiaries : allDiaries.filter(d => (d.members || []).includes(member));
  const actHours = { ski: 0, oceanworld: 0, snowyland: 0, cablecar: 0 };
  const actDates = { ski: new Set(), oceanworld: new Set(), snowyland: new Set(), cablecar: new Set() };
  let comboSkiOceanDays = 0;

  memberDiaries.forEach(d => {
    const acts = normalizeEntryActivities(d);
    const hMap = getEntryActivityHoursMap(d);
    acts.forEach(a => {
      if (actHours[a] !== undefined) {
        actHours[a] += Number(hMap[a]) || 0;
        actDates[a].add(d.date);
      }
    });
    if (acts.includes('ski') && acts.includes('oceanworld')) comboSkiOceanDays += 1;
  });

  // 달력에만 '완료'로 찍히고 일기는 없는 날짜 보정
  const diaryDateSet = new Set(memberDiaries.map(d => d.date));
  Object.entries(dObj.schedules || {}).forEach(([dt, info]) => {
    if (!info || info.status !== 'done' || diaryDateSet.has(dt)) return;
    const kids = info.kids || [];
    if (member === '아빠' || kids.includes(member)) {
      const acts = Array.isArray(info.activities) && info.activities.length ? info.activities : ['ski'];
      const eachH = Math.round((4 / acts.length) * 10) / 10;
      acts.forEach(a => {
        if (actHours[a] !== undefined) {
          actHours[a] += eachH;
          actDates[a].add(dt);
        }
      });
      if (acts.includes('ski') && acts.includes('oceanworld')) comboSkiOceanDays += 1;
    }
  });

  Object.keys(actHours).forEach(k => { actHours[k] = Math.round(actHours[k] * 10) / 10; });
  const totalHours = Math.round(Object.values(actHours).reduce((s, v) => s + v, 0) * 10) / 10;
  const distinctActCount = Object.values(actDates).filter(s => s.size > 0).length;

  return { actHours, actDates, totalHours, comboSkiOceanDays, distinctActCount, memberDiaries };
}

function renderGrowthAndBadges() {
  const dObj = getActiveData(), member = state.selectedBadgeMember || '아빠';
  const visitDatesSet = getCompletedVisitDatesForMember(dObj, member), visits = visitDatesSet.size;
  const stats = calcMemberActivityStats(dObj, member);

  const allSlopes = stats.memberDiaries.flatMap(d => d.slopes || []);
  const charCounts = state.charBadgeCounts[member] || {}, manualSlopeCounts = state.manualSlopeBadgeCounts[member] || {};
  let totalAccumulatedBadges = 0;

  const badgeStates = getBadgesForMember(member).map(b => {
    let count = 0, manualOnlyCount = 0;
    if (b.type === 'milestone') count = visits >= b.target ? 1 : 0;
    else if (b.type === 'activity_milestone') count = (stats.actDates[b.actId]?.size || 0) >= b.target ? 1 : 0;
    else if (b.type === 'combo_ski_ocean') count = stats.comboSkiOceanDays >= b.target ? 1 : 0;
    else if (b.type === 'all_activities') count = stats.distinctActCount >= b.target ? 1 : 0;
    else if (b.type === 'slope_count') { manualOnlyCount = manualSlopeCounts[b.id] || 0; count = allSlopes.filter(s => s.includes(b.keyword)).length + manualOnlyCount; }
    else if (b.type === 'char_count') { manualOnlyCount = charCounts[b.id] || 0; count = manualOnlyCount; }
    totalAccumulatedBadges += count;
    return { ...b, count, manualOnlyCount };
  });

  document.getElementById('kidBadgeCountPill').textContent = `${member} 누적 ${totalAccumulatedBadges}개`;
  document.getElementById('kidStatsSummary').innerHTML = `
    <div class="p-2.5 rounded-xl sub-box text-center"><span class="text-[10px] text-t-muted block">${member} 총 출격</span><strong class="text-base font-black text-t-accent">${visits}회</strong></div>
    <div class="p-2.5 rounded-xl sub-box text-center"><span class="text-[10px] text-t-muted block">총 활동시간</span><strong class="text-base font-black text-emerald-400">${stats.totalHours}시간</strong></div>
    <div class="p-2.5 rounded-xl sub-box text-center"><span class="text-[10px] text-t-muted block">누적 뱃지</span><strong class="text-base font-black text-amber-400">${totalAccumulatedBadges}개</strong></div>
  `;

  // 활동 종류별 개별 시간·횟수 카드
  document.getElementById('kidActivityHoursBreakdown').innerHTML = ACTIVITY_TYPES.map(a => {
    const hVal = stats.actHours[a.id] || 0;
    const dCnt = stats.actDates[a.id]?.size || 0;
    return `
      <div class="p-2 rounded-xl sub-box text-center">
        <span class="text-xs block">${a.icon}</span>
        <span class="text-[9px] font-bold text-t-muted block truncate">${a.shortLabel}</span>
        <strong class="text-xs font-black text-t-main block">${hVal}h</strong>
        <span class="text-[8px] text-t-accent font-bold">${dCnt}회</span>
      </div>
    `;
  }).join('');

  document.getElementById('kidBadgesGrid').innerHTML = badgeStates.filter(b => { const f = state.badgeCatFilter === 'RESORT' ? 'ACT' : (state.badgeCatFilter || 'ALL'); return f === 'ALL' || b.cat === f; }).map(b => {
    if (['milestone', 'activity_milestone', 'combo_ski_ocean', 'all_activities'].includes(b.type)) {
      const unlocked = b.count > 0;
      return `<div class="p-2.5 rounded-xl border text-center transition ${unlocked ? 'bg-amber-500/20 border-amber-400 shadow-md' : 'sub-box opacity-45 grayscale'}"><div class="text-xl mb-1">${b.icon}</div><div class="text-[11px] font-black ${unlocked ? 'text-t-main' : 'text-t-muted'}">${b.title}</div><span class="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-black ${unlocked ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-400'}">${unlocked ? '달성 완료' : b.desc}</span></div>`;
    }
    const st = getBadgeLevelStyle(b.count);
    return `<div onclick="incrementBadgeDirect('${b.id}', '${b.type}')" class="relative p-2.5 rounded-xl border text-center transition cursor-pointer active:scale-95 ${st.cardCls}">${b.manualOnlyCount > 0 ? `<button type="button" onclick="decrementBadgeDirect(event, '${b.id}', '${b.type}')" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 text-white text-[9px] flex items-center justify-center">-1</button>` : ''}<div class="text-xl mb-1">${b.icon}</div><div class="text-[11px] font-black ${b.count > 0 ? 'text-t-main' : 'text-t-muted'}">${b.title}</div><span class="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-black ${st.pillCls}">${st.label}</span></div>`;
  }).join('');

  // 지난 출격 기록 필터 바
  const curFilter = state.diaryFeedFilter || 'ALL';
  const filterBar = document.getElementById('diaryFeedFilterBar');
  if (filterBar) {
    const fItems = [{ id: 'ALL', label: '전체 기록' }, ...ACTIVITY_TYPES.map(a => ({ id: a.id, label: `${a.icon} ${a.shortLabel}` }))];
    filterBar.innerHTML = fItems.map(f => `<button type="button" onclick="setDiaryFeedFilter('${f.id}')" class="px-2.5 py-1 rounded-lg text-[10px] ${curFilter === f.id ? 'font-black bg-t-accent' : 'font-bold sub-box text-t-sub'}">${f.label}</button>`).join('');
  }

  const allDiariesList = dObj.diaries || [];
  const filteredDiaries = curFilter === 'ALL' ? allDiariesList : allDiariesList.filter(d => normalizeEntryActivities(d).includes(curFilter));
  document.getElementById('diaryFeedCountChip').textContent = `${filteredDiaries.length}건`;

  document.getElementById('diaryFeedContainer').innerHTML = filteredDiaries.length === 0
    ? `<p class="text-xs text-t-muted text-center py-2">해당 조건의 출격 기록이 없습니다.</p>`
    : filteredDiaries.map((d, idx) => {
        const whoText = (d.members && d.members.length > 0) ? `아빠+${d.members.join('·')}` : '아빠 단독';
        const acts = normalizeEntryActivities(d);
        const hMap = getEntryActivityHoursMap(d);
        const actBadgesHtml = acts.map(aId => {
          const m = getActivityMeta(aId);
          return `<span class="text-[10px] font-black px-1.5 py-0.5 rounded border ${m.badgeCls}">${m.icon} ${m.shortLabel} ${hMap[aId] || 0}h</span>`;
        }).join('');
        const timeBadge = (d.arriveTime || d.departSkiTime) ? `⏰ ${d.arriveTime || '--:--'}~${d.departSkiTime || '--:--'} (총 ${d.hours}h)` : `총 ${d.hours}h`;
        return `
          <div class="p-3 rounded-xl sub-box space-y-2">
            <div class="flex items-center justify-between gap-1">
              <div>
                <span class="text-xs font-black text-t-accent">#${filteredDiaries.length - idx} · ${d.date}</span>
                <span class="block text-[10px] font-bold text-emerald-400">${whoText} · ${timeBadge}</span>
              </div>
              <div class="flex items-center space-x-1.5 shrink-0">
                <button onclick="editVisitDiary('${d.id}')" class="px-2 py-1 rounded bg-sky-500/20 text-sky-400 text-[10px] font-black">수정</button>
                <button onclick="deleteVisitDiary('${d.id}')" class="px-2 py-1 rounded bg-rose-500/20 text-rose-400 text-[10px] font-black">삭제</button>
              </div>
            </div>
            <div class="flex flex-wrap gap-1">${actBadgesHtml}</div>
            ${(d.slopes && d.slopes.length) ? `<div class="flex flex-wrap gap-1">${d.slopes.map(s => `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded input-box text-t-sub">${s}</span>`).join('')}</div>` : ''}
            ${(d.photos && d.photos.length) ? `<div class="grid grid-cols-3 gap-1.5 pt-0.5">${d.photos.map(src => `<img src="${src}" onclick="openLightboxPhoto('${src}')" class="w-full aspect-square object-cover rounded-lg border border-slate-600 cursor-pointer" />`).join('')}</div>` : ''}
            ${d.note ? `<p class="text-xs text-t-main leading-relaxed">${d.note}</p>` : ''}
          </div>
        `;
      }).join('');
}

// =========================================================================
// 11. 가족 4인 프로필 & 시즌패스 앞면·뒷면 전체화면 뷰어
// =========================================================================
function openProfileModal(memberId = '아빠') { currentEditingProfileId = memberId; renderProfileModalContent(); document.getElementById('profileModal').classList.remove('hidden'); lucide.createIcons(); }
function closeProfileModal() { document.getElementById('profileModal').classList.add('hidden'); }

function openSeasonPassPopup(side = 'front') {
  currentPassSide = side || 'front';
  renderSeasonPassFullscreenViewer();
  document.getElementById('seasonPassViewerModal').classList.remove('hidden');
}

function closeSeasonPassPopup() {
  document.getElementById('seasonPassViewerModal').classList.add('hidden');
}

function switchSeasonPassSide(side) {
  currentPassSide = side;
  renderSeasonPassFullscreenViewer();
}

function flipSeasonPassSide() {
  currentPassSide = currentPassSide === 'front' ? 'back' : 'front';
  renderSeasonPassFullscreenViewer();
}

function togglePassBrightBoost() {
  isPassBrightBoosted = !isPassBrightBoosted;
  renderSeasonPassFullscreenViewer();
}

function triggerUploadFromFullscreenViewer() {
  if (currentPassSide === 'back') document.getElementById('profPassBackInput').click();
  else document.getElementById('profPassFrontInput').click();
}

function renderSeasonPassFullscreenViewer() {
  const m = currentEditingProfileId;
  const prof = state.profiles[m] || {};
  const livePassType = (!document.getElementById('profileModal').classList.contains('hidden')
    ? document.getElementById('profPassTypeInput')?.value.trim()
    : '') || prof.passType || '26/27 SEASON PASS';

  const sideText = currentPassSide === 'front' ? '앞면 (사진·권종)' : '뒷면 (바코드·안내)';
  document.getElementById('passPopupMemberBadge').textContent = `${livePassType} · ${sideText}`;
  document.getElementById('passPopupTitle').textContent = `${m} ${prof.nickname ? '(' + prof.nickname + ')' : ''} 시즌패스`;

  const photoSrc = currentPassSide === 'front' ? prof.passCardPhoto : prof.passCardBackPhoto;
  const cardImg = document.getElementById('popupPassCardImg');
  const emptyMsg = document.getElementById('popupPassEmptyMsg');
  const emptyText = document.getElementById('popupPassEmptyText');

  if (photoSrc) {
    cardImg.src = photoSrc;
    cardImg.classList.remove('hidden');
    if (isPassBrightBoosted) cardImg.classList.add('pass-bright-boost');
    else cardImg.classList.remove('pass-bright-boost');
    emptyMsg.classList.add('hidden');
  } else {
    cardImg.classList.add('hidden');
    emptyMsg.classList.remove('hidden');
    if (emptyText) emptyText.textContent = `${m} 시즌패스 [${sideText}] 사진이 아직 등록되지 않았습니다.`;
  }

  const brightBtn = document.getElementById('passBrightBtn');
  if (brightBtn) {
    brightBtn.className = isPassBrightBoosted
      ? 'px-2.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-black active:scale-95'
      : 'px-2.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[11px] font-black active:scale-95';
  }

  const fBtn = document.getElementById('passSideBtn-front');
  const bBtn = document.getElementById('passSideBtn-back');
  if (fBtn && bBtn) {
    fBtn.className = currentPassSide === 'front'
      ? 'touch-btn rounded-xl text-xs font-black bg-sky-500 text-slate-950'
      : 'touch-btn rounded-xl text-xs font-bold bg-slate-800 text-slate-300';
    bBtn.className = currentPassSide === 'back'
      ? 'touch-btn rounded-xl text-xs font-black bg-amber-400 text-slate-950'
      : 'touch-btn rounded-xl text-xs font-bold bg-slate-800 text-slate-300';
  }

  const qBar = document.getElementById('passViewerMemberQuickBar');
  if (qBar) {
    qBar.innerHTML = getAllMembersList().map(id => `
      <button type="button" onclick="currentEditingProfileId='${id}'; renderSeasonPassFullscreenViewer();" class="py-1.5 rounded-lg text-[11px] font-black ${id === m ? 'bg-white text-slate-950' : 'bg-slate-800 text-slate-300'}">${id}</button>
    `).join('');
  }

  const veinEl = document.getElementById('popupVeinStatusBadge');
  if (veinEl) veinEl.textContent = prof.veinRegistered ? '✅ 현장 실물 수령 및 지정맥 등록 완료 · 이미지 터치 시 앞/뒷면 전환' : '⚠️ 지정맥 등록 미체크 · 이미지 터치 시 앞/뒷면 전환';
}

function renderProfileModalContent() {
  const m = currentEditingProfileId, prof = state.profiles[m] || { nickname: '', experience: '', passType: '', passCardPhoto: '', passCardBackPhoto: '', veinRegistered: false, avatarPhoto: '', albumPhotos: [] };
  document.getElementById('profModalHeaderTitle').textContent = `${m} 스키 프로필 & 시즌권`;
  document.getElementById('profMemberSwitchBar').innerHTML = getPassMembersList().map(id => `<button type="button" onclick="openProfileModal('${id}')" class="touch-btn py-2 rounded-xl text-xs font-black ${id === m ? 'bg-t-accent' : 'sub-box text-t-sub'}">${id}</button>`).join('');
  const avatarImg = document.getElementById('profAvatarImg'), avatarPh = document.getElementById('profAvatarPlaceholder');
  if (prof.avatarPhoto) { avatarImg.src = prof.avatarPhoto; avatarImg.classList.remove('hidden'); avatarPh.classList.add('hidden'); } else { avatarImg.classList.add('hidden'); avatarPh.classList.remove('hidden'); }
  document.getElementById('profNicknameInput').value = prof.nickname || ''; document.getElementById('profExpInput').value = prof.experience || ''; document.getElementById('profPassTypeInput').value = prof.passType || ''; document.getElementById('profVeinCheck').checked = !!prof.veinRegistered;

  const frontImg = document.getElementById('inlinePassFrontImg'), frontEmpty = document.getElementById('inlinePassFrontEmpty');
  if (prof.passCardPhoto) { frontImg.src = prof.passCardPhoto; frontImg.classList.remove('hidden'); frontEmpty.classList.add('hidden'); }
  else { frontImg.classList.add('hidden'); frontEmpty.classList.remove('hidden'); }

  const backImg = document.getElementById('inlinePassBackImg'), backEmpty = document.getElementById('inlinePassBackEmpty');
  if (prof.passCardBackPhoto) { backImg.src = prof.passCardBackPhoto; backImg.classList.remove('hidden'); backEmpty.classList.add('hidden'); }
  else { backImg.classList.add('hidden'); backEmpty.classList.remove('hidden'); }

  const totalVisits = getCompletedVisitDatesForMember(state, m).size + state.archivedSeasons.reduce((sum, a) => sum + getCompletedVisitDatesForMember(a, m).size, 0);
  const curStats = calcMemberActivityStats(state, m);
  const archStatsList = state.archivedSeasons.map(a => calcMemberActivityStats(a, m));
  const totalHours = Math.round((curStats.totalHours + archStatsList.reduce((s, x) => s + x.totalHours, 0)) * 10) / 10;
  const skiH = Math.round((curStats.actHours.ski + archStatsList.reduce((s, x) => s + (x.actHours.ski || 0), 0)) * 10) / 10;
  const owH = Math.round((curStats.actHours.oceanworld + archStatsList.reduce((s, x) => s + (x.actHours.oceanworld || 0), 0)) * 10) / 10;

  document.getElementById('profAutoCareerStats').innerHTML = `
    <div class="p-2.5 rounded-xl sub-box"><span class="text-[10px] text-t-muted block">통산 출격</span><strong class="text-sm font-black text-t-accent">${totalVisits}회 (${totalHours}h)</strong></div>
    <div class="p-2.5 rounded-xl sub-box"><span class="text-[10px] text-t-muted block">🎿 스키 누적</span><strong class="text-sm font-black text-sky-400">${skiH}시간</strong></div>
    <div class="p-2.5 rounded-xl sub-box"><span class="text-[10px] text-t-muted block">🏊 오션·기타</span><strong class="text-sm font-black text-cyan-400">${Math.round((totalHours - skiH) * 10) / 10}시간</strong></div>
  `;
  const album = prof.albumPhotos || []; document.getElementById('profAlbumCountLabel').textContent = `📸 개인 앨범 (${album.length} / 12장)`;
  document.getElementById('profAlbumGrid').innerHTML = album.length === 0 ? `<p class="col-span-3 text-[11px] text-t-muted text-center py-3">최대 12장까지 가족 사진을 보관할 수 있습니다.</p>` : album.map((src, idx) => `<div class="relative aspect-square rounded-lg overflow-hidden border border-slate-600"><img src="${src}" onclick="openLightboxPhoto('${src}')" class="w-full h-full object-cover cursor-pointer" /><button type="button" onclick="removeProfileAlbumPhoto(${idx})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white text-[10px] font-black flex items-center justify-center">✕</button></div>`).join('');
}

async function handleProfileAvatarUpload(e) { const f = e.target.files?.[0]; if (!f) return; state.profiles[currentEditingProfileId].avatarPhoto = await compressPhotoFile(f, 480); e.target.value = ''; saveState(); applyHeaderLabels(); renderHomeDashboard(); renderProfileModalContent(); }

async function handlePassSidePhotoUpload(e, side) {
  const f = e.target.files?.[0];
  if (!f) return;
  const compressed = await compressPhotoFile(f, 960);
  if (side === 'back') state.profiles[currentEditingProfileId].passCardBackPhoto = compressed;
  else state.profiles[currentEditingProfileId].passCardPhoto = compressed;
  e.target.value = '';
  saveState();
  renderHomeDashboard();
  renderProfileModalContent();
  if (!document.getElementById('seasonPassViewerModal').classList.contains('hidden')) {
    renderSeasonPassFullscreenViewer();
  }
  showToast(`🎫 시즌패스 [${side === 'back' ? '뒷면' : '앞면'}] 사진이 등록되었습니다!`);
}

async function handleProfileAlbumUpload(e) {
  const prof = state.profiles[currentEditingProfileId]; if (!prof.albumPhotos) prof.albumPhotos = [];
  const remainSlot = 12 - prof.albumPhotos.length; if (remainSlot <= 0) return showToast('개인 앨범은 최대 12장까지 등록 가능합니다.');
  const files = Array.from(e.target.files || []).slice(0, remainSlot); for (const f of files) prof.albumPhotos.push(await compressPhotoFile(f, 600));
  e.target.value = ''; saveState(); renderProfileModalContent(); showToast(`앨범에 ${files.length}장의 사진이 추가되었습니다.`);
}
function removeProfileAlbumPhoto(idx) { state.profiles[currentEditingProfileId].albumPhotos.splice(idx, 1); saveState(); renderProfileModalContent(); }
function saveCurrentProfileModal() {
  const prof = state.profiles[currentEditingProfileId];
  prof.nickname = document.getElementById('profNicknameInput').value.trim(); prof.experience = document.getElementById('profExpInput').value.trim(); prof.passType = document.getElementById('profPassTypeInput').value.trim(); prof.veinRegistered = document.getElementById('profVeinCheck').checked;
  saveState(); applyHeaderLabels(); renderHomeDashboard(); closeProfileModal(); showToast(`${currentEditingProfileId} 프로필 및 시즌권 정보가 저장되었습니다.`);
}

// =========================================================================
// 12. 설정 · 시즌 아카이브 · 백업 · 동기화 & 앱 초기화
// =========================================================================
function openSettingsModal() {
  document.getElementById('gasUrlInput').value = state.gasUrl || DEFAULT_GAS_URL; document.getElementById('settingsTitleInput').value = state.seasonLabel || '';
  document.getElementById('settingsOpenDateInput').value = state.openingDate || '2026-11-27'; document.getElementById('settingsCloseDateInput').value = state.closingDate || '2027-03-01'; document.getElementById('resortPresetSelect').value = state.resortId || 'vivaldi';
  const snapList = JSON.parse(safeStorage.get(SNAPSHOT_KEY) || '[]'), snapLabel = document.getElementById('undoSnapshotBtnLabel');
  if (snapLabel) snapLabel.textContent = `직전 작업 상태로 되돌리기 (스냅샷 ${snapList.length}개)`;
  renderArchivedSeasonsList(); document.getElementById('settingsModal').classList.remove('hidden'); lucide.createIcons();
}
function closeSettingsModal() { document.getElementById('settingsModal').classList.add('hidden'); }
function applyResortPreset(resortId) {
  const preset = RESORT_PRESETS[resortId]; if (!preset) return;
  state.resortId = resortId; state.roundTripKm = preset.roundTripKm; state.openSlopes = (preset.slopeStatusItems || []).slice(0, 3).map(x => x.name);
  saveState(); applyHeaderLabels(); renderHomeDashboard(); renderSlopeOpenBoard(); renderMapPoiButtons(); renderSlopeGuide(); renderArrivalPredictor(); renderDiarySlopeChips(); renderBudget(); fetchSkiWeather(true);
  if (leafletMap) { leafletMap.setView([preset.lat, preset.lng], 16); initOrRefreshMap(); }
  showToast(`주력 스키장이 [${preset.fullName}]으로 전환되었습니다.`);
}
function renderArchivedSeasonsList() {
  const box = document.getElementById('archivedSeasonListBox');
  if (!state.archivedSeasons || state.archivedSeasons.length === 0) { box.innerHTML = `<p class="text-[10px] text-t-muted">보관된 지난 시즌이 아직 없습니다.</p>`; return; }
  box.innerHTML = state.archivedSeasons.map((a, idx) => `<div class="flex items-center justify-between text-xs sub-box px-3 py-2 rounded-xl gap-1.5"><div class="min-w-0"><strong class="text-t-main block truncate">${a.season}</strong><span class="text-[10px] text-t-muted block">개장 ${a.openingDate || '-'} · 기록 ${(a.diaries||[]).length}건 · 지출 ${(a.expenses||[]).length}건</span></div><div class="flex items-center space-x-1 shrink-0"><button onclick="viewArchivedSeason(${idx})" class="px-2 py-1 rounded-lg bg-sky-500/20 text-sky-400 font-black text-[10px]">열람</button><button onclick="restoreArchivedSeasonToCurrent(${idx})" class="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 font-black text-[10px]">되돌리기</button></div></div>`).join('');
}
function viewArchivedSeason(idx) { viewingArchiveIndex = idx; const arch = state.archivedSeasons[idx]; document.getElementById('archiveViewBannerText').textContent = `📂 [${arch.season}] 과거 기록 열람 중 (개장일: ${arch.openingDate || '-'})`; document.getElementById('archiveViewBanner').classList.remove('hidden'); closeSettingsModal(); initRenderAll(); showToast(`[${arch.season}] 기록 화면으로 전환되었습니다.`); }
function returnToCurrentSeason() { viewingArchiveIndex = null; document.getElementById('archiveViewBanner').classList.add('hidden'); initRenderAll(); showToast('현재 진행 중인 시즌으로 복귀했습니다.'); }
function restoreArchivedSeasonToCurrent(idx) {
  const arch = state.archivedSeasons[idx]; if (!arch || !confirm(`[${arch.season}] 기록을 현재 진행 중인 시즌 상태로 다시 되돌리시겠습니까?`)) return;
  pushAutoSnapshot('보관 시즌 복원 전'); state.seasonLabel = arch.season; if (arch.openingDate) state.openingDate = arch.openingDate; if (arch.closingDate) state.closingDate = arch.closingDate;
  state.resortId = arch.resortId || state.resortId; state.roundTripKm = arch.roundTripKm || state.roundTripKm; state.seasonBudget = arch.seasonBudget || state.seasonBudget; state.preSeasonFixedSpend = arch.preSeasonFixedSpend ?? state.preSeasonFixedSpend;
  state.diaries = JSON.parse(JSON.stringify(arch.diaries || [])); state.expenses = JSON.parse(JSON.stringify(arch.expenses || [])); state.schedules = JSON.parse(JSON.stringify(arch.schedules || {}));
  if (arch.benefitList) state.benefitList = JSON.parse(JSON.stringify(arch.benefitList)); if (arch.unlimitedBenefits) state.unlimitedBenefits = JSON.parse(JSON.stringify(arch.unlimitedBenefits));
  state.archivedSeasons.splice(idx, 1); viewingArchiveIndex = null; document.getElementById('archiveViewBanner').classList.add('hidden');
  saveState(); closeSettingsModal(); initRenderAll(); showToast(`✅ [${state.seasonLabel}] 상태로 완전히 복원되었습니다!`);
}
function startNextSeasonWizard() {
  const nextTitle = prompt('새로 시작할 시즌 제목을 입력하세요 (예: 27/28 스키 시즌 정복):', '27/28 스키 시즌 정복'); if (!nextTitle || !nextTitle.trim()) return;
  pushAutoSnapshot('새 시즌 마감 시작 전');
  state.archivedSeasons.unshift({ season: state.seasonLabel, openingDate: state.openingDate, closingDate: state.closingDate, archivedAt: todayIsoGlobal, resortId: state.resortId, roundTripKm: state.roundTripKm, seasonBudget: state.seasonBudget, preSeasonFixedSpend: state.preSeasonFixedSpend, diaries: JSON.parse(JSON.stringify(state.diaries)), expenses: JSON.parse(JSON.stringify(state.expenses)), schedules: JSON.parse(JSON.stringify(state.schedules)), benefitList: JSON.parse(JSON.stringify(state.benefitList)), unlimitedBenefits: JSON.parse(JSON.stringify(state.unlimitedBenefits)) });
  state.seasonLabel = nextTitle.trim(); state.schedules = {}; state.expenses = []; state.diaries = []; state.preSeasonFixedSpend = 0; state.benefitList.forEach(b => b.used = 0); state.unlimitedBenefits.oceanworld.used = 0; state.unlimitedBenefits.cablecar.used = 0;
  viewingArchiveIndex = null; document.getElementById('archiveViewBanner').classList.add('hidden'); saveState(); closeSettingsModal(); initRenderAll(); showToast(`🎉 [${state.seasonLabel}] 새 시즌이 시작되었습니다!`);
}
function downloadFullBackupFile() { const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `스키시즌_통합백업_${todayIsoGlobal}.json`; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url); showToast('백업 파일(.json)이 기기에 저장되었습니다.'); }
function handleRestoreBackupFile(e) {
  const file = e.target.files?.[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result); if (!parsed || typeof parsed !== 'object' || !parsed.gearSpecs) throw new Error('올바른 스키 앱 백업 파일이 아닙니다.');
      if (!confirm(`백업 파일(${file.name})로 현재 데이터를 복원하시겠습니까?`)) return;
      pushAutoSnapshot('파일 백업 복원 전'); state = mergeRemoteOrCachedState(parsed); viewingArchiveIndex = null; document.getElementById('archiveViewBanner').classList.add('hidden');
      saveState(); closeSettingsModal(); initRenderAll(); showToast('✅ 백업 파일에서 모든 데이터가 복원되었습니다!');
    } catch (err) { alert('백업 복원 실패: ' + err.message); }
  };
  reader.readAsText(file); e.target.value = '';
}
async function saveGasUrlAndSync() { state.gasUrl = document.getElementById('gasUrlInput').value.trim() || DEFAULT_GAS_URL; saveState(false); closeSettingsModal(); await pushToGasCloud(true); }
// 💾 버튼: 저장 안 된 기록이 있으면 먼저 올리고 최신 기록 받기 / 없으면 서버 기록으로 새로 고침 (예전과 같음)
async function manualForceSyncNow() {
  if (!isAppUnlocked) return;
  if (isDirty()) { const ok = await pushToGasCloud(true); if (ok) await pullFromGasCloud(false); return; }
  showToast('☁️ 구글 시트에서 최신 기기 데이터를 동기화 중...'); await pullFromGasCloud(true);
}
// v7.2.2 (2026-12-30) 빈 기록 덮어쓰기 막기
//   사고: 기기 저장소가 비어 있던 기기(처음 상태)에서 무언가 눌러 '저장 안 됨'이 되자, 서버 기록을 안 받고
//   빈 기록을 서버에 올려 덮어씀. → ① 기록이 하나도 없는 상태는 서버에 절대 안 올림
//   ② 이 기기가 서버 기록을 한 번도 받은 적 없으면, 올리기 전에 서버 기록부터 받아서 합침
const SERVER_SEEN_KEY = 'VIVALDI_2627_SERVER_SEEN_V72';
function stateLooksEmpty(st) {
  return !st || (!(st.diaries || []).length && !Object.keys(st.schedules || {}).length && !(st.expenses || []).length);
}
function mergeLocalExtrasInto(remoteSt, localSt) {   // 서버 기록을 기준으로, 이 기기에만 있는 것만 더함
  let added = 0;
  const rDates = new Set((remoteSt.diaries || []).map(d => d.date));
  (localSt.diaries || []).forEach(d => { if (d && d.date && !rDates.has(d.date)) { remoteSt.diaries.push(d); added++; } });
  remoteSt.diaries.sort((a, b) => b.date.localeCompare(a.date));
  Object.entries(localSt.schedules || {}).forEach(([k, v]) => { if (!remoteSt.schedules[k]) { remoteSt.schedules[k] = v; added++; } });
  const rExp = new Set((remoteSt.expenses || []).map(e => e.id));
  (localSt.expenses || []).forEach(e => { if (e && !rExp.has(e.id)) { remoteSt.expenses.push(e); added++; } });
  return added;
}
async function fetchServerAndMergeFirst() {   // 올리기 전 안전 확인. true = 그대로 올려도 됨
  const res = await postToGasApi({ action: 'GET_STATE', token: getStoredSessionToken() });
  if (handleUnauthorizedResponse(res)) return false;
  if (!res || !res.ok) return false;
  safeStorage.set(SERVER_SEEN_KEY, String(Date.now()));
  if (!res.payload || stateLooksEmpty(res.payload)) return true;   // 서버가 비어 있으면 올려도 됨
  const local = state, keepTab = state.currentTab || 'home', keepWp = state.customWallpaper;
  const merged = mergeRemoteOrCachedState(res.payload);
  const added = mergeLocalExtrasInto(merged, local);
  if (!merged.customWallpaper && keepWp) merged.customWallpaper = keepWp; merged.currentTab = keepTab;
  state = merged; state.lastUpdatedTs = Date.now(); safeStorage.set(STORAGE_KEY, JSON.stringify(state));
  if (!added) safeStorage.remove(DIRTY_KEY);
  initRenderAll(); showToast(added ? `☁️ 서버 기록을 받아서 이 기기 기록 ${added}개와 합쳤어요.` : '☁️ 서버에 있던 기록을 불러왔어요.');
  return added > 0;
}
let pushing = null;
function pushToGasCloud(showAlert = false, leaving = false) {
  if (!isAppUnlocked) return Promise.resolve(false);
  if (pushing) return pushing;   // 이미 올리는 중이면 그 결과를 같이 기다림
  pushing = (async () => {
    const token = getStoredSessionToken(); refreshSaveBadge(true);
    try {
      if (stateLooksEmpty(state)) { if (showAlert) showToast('기록이 하나도 없는 상태는 서버에 올리지 않아요. (서버 기록 보호)'); return false; }
      if (!safeStorage.get(SERVER_SEEN_KEY) && !(await fetchServerAndMergeFirst())) return false;
      const ver = dirtyVer;
      const body = JSON.stringify({ action: 'SYNC_STATE', token: token, payload: state });
      const url = (state && state.gasUrl) ? state.gasUrl : DEFAULT_GAS_URL;
      // 화면을 닫는 중이면 작은 기록은 keepalive 로 (닫혀도 끝까지 가게)
      const res = await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, keepalive: leaving && body.length < 60000 })).json();
      if (handleUnauthorizedResponse(res)) return false;
      if (res && res.ok) {
        if (ver === dirtyVer) safeStorage.remove(DIRTY_KEY);   // 올리는 동안 또 고쳤으면 '저장 안 됨' 그대로
        if (showAlert) showToast('📤 구글 시트 클라우드로 안전하게 저장되었습니다!');
        return true;
      }
      if (showAlert) showToast('⚠️ ' + (res?.error || '클라우드 저장에 실패했습니다. 기록은 이 기기에 남아 있어요.'));
      return false;
    } catch (e) {
      if (showAlert) showToast('인터넷이 안 돼서 이 기기에만 저장했어요. 연결되면 다시 💾 눌러 주세요.');
      return false;
    } finally { pushing = null; refreshSaveBadge(); }
  })();
  return pushing;
}
async function pullFromGasCloud(forceOverwrite = false) {
  if (!isAppUnlocked) return; const token = getStoredSessionToken(), syncText = document.getElementById('syncText'); if (syncText) syncText.textContent = '불러오는중';
  try {
    const res = await postToGasApi({ action: 'GET_STATE', token: token }); if (handleUnauthorizedResponse(res)) return;
    if (res && res.ok && res.payload) {
      const remote = res.payload, localTs = Number(state.lastUpdatedTs) || 0, remoteTs = Number(remote.lastUpdatedTs) || 0;
      const remoteHas = !stateLooksEmpty(remote);
      // 이 기기가 비어 있거나 서버 기록을 받은 적이 없으면: '저장 안 됨'이어도 서버 기록을 받고 이 기기 기록만 더함
      if (remoteHas && !forceOverwrite && (stateLooksEmpty(state) || !safeStorage.get(SERVER_SEEN_KEY))) {
        const local = state, keepTab = state.currentTab || 'home', keepWp = state.customWallpaper;
        const merged = mergeRemoteOrCachedState(remote), added = mergeLocalExtrasInto(merged, local);
        if (!merged.customWallpaper && keepWp) merged.customWallpaper = keepWp; merged.currentTab = keepTab;
        state = merged; if (added) state.lastUpdatedTs = Date.now();
        safeStorage.set(STORAGE_KEY, JSON.stringify(state)); safeStorage.set(SERVER_SEEN_KEY, String(Date.now()));
        if (!added) safeStorage.remove(DIRTY_KEY);
        initRenderAll(); refreshSaveBadge(); return;
      }
      safeStorage.set(SERVER_SEEN_KEY, String(Date.now()));
      // 이 기기에 아직 안 올린 기록이 있으면 덮어쓰지 않음 (💾 저장 뒤에 받음)
      if (isDirty() && !forceOverwrite) { refreshSaveBadge(); return; }
      if (forceOverwrite || localTs === 0 || remoteTs > localTs) {
        const keepTab = state.currentTab || 'home', keepWp = state.customWallpaper; state = mergeRemoteOrCachedState(remote);
        if (!state.customWallpaper && keepWp) state.customWallpaper = keepWp; state.currentTab = keepTab;
        safeStorage.set(STORAGE_KEY, JSON.stringify(state)); initRenderAll(); if (forceOverwrite) showToast('✅ 최신 클라우드 데이터로 동기화 완료!');
      }
    }
    refreshSaveBadge();
  } catch (e) { if (syncText) syncText.textContent = isDirty() ? '💾 저장' : '로컬모드'; }
}

function initRenderAll() {
  document.body.setAttribute('data-theme', state.uiTheme || 'navy'); applyCustomWallpaperRender();
  document.getElementById('expDate').value = todayIsoGlobal; document.getElementById('diaryDate').value = todayIsoGlobal;
  startLiveDigitalClock(); applyHeaderLabels(); renderHomeDashboard(); renderSlopeOpenBoard(); renderArrivalPredictor(); renderSlopeGuide();
  renderMapPoiButtons(); renderCalendar(); renderGearSpecs(); renderBenefits(); renderNextSeasonMemos();
  setExpenseViewMode(state.expenseViewMode || 'ALL');
  renderDiaryActivityChips(); renderDiaryMemberChips(); renderDiarySlopeChips(); renderKidProfileTabsRow();
  document.getElementById('awardTargetKidLabel').textContent = state.selectedBadgeMember || '아빠';
  renderCharBadgeAwardChips(); renderGrowthAndBadges(); switchMainTab(state.currentTab || 'home'); lucide.createIcons();
}

window.addEventListener('DOMContentLoaded', () => { try { lucide.createIcons(); } catch (e) { /* 아이콘 못 받아도 앱은 열림 */ } initAuthGate(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && isAppUnlocked) pullFromGasCloud(false); });


// =========================================================================
// [호환 연결] index.html(v7.0)의 버튼 이름 ↔ app.js 함수 이름 맞춤 (Claude 추가)
// =========================================================================
function handlePassCardPhotoUpload(e, side) { return handlePassSidePhotoUpload(e, side); }   // 시즌패스 앞/뒷면 사진 등록
function switchPassViewerSide(side) { switchSeasonPassSide(side); }                          // 전체화면 뷰어 앞/뒷면 버튼
function togglePassZoomMode() { flipSeasonPassSide(); }                                       // 카드 이미지 터치 → 앞/뒷면 전환
function triggerPassUploadFromFullscreen() { triggerUploadFromFullscreenViewer(); }          // 전체화면에서 사진 변경
function syncDiaryHoursFromTimes() { recalcDiaryActivityTimeSplit(); }                       // 도착/출발 시각 바꾸면 활동 시간 재계산


// =========================================================================
// [v7.1] 긴 이미지(시즌권 여러 장을 세로로 이어 붙인 사진) → 자동 분할 → 프로필 앞/뒷면 일괄 등록
//   순서: 자녀(1호→2호→3호) → 아빠, 각자 [앞면, 뒷면]
//   카드 사이의 밝은 경계선을 찾아서 자르고, 미리보기에서 확인 후 저장합니다.
// =========================================================================
let pendingLongPassSlices = null;
function getPassImportMemberOrder() {
  const kids = Object.keys(state.kidLevels || {});
  return [...kids, '아빠'].filter(m => state.profiles && state.profiles[m]);
}
function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img);
    img.onerror = () => { const r = new FileReader(); r.onload = ev => { const i2 = new Image(); i2.onload = () => resolve(i2); i2.onerror = () => reject(new Error('사진 파일을 열 수 없어요 (형식: ' + (file.type || '알 수 없음') + ')')); i2.src = ev.target.result; }; r.onerror = () => reject(new Error('파일 읽기 실패')); r.readAsDataURL(file); };
    img.src = URL.createObjectURL(file);
  });
}
function findLongImageCutRows(img, pieces) {
  // 계산을 빠르게 하려고 폭 120px로 줄여서 줄(row)별 밝기·얼룩을 측정
  const sw = 120, sh = Math.round(img.height * (sw / img.width)), c = document.createElement('canvas'); c.width = sw; c.height = sh;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, sw, sh); const data = ctx.getImageData(0, 0, sw, sh).data;
  const mean = new Float32Array(sh), sd = new Float32Array(sh);
  for (let y = 0; y < sh; y++) { let s = 0, s2 = 0; for (let x = 0; x < sw; x++) { const i = (y * sw + x) * 4, g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; s += g; s2 += g * g; } mean[y] = s / sw; sd[y] = Math.sqrt(Math.max(0, s2 / sw - (s / sw) ** 2)); }
  const isGap = y => mean[y] > 225 && sd[y] < 25;
  // 맨 아래 흰 여백·스캔앱 워터마크 제거: 아래에서부터 '내용이 계속되는 구간'의 끝을 찾음
  let end = sh - 1; for (let y = sh - 1, run = 0; y >= 0; y--) { if (!isGap(y)) { run++; if (run > sh / pieces * 0.3) { end = y + run; break; } } else run = 0; }
  let start = 0; while (start < end && isGap(start)) start++;
  const cuts = [start], step = (end - start) / pieces, win = Math.round(step * 0.03);
  for (let k = 1; k < pieces; k++) {
    const exp = Math.round(start + step * k); let best = exp, bestScore = -1e9;
    for (let y = Math.max(start + 1, exp - win); y <= Math.min(end - 1, exp + win); y++) { const score = mean[y] - sd[y] * 2 - Math.abs(y - exp) * 0.05; if (score > bestScore) { bestScore = score; best = y; } }
    cuts.push(best);
  }
  cuts.push(end);
  c.width = 0; c.height = 0;   // 아이폰 메모리 확보 (캔버스 해제)
  const scale = img.height / sh; return cuts.map(y => Math.round(y * scale));
}
function cropImageToDataUrl(img, y0, y1, maxW = 720) {
  const h0 = y1 - y0, w = Math.min(maxW, img.width), h = Math.round(h0 * (w / img.width)), c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, y0, img.width, h0, 0, 0, w, h); const url = c.toDataURL('image/jpeg', 0.62); c.width = 0; c.height = 0; return url;
}
async function handleLongPassImageImport(e) {
  const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
  const members = getPassImportMemberOrder(), pieces = members.length * 2;
  showToast('✂️ 긴 이미지를 시즌권별로 나누는 중...');
  try {
    const img = await loadImageFromFile(f), cuts = findLongImageCutRows(img, pieces), slices = [];
    members.forEach((m, mi) => { ['front', 'back'].forEach((side, si) => { const idx = mi * 2 + si; slices.push({ member: m, side, src: cropImageToDataUrl(img, cuts[idx], cuts[idx + 1]) }); }); });
    pendingLongPassSlices = slices; showLongPassPreview();
  } catch (err) { alert('시즌권 이미지 처리 중 문제가 생겼어요.\n' + (err && err.message ? err.message : err) + '\n\n이 화면을 캡처해서 보내 주세요.'); }
}
function showLongPassPreview() {
  let ov = document.getElementById('longPassPreviewOverlay');
  if (!ov) { ov = document.createElement('div'); ov.id = 'longPassPreviewOverlay'; ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:12px;'; document.body.appendChild(ov); }
  ov.innerHTML = `<div style="width:100%;max-width:28rem;max-height:92vh;overflow-y:auto;border-radius:16px;background:#0f172a;border:1px solid #334155;padding:12px;" class="space-y-3">
    <p class="text-sm font-black text-white">🎫 시즌권 자동 분할 미리보기</p>
    <p class="text-[11px] text-slate-400">이름과 앞/뒷면이 맞는지 확인한 뒤 저장해 주세요. 기존 시즌권 사진은 새 사진으로 바뀝니다.</p>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">${pendingLongPassSlices.map(s => `<div class="space-y-0.5"><img src="${s.src}" style="width:100%;aspect-ratio:5/8;object-fit:contain;background:#000;border-radius:4px;" /><p class="text-[10px] font-black text-center ${s.side === 'front' ? 'text-sky-400' : 'text-emerald-400'}">${s.member} ${s.side === 'front' ? '앞' : '뒤'}</p></div>`).join('')}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><button type="button" onclick="closeLongPassPreview()" style="padding:10px;border-radius:12px;background:#334155;color:#e2e8f0;font-weight:900;font-size:12px;">취소</button><button type="button" onclick="applyLongPassSlices()" style="padding:10px;border-radius:12px;background:#0ea5e9;color:#020617;font-weight:900;font-size:12px;">✅ 프로필에 저장</button></div></div>`;
  ov.classList.remove('hidden');
}
function closeLongPassPreview() { pendingLongPassSlices = null; const ov = document.getElementById('longPassPreviewOverlay'); if (ov) ov.remove(); }
function applyLongPassSlices() {
  if (!pendingLongPassSlices) return;
  pendingLongPassSlices.forEach(s => { const p = state.profiles[s.member]; if (!p) return; if (s.side === 'front') p.passCardPhoto = s.src; else p.passCardBackPhoto = s.src; });
  const n = pendingLongPassSlices.length; closeLongPassPreview();
  saveState(); renderHomeDashboard(); if (!document.getElementById('profileModal').classList.contains('hidden')) renderProfileModalContent();
  showToast(`🎫 가족 시즌권 ${n}장(앞/뒷면)이 프로필에 저장되었습니다!`);
}

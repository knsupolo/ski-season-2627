/* =========================================================================
   스키 시즌 정복 v7.2 (2026-12-30) 폰 중심 화면 스타일
   - 운용샘이 고른 시안 3종: 야간 슬로프(night, 기본) · 설원 화이트(snow) · 눈사람 스티커북(sticker)
     + 예전 화면(classic)으로 언제든 되돌리기
   - 설정 > 맨 위 '화면 스타일'에서 바꿈. 고른 값은 이 기기에만 저장(SKIN_KEY). 기록 데이터와 따로.
   - 기록은 예전과 똑같은 방식으로 저장: 새 '기록 쓰기' 화면은 예전 기록 폼에 값을 채워 넣고
     app.js의 saveVisitDiary()를 그대로 부름. 슬로프 탄 횟수만 기록에 slopeRuns로 덧붙임(예전 화면은 무시함).
   - 같은 날짜 기록이 이미 있으면 새로 쓰지 않고 그 기록을 이어서 고침(덮어써서 지워지는 일 없게).
   - 이 파일과 skin.css를 index.html에서 빼면 예전 화면 그대로 돌아감.
   ========================================================================= */
(function () {
  'use strict';
  var SKIN_KEY = 'VIVALDI_2627_SKIN_V1';
  var SKINS = [
    { id: 'night', name: '야간 슬로프', desc: '어두운 남색 · 큰 숫자', bg: '#0B1220', fg: '#C8F43C' },
    { id: 'snow', name: '설원 화이트', desc: '밝은 바탕 · 햇빛에 잘 보임', bg: '#F3F7FB', fg: '#0B5CD5' },
    { id: 'sticker', name: '눈사람 스티커북', desc: '크림색 · 캐릭터', bg: '#FFF8EE', fg: '#FF7A45' },
    { id: 'classic', name: '예전 화면', desc: '작은 글씨 · 색 테마 10종', bg: '#0f172a', fg: '#38bdf8' }
  ];
  var PEOPLE_COLORS = ['#3B82F6', '#F97316', '#10B981', '#EC4899', '#8B5CF6', '#EAB308'];

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function getSkin() { var s = lsGet(SKIN_KEY); return SKINS.some(function (x) { return x.id === s; }) ? s : 'night'; }
  function isOn() { return getSkin() !== 'classic'; }
  function esc(s) { return (typeof escapeHtmlText === 'function') ? escapeHtmlText(s) : String(s || ''); }
  function $(id) { return document.getElementById(id); }

  // ---------- 아이콘 (선 그림) ----------
  var P = {
    home: '<path d="M3 11l9-7 9 7"></path><path d="M5 10v10h14V10"></path>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M3 10h18M8 3v4M16 3v4"></path>',
    plus: '<path d="M12 5v14M5 12h14"></path>', minus: '<path d="M5 12h14"></path>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"></path><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"></path>',
    ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"></path><path d="M14 6v12"></path>',
    ski: '<path d="M4 20l16-6"></path><circle cx="15" cy="5" r="2"></circle><path d="M9 12l3-4 3 3 3 1M12 8l-2 6"></path>',
    oceanworld: '<path d="M2 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"></path><path d="M2 19c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"></path><path d="M9 11V5a2 2 0 0 1 4 0"></path>',
    snowyland: '<path d="M3 15h15a3 3 0 0 0 3-3"></path><path d="M6 15v3M15 15v3M3 18h16"></path><circle cx="11" cy="7" r="2"></circle><path d="M8 13l3-3 3 3"></path>',
    cablecar: '<path d="M2 4l20 4"></path><path d="M12 6v4"></path><rect x="7" y="10" width="10" height="9" rx="2"></rect><path d="M7 14h10"></path>',
    compass: '<circle cx="12" cy="12" r="9"></circle><path d="M15.5 8.5l-2 5-5 2 2-5z"></path>',
    cloudsnow: '<path d="M7 15a4 4 0 1 1 1-7.9A5 5 0 0 1 18 9a3 3 0 0 1 0 6z"></path><path d="M9 19h.01M12 21h.01M15 19h.01"></path>',
    sun: '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle>',
    clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path>',
    gear: '<circle cx="12" cy="12" r="3"></circle><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"></path>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path>',
    check: '<path d="M5 12l5 5 9-10"></path>', chev: '<path d="M9 6l6 6-6 6"></path>', back: '<path d="M15 6l-6 6 6 6"></path>',
    id: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="9" cy="11" r="2.5"></circle><path d="M5.5 17a3.5 3.5 0 0 1 7 0M15 10h3M15 14h3"></path>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"></path><path d="M9 4v14M15 6v14"></path>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"></rect><path d="M16 10l5-3v10l-5-3z"></path>',
    car: '<path d="M5 16V11l2-5h10l2 5v5"></path><path d="M3 16h18v3H3z"></path><circle cx="7.5" cy="16" r="1.5"></circle><circle cx="16.5" cy="16" r="1.5"></circle>',
    store: '<path d="M4 9l1-5h14l1 5"></path><path d="M4 9h16v11H4zM9 20v-6h6v6"></path>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"></path>',
    save: '<path d="M5 3h11l3 3v15H5z"></path><path d="M8 3v5h7V3M8 21v-7h8v7"></path>',
    user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21a8 8 0 0 1 16 0"></path>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"></path><path d="M10 20a2 2 0 0 0 4 0"></path>',
    mountain: '<path d="M2 20l7-12 4 6 3-4 6 10z"></path>'
  };
  function I(n, sz, sw) { return '<svg aria-hidden="true" width="' + (sz || 24) + '" height="' + (sz || 24) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + (P[n] || '') + '</svg>'; }
  var MASCOT = function (s) {
    return '<svg role="img" aria-label="눈사람 친구 눈뭉이" width="' + s + '" height="' + s + '" viewBox="0 0 120 120" style="flex-shrink:0">' +
      '<ellipse cx="60" cy="112" rx="34" ry="6" fill="#000" opacity=".08"></ellipse><circle cx="60" cy="78" r="34" fill="#fff" stroke="#2B3A55" stroke-width="3"></circle>' +
      '<circle cx="60" cy="38" r="26" fill="#fff" stroke="#2B3A55" stroke-width="3"></circle><path d="M36 30 Q60 4 84 30 Z" fill="#FF8A5B" stroke="#2B3A55" stroke-width="3" stroke-linejoin="round"></path>' +
      '<circle cx="60" cy="10" r="6" fill="#FFD84D" stroke="#2B3A55" stroke-width="3"></circle><rect x="38" y="30" width="44" height="16" rx="8" fill="#7CC7FF" stroke="#2B3A55" stroke-width="3"></rect>' +
      '<circle cx="50" cy="38" r="3" fill="#2B3A55"></circle><circle cx="70" cy="38" r="3" fill="#2B3A55"></circle><path d="M52 52 Q60 58 68 52" fill="none" stroke="#2B3A55" stroke-width="3" stroke-linecap="round"></path>' +
      '<circle cx="44" cy="52" r="4" fill="#FFB3C7"></circle><circle cx="76" cy="52" r="4" fill="#FFB3C7"></circle><path d="M34 64 Q60 74 86 64 L86 72 Q60 82 34 72 Z" fill="#FF8A5B" stroke="#2B3A55" stroke-width="3" stroke-linejoin="round"></path>' +
      '<circle cx="60" cy="88" r="3.5" fill="#2B3A55"></circle><circle cx="60" cy="100" r="3.5" fill="#2B3A55"></circle></svg>';
  };

  // ---------- 데이터 읽기 (읽기만, 고치지 않음) ----------
  function dayInfo() {
    var d = getActiveData();
    var open = new Date((d.openingDate || '2026-11-27') + 'T00:00:00'), close = new Date((d.closingDate || '2027-03-01') + 'T00:00:00');
    var n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    return { since: Math.round((t - open) / 86400000) + 1, toClose: Math.round((close - t) / 86400000), today: t };
  }
  function members() { return getAllMembersList(); }
  var ACT_NAME = { ski: '스키', oceanworld: '오션월드', snowyland: '스노위랜드', cablecar: '케이블카' };
  function actName(a) { return ACT_NAME[a.id] || a.shortLabel; }
  function memberColor(m) { if (m === '엄마') return '#10B981'; var i = members().indexOf(m); return PEOPLE_COLORS[(i < 0 ? 0 : i) % PEOPLE_COLORS.length]; }
  function face(m, sz) {
    var prof = (state.profiles && state.profiles[m]) || {};
    var ch = m === '아빠' ? '빠' : m === '엄마' ? '엄' : (/째$/.test(m) ? m.charAt(0) : m.slice(-1));   // 첫째→첫, 하민→민
    var inner = prof.avatarPhoto ? '<img src="' + prof.avatarPhoto + '" alt="">' : esc(ch);
    return '<span class="sk-face" style="background:' + memberColor(m) + (sz ? ';width:' + sz + 'px;height:' + sz + 'px;border-radius:' + (sz / 2) + 'px;font-size:' + Math.round(sz * .36) + 'px' : '') + '">' + inner + '</span>';
  }
  function slopeBase(s) { return String(s || '').replace(/\(.*\)/, '').trim(); }
  function runsOf(entry) {
    var out = {};
    if (entry && entry.slopeRuns && typeof entry.slopeRuns === 'object') { Object.keys(entry.slopeRuns).forEach(function (k) { var v = Number(entry.slopeRuns[k]) || 0; if (v > 0) out[k] = v; }); }
    else (entry && entry.slopes || []).forEach(function (s) { out[s] = (out[s] || 0) + 1; });
    return out;
  }
  function seasonNumbers() {
    var d = getActiveData(), all = calcMemberActivityStats(d, '아빠');
    var visits = getCompletedVisitDatesForMember(d, 'ALL').size, runs = 0, slopeTally = {};
    (d.diaries || []).forEach(function (e) { var r = runsOf(e); Object.keys(r).forEach(function (k) { runs += r[k]; var b = slopeBase(k); slopeTally[b] = (slopeTally[b] || 0) + r[k]; }); });
    var months = {};
    getCompletedVisitDatesForMember(d, 'ALL').forEach(function (dt) { var m = dt.slice(0, 7); months[m] = (months[m] || 0) + 1; });
    return { visits: visits, hours: all.totalHours, actHours: all.actHours, actDates: all.actDates, runs: runs, slopeTally: slopeTally, months: months };
  }
  function seasonMonths() {
    var d = getActiveData(), a = (d.openingDate || '2026-11-27').slice(0, 7), b = (d.closingDate || '2027-03-01').slice(0, 7), out = [], y = +a.slice(0, 4), m = +a.slice(5, 7);
    for (var i = 0; i < 8; i++) { var k = y + '-' + String(m).padStart(2, '0'); out.push(k); if (k >= b) break; m++; if (m > 12) { m = 1; y++; } }
    return out;
  }
  function badgeTotal(member) {
    var d = getActiveData(), visits = getCompletedVisitDatesForMember(d, member).size, st = calcMemberActivityStats(d, member);
    var allSlopes = st.memberDiaries.flatMap(function (x) { return x.slopes || []; });
    var cc = (state.charBadgeCounts || {})[member] || {}, ms = (state.manualSlopeBadgeCounts || {})[member] || {}, total = 0;
    getBadgesForMember(member).forEach(function (b) {
      var c = 0;
      if (b.type === 'milestone') c = visits >= b.target ? 1 : 0;
      else if (b.type === 'activity_milestone') c = ((st.actDates[b.actId] && st.actDates[b.actId].size) || 0) >= b.target ? 1 : 0;
      else if (b.type === 'combo_ski_ocean') c = st.comboSkiOceanDays >= b.target ? 1 : 0;
      else if (b.type === 'all_activities') c = st.distinctActCount >= b.target ? 1 : 0;
      else if (b.type === 'slope_count') c = allSlopes.filter(function (s) { return s.indexOf(b.keyword) >= 0; }).length + (ms[b.id] || 0);
      else if (b.type === 'char_count') c = cc[b.id] || 0;
      total += c;
    });
    return { visits: visits, hours: st.totalHours, badges: total };
  }
  function nextTrip() {
    var d = getActiveData();
    var list = Object.entries(d.schedules || {}).filter(function (e) { return e[0] >= todayIsoGlobal && e[1] && e[1].status !== 'done'; }).sort(function (a, b) { return a[0].localeCompare(b[0]); });
    if (!list.length) return null;
    var dt = new Date(list[0][0] + 'T00:00:00'), names = ['일', '월', '화', '수', '목', '금', '토'];
    var info0 = list[0][1];
    if (info0.tripId && typeof getTripDates === 'function') {
      var td = getTripDates(d, info0.tripId).filter(function (x) { return x >= list[0][0]; });
      if (td.length > 1) {
        var actsAll = []; td.forEach(function (x) { ((d.schedules[x] || {}).activities || ['ski']).forEach(function (a) { if (actsAll.indexOf(a) < 0) actsAll.push(a); }); });
        var dd0 = Math.round((dt - dayInfo().today) / 86400000);
        return { label: shortDateLabel(td[0]).replace(' ', '') + ' ~ ' + shortDateLabel(td[td.length - 1]).replace(' ', ''), acts: getTripLenLabel(td.length) + ' · ' + actsAll.map(function (a) { return ACT_NAME[a] || getActivityMeta(a).shortLabel; }).join('+'), dd: dd0 <= 0 ? '여행 중' : 'D-' + dd0 };
      }
    }
    var acts = (list[0][1].activities && list[0][1].activities.length ? list[0][1].activities : ['ski']).map(function (a) { return ACT_NAME[a] || getActivityMeta(a).shortLabel; }).join('+');
    var dd = Math.round((dt - dayInfo().today) / 86400000);
    return { label: (dt.getMonth() + 1) + '/' + dt.getDate() + ' (' + names[dt.getDay()] + ')', acts: acts, dd: dd === 0 ? '오늘' : 'D-' + dd };
  }
  function weather() {
    var w = state.weatherCache && state.weatherCache.daily; if (!w || !w.time) return null;
    var word = function (c, s) { return s >= 1 ? '눈' : [71, 73, 75, 77, 85, 86].indexOf(c) >= 0 ? '눈' : [51, 53, 55, 61, 63, 65, 80, 81, 82].indexOf(c) >= 0 ? '비' : [1, 2, 3].indexOf(c) >= 0 ? '구름' : '맑음'; };
    var day = function (i) { return { min: Math.round(w.temperature_2m_min[i]), max: Math.round(w.temperature_2m_max[i]), w: word(w.weathercode[i], w.snowfall_sum[i]), snow: w.snowfall_sum[i] }; };
    return { t: day(0), n: w.time.length > 1 ? day(1) : null };
  }

  // ---------- 머리말 ----------
  function renderHeader() {
    if (!ensureDom()) return;
    var d = getActiveData(), di = dayInfo(), resort = getCurrentResort(), dirty = (typeof isDirty === 'function') && isDirty();
    var sk = getSkin();
    $('skinHeader').innerHTML = '<div class="sk-inner">' +
      '<button type="button" onclick="editSeasonTitlePrompt()" style="flex:1;min-width:0;border:0;background:transparent;padding:0;text-align:left;color:inherit">' +
      (sk === 'night' ? '<p style="font-size:14px;font-weight:800;color:var(--sk-accent)">' + esc(resort.shortName) + ' · 시즌 ' + Math.max(0, di.since) + '일째</p>' : '') +
      '<h1 class="sk-head sk-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(d.seasonLabel || '스키 시즌 정복') + '</h1>' +
      (sk !== 'night' ? '<p class="sk-sub" style="font-size:15px;font-weight:700">' + esc(resort.shortName) + ' · 시즌 ' + Math.max(0, di.since) + '일째</p>' : '') + '</button>' +
      '<button type="button" id="skinSaveBtn" onclick="manualForceSyncNow()" class="sk-save' + (dirty ? ' dirty' : '') + '" aria-label="지금 서버에 저장">' + (dirty ? I('save', 18) + '저장' : I('check', 18, 3) + '저장됨') + '</button>' +
      '<button type="button" onclick="lockAppImmediately()" class="sk-iconbtn sk-ghost" aria-label="화면 잠그기">' + I('lock', 22) + '</button>' +
      '<button type="button" onclick="openSettingsModal()" class="sk-iconbtn sk-ghost" aria-label="설정">' + I('gear', 24) + '</button>' +
      '</div>';
  }

  // ---------- 아래 탭 ----------
  var TABS = [['home', 'home', '홈'], ['ops', 'compass', '날씨'], ['gear', 'cal', '일정'], ['benefits', 'ticket', '혜택'], ['growth', 'trophy', '성장']];
  function renderNav() {
    if (!ensureDom()) return;
    var cur = state.currentTab || 'home', sk = getSkin();
    var tab = function (t) { return '<button type="button" onclick="switchMainTab(\'' + t[0] + '\')" class="sk-tab' + (cur === t[0] ? ' on' : '') + '"' + (cur === t[0] ? ' aria-current="page"' : '') + '><span class="sk-tabico">' + I(t[1], 26) + '</span><span>' + t[2] + '</span></button>'; };
    var html;
    if (sk === 'night') {
      html = '<div class="sk-navwrap"><nav class="sk-navgrid" aria-label="화면 바꾸기">' + TABS.map(tab).join('') + '</nav>' +
        '<button type="button" onclick="skinOpenRecord()" class="sk-fab" aria-label="오늘 기록 쓰기">' + I('plus', 36, 2.8) + '</button></div>';
    } else {
      html = '<nav class="sk-navgrid" aria-label="화면 바꾸기">' + TABS.slice(0, 3).map(tab).join('') +
        '<button type="button" onclick="skinOpenRecord()" class="sk-fab" aria-label="오늘 기록 쓰기"><span class="sk-fabdot">' + I('plus', 32, 2.8) + '</span><span>기록</span></button>' +
        TABS.slice(3).map(tab).join('') + '</nav>';
    }
    $('skinNav').innerHTML = html;
  }

  // ---------- 첫 화면 ----------
  function quickLinks() {
    var L = [['tel:033-439-8490', 'phone', '매표소'], ['tel:1588-4888', 'phone', '리조트'], ['tel:033-439-7022', 'phone', '오션월드'], ['tel:033-439-8585', 'phone', '스노위'],
      ['js:openB1MallModal()', 'store', 'B1지하몰'], ['https://www.sonohotelsresorts.com/skiboard/guidemap', 'map', '지도'], ['https://www.sonohotelsresorts.com/skiboard/status', 'video', '캠·운영'], ['js:openVehicleModal()', 'car', '차량']];
    return '<div class="sk-linkrow" role="list" aria-label="전화·바로가기">' + L.map(function (l) {
      var inner = '<span class="sk-acc" style="display:flex">' + I(l[1], 16) + '</span><span>' + l[2] + '</span>';
      if (l[0].indexOf('js:') === 0) return '<button type="button" role="listitem" onclick="' + l[0].slice(3) + '" class="sk-linkpill">' + inner + '</button>';
      return '<a role="listitem" class="sk-linkpill" href="' + l[0] + '"' + (l[0].indexOf('http') === 0 ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + inner + '</a>';
    }).join('') + '</div>';
  }
  function passState(m) {
    var prof = (state.profiles && state.profiles[m]) || {}, f = !!prof.passCardPhoto, b = !!prof.passCardBackPhoto;
    return f && b ? ['앞·뒤 등록됨', 'var(--sk-ok)'] : (f || b ? ['한쪽만 등록', '#F5C451'] : ['사진 넣기', 'var(--sk-sub)']);
  }
  function passRow() {
    var ms = members(), comps = (typeof COMPANION_IDS !== 'undefined') ? COMPANION_IDS : [];
    var card = function (m) { var st = passState(m);
      return '<button type="button" onclick="quickOpenMemberPass(\'' + esc(m) + '\')" class="sk-passcard" aria-label="' + esc(m) + ' 시즌패스 크게 보기">' + face(m, 76) + '<span style="font-size:20px;font-weight:900">' + esc(m) + '</span><span style="font-size:13px;font-weight:800;color:' + st[1] + '">' + st[0] + '</span></button>'; };
    var wide = function (m) { var st = passState(m);
      return '<button type="button" onclick="quickOpenMemberPass(\'' + esc(m) + '\')" class="sk-passwide" aria-label="' + esc(m) + ' 시즌패스 크게 보기">' + face(m, 44) + '<span style="font-size:18px;font-weight:900">' + esc(m) + '</span><span style="flex:1"></span><span style="font-size:13px;font-weight:800;color:' + st[1] + '">' + st[0] + '</span></button>'; };
    return '<div class="sk-card" style="padding:14px 16px;display:flex;flex-direction:column;gap:10px"><div class="sk-row" style="justify-content:space-between"><p class="sk-label" style="display:flex;align-items:center;gap:8px"><span class="sk-acc">' + I('id', 24) + '</span>시즌패스</p>' +
      '<button type="button" onclick="openProfileModal(\'아빠\')" class="sk-ghost" style="height:40px;padding:0 12px;font-size:14px;font-weight:800">프로필 고치기</button></div>' +
      '<div class="sk-grid2" style="gap:8px">' + ms.map(card).join('') + '</div>' + comps.map(wide).join('') + '</div>';
  }
  function noticeCard() {
    var n = (state.homeNotices || []).find(function (x) { return x.pinned; }) || (state.homeNotices || [])[0];
    if (!n) return '';
    return '<div class="sk-card" style="padding:14px 16px;display:flex;gap:10px;align-items:flex-start"><span class="sk-acc" style="margin-top:2px">' + I('bell', 22) + '</span><p style="font-size:16px;font-weight:700;line-height:1.5">' + esc(n.text) + '</p></div>';
  }
  function renderHome() {
    if (!ensureDom()) return;
    var sk = getSkin(), di = dayInfo(), s = seasonNumbers(), nt = nextTrip(), w = weather();
    var close = di.toClose > 0 ? 'D-' + di.toClose : (di.toClose === 0 ? '오늘 폐장' : '폐장');
    var tripTxt = nt ? nt.label : '일정 없음', tripSub = nt ? nt.acts + ' · ' + nt.dd : '달력에서 등록';
    var wTxt = w ? w.t.min + '° / ' + w.t.max + '° ' + w.t.w : '날씨 보기', wSub = w ? (w.n ? '내일 ' + w.n.min + '°/' + w.n.max + '° ' + w.n.w : '') : '작전·날씨에서 받기';
    var recordBtn = function (h, txt) { return '<button type="button" onclick="skinOpenRecord()" class="sk-primary sk-bigbtn" style="height:' + h + 'px">' + I('plus', 30, 2.8) + '<span class="' + (sk === 'sticker' ? 'sk-head' : '') + '">' + txt + '</span></button>'; };
    var html = '';
    if (sk === 'night') {
      html += '<div class="sk-card" style="padding:20px;background:var(--sk-hero)"><p class="sk-sub" style="font-size:16px;font-weight:700">폐장까지 남은 날</p>' +
        '<p style="font-size:80px;font-weight:900;line-height:1;color:var(--sk-accent);letter-spacing:-.04em">' + (di.toClose > 0 ? di.toClose : 0) + '<span style="font-size:28px;color:var(--sk-text)"> 일</span></p>' +
        '<div class="sk-grid3" style="margin-top:14px">' + [[s.visits + '회', '출격'], [s.hours + 'h', '총 시간'], [s.runs + '', '슬로프']].map(function (x) { return '<div><p style="font-size:28px;font-weight:900">' + x[0] + '</p><p class="sk-sub" style="font-size:14px;font-weight:700">' + x[1] + '</p></div>'; }).join('') + '</div></div>';
      html += recordBtn(68, '오늘 기록 쓰기');
      html += '<button type="button" onclick="switchMainTab(\'ops\')" class="sk-card" style="padding:16px 18px;display:flex;align-items:center;gap:14px;text-align:left;color:inherit;width:100%"><span class="sk-iconbtn" style="background:var(--sk-soft);color:#7DD3FC;width:52px;height:52px">' + I('cloudsnow', 30) + '</span><span style="flex:1"><span style="display:block;font-size:22px;font-weight:900">' + wTxt + '</span><span class="sk-sub" style="display:block;font-size:15px;font-weight:600">' + wSub + '</span></span>' + I('chev', 24) + '</button>';
      html += '<button type="button" onclick="switchMainTab(\'gear\')" class="sk-card" style="padding:16px 18px;display:flex;align-items:center;gap:14px;text-align:left;color:inherit;width:100%"><span class="sk-iconbtn sk-acc" style="background:var(--sk-soft);width:52px;height:52px">' + I('cal', 28) + '</span><span style="flex:1"><span class="sk-sub" style="display:block;font-size:15px;font-weight:700">다음 출격</span><span style="display:block;font-size:21px;font-weight:900">' + tripTxt + '</span><span class="sk-sub" style="display:block;font-size:15px">' + tripSub + '</span></span>' + I('chev', 24) + '</button>';
    } else if (sk === 'snow') {
      html += '<div class="sk-card" style="padding:18px 20px;display:flex;align-items:center;justify-content:space-between"><div><p class="sk-sub" style="font-size:15px;font-weight:700">폐장까지</p><p style="font-size:44px;font-weight:900;line-height:1.05;color:var(--sk-accent)">' + close + '</p></div>' +
        '<div style="text-align:right"><p class="sk-sub" style="font-size:15px;font-weight:700">이번 시즌 출격</p><p style="font-size:44px;font-weight:900;line-height:1.05">' + s.visits + '<span style="font-size:22px">회</span></p></div></div>';
      html += recordBtn(72, '오늘 출격 기록하기');
      html += '<div class="sk-grid2"><button type="button" onclick="switchMainTab(\'gear\')" class="sk-card" style="padding:16px;text-align:left;color:inherit"><span class="sk-sub" style="display:flex;align-items:center;gap:6px;font-size:15px;font-weight:700">' + I('cal', 20) + '다음 출격</span><span style="display:block;margin-top:8px;font-size:22px;font-weight:900">' + tripTxt + '</span><span class="sk-sub" style="display:block;margin-top:4px;font-size:15px">' + tripSub + '</span></button>' +
        '<button type="button" onclick="switchMainTab(\'ops\')" class="sk-card" style="padding:16px;text-align:left;color:inherit"><span class="sk-sub" style="display:flex;align-items:center;gap:6px;font-size:15px;font-weight:700">' + I('cloudsnow', 20) + '슬로프 날씨</span><span style="display:block;margin-top:8px;font-size:21px;font-weight:900">' + wTxt + '</span><span class="sk-sub" style="display:block;margin-top:4px;font-size:15px">' + wSub + '</span></button></div>';
    } else {
      html += '<div class="sk-card" style="padding:14px 16px;display:flex;align-items:center;gap:8px;background:var(--sk-hero)">' + MASCOT(100) +
        '<div style="flex:1;min-width:0"><p style="font-size:16px;font-weight:700">눈뭉이가 세고 있어요</p><p class="sk-head" style="font-size:32px;line-height:1.15">출격 ' + s.visits + '번!</p><p class="sk-sub" style="font-size:16px;font-weight:700;margin-top:4px">폐장까지 ' + (di.toClose > 0 ? di.toClose + '일 남았어요' : '시즌 끝!') + '</p></div></div>';
      html += recordBtn(74, '오늘 다녀온 거 쓰기');
      html += '<div class="sk-grid2"><button type="button" onclick="switchMainTab(\'gear\')" class="sk-card" style="padding:14px;text-align:left;color:inherit;background:#FFF4C2"><span style="display:flex;align-items:center;gap:6px;font-size:16px;font-weight:700">' + I('cal', 22, 2.4) + '다음 출격</span><span class="sk-head" style="display:block;margin-top:6px;font-size:22px">' + tripTxt + '</span><span class="sk-sub" style="display:block;font-size:15px;font-weight:700">' + tripSub + '</span></button>' +
        '<button type="button" onclick="switchMainTab(\'ops\')" class="sk-card" style="padding:14px;text-align:left;color:inherit;background:#E3F7EA"><span style="display:flex;align-items:center;gap:6px;font-size:16px;font-weight:700">' + I('cloudsnow', 22, 2.4) + '슬로프 날씨</span><span class="sk-head" style="display:block;margin-top:6px;font-size:21px">' + wTxt + '</span><span class="sk-sub" style="display:block;font-size:15px;font-weight:700">' + wSub + '</span></button></div>';
    }
    html += passRow() + noticeCard() + quickLinks();
    $('skinHome').innerHTML = '<div class="sk sk-stack" style="padding-top:4px">' + html + '</div>';
  }

  // ---------- 시즌 통계 (성장 탭 맨 위) ----------
  var statsMember = '아빠';
  function renderStats() {
    if (!ensureDom()) return;
    var sk = getSkin(), s = seasonNumbers(), ms = members();
    var maxH = Math.max(1, Math.max.apply(null, ACTIVITY_TYPES.map(function (a) { return s.actHours[a.id] || 0; })));
    var bars = ACTIVITY_TYPES.map(function (a) {
      var h = s.actHours[a.id] || 0;
      return '<div style="display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between;font-size:17px;font-weight:800"><span style="display:flex;align-items:center;gap:8px"><span class="sk-acc">' + I(a.id, 22) + '</span>' + esc(actName(a)) + ' <span class="sk-sub" style="font-size:14px;font-weight:600">' + ((s.actDates[a.id] && s.actDates[a.id].size) || 0) + '회</span></span><span>' + h + '시간</span></div><div class="sk-bar"><span style="width:' + Math.round(h / maxH * 100) + '%"></span></div></div>';
    }).join('');
    var top = Object.keys(s.slopeTally).sort(function (a, b) { return s.slopeTally[b] - s.slopeTally[a]; }).slice(0, 3);
    var topHtml = top.length ? top.map(function (k, i) { return '<div class="sk-row" style="min-height:52px;padding:6px 0;' + (i ? 'border-top:1px solid var(--sk-line)' : '') + '"><span class="sk-acc" style="width:28px;font-size:22px;font-weight:900">' + (i + 1) + '</span><span style="flex:1;font-size:18px;font-weight:800">' + esc(k) + '</span><span style="font-size:20px;font-weight:900">' + s.slopeTally[k] + '번</span></div>'; }).join('') : '<p class="sk-sub" style="font-size:16px">기록을 쓰면 많이 탄 슬로프가 여기 나와요.</p>';
    var html = '<div class="sk-grid3">' + [[s.visits, '출격'], [s.hours, '시간'], [s.runs, '슬로프']].map(function (x) { return '<div class="sk-card" style="padding:14px 8px;text-align:center"><p class="' + (sk === 'sticker' ? 'sk-head' : '') + '" style="font-size:32px;font-weight:900;color:var(--sk-accent)">' + x[0] + '</p><p class="sk-sub" style="font-size:15px;font-weight:700">' + x[1] + '</p></div>'; }).join('') + '</div>';
    if (sk === 'night') {
      var maxV = Math.max(1, Math.max.apply(null, ms.map(function (m) { return badgeTotal(m).visits; })));
      html += '<div class="sk-card" style="padding:16px 18px"><p class="sk-label" style="margin-bottom:12px">사람별 출격</p><div style="display:flex;justify-content:space-between;gap:4px">' + ms.map(function (m) {
        var b = badgeTotal(m), pct = Math.round(b.visits / maxV * 100);
        return '<button type="button" onclick="selectBadgeMember(\'' + esc(m) + '\')" style="border:0;background:transparent;color:inherit;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0"><span class="sk-ring" style="background:conic-gradient(' + memberColor(m) + ' ' + pct + '%,var(--sk-soft) 0)"><span>' + b.visits + '회</span></span><span style="font-size:15px;font-weight:800">' + esc(m) + '</span><span class="sk-sub" style="font-size:13px;font-weight:700">뱃지 ' + b.badges + '</span></button>';
      }).join('') + '</div></div>';
      var keys = seasonMonths(), maxM = Math.max(1, Math.max.apply(null, keys.map(function (k) { return s.months[k] || 0; }).concat([1])));
      if (keys.length) html += '<div class="sk-card" style="padding:16px 18px"><p class="sk-label" style="margin-bottom:10px">달별 출격</p><div style="display:flex;align-items:flex-end;gap:10px;height:150px">' + keys.map(function (k) { return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:15px;font-weight:800">' + (s.months[k] || '') + '</span><div style="width:30px;height:' + Math.max(6, Math.round((s.months[k] || 0) / maxM * 96)) + 'px;border-radius:8px;background:' + (s.months[k] ? 'var(--sk-accent)' : 'var(--sk-soft)') + '"></div><span class="sk-sub" style="font-size:14px;font-weight:700">' + Number(k.slice(5)) + '월</span></div>'; }).join('') + '</div></div>';
      html += '<div class="sk-card" style="padding:16px 18px;display:flex;flex-direction:column;gap:12px"><p class="sk-label">활동별 시간</p>' + bars + '</div>';
      html += '<div class="sk-card" style="padding:12px 18px"><p class="sk-label" style="margin:4px 0 6px">많이 탄 슬로프</p>' + topHtml + '</div>';
    } else if (sk === 'snow') {
      html += '<div class="sk-card" style="padding:16px 18px;display:flex;flex-direction:column;gap:12px"><p class="sk-label">활동별 시간</p>' + bars + '</div>';
      html += '<div class="sk-card" style="padding:6px 18px">' + ms.map(function (m, i) {
        var b = badgeTotal(m), lv = m === '아빠' ? '' : ((typeof SKILL_LEVELS !== 'undefined' && SKILL_LEVELS[(state.kidLevels[m] || 1) - 1]) ? SKILL_LEVELS[(state.kidLevels[m] || 1) - 1].name : '');
        return '<button type="button" onclick="selectBadgeMember(\'' + esc(m) + '\')" class="sk-row" style="width:100%;border:0;background:transparent;color:inherit;padding:10px 0;text-align:left;' + (i ? 'border-top:1px solid var(--sk-line)' : '') + '">' + face(m, 44).replace('class="sk-face"', 'class="sk-face" style="opacity:1"') + '<span style="flex:1;min-width:0"><span style="display:block;font-size:18px;font-weight:800">' + esc(m) + '</span><span class="sk-sub" style="display:block;font-size:15px">' + (lv ? esc(lv) + ' · ' : '') + '출격 ' + b.visits + '회 · ' + b.hours + '시간</span></span><span style="font-size:20px;font-weight:900">' + b.badges + '<span class="sk-sub" style="font-size:14px"> 뱃지</span></span></button>';
      }).join('') + '</div>';
      html += '<div class="sk-card" style="padding:12px 18px"><p class="sk-label" style="margin:4px 0 6px">많이 탄 슬로프</p>' + topHtml + '</div>';
    } else {
      if (ms.indexOf(statsMember) < 0) statsMember = ms[0];
      var b = badgeTotal(statsMember), lvIdx = statsMember === '아빠' ? -1 : (state.kidLevels[statsMember] || 1) - 1;
      var lvName = lvIdx >= 0 && SKILL_LEVELS[lvIdx] ? SKILL_LEVELS[lvIdx].name : '가족 대장';
      var nextAt = (Math.floor(b.badges / 5) + 1) * 5, pct = Math.round((b.badges % 5) / 5 * 100);
      html += '<div style="display:flex;gap:8px">' + ms.map(function (m) { return '<button type="button" onclick="skinStatsMember(\'' + esc(m) + '\')" class="sk-chip' + (m === statsMember ? ' on' : '') + '" style="flex:1;padding:0 4px;font-family:var(--sk-head);font-weight:400;font-size:17px">' + esc(m) + '</button>'; }).join('') + '</div>';
      html += '<div class="sk-card" style="padding:14px 16px;background:#E8F5FF;display:flex;gap:10px;align-items:center">' + MASCOT(76) + '<div style="flex:1;min-width:0"><p class="sk-head" style="font-size:22px">' + esc(statsMember) + ' · ' + esc(lvName) + '</p><p style="font-size:16px;font-weight:700;margin-top:2px">출격 ' + b.visits + '번 · ' + b.hours + '시간 · 스티커 ' + b.badges + '개</p><div class="sk-bar" style="margin-top:8px"><span style="width:' + pct + '%"></span></div><p class="sk-sub" style="font-size:14px;font-weight:700;margin-top:4px">다음 스티커 단계까지 ' + (nextAt - b.badges) + '개</p></div></div>';
      html += '<div class="sk-card" style="padding:16px 18px;display:flex;flex-direction:column;gap:12px"><p class="sk-label">뭐 하고 놀았나</p>' + bars + '</div>';
      html += '<div class="sk-card" style="padding:12px 18px"><p class="sk-label" style="margin:4px 0 6px">많이 탄 슬로프</p>' + topHtml + '</div>';
    }
    html += '<p class="sk-sub" style="font-size:15px;font-weight:700;text-align:center;padding:4px 0 2px">아래는 뱃지판과 지난 기록이에요</p>';
    $('skinStats').innerHTML = '<div class="sk sk-stack" style="margin-bottom:16px">' + html + '</div>';
  }
  window.skinStatsMember = function (m) { statsMember = m; renderStats(); };

  // ---------- 기록 쓰기 ----------
  var rec = null; // { date, acts:[], kids:[], runs:{}, arrive, depart, note, editId, original }
  function existingFor(date) { return (state.diaries || []).find(function (d) { return d.date === date; }) || null; }
  function loadRec(date, entry) {
    var kidIds = getKidIdsList();
    if (entry) {
      rec = { date: entry.date, acts: normalizeEntryActivities(entry).slice(), kids: (entry.members || []).filter(function (k) { return kidIds.indexOf(k) >= 0; }), runs: runsOf(entry),
        arrive: entry.arriveTime || '09:00', depart: entry.departSkiTime || '17:00', note: entry.note || '', editId: entry.id, original: entry, mom: (entry.companions || []).indexOf('엄마') >= 0 };
      pendingDiaryPhotos = Array.isArray(entry.photos) ? entry.photos.slice() : [];
    } else {
      rec = { date: date, acts: ['ski'], kids: kidIds.slice(), runs: {}, arrive: '09:00', depart: '17:00', note: '', editId: null, original: null, mom: !!(((state.schedules || {})[date] || {}).companions || []).length };
      pendingDiaryPhotos = [];
    }
  }
  window.skinOpenRecord = function (diaryId) {
    if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중에는 기록을 쓸 수 없어요.');
    var entry = diaryId ? (state.diaries || []).find(function (d) { return d.id === diaryId; }) : existingFor(todayIsoGlobal);
    loadRec(todayIsoGlobal, entry); rec.explicit = !!diaryId;
    $('skinRecordSheet').classList.remove('hidden'); document.body.style.overflow = 'hidden';
    renderRecord(); $('skinRecordSheet').scrollTop = 0;
  };
  window.skinCloseRecord = function () { $('skinRecordSheet').classList.add('hidden'); document.body.style.overflow = ''; rec = null; if (typeof cancelDiaryForm === 'function') cancelDiaryForm(); };
  // 날짜 바꾸기: 그날 기록이 있으면 불러와서 이어서 고침(덮어쓰기 막기).
  //   없으면 + 버튼으로 연 경우엔 새 기록으로 시작, 지난 기록 '수정'으로 연 경우엔 그 기록의 날짜만 옮김(예전 폼과 같음).
  window.skinRecDate = function (v) {
    if (!v || !rec) return; var e = existingFor(v), explicit = rec.explicit;
    if (e && e.id !== rec.editId) { loadRec(v, e); rec.explicit = explicit; showToast('그날 기록이 있어서 불러왔어요. 이어서 고치면 돼요.'); }
    else if (!e && rec.editId && !explicit) { loadRec(v, null); }
    else { rec.date = v; }
    renderRecord();
  };
  window.skinRecAct = function (id) { var i = rec.acts.indexOf(id); if (i >= 0) { if (rec.acts.length === 1) return showToast('활동을 하나는 골라 주세요.'); rec.acts.splice(i, 1); } else rec.acts.push(id); renderRecord(); };
  window.skinRecMom = function () { rec.mom = !rec.mom; renderRecord(); };
  window.skinRecKid = function (k) { var i = rec.kids.indexOf(k); if (i >= 0) rec.kids.splice(i, 1); else rec.kids.push(k); renderRecord(); };
  window.skinRecRun = function (slope, delta) { var v = Math.max(0, (rec.runs[slope] || 0) + delta); if (v) rec.runs[slope] = v; else delete rec.runs[slope]; renderRecord(); };
  window.skinRecField = function (k, v) { if (rec) rec[k] = v; if (k === 'arrive' || k === 'depart') { var t = $('skinRecHours'); if (t) t.textContent = '총 ' + calcHoursNumber(rec.arrive, rec.depart) + '시간'; } };
  window.skinRecPhoto = function () { var inp = $('diaryPhotoInput'); if (inp) inp.click(); };
  window.skinRecRemovePhoto = function (i) { pendingDiaryPhotos.splice(i, 1); renderRecord(); };
  function renderRecord() {
    if (!rec) return;
    var sk = getSkin(), kidsMeta = getKidsMetaList(), slopes = getCurrentResort().slopes || [];
    var lbl = function (t, small) { return '<p class="sk-label" style="margin-top:6px">' + t + (small ? ' <span class="sk-sub" style="font-size:15px;font-weight:600;font-family:var(--sk-font)">' + small + '</span>' : '') + '</p>'; };
    var html = '<div class="sk-row" style="margin-bottom:6px"><button type="button" onclick="skinCloseRecord()" class="sk-iconbtn sk-ghost" aria-label="닫기">' + I('back', 26) + '</button>' +
      '<h2 class="sk-head" style="flex:1;font-size:25px">' + (rec.editId ? '출격 기록 고치기' : (sk === 'sticker' ? '오늘 출격 일기' : '오늘 출격 기록')) + '</h2></div>';
    if (rec.editId) html += '<div class="sk-banner">' + esc(rec.date) + ' 기록을 이어서 고치는 중이에요. 저장해도 다른 날 기록은 그대로예요.</div>';
    html += '<label style="display:block"><span class="sk-sub" style="display:block;font-size:15px;font-weight:700;margin:4px 0 6px">다녀온 날짜</span><input type="date" class="sk-input" value="' + esc(rec.date) + '" onchange="skinRecDate(this.value)"></label>';
    html += lbl(sk === 'sticker' ? '1. 뭐 하고 놀았어?' : '무엇을 했나요?', '여러 개 골라도 돼요');
    html += '<div class="sk-grid2">' + ACTIVITY_TYPES.map(function (a) { var on = rec.acts.indexOf(a.id) >= 0; return '<button type="button" onclick="skinRecAct(\'' + a.id + '\')" aria-pressed="' + on + '" class="sk-acttile' + (on ? ' on' : '') + '">' + I(a.id, 32) + '<span>' + esc(actName(a)) + '</span></button>'; }).join('') + '</div>';
    html += lbl(sk === 'sticker' ? '2. 누구랑?' : '누구랑 갔나요?', '아빠는 늘 포함');
    html += '<div style="display:flex;justify-content:space-around;gap:6px;flex-wrap:wrap"><div class="sk-person on" aria-label="아빠 (늘 포함)"><span style="position:relative">' + face('아빠') + '<span class="sk-check">' + I('check', 14, 3) + '</span></span><span>아빠</span></div>' +
      '<button type="button" onclick="skinRecMom()" aria-pressed="' + !!rec.mom + '" class="sk-person' + (rec.mom ? ' on' : '') + '"><span style="position:relative">' + face('엄마') + '<span class="sk-check">' + I('check', 14, 3) + '</span></span><span>엄마</span></button>' +
      kidsMeta.map(function (k) { var on = rec.kids.indexOf(k.id) >= 0; return '<button type="button" onclick="skinRecKid(\'' + esc(k.id) + '\')" aria-pressed="' + on + '" class="sk-person' + (on ? ' on' : '') + '"><span style="position:relative">' + face(k.id) + '<span class="sk-check">' + I('check', 14, 3) + '</span></span><span>' + esc(k.id) + '</span></button>'; }).join('') + '</div>';
    if (rec.acts.indexOf('ski') >= 0) {
      html += lbl(sk === 'sticker' ? '3. 몇 번 탔어?' : '탄 슬로프', sk === 'night' ? '누를 때마다 +1' : '한 번 탈 때마다 +');
      if (sk === 'night') {
        html += '<div class="sk-grid2">' + slopes.map(function (s) { var c = rec.runs[s] || 0, nm = slopeBase(s), lv = (s.match(/\((.*)\)/) || ['', ''])[1];
          return '<div class="sk-slopetile' + (c ? ' has' : '') + '" style="padding:0"><button type="button" onclick="skinRecRun(\'' + esc(s) + '\',1)" aria-label="' + esc(nm) + ' 한 번 더" style="width:100%;min-height:78px;border:0;background:transparent;color:inherit;text-align:left;padding:10px 14px;border-radius:18px"><span style="display:block;font-size:19px;font-weight:900">' + esc(nm) + '</span><span style="display:block;font-size:14px;font-weight:700;opacity:.85">' + esc(lv) + (c ? ' · <b style="font-size:22px;font-weight:900">' + c + '</b>번' : ' · 누르면 +1') + '</span></button>' +
            (c ? '<button type="button" class="sk-minus" onclick="skinRecRun(\'' + esc(s) + '\',-1)" aria-label="' + esc(nm) + ' 한 번 빼기">' + I('minus', 22, 2.6) + '</button>' : '') + '</div>'; }).join('') + '</div>';
      } else {
        html += '<div class="sk-stack" style="gap:8px">' + slopes.map(function (s) { var c = rec.runs[s] || 0, nm = slopeBase(s), lv = (s.match(/\((.*)\)/) || ['', ''])[1];
          return '<div class="sk-slope' + (c ? ' has' : '') + '"><span style="font-size:18px;font-weight:800">' + esc(nm) + ' <span class="sk-sub" style="font-size:14px;font-weight:600">' + esc(lv) + '</span></span><span style="display:flex;align-items:center;gap:6px">' +
            '<button type="button" class="sk-step sk-ghost" onclick="skinRecRun(\'' + esc(s) + '\',-1)" aria-label="' + esc(nm) + ' 한 번 빼기">' + I('minus', 24) + '</button><span class="sk-count">' + c + '</span>' +
            '<button type="button" class="sk-step sk-primary" style="border-radius:14px" onclick="skinRecRun(\'' + esc(s) + '\',1)" aria-label="' + esc(nm) + ' 한 번 더">' + I('plus', 24, 2.6) + '</button></span></div>'; }).join('') + '</div>';
      }
    }
    html += lbl('시간', '');
    html += '<div class="sk-grid2"><label><span class="sk-sub" style="display:block;font-size:15px;font-weight:700;margin-bottom:6px">도착</span><input type="time" class="sk-input" value="' + esc(rec.arrive) + '" onchange="skinRecField(\'arrive\',this.value)"></label>' +
      '<label><span class="sk-sub" style="display:block;font-size:15px;font-weight:700;margin-bottom:6px">출발</span><input type="time" class="sk-input" value="' + esc(rec.depart) + '" onchange="skinRecField(\'depart\',this.value)"></label></div>' +
      '<p id="skinRecHours" class="sk-acc" style="font-size:18px;font-weight:900;text-align:right">총 ' + calcHoursNumber(rec.arrive, rec.depart) + '시간</p>';
    html += lbl('사진·메모', '사진은 3장까지');
    html += (pendingDiaryPhotos.length ? '<div class="sk-photos">' + pendingDiaryPhotos.map(function (src, i) { return '<div style="position:relative"><img src="' + src + '" alt="기록 사진 ' + (i + 1) + '"><button type="button" onclick="skinRecRemovePhoto(' + i + ')" aria-label="사진 ' + (i + 1) + ' 빼기" style="position:absolute;top:4px;right:4px;width:36px;height:36px;border-radius:18px;border:0;background:rgba(0,0,0,.65);color:#fff;font-size:18px;font-weight:900">✕</button></div>'; }).join('') + '</div>' : '') +
      (pendingDiaryPhotos.length < 3 ? '<button type="button" onclick="skinRecPhoto()" class="sk-ghost" style="height:58px;width:100%;font-size:17px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:8px">' + I('camera', 26) + '사진 찍기·고르기</button>' : '') +
      '<textarea class="sk-input" rows="3" placeholder="오늘 슬로프 컨디션, 가족 이야기" oninput="skinRecField(\'note\',this.value)">' + esc(rec.note) + '</textarea>';
    html += '<p class="sk-sub" style="font-size:14px;text-align:center">열정·인성 뱃지는 성장 탭의 예전 기록 쓰기에서 줄 수 있어요.</p>';
    var bar = '<div class="sk-savebar"><div class="sk-in">' + (sk === 'sticker' ? MASCOT(70) : '') + '<button type="button" onclick="skinSaveRecord()" class="sk-primary sk-bigbtn">' + I('check', 28, 3) + (rec.editId ? '고친 내용 저장' : (sk === 'sticker' ? '일기 저장!' : '기록 저장')) + '</button></div></div>';
    $('skinRecordSheet').innerHTML = '<div class="sk sk-sheetin sk-stack">' + html + '</div>' + bar;
  }
  window.skinSaveRecord = function () {
    if (!rec) return;
    if (viewingArchiveIndex !== null) return showToast('과거 시즌 열람 중입니다.');
    var r = rec, slopes = Object.keys(r.runs).filter(function (k) { return r.runs[k] > 0; });
    // 1) 예전 기록 폼에 값 채우기 (저장은 예전 함수가 그대로 함)
    editingDiaryId = r.editId || null;
    $('diaryDate').value = r.date || todayIsoGlobal; $('diaryArriveTime').value = r.arrive || ''; $('diaryDepartSkiTime').value = r.depart || '';
    $('diaryNote').value = r.note || '';
    selectedDiaryActivities = r.acts.slice();
    renderDiaryActivityChips();
    var o = r.original, same = o && o.arriveTime === r.arrive && o.departSkiTime === r.depart && JSON.stringify(normalizeEntryActivities(o).slice().sort()) === JSON.stringify(r.acts.slice().sort());
    if (same) recalcDiaryActivityTimeSplit(getEntryActivityHoursMap(o)); // 활동·시간을 안 바꿨으면 예전 활동별 시간 그대로
    var kidsMeta = getKidsMetaList();
    document.querySelectorAll('.d-kid-chip').forEach(function (btn) { var km = kidsMeta.find(function (x) { return x.id === btn.dataset.kid; }), l = km ? km.label : btn.dataset.kid; if (r.kids.indexOf(btn.dataset.kid) >= 0) { btn.className = 'd-kid-chip touch-btn py-2 rounded-xl text-xs font-black bg-t-accent'; btn.textContent = l + ' ✓'; } else { btn.className = 'd-kid-chip touch-btn py-2 rounded-xl text-xs font-bold input-box text-t-muted'; btn.textContent = l; } });
    document.querySelectorAll('.slope-chip').forEach(function (btn) { var on = slopes.indexOf(btn.dataset.slope) >= 0; btn.classList.toggle('bg-t-accent', on); btn.classList.toggle('input-box', !on); });
    var photos = pendingDiaryPhotos.slice();
    // 2) 예전 저장 함수 그대로 (직전 상태 스냅샷도 이 안에서 남김)
    saveVisitDiary();
    // 3) 슬로프 탄 횟수만 덧붙임
    var saved = (state.diaries || []).find(function (d) { return d.date === r.date; });
    if (saved) {
      if (!saved.photos || !saved.photos.length) saved.photos = photos;
      if (slopes.length) { saved.slopeRuns = {}; slopes.forEach(function (k) { saved.slopeRuns[k] = r.runs[k]; }); } else delete saved.slopeRuns;
      saved.companions = r.mom ? ['엄마'] : [];
      if (state.schedules && state.schedules[r.date]) state.schedules[r.date].companions = saved.companions.slice();
      saveState(); renderAll();
    }
    $('skinRecordSheet').classList.add('hidden'); document.body.style.overflow = ''; rec = null;
  };

  // ---------- 설정: 화면 스타일 고르기 ----------
  function settingsBlock() {
    var cur = getSkin();
    return '<label class="text-[11px] font-black text-t-accent block">화면 스타일 (폰용 큰 글씨 · 이 기기에만 저장)</label>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">' + SKINS.map(function (s) {
        return '<button type="button" onclick="skinSet(\'' + s.id + '\')" class="sk-pick' + (cur === s.id ? ' on' : '') + '" style="background:' + s.bg + ';color:' + s.fg + ';border-color:' + s.fg + '"' + (cur === s.id ? ' aria-pressed="true"' : ' aria-pressed="false"') + '><span style="font-size:16px">' + s.name + (cur === s.id ? ' ✓' : '') + '</span><span style="font-size:13px;font-weight:700;opacity:.85">' + s.desc + '</span></button>';
      }).join('') + '</div><p class="text-[10px] text-t-muted">기록은 그대로예요. 바꾸기 전 상태를 스냅샷으로 남겨요. 색 테마 10종은 예전 화면에서만 써요.</p>';
  }
  function injectSettings() {
    var modal = $('settingsModal'); if (!modal) return;
    var box = $('skinSettingsBox');
    if (!box) {
      var panel = modal.firstElementChild; if (!panel) return;
      box = document.createElement('div'); box.id = 'skinSettingsBox'; box.className = 'p-3 rounded-xl sub-box space-y-2';
      var head = panel.firstElementChild; panel.insertBefore(box, head ? head.nextSibling : panel.firstChild);
    }
    box.innerHTML = settingsBlock();
  }
  window.skinSet = function (id) {
    if (getSkin() === id) return;
    try { pushAutoSnapshot('화면 스타일 바꾸기 전'); } catch (e) {}
    lsSet(SKIN_KEY, id); applySkin(); injectSettings();
    var s = SKINS.find(function (x) { return x.id === id; }); showToast('화면 스타일: ' + (s ? s.name : id));
  };

  // ---------- 붙이기 ----------
  function ensureDom() {
    var wrap = $('appMainWrapper'); if (!wrap) return false;
    if (!$('skinHeader')) { var h = document.createElement('div'); h.id = 'skinHeader'; h.className = 'sk sk-only'; wrap.insertBefore(h, wrap.firstChild); }
    if (!$('skinHome')) { var th = $('tab-home'); if (th) { var s = document.createElement('div'); s.id = 'skinHome'; s.className = 'sk-only'; th.insertBefore(s, th.firstChild); } }
    if (!$('skinStats')) { var tg = $('tab-growth'); if (tg) { var st = document.createElement('div'); st.id = 'skinStats'; st.className = 'sk-only md:col-span-2'; tg.insertBefore(st, tg.firstChild); } }
    if (!$('skinNav')) { var n = document.createElement('div'); n.id = 'skinNav'; n.className = 'sk sk-only sk-bottom-nav'; wrap.appendChild(n); }
    if (!$('skinRecordSheet')) { var r = document.createElement('div'); r.id = 'skinRecordSheet'; r.className = 'sk-only hidden'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', '출격 기록 쓰기'); document.body.appendChild(r); }
    return true;
  }
  function loadFonts() {
    if (getSkin() !== 'sticker' || $('skinFontLink')) return;
    var l = document.createElement('link'); l.id = 'skinFontLink'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Jua&family=Gowun+Dodum&display=swap'; document.head.appendChild(l);
  }
  function renderAll() {
    if (!isOn() || !ensureDom() || typeof state === 'undefined') return;
    try { renderHeader(); renderNav(); renderHome(); renderStats(); } catch (e) { console.warn('skin render', e); }
  }
  function applySkin() {
    var sk = getSkin();
    document.body.setAttribute('data-skin', sk);
    var meta = document.querySelector('meta[name="theme-color"]'); var s = SKINS.find(function (x) { return x.id === sk; });
    if (meta && s) meta.setAttribute('content', sk === 'classic' ? '#5ab4ff' : s.bg);
    if (sk === 'classic') { document.body.setAttribute('data-theme', state.uiTheme || 'navy'); return; }
    loadFonts(); renderAll();
  }
  window.skinApply = applySkin; window.skinRenderAll = renderAll;

  // 예전 함수 뒤에 새 화면도 같이 다시 그리기 (예전 동작은 그대로)
  function after(name, fn) {
    var orig = window[name]; if (typeof orig !== 'function') return;
    window[name] = function () { var r = orig.apply(this, arguments); try { fn.apply(this, arguments); } catch (e) { console.warn('skin', name, e); } return r; };
  }
  after('initRenderAll', function () { applySkin(); });
  after('renderHomeDashboard', function () { if (isOn()) { renderHome(); renderHeader(); } });
  after('renderGrowthAndBadges', function () { if (isOn()) renderStats(); });
  after('renderWeather', function () { if (isOn()) renderHome(); });
  after('renderCalendar', function () { if (isOn()) renderHome(); });
  after('refreshSaveBadge', function () { if (isOn() && $('skinHeader')) renderHeader(); });
  after('applyHeaderLabels', function () { if (isOn()) renderHeader(); });
  after('switchMainTab', function () { if (isOn()) renderNav(); });
  after('openSettingsModal', function () { injectSettings(); });
  after('renderPendingDiaryPhotos', function () { if (rec) renderRecord(); });
  // 지난 기록 '수정' 버튼: 새 화면에서는 새 기록 쓰기 화면으로 엶
  var origEdit = window.editVisitDiary;
  window.editVisitDiary = function (id) { if (isOn()) return window.skinOpenRecord(id); return origEdit.apply(this, arguments); };
  // 예전 색 테마 버튼을 눌러도 새 화면 색은 유지
  after('applyUiTheme', function () { if (isOn()) showToast('색 테마는 예전 화면에서 보여요. 지금은 ' + (SKINS.find(function (x) { return x.id === getSkin(); }) || {}).name + ' 화면이에요.'); });

  // 잠금 화면 전에도 고른 스타일 색으로 (기록은 잠금 풀린 뒤에 그림)
  document.body && document.body.setAttribute('data-skin', getSkin());
  document.addEventListener('DOMContentLoaded', function () { document.body.setAttribute('data-skin', getSkin()); loadFonts(); });
})();

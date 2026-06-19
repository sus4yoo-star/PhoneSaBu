/*
 * 폰사부 앱 로직 (app.js)
 * ⚡ Rapid Prototyper: 자가완결 MVP. 빌드 도구 없이 브라우저에서 바로 동작.
 * 🔐 Data Privacy: 보호자 정보는 localStorage(이 기기)에만 저장.
 */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var STORE_KEY = 'phonesabu.guardian';

  /* ---------- 탭 전환 ---------- */
  function showTab(name) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.remove('active'); });
    var screen = document.getElementById('screen-' + name);
    if (screen) screen.classList.add('active');
    document.querySelectorAll('.tabbar button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    if (name === 'guide') showGuideView('list');
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tabbar button').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });

  /* ---------- 1) 문자 검사 ---------- */
  var EMOJI = { danger: '🚨', warning: '⚠️', caution: '🤔', safe: '✅', empty: '🛡️' };

  function renderResult(res) {
    var result = $('#result');
    var banner = $('#result-banner');
    banner.className = 'result-banner level-' + (res.level === 'caution' ? 'caution' : res.level === 'empty' ? 'safe' : res.level);

    $('#result-emoji').textContent = EMOJI[res.level] || '🛡️';
    $('#result-label').textContent = res.level === 'danger' ? '위험! 사기일 가능성이 높아요'
      : res.level === 'warning' ? '주의하세요'
      : res.level === 'caution' ? '조금 조심하세요'
      : '특이사항 없음';
    $('#result-gauge').textContent = res.score > 0 ? '위험 점수 ' + res.score + ' / 100' : '';

    // 이유 목록
    var rbox = $('#reasons-box');
    if (res.reasons.length) {
      var html = '<h3>왜 이렇게 판단했나요?</h3>';
      res.reasons.forEach(function (r) {
        var cls = res.level === 'danger' ? 'danger' : '';
        html += '<div class="reason-item ' + cls + '"><span class="tag">' + r.tag + '</span><div>' + r.detail + '</div></div>';
      });
      rbox.innerHTML = html;
    } else {
      rbox.innerHTML = '';
    }

    // 행동 안내
    var abox = $('#advice-box');
    var ahtml = '<h3>👉 이렇게 하세요</h3><ul>';
    res.advice.forEach(function (a) { ahtml += '<li>' + a + '</li>'; });
    ahtml += '</ul>';
    abox.innerHTML = ahtml;

    result.classList.add('show');
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('#btn-analyze').addEventListener('click', function () {
    var text = $('#msg-input').value;
    if (!text.trim()) {
      alert('먼저 받은 문자를 붙여넣어 주세요.');
      return;
    }
    renderResult(window.PhoneSabu.analyze(text));
  });

  $('#btn-clear').addEventListener('click', function () {
    $('#msg-input').value = '';
    $('#result').classList.remove('show');
    $('#msg-input').focus();
  });

  $('#demo-link').addEventListener('click', function (e) {
    e.preventDefault();
    $('#msg-input').value = '[국제발신] 고객님의 택배가 주소불일치로 보관중입니다. 지금 즉시 확인하지 않으면 반송됩니다. 주소수정 ▶ http://bit.ly/kr-cj-3921 앱 설치 후 본인인증 바랍니다.';
    showTab('check');
    $('#btn-analyze').click();
  });

  // 결과를 가족에게 보여주기/보내기
  $('#btn-share-family').addEventListener('click', function () {
    var g = loadGuardian();
    var msg = '[폰사부] 의심되는 문자를 받았어요. 확인 좀 부탁해요.\n\n받은 내용:\n' + $('#msg-input').value;
    if (g && g.phone) {
      window.location.href = 'sms:' + g.phone + '?body=' + encodeURIComponent(msg);
    } else {
      alert('먼저 "가족연결" 탭에서 보호자를 등록하면, 결과를 바로 보낼 수 있어요.');
      showTab('family');
    }
  });

  /* ---------- 3) 가족 연결 ---------- */
  function loadGuardian() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); }
    catch (e) { return null; }
  }
  function refreshGuardianUI() {
    var g = loadGuardian();
    var status = $('#guardian-status');
    var actions = $('#guardian-actions');
    if (g && g.phone) {
      $('#guardian-name').value = g.name || '';
      $('#guardian-phone').value = g.phone;
      status.textContent = '✅ 보호자 등록됨: ' + (g.name || '보호자') + ' (' + g.phone + ')';
      status.classList.add('show');
      actions.style.display = 'block';
    } else {
      status.classList.remove('show');
      actions.style.display = 'none';
    }
  }
  $('#btn-save-guardian').addEventListener('click', function () {
    var name = $('#guardian-name').value.trim();
    var phone = $('#guardian-phone').value.trim();
    if (!phone) { alert('보호자 전화번호를 입력해 주세요.'); return; }
    localStorage.setItem(STORE_KEY, JSON.stringify({ name: name, phone: phone }));
    refreshGuardianUI();
    alert('저장했어요. 이제 위험할 때 한 번에 도움을 청할 수 있어요.');
  });
  $('#btn-call-guardian').addEventListener('click', function () {
    var g = loadGuardian();
    if (g && g.phone) window.location.href = 'tel:' + g.phone;
  });
  $('#btn-sms-guardian').addEventListener('click', function () {
    var g = loadGuardian();
    if (g && g.phone) {
      var msg = '[폰사부] 의심되는 문자/전화를 받았어요. 확인 좀 부탁해요.';
      window.location.href = 'sms:' + g.phone + '?body=' + encodeURIComponent(msg);
    }
  });

  /* ---------- 3) 폰 사용법 도우미 ---------- */
  var GUIDE_KEY = 'phonesabu.guides';

  function loadFamilyGuides() {
    try { return JSON.parse(localStorage.getItem(GUIDE_KEY) || '[]'); }
    catch (e) { return []; }
  }
  function saveFamilyGuides(list) {
    localStorage.setItem(GUIDE_KEY, JSON.stringify(list));
  }

  function showGuideView(which) {
    ['list', 'detail', 'add'].forEach(function (v) {
      $('#guide-' + v + '-view').style.display = (v === which) ? 'block' : 'none';
    });
    window.scrollTo(0, 0);
  }

  function openGuideDetail(title, steps) {
    $('#guide-detail-title').textContent = title;
    var ol = $('#guide-detail-steps');
    ol.innerHTML = '';
    steps.forEach(function (s) {
      var li = document.createElement('li');
      li.textContent = s;
      ol.appendChild(li);
    });
    showGuideView('detail');
  }

  // 내장 사용법 카테고리 + 항목 렌더링
  function renderGuideCategories() {
    var box = $('#guide-categories');
    box.innerHTML = '';
    (window.PhoneSabuGuides.data || []).forEach(function (cat) {
      var card = document.createElement('div');
      card.className = 'card';
      var html = '<h3>' + cat.icon + ' ' + cat.cat + '</h3>';
      box.appendChild(card);
      card.innerHTML = html;
      cat.items.forEach(function (item) {
        var b = document.createElement('button');
        b.className = 'guide-q';
        b.innerHTML = '<span>' + item.q + '</span><span class="arrow">›</span>';
        b.addEventListener('click', function () { openGuideDetail(item.q, item.steps); });
        card.appendChild(b);
      });
    });
  }

  // 가족이 적어준 사용법 렌더링
  function renderFamilyGuides() {
    var list = loadFamilyGuides();
    var wrap = $('#family-guide-card');
    var box = $('#family-guides');
    box.innerHTML = '';
    if (!list.length) { wrap.style.display = 'none'; return; }
    wrap.style.display = 'block';
    list.forEach(function (g, idx) {
      var row = document.createElement('div');
      row.className = 'family-guide-row';
      var b = document.createElement('button');
      b.className = 'guide-q';
      b.innerHTML = '<span>💛 ' + g.title + '</span><span class="arrow">›</span>';
      b.addEventListener('click', function () { openGuideDetail(g.title, g.steps); });
      var del = document.createElement('button');
      del.className = 'guide-del';
      del.textContent = '삭제';
      del.addEventListener('click', function () {
        if (confirm('"' + g.title + '" 사용법을 지울까요?')) {
          var arr = loadFamilyGuides();
          arr.splice(idx, 1);
          saveFamilyGuides(arr);
          renderFamilyGuides();
        }
      });
      row.appendChild(b);
      row.appendChild(del);
      box.appendChild(row);
    });
  }

  $('#btn-guide-back').addEventListener('click', function () { showGuideView('list'); });
  $('#btn-add-guide').addEventListener('click', function () {
    $('#new-guide-title').value = '';
    $('#new-guide-steps').value = '';
    showGuideView('add');
  });
  $('#btn-add-back').addEventListener('click', function () { showGuideView('list'); });
  $('#btn-save-guide').addEventListener('click', function () {
    var title = $('#new-guide-title').value.trim();
    var raw = $('#new-guide-steps').value.trim();
    if (!title) { alert('제목을 적어주세요.'); return; }
    var steps = raw.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!steps.length) { alert('단계를 한 줄에 하나씩 적어주세요.'); return; }
    var list = loadFamilyGuides();
    list.push({ title: title, steps: steps });
    saveFamilyGuides(list);
    renderFamilyGuides();
    showGuideView('list');
    alert('저장했어요. 부모님이 "사용법" 화면에서 바로 보실 수 있어요.');
  });

  /* ---------- 4) 교육 체크리스트 ---------- */
  var PROMISES = [
    '문자·전화 속 링크는 누르지 않는다.',
    '돈·계좌·비밀번호·인증번호는 누구에게도 알려주지 않는다.',
    '"급하다"고 재촉하면, 일단 멈추고 가족에게 묻는다.',
    '자녀가 "폰 고장났다"며 돈 요구하면, 끊고 내가 직접 전화한다.',
    '검찰·경찰·은행은 전화로 돈을 요구하지 않는다는 걸 기억한다.'
  ];
  function renderChecklist() {
    var box = $('#checklist');
    var done = JSON.parse(localStorage.getItem('phonesabu.checks') || '[]');
    box.innerHTML = '';
    PROMISES.forEach(function (p, i) {
      var label = document.createElement('label');
      label.className = 'check' + (done[i] ? ' done' : '');
      label.innerHTML = '<input type="checkbox" ' + (done[i] ? 'checked' : '') + '><span>' + (i + 1) + '. ' + p + '</span>';
      label.querySelector('input').addEventListener('change', function (e) {
        done[i] = e.target.checked;
        localStorage.setItem('phonesabu.checks', JSON.stringify(done));
        label.classList.toggle('done', e.target.checked);
      });
      box.appendChild(label);
    });
  }

  /* ---------- 초기화 ---------- */
  refreshGuardianUI();
  renderChecklist();
  renderGuideCategories();
  renderFamilyGuides();
  showGuideView('list');
})();

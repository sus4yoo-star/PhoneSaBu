/*
 * 폰사부 · 사기 문자 판별 엔진 (detector.js)
 *
 * 🔐 Data Privacy Officer 원칙: 이 엔진은 100% 브라우저 안에서만 동작합니다.
 *    입력한 문자는 어떤 서버로도 전송되지 않으며, 저장하지도 않습니다.
 *    (데이터 최소화 — "가지고 있지 않은 데이터가 가장 안전한 데이터")
 *
 * 🇰🇷 Korean Navigator 자문: 한국 시니어를 노리는 실제 스미싱/메신저피싱
 *    패턴을 기반으로 규칙을 구성했습니다.
 *
 * 사용법: const result = PhoneSabu.analyze(text)
 *   result = { score, level, levelLabel, reasons:[{tag, detail}], advice:[...] }
 */
(function (global) {
  'use strict';

  // 위험 신호 규칙 — 각 규칙은 정규식과 가중치, 사용자에게 보여줄 설명을 가집니다.
  // weight 합산 점수로 위험도를 산출합니다.
  var RULES = [
    // 1) 링크(URL) — 스미싱의 핵심. 단축 URL / 비공식 도메인일수록 위험.
    {
      tag: '의심 링크',
      weight: 30,
      test: function (t) {
        return /(https?:\/\/|www\.)\S+/i.test(t) || /\b[a-z0-9-]+\.(com|net|kr|co|info|xyz|top|click|link|me|cc|ru|cn)\b/i.test(t);
      },
      detail: '문자 안에 인터넷 주소(링크)가 있습니다. 공공기관·은행은 문자 링크로 앱 설치나 입력을 요구하지 않습니다.'
    },
    {
      tag: '단축 URL',
      weight: 15,
      test: function (t) { return /(bit\.ly|tinyurl|han\.gl|me2\.kr|buly\.kr|durl\.kr|\bvvd\.bz|t\.co|goo\.gl|\bis\.gd)/i.test(t); },
      detail: '주소를 짧게 줄인 링크입니다. 진짜 주소를 숨기는 데 자주 쓰입니다.'
    },
    // 2) 택배/배송 사칭
    {
      tag: '택배 사칭',
      weight: 22,
      test: function (t) { return /(택배|배송|운송장|송장|물품|주소지|반송|통관|관세|세관|미배달|배달\s*불가)/.test(t); },
      detail: '택배·배송을 사칭하는 문자입니다. 주소 확인을 핑계로 링크를 누르게 유도합니다.'
    },
    // 3) 공공기관/수사기관 사칭
    {
      tag: '기관 사칭',
      weight: 34,
      test: function (t) { return /(검찰|경찰|법원|금융감독원|금감원|국세청|건강보험|국민연금|수사|소환|영장|벌금|과태료|범죄\s*연루|명의\s*도용)/.test(t); },
      detail: '검찰·경찰·국세청 등 기관을 사칭합니다. 진짜 기관은 문자·전화로 돈이나 개인정보를 요구하지 않습니다.'
    },
    // 4) 카드/결제/미납
    {
      tag: '결제·미납',
      weight: 20,
      test: function (t) { return /(결제\s*완료|승인\s*완료|미납|연체|요금|카드\s*발급|해외\s*결제|구매\s*확정|\d{1,3}(,\d{3})*\s*원\s*(결제|승인|출금))/.test(t); },
      detail: '결제·미납을 알리며 불안하게 만듭니다. "본인이 아니면 클릭"으로 유도하는 전형적 수법입니다.'
    },
    // 5) 가족/자녀 사칭 (메신저 피싱)
    {
      tag: '가족 사칭',
      weight: 30,
      test: function (t) { return /(엄마|아빠|딸|아들).{0,12}(폰|핸드폰|휴대폰|액정).{0,12}(고장|깨|먹통|분실)|(나야|급해|문상|문화상품권|기프트|상품권\s*번호|대신\s*결제|인증\s*좀)/.test(t); },
      detail: '자녀·가족을 사칭해 "폰이 고장 났다"며 돈이나 상품권, 인증번호를 요구하는 메신저피싱입니다.'
    },
    // 6) 대출/정부지원금 미끼
    {
      tag: '대출·지원금 미끼',
      weight: 18,
      test: function (t) { return /(저금리|대환|대출\s*가능|한도\s*조회|정부\s*지원금|재난\s*지원|환급|당첨|무료\s*수령|특별\s*혜택)/.test(t); },
      detail: '낮은 금리 대출, 정부 지원금, 당첨 등으로 솔깃하게 만드는 미끼 문구입니다.'
    },
    // 7) 앱(APK) 설치 유도
    {
      tag: '앱 설치 유도',
      weight: 25,
      test: function (t) { return /(설치|다운로드|앱\s*받|\.apk|원격\s*제어|팀뷰어|애니데스크|anydesk|teamviewer)/i.test(t); },
      detail: '앱이나 원격제어 프로그램 설치를 유도합니다. 설치하면 휴대폰이 통째로 넘어갈 수 있습니다.'
    },
    // 8) 개인정보/계좌 요구
    {
      tag: '개인정보·계좌 요구',
      weight: 26,
      test: function (t) { return /(주민\s*등록\s*번호|주민번호|계좌\s*번호|비밀번호|보안\s*카드|OTP|인증\s*번호|카드\s*번호|이체|송금|입금)/i.test(t); },
      detail: '주민번호·계좌·비밀번호·인증번호를 요구합니다. 어떤 기관도 이런 정보를 문자로 묻지 않습니다.'
    },
    // 9) 긴급/협박성 압박
    {
      tag: '긴급·압박',
      weight: 14,
      test: function (t) { return /(지금\s*즉시|즉시\s*확인|오늘\s*안|마감\s*임박|24시간\s*이내|미\s*조치\s*시|법적\s*조치|불이익|차단됩니다|정지됩니다)/.test(t); },
      detail: '"지금 즉시", "안 하면 불이익" 처럼 시간을 압박합니다. 급하게 만들어 판단을 흐리는 수법입니다.'
    },
    // 10) 해외발신
    {
      tag: '해외발신',
      weight: 16,
      test: function (t) { return /(해외\s*발신|국제\s*발신|\+\d{1,3}\s?\d|발신\s*번호\s*표시\s*제한)/.test(t); },
      detail: '해외 또는 발신번호 표시제한입니다. 정상적인 국내 기관 문자는 이런 경우가 드뭅니다.'
    },
    // 11) 부고/청첩장 (모바일 초대장 위장)
    {
      tag: '부고·청첩장 위장',
      weight: 18,
      test: function (t) { return /(부고|訃告|상\s*당하|발인|빈소|청첩|모바일\s*초대장|돌잔치\s*초대)/.test(t); },
      detail: '부고·청첩장 모바일 초대장으로 위장한 링크입니다. 지인을 사칭해 링크를 누르게 합니다.'
    }
  ];

  function analyze(rawText) {
    var text = (rawText || '').toString();
    var reasons = [];
    var score = 0;

    if (text.trim().length === 0) {
      return { score: 0, level: 'empty', levelLabel: '내용 없음', reasons: [], advice: [] };
    }

    RULES.forEach(function (rule) {
      if (rule.test(text)) {
        score += rule.weight;
        reasons.push({ tag: rule.tag, detail: rule.detail });
      }
    });

    // 링크 + (택배/기관/결제/가족) 조합은 특히 위험 → 가산
    var hasLink = reasons.some(function (r) { return r.tag === '의심 링크' || r.tag === '단축 URL'; });
    var hasLure = reasons.some(function (r) {
      return ['택배 사칭', '기관 사칭', '결제·미납', '가족 사칭', '대출·지원금 미끼', '부고·청첩장 위장'].indexOf(r.tag) >= 0;
    });
    if (hasLink && hasLure) score += 15;

    score = Math.min(score, 100);

    var level, levelLabel;
    if (score >= 45) { level = 'danger'; levelLabel = '위험'; }
    else if (score >= 24) { level = 'warning'; levelLabel = '주의'; }
    else if (score > 0) { level = 'caution'; levelLabel = '약간 주의'; }
    else { level = 'safe'; levelLabel = '특이사항 없음'; }

    return { score: score, level: level, levelLabel: levelLabel, reasons: reasons, advice: adviceFor(level) };
  }

  // 위험도별 시니어용 행동 안내 (쉬운 말, 큰 단위 행동)
  function adviceFor(level) {
    if (level === 'danger') {
      return [
        '🚫 링크를 누르지 마세요. 절대 누르지 마세요.',
        '📞 가족(자녀)에게 이 문자를 그대로 보여주고 물어보세요.',
        '🛑 돈을 보내거나 번호·비밀번호를 알려주지 마세요.',
        '☎️ 헷갈리면 112(경찰) 또는 1332(금융감독원)에 전화해 확인하세요.'
      ];
    }
    if (level === 'warning' || level === 'caution') {
      return [
        '⚠️ 링크는 누르지 말고 잠시 멈추세요.',
        '👨‍👩‍👧 가족에게 한 번 물어보면 가장 안전합니다.',
        '🏢 진짜인지 궁금하면, 문자 속 번호 말고 공식 대표번호로 직접 전화하세요.'
      ];
    }
    return [
      '✅ 뚜렷한 사기 신호는 없습니다. 그래도 링크가 있으면 한 번 더 확인하세요.',
      '👨‍👩‍👧 조금이라도 이상하면 가족에게 물어보는 습관이 가장 좋습니다.'
    ];
  }

  global.PhoneSabu = { analyze: analyze, RULES: RULES };
})(typeof window !== 'undefined' ? window : this);

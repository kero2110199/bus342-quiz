(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* storage                                                             */
  /* ------------------------------------------------------------------ */
  var K = {
    bank: 'bus342.bank.v1',
    attempts: 'bus342.attempts.v1',
    mistakes: 'bus342.mistakes.v1'
  };
  var DEFAULT_TITLE = 'اختبار الابتكار وريادة الأعمال BUS 342';
  var MAX_ATTEMPTS = 40;

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return (v === null || v === undefined) ? fallback : v;
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { toast('مش قادر أحفظ في المتصفح. جرّب تقفل تبويبات تانية.', true); return false; }
  }

  function uid() { return 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  var bank = read(K.bank, null);
  if (!bank || !Array.isArray(bank.questions)) bank = { title: DEFAULT_TITLE, questions: [] };
  if (!bank.title) bank.title = DEFAULT_TITLE;
  bank.questions = bank.questions.filter(function (q) { return q && q.text; }).map(normalizeQuestion).filter(Boolean);

  var attempts = read(K.attempts, []);
  if (!Array.isArray(attempts)) attempts = [];
  var mistakes = read(K.mistakes, {});
  if (!mistakes || typeof mistakes !== 'object' || Array.isArray(mistakes)) mistakes = {};

  function persistBank() { write(K.bank, bank); }
  function persistAttempts() { write(K.attempts, attempts.slice(0, MAX_ATTEMPTS)); }
  function persistMistakes() { write(K.mistakes, mistakes); }

  /* ------------------------------------------------------------------ */
  /* helpers                                                             */
  /* ------------------------------------------------------------------ */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function shuffle(a) {
    var x = a.slice();
    for (var i = x.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = x[i]; x[i] = x[j]; x[j] = t;
    }
    return x;
  }
  function byId(id) {
    for (var i = 0; i < bank.questions.length; i++) if (bank.questions[i].id === id) return bank.questions[i];
    return null;
  }
  function titleHtml(t) {
    return esc(t).replace(/([A-Za-z0-9])\s+(\d)/g, '$1\u00A0$2');
  }
  function fmtDate(ts) {
    try {
      return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit'
      }).format(new Date(ts));
    } catch (e) { return new Date(ts).toLocaleString(); }
  }
  function fmtClock(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(s / 60); s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function tfAnswerText(v) { return v ? 'صح' : 'خطأ'; }
  function correctText(q) {
    if (q.type === 'tf') return tfAnswerText(q.answer);
    return (q.options && q.options[q.answer] != null) ? q.options[q.answer] : '—';
  }
  function chosenText(q, choice) {
    if (choice === undefined || choice === null) return 'مش متجاوب';
    if (q.type === 'tf') return tfAnswerText(choice);
    return (q.options && q.options[choice] != null) ? q.options[choice] : '—';
  }
  function normalizeQuestion(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var text = String(raw.text != null ? raw.text : (raw.q != null ? raw.q : (raw.question != null ? raw.question : ''))).trim();
    if (!text) return null;
    var explain = String(raw.explain != null ? raw.explain : (raw.explanation != null ? raw.explanation : '')).trim();
    var type = raw.type;
    var optsRaw = raw.options || raw.choices || null;
    if (!type) type = (optsRaw && optsRaw.length) ? 'mcq' : 'tf';
    type = String(type).toLowerCase();

    if (type === 'tf' || type === 'truefalse' || type === 'true-false' || type === 'boolean' || type === 'tfq') {
      var a = raw.answer != null ? raw.answer : raw.correct;
      var b;
      if (typeof a === 'string') {
        var t = a.trim().toLowerCase();
        b = (t === 'true' || t === 'صح' || t === 'صحيح' || t === '1' || t === 'yes' || t === 'نعم');
      } else { b = !!a; }
      return { id: raw.id || uid(), type: 'tf', text: text, answer: b, explain: explain };
    }

    var opts = [];
    if (optsRaw && optsRaw.length) {
      for (var i = 0; i < optsRaw.length; i++) {
        var o = optsRaw[i];
        var s = (typeof o === 'string') ? o : String((o && (o.text != null ? o.text : o.label)) != null ? (o.text != null ? o.text : o.label) : '');
        s = String(s).trim();
        if (s) opts.push(s);
      }
    }
    if (opts.length < 2) return null;
    var ans = raw.answer != null ? raw.answer : (raw.correct != null ? raw.correct : (raw.correctIndex != null ? raw.correctIndex : 0));
    if (typeof ans === 'string' && !/^-?\d+$/.test(ans.trim())) {
      var idx = -1;
      for (var j = 0; j < opts.length; j++) if (opts[j].trim() === ans.trim()) { idx = j; break; }
      if (idx < 0) {
        var letter = ans.trim().toUpperCase();
        if (letter.length === 1 && letter >= 'A' && letter <= 'Z') idx = letter.charCodeAt(0) - 65;
      }
      ans = idx >= 0 ? idx : 0;
    }
    ans = parseInt(ans, 10);
    if (isNaN(ans) || ans < 0 || ans >= opts.length) ans = 0;
    return { id: raw.id || uid(), type: 'mcq', text: text, options: opts, answer: ans, explain: explain };
  }

  /* ------------------------------------------------------------------ */
  /* state                                                               */
  /* ------------------------------------------------------------------ */
  var view = 'home';
  var session = null;      // {mode, ids, idx, answers:{id:choice}, startedAt}
  var bankQuery = '';
  var lastResult = null;   // attempt object shown on results screen
  var editingId = null;    // question being edited in sheet
  var editDraft = null;    // {type,text,options:[],answer,explain}

  var MODES = {
    full: { title: 'الاختبار كامل', hint: 'كل الأسئلة، اختياري وصح وخطأ' },
    mcq: { title: 'الاختياري بس', hint: 'أسئلة الاختيار من متعدد فقط' },
    tf: { title: 'الصح والخطأ بس', hint: 'أسئلة صح / خطأ فقط' },
    random20: { title: '20 سؤال عشوائي', hint: 'اختيار عشوائي من البنك كله' },
    mistakes: { title: 'راجع أخطائي', hint: 'الأسئلة اللي غلطت فيها ولسه محتاجة مراجعة' }
  };
  var MODE_ICON = { full: '◎', mcq: '☰', tf: '✓', random20: '⟳', mistakes: '✗' };

  function modeIds(mode) {
    var qs = bank.questions;
    if (mode === 'full') return qs.map(function (q) { return q.id; });
    if (mode === 'mcq') return qs.filter(function (q) { return q.type === 'mcq'; }).map(function (q) { return q.id; });
    if (mode === 'tf') return qs.filter(function (q) { return q.type === 'tf'; }).map(function (q) { return q.id; });
    if (mode === 'random20') return shuffle(qs.map(function (q) { return q.id; })).slice(0, Math.min(20, qs.length));
    if (mode === 'mistakes') return mistakeIds();
    return [];
  }
  function mistakeIds() {
    return Object.keys(mistakes).filter(function (id) { return !!byId(id); });
  }

  /* ------------------------------------------------------------------ */
  /* shell                                                               */
  /* ------------------------------------------------------------------ */
  var app = document.getElementById('app');
  var modal = document.getElementById('modal');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  function toast(msg, isErr) {
    toastEl.textContent = msg;
    toastEl.className = 'toast' + (isErr ? ' err' : '');
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, isErr ? 4200 : 2600);
  }

  function render() {
    if (view === 'home') app.innerHTML = viewHome();
    else if (view === 'quiz') app.innerHTML = viewQuiz();
    else if (view === 'results') app.innerHTML = viewResults();
    else if (view === 'bank') app.innerHTML = viewBank();
    window.scrollTo(0, 0);
    var focusEl = app.querySelector('[data-focus]');
    if (focusEl) focusEl.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ */
  /* home                                                                */
  /* ------------------------------------------------------------------ */
  function viewHome() {
    var total = bank.questions.length;
    var mcq = bank.questions.filter(function (q) { return q.type === 'mcq'; }).length;
    var tf = total - mcq;
    var mis = mistakeIds().length;

    var counts = { full: total, mcq: mcq, tf: tf, random20: Math.min(20, total), mistakes: mis };
    var order = ['full', 'mcq', 'tf', 'random20', 'mistakes'];

    var cards = order.map(function (mode) {
      var n = counts[mode];
      var disabled = n === 0;
      var cls = 'mode' + (mode === 'full' ? ' primary' : '') + (mode === 'full' ? ' full-span' : '');
      return '' +
        '<button class="' + cls + '" data-act="start" data-mode="' + mode + '"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="ico" aria-hidden="true">' + MODE_ICON[mode] + '</span>' +
          '<span class="txt">' +
            '<span class="title">' + MODES[mode].title + '</span>' +
            '<span class="hint">' + MODES[mode].hint + '</span>' +
          '</span>' +
          '<span class="count">' + n + ' سؤال</span>' +
        '</button>';
    }).join('');

    var attemptsHtml;
    if (!attempts.length) {
      attemptsHtml = '<p class="empty">لسه مفيش محاولات. أول ما تخلص اختبار، النتيجة هتتحفظ هنا.</p>';
    } else {
      attemptsHtml = attempts.slice(0, 8).map(function (a) {
        var pct = a.total ? a.correct / a.total : 0;
        var cls = pct >= 0.8 ? 'good' : (pct >= 0.5 ? 'mid' : 'bad');
        return '' +
          '<div class="attempt">' +
            '<span class="score ' + cls + '">' + a.correct + '/' + a.total + '</span>' +
            '<span class="meta">' + esc(MODES[a.mode] ? MODES[a.mode].title : a.mode) +
              '<span class="when">' + esc(fmtDate(a.at)) + '</span></span>' +
            '<button class="open" data-act="open-attempt" data-id="' + esc(a.id) + '">التفاصيل</button>' +
          '</div>';
      }).join('');
    }

    var emptyBlock = '';
    if (total === 0) {
      emptyBlock = '' +
        '<div class="panel">' +
          '<h2><span class="dot"></span>البنك فاضي</h2>' +
          '<p class="empty">ضيف الأسئلة الأول: استورد ملف JSON جاهز، أو اكتب الأسئلة بإيدك من شاشة البنك.</p>' +
          '<div class="bank-tools mt-14">' +
            '<button class="btn" data-act="import">استيراد بنك</button>' +
            '<button class="btn soft" data-act="add">ضيف سؤال</button>' +
          '</div>' +
        '</div>';
    }

    return '' +
      '<div class="topbar">' +
        '<div class="brand">' +
          '<span class="mark" aria-hidden="true">✦</span>' +
          '<span class="bname">اختبار ذاتي<b>' + (total ? total + ' سؤال في البنك' : 'البنك فاضي') + '</b></span>' +
        '</div>' +
        '<button class="ghost" data-act="bank">تعديل البنك</button>' +
      '</div>' +
      '<section class="hero">' +
        '<h1>' + titleHtml(bank.title) + '</h1>' +
        '<div class="rule"></div>' +
        '<p>اختار تبدأ بيه. النتيجة والأخطاء بتظهر في الآخر.</p>' +
      '</section>' +
      (total ? '<div class="modes">' + cards + '</div>' : emptyBlock) +
      '<div class="panel">' +
        '<h2><span class="dot"></span>آخر محاولاتك</h2>' +
        attemptsHtml +
      '</div>' +
      '<div class="foot">البيانات محفوظة في المتصفح ده. اعمل نسخة احتياطية من شاشة البنك لو غيّرت جهاز.</div>';
  }

  /* ------------------------------------------------------------------ */
  /* quiz                                                                */
  /* ------------------------------------------------------------------ */
  function startQuiz(mode) {
    var ids = modeIds(mode);
    if (!ids.length) { toast('مفيش أسئلة كفاية للوضع ده'); return; }
    session = { mode: mode, ids: ids, idx: 0, answers: {}, startedAt: Date.now() };
    view = 'quiz';
    render();
  }

  function currentQ() {
    if (!session) return null;
    return byId(session.ids[session.idx]);
  }

  function viewQuiz() {
    var q = currentQ();
    if (!q) { view = 'home'; render(); return ''; }
    var total = session.ids.length;
    var answered = Object.keys(session.answers).length;
    var pct = Math.round(((session.idx) / total) * 100);
    var isLast = session.idx === total - 1;

    var optsHtml;
    if (q.type === 'tf') {
      optsHtml = [
        { v: true, label: 'صح' },
        { v: false, label: 'خطأ' }
      ].map(function (o) {
        var on = session.answers[q.id] === o.v;
        return '<button class="opt tf-' + o.label + (on ? ' on' : '') + '" data-act="pick" data-v="' + (o.v ? 't' : 'f') + '">' +
          '<span class="k" aria-hidden="true">' + (o.v ? '✓' : '✕') + '</span>' +
          '<span class="v">' + o.label + '</span></button>';
      }).join('');
    } else {
      optsHtml = q.options.map(function (opt, i) {
        var on = session.answers[q.id] === i;
        return '<button class="opt' + (on ? ' on' : '') + '" data-act="pick" data-v="i' + i + '">' +
          '<span class="k" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="v">' + esc(opt) + '</span></button>';
      }).join('');
    }

    return '' +
      '<div class="quiz-top">' +
        '<button class="ghost" data-act="quit">خروج</button>' +
        '<span class="counter">سؤال <b>' + (session.idx + 1) + '</b> من ' + total + '</span>' +
        '<span class="mode-chip">' + MODES[session.mode].title + '</span>' +
      '</div>' +
      '<div class="progress"><i data-w="' + pct + '"></i></div>' +
      '<div class="qcard">' +
        '<div class="qtype">' + (q.type === 'tf' ? 'صح أو خطأ' : 'اختيار من متعدد') + ' · متجاوب ' + answered + ' من ' + total + '</div>' +
        '<p class="qtext">' + esc(q.text) + '</p>' +
        '<div class="opts">' + optsHtml + '</div>' +
      '</div>' +
      '<div class="qnav">' +
        '<button class="btn soft" data-act="prev"' + (session.idx === 0 ? ' disabled' : '') + '>السابق</button>' +
        '<span class="spacer"></span>' +
        (isLast
          ? '<button class="btn" data-act="finish" data-focus="1">إنهاء وعرض النتيجة</button>'
          : '<button class="btn" data-act="next">التالي</button>') +
      '</div>' +
      '<div class="foot">اختر الإجابة ثم «التالي». تقدر ترجع لأي سؤال قبل ما تسلّم.</div>';
  }

  function pick(v) {
    var q = currentQ(); if (!q) return;
    session.answers[q.id] = v;
    var answered = Object.keys(session.answers).length;
    render();
    // move on automatically when the user has already answered everything ahead of them
    if (answered === session.ids.length && session.idx === session.ids.length - 1) return;
  }

  function nextQ() {
    if (!session) return;
    var q = currentQ();
    if (q && session.answers[q.id] === undefined) { toast('اختار إجابة الأول'); return; }
    if (session.idx < session.ids.length - 1) { session.idx++; render(); }
  }
  function prevQ() {
    if (!session) return;
    if (session.idx > 0) { session.idx--; render(); }
  }

  function finishQuiz() {
    if (!session) return;
    var unanswered = session.ids.length - Object.keys(session.answers).length;
    if (unanswered > 0) {
      openSheet('' +
        '<h3>فاضل ' + unanswered + ' سؤال من غير إجابة</h3>' +
        '<p class="hintline">لو سلّمت دلوقتي، الأسئلة دي بتتحسب غلط. تحب ترجع تكملها؟</p>' +
        '<div class="sheet-actions">' +
          '<button class="btn soft" data-act="close-sheet">أرجع أكمل</button>' +
          '<button class="btn" data-act="submit-anyway">سلّم كده</button>' +
        '</div>');
      return;
    }
    submitQuiz();
  }

  function submitQuiz() {
    closeSheet();
    var answers = [];
    var correct = 0;
    session.ids.forEach(function (id) {
      var q = byId(id); if (!q) return;
      var choice = session.answers[id];
      var ok = choice !== undefined && choice === q.answer;
      if (ok) correct++;
      answers.push({ id: id, choice: (choice === undefined ? null : choice), ok: ok });
      // mistake pool: a question joins it when answered wrong, and leaves it after two correct answers in a row
      if (ok) {
        var m = mistakes[id];
        if (m) {
          m.streak = (m.streak || 0) + 1;
          if (m.streak >= 2) delete mistakes[id]; else mistakes[id] = m;
        }
      } else {
        var mm = mistakes[id] || { wrong: 0, streak: 0 };
        mm.wrong = (mm.wrong || 0) + 1;
        mm.streak = 0;
        mistakes[id] = mm;
      }
    });
    persistMistakes();

    var attempt = {
      id: 'a' + Date.now().toString(36),
      mode: session.mode,
      at: Date.now(),
      total: session.ids.length,
      correct: correct,
      ms: Date.now() - session.startedAt,
      answers: answers
    };
    attempts.unshift(attempt);
    attempts = attempts.slice(0, MAX_ATTEMPTS);
    persistAttempts();

    lastResult = attempt;
    session = null;
    view = 'results';
    render();
  }

  /* ------------------------------------------------------------------ */
  /* results                                                             */
  /* ------------------------------------------------------------------ */
  function viewResults() {
    var a = lastResult;
    if (!a) { view = 'home'; render(); return ''; }
    var pct = a.total ? a.correct / a.total : 0;
    var R = 74, C = 2 * Math.PI * R;
    var dash = C * pct;
    var color = pct >= 0.8 ? '#2ec27e' : (pct >= 0.5 ? '#d9b46a' : '#f25f5c');
    var wrong = a.answers.filter(function (x) { return !x.ok; });
    var answered = a.answers.filter(function (x) { return x.choice !== null; }).length;

    var reviewHtml = '';
    if (wrong.length) {
      reviewHtml = '<div class="panel"><h2><span class="dot"></span>الأخطاء (' + wrong.length + ')</h2><div class="review">' +
        wrong.map(function (x) {
          var q = byId(x.id);
          if (!q) return '';
          return '<div class="rev">' +
            '<div class="qt">' + esc(q.text) + '</div>' +
            '<div class="line"><span class="tag no">إجابتك</span><span>' + esc(chosenText(q, x.choice === null ? undefined : x.choice)) + '</span></div>' +
            '<div class="line"><span class="tag ok">الصح</span><span>' + esc(correctText(q)) + '</span></div>' +
            (q.explain ? '<div class="exp">' + esc(q.explain) + '</div>' : '') +
          '</div>';
        }).join('') + '</div></div>';
    } else {
      reviewHtml = '<div class="panel"><h2><span class="dot"></span>مفيش أخطاء</h2><p class="empty">كله صح. جرّب وضع تاني أو زوّد أسئلة.</p></div>';
    }

    var headline = pct >= 0.9 ? 'ممتاز' : (pct >= 0.75 ? 'كويس جدًا' : (pct >= 0.5 ? 'محتاج مراجعة' : 'ذاكر تاني'));

    return '' +
      '<div class="topbar">' +
        '<button class="ghost" data-act="home">الرئيسية</button>' +
        '<span class="mode-chip">' + MODES[a.mode].title + '</span>' +
      '</div>' +
      '<div class="result-hero">' +
        '<div class="ring">' +
          '<svg width="172" height="172" viewBox="0 0 172 172" aria-hidden="true">' +
            '<circle cx="86" cy="86" r="' + R + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="12"></circle>' +
            '<circle cx="86" cy="86" r="' + R + '" fill="none" stroke="' + color + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(1) + ' ' + C.toFixed(1) + '"></circle>' +
          '</svg>' +
          '<span class="val"><span class="n">' + a.correct + ' / ' + a.total + '</span><span class="d">' + Math.round(pct * 100) + '%</span></span>' +
        '</div>' +
        '<h2>' + headline + '</h2>' +
        '<p class="sub">' + esc(fmtDate(a.at)) + ' · الوقت ' + fmtClock(a.ms) + '</p>' +
      '</div>' +
      '<div class="stats">' +
        '<div class="stat ok"><div class="n">' + a.correct + '</div><div class="l">صح</div></div>' +
        '<div class="stat no"><div class="n">' + (a.total - a.correct) + '</div><div class="l">غلط</div></div>' +
        '<div class="stat na"><div class="n">' + answered + '/' + a.total + '</div><div class="l">متجاوب</div></div>' +
      '</div>' +
      reviewHtml +
      '<div class="panel">' +
        '<div class="bank-tools mt-0">' +
          '<button class="btn" data-act="start" data-mode="' + a.mode + '">أعد نفس الاختبار</button>' +
          '<button class="btn soft" data-act="start" data-mode="mistakes"' + (mistakeIds().length ? '' : ' disabled') + '>راجع أخطائي (' + mistakeIds().length + ')</button>' +
          '<button class="btn soft" data-act="home">الرئيسية</button>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ */
  /* bank editor                                                         */
  /* ------------------------------------------------------------------ */
  function bankRowsHtml(q, shown) {
    var rows = shown.map(function (x) {
      return '<div class="qrow">' +
        '<div class="body">' +
          '<div class="t">' + esc(x.text) + '</div>' +
          '<div class="tags">' +
            '<span class="chip ' + x.type + '">' + (x.type === 'tf' ? 'صح/خطأ' : 'اختياري') + '</span>' +
            '<span class="chip">الصح: ' + esc(correctText(x)) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="acts">' +
          '<button class="icon-btn" data-act="edit" data-id="' + esc(x.id) + '" title="تعديل" aria-label="تعديل">✎</button>' +
          '<button class="icon-btn del" data-act="del" data-id="' + esc(x.id) + '" title="حذف" aria-label="حذف">✕</button>' +
        '</div>' +
      '</div>';
    }).join('');
    return rows || ('<p class="empty">' + (q ? 'مفيش نتيجة للبحث ده.' : 'البنك فاضي. اضغط «ضيف سؤال» أو استورد ملف JSON.') + '</p>');
  }

  function refreshBankList() {
    var q = bankQuery.trim().toLowerCase();
    var qs = bank.questions;
    var shown = q ? qs.filter(function (x) { return x.text.toLowerCase().indexOf(q) >= 0; }) : qs;
    var list = document.getElementById('bankList');
    if (list) list.innerHTML = bankRowsHtml(q, shown);
    var count = document.getElementById('bankCount');
    if (count) count.textContent = bankCountText(q, shown, qs);
  }

  function bankCountText(q, shown, qs) {
    var mcq = qs.filter(function (x) { return x.type === 'mcq'; }).length;
    var tf = qs.length - mcq;
    return (q ? shown.length + ' نتيجة من ' + qs.length : qs.length + ' سؤال') + ' · اختياري ' + mcq + ' · صح وخطأ ' + tf;
  }

  function viewBank() {
    var qs = bank.questions;
    var q = bankQuery.trim().toLowerCase();
    var shown = q ? qs.filter(function (x) { return x.text.toLowerCase().indexOf(q) >= 0; }) : qs;

    return '' +
      '<div class="topbar">' +
        '<button class="ghost" data-act="home">رجوع</button>' +
        '<span class="mode-chip">' + qs.length + ' سؤال في البنك</span>' +
      '</div>' +
      '<section class="hero pt-6">' +
        '<h1 class="h1s">تعديل البنك</h1>' +
        '<p>كل تعديل بيتحفظ في المتصفح على طول. اعمل تصدير كنسخة احتياطية بعد أي إضافة كبيرة.</p>' +
      '</section>' +
      '<div class="field mt-16">' +
        '<label for="courseTitle">اسم الاختبار</label>' +
        '<input id="courseTitle" type="text" value="' + esc(bank.title) + '" data-act="title">' +
      '</div>' +
      '<div class="bank-tools">' +
        '<button class="btn sm" data-act="add">+ ضيف سؤال</button>' +
        '<button class="btn soft sm" data-act="import">استيراد JSON</button>' +
        '<button class="btn soft sm" data-act="export">تصدير نسخة</button>' +
        (mistakeIds().length ? '<button class="btn soft sm" data-act="clear-mistakes">مسح سجل الأخطاء</button>' : '') +
      '</div>' +
      '<input class="search" id="bankSearch" type="text" placeholder="ابحث في الأسئلة" value="' + esc(bankQuery) + '">' +
      '<div class="bank-count" id="bankCount">' + bankCountText(q, shown, qs) + '</div>' +
      '<div class="panel mt-8" id="bankList">' + bankRowsHtml(q, shown) + '</div>' +
      '<div class="foot">النسخة الاحتياطية: زر «تصدير نسخة» بينزّل ملف JSON تقدر تستورده على أي جهاز تاني.</div>';
  }

  function openSheet(html) {
    modal.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    modal.hidden = false;
    var first = modal.querySelector('input,textarea,button');
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 60);
  }
  function closeSheet() {
    modal.hidden = true;
    modal.innerHTML = '';
    editingId = null;
    editDraft = null;
  }

  function openEditor(id) {
    var q = id ? byId(id) : null;
    editingId = id || null;
    editDraft = q
      ? { type: q.type, text: q.text, options: (q.options || []).slice(), answer: q.answer, explain: q.explain || '' }
      : { type: 'mcq', text: '', options: ['', '', '', ''], answer: 0, explain: '' };
    renderEditor();
  }

  function renderEditor() {
    var d = editDraft;
    var isMcq = d.type === 'mcq';
    var optHtml = '';
    if (isMcq) {
      optHtml = d.options.map(function (o, i) {
        return '<div class="optedit">' +
          '<button class="pick' + (d.answer === i ? ' on' : '') + '" data-act="set-answer" data-i="' + i + '" title="الإجابة الصح">' + (i + 1) + '</button>' +
          '<input type="text" data-opt="' + i + '" value="' + esc(o) + '" placeholder="الاختيار ' + (i + 1) + '">' +
          '</div>';
      }).join('') + '<div class="hintline">دوس على الرقم اللي جنب الاختيار الصح.</div>';
    } else {
      optHtml = '<div class="seg mt-4">' +
        '<button class="' + (d.answer === true ? 'on' : '') + '" data-act="set-answer" data-b="1">الصح هو: صح</button>' +
        '<button class="' + (d.answer === false ? 'on' : '') + '" data-act="set-answer" data-b="0">الصح هو: خطأ</button>' +
      '</div>';
    }

    openSheet('' +
      '<h3>' + (editingId ? 'تعديل سؤال' : 'سؤال جديد') + '<button class="ghost" data-act="close-sheet">إلغاء</button></h3>' +
      '<div class="field">' +
        '<label>نوع السؤال</label>' +
        '<div class="seg">' +
          '<button class="' + (isMcq ? 'on' : '') + '" data-act="type" data-t="mcq">اختيار من متعدد</button>' +
          '<button class="' + (!isMcq ? 'on' : '') + '" data-act="type" data-t="tf">صح أو خطأ</button>' +
        '</div>' +
      '</div>' +
      '<div class="field">' +
        '<label for="qText">نص السؤال</label>' +
        '<textarea id="qText" placeholder="اكتب السؤال هنا">' + esc(d.text) + '</textarea>' +
      '</div>' +
      '<div class="field">' +
        '<label>الاختيارات</label>' +
        optHtml +
      '</div>' +
      '<div class="field">' +
        '<label for="qExp">شرح (اختياري) — بيظهر في مراجعة الأخطاء</label>' +
        '<textarea id="qExp" placeholder="ليه الإجابة دي صح؟">' + esc(d.explain) + '</textarea>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button class="btn soft" data-act="close-sheet">إلغاء</button>' +
        '<button class="btn" data-act="save-q">حفظ السؤال</button>' +
      '</div>' +
      (editingId ? '<div class="sheet-actions"><button class="btn danger" data-act="del" data-id="' + esc(editingId) + '">حذف السؤال</button></div>' : ''));
  }

  function syncDraftFromForm() {
    var t = document.getElementById('qText');
    var e = document.getElementById('qExp');
    if (t && editDraft) editDraft.text = t.value;
    if (e && editDraft) editDraft.explain = e.value;
    if (editDraft && editDraft.type === 'mcq') {
      var ins = modal.querySelectorAll('[data-opt]');
      for (var i = 0; i < ins.length; i++) editDraft.options[parseInt(ins[i].getAttribute('data-opt'), 10)] = ins[i].value;
    }
  }

  function saveQuestion() {
    syncDraftFromForm();
    var d = editDraft;
    var text = (d.text || '').trim();
    if (!text) { toast('اكتب نص السؤال', true); return; }
    var q;
    if (d.type === 'mcq') {
      var opts = d.options.map(function (o) { return String(o || '').trim(); }).filter(Boolean);
      if (opts.length < 2) { toast('اكتب اختيارين على الأقل', true); return; }
      var ansIdx = Math.min(d.answer, opts.length - 1);
      if (!d.options[ansIdx] || !String(d.options[ansIdx]).trim()) { toast('اختار إجابة صح من الاختيارات المكتوبة', true); return; }
      // recompute the correct index after empty options were dropped
      var correctValue = String(d.options[ansIdx]).trim();
      ansIdx = opts.indexOf(correctValue);
      if (ansIdx < 0) ansIdx = 0;
      q = { id: editingId || uid(), type: 'mcq', text: text, options: opts, answer: ansIdx, explain: (d.explain || '').trim() };
    } else {
      q = { id: editingId || uid(), type: 'tf', text: text, answer: !!d.answer, explain: (d.explain || '').trim() };
    }
    if (editingId) {
      var idx = bank.questions.findIndex(function (x) { return x.id === editingId; });
      if (idx >= 0) bank.questions[idx] = q; else bank.questions.push(q);
    } else {
      bank.questions.push(q);
    }
    persistBank();
    closeSheet();
    if (view === 'bank') render(); else { view = 'bank'; render(); }
    toast('اتحفظ');
  }

  function deleteQuestion(id) {
    var q = byId(id); if (!q) return;
    openSheet('' +
      '<h3>حذف السؤال؟</h3>' +
      '<p class="hintline">' + esc(q.text.slice(0, 160)) + (q.text.length > 160 ? '…' : '') + '</p>' +
      '<div class="sheet-actions">' +
        '<button class="btn soft" data-act="close-sheet">إلغاء</button>' +
        '<button class="btn danger" data-act="del-confirm" data-id="' + esc(id) + '">احذف</button>' +
      '</div>');
  }
  function deleteConfirmed(id) {
    bank.questions = bank.questions.filter(function (x) { return x.id !== id; });
    delete mistakes[id];
    persistBank(); persistMistakes();
    closeSheet();
    if (view === 'bank') render(); else { view = 'bank'; render(); }
    toast('اتحذف');
  }

  /* ------------------------------------------------------------------ */
  /* import / export                                                     */
  /* ------------------------------------------------------------------ */
  function openImport() {
    openSheet('' +
      '<h3>استيراد بنك أسئلة<button class="ghost" data-act="close-sheet">إلغاء</button></h3>' +
      '<p class="hintline">الصق محتوى ملف JSON، أو اختار الملف من جهازك. الشكل المقبول: <code>{"questions":[…]}</code> أو مصفوفة أسئلة مباشرة.</p>' +
      '<div class="field mt-12">' +
        '<textarea id="importText" placeholder="[ {&quot;type&quot;:&quot;mcq&quot;,&quot;text&quot;:&quot;…&quot;,&quot;options&quot;:[…],&quot;answer&quot;:0}, {&quot;type&quot;:&quot;tf&quot;,&quot;text&quot;:&quot;…&quot;,&quot;answer&quot;:true} ]" class="import-text"></textarea>' +
      '</div>' +
      '<div class="file-line"><input type="file" id="importFile" accept=".json,application/json"></div>' +
      '<div class="field mt-12"><label>طريقة الإضافة</label>' +
        '<div class="radio-row">' +
          '<button class="on" data-act="import-mode" data-m="merge">أضف للبنك الحالي</button>' +
          '<button data-act="import-mode" data-m="replace">استبدل البنك كله</button>' +
        '</div>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button class="btn soft" data-act="close-sheet">إلغاء</button>' +
        '<button class="btn" data-act="do-import">استورد</button>' +
      '</div>');
    importMode = 'merge';
  }
  var importMode = 'merge';

  function doImport() {
    var ta = document.getElementById('importText');
    var raw = ta ? ta.value.trim() : '';
    if (!raw) { toast('الصق محتوى الملف أو اختار ملف', true); return; }
    var parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) { toast('الملف مش JSON صالح', true); return; }
    var list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.questions) ? parsed.questions : null);
    if (!list) { toast('مفيش قايمة أسئلة في الملف', true); return; }
    var clean = list.map(normalizeQuestion).filter(Boolean);
    if (!clean.length) { toast('مفيش سؤال صالح في الملف', true); return; }
    if (importMode === 'replace') {
      bank.questions = clean;
      if (!Array.isArray(parsed) && parsed.title) bank.title = String(parsed.title);
      mistakes = {};
      persistMistakes();
    } else {
      // avoid duplicates: same text is skipped
      var seen = {};
      bank.questions.forEach(function (q) { seen[q.text.trim()] = true; });
      var added = 0;
      clean.forEach(function (q) { if (!seen[q.text.trim()]) { bank.questions.push(q); seen[q.text.trim()] = true; added++; } });
      clean = clean.slice(0, added);
    }
    persistBank();
    closeSheet();
    view = 'bank';
    render();
    toast('تم استيراد ' + clean.length + ' سؤال');
  }

  function exportBank() {
    var payload = { title: bank.title, exportedAt: new Date().toISOString(), questions: bank.questions };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'bank-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('اتنزّل ملف النسخة الاحتياطية');
  }

  /* seed the bank from bank.json on a device that has no saved bank yet */
  function seedFromRepo() {
    if (bank.questions.length) return;
    try {
      fetch('bank.json', { cache: 'no-store' }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (data) {
        if (!data) return;
        var list = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : null);
        if (!list || !list.length) return;
        var clean = list.map(normalizeQuestion).filter(Boolean);
        if (!clean.length) return;
        bank.questions = clean;
        if (!Array.isArray(data) && data.title) bank.title = String(data.title);
        persistBank();
        render();
        toast('اتحمّل بنك الأسئلة (' + clean.length + ' سؤال)');
      }).catch(function () {});
    } catch (e) { /* no fetch available: fine */ }
  }

  /* ------------------------------------------------------------------ */
  /* events                                                              */
  /* ------------------------------------------------------------------ */
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');

    if (act === 'start') { startQuiz(el.getAttribute('data-mode')); return; }
    if (act === 'pick') {
      var raw = el.getAttribute('data-v');
      if (raw === 't') pick(true);
      else if (raw === 'f') pick(false);
      else pick(parseInt(String(raw).slice(1), 10));
      return;
    }
    if (act === 'next') { nextQ(); return; }
    if (act === 'prev') { prevQ(); return; }
    if (act === 'finish') { finishQuiz(); return; }
    if (act === 'submit-anyway') { submitQuiz(); return; }
    if (act === 'quit') {
      openSheet('<h3>تخرج من الاختبار؟</h3><p class="hintline">الإجابات اللي اخترتها مش هتتحفظ كنسخة كاملة.</p>' +
        '<div class="sheet-actions"><button class="btn soft" data-act="close-sheet">أكمل</button>' +
        '<button class="btn danger" data-act="quit-confirm">اخرج</button></div>');
      return;
    }
    if (act === 'quit-confirm') { session = null; closeSheet(); view = 'home'; render(); return; }
    if (act === 'home') { closeSheet(); view = 'home'; render(); return; }
    if (act === 'bank') { closeSheet(); view = 'bank'; render(); return; }
    if (act === 'open-attempt') {
      var id = el.getAttribute('data-id');
      var a = null;
      for (var i = 0; i < attempts.length; i++) if (attempts[i].id === id) { a = attempts[i]; break; }
      if (a) { lastResult = a; view = 'results'; render(); }
      return;
    }
    if (act === 'add') { openEditor(null); return; }
    if (act === 'edit') { openEditor(el.getAttribute('data-id')); return; }
    if (act === 'del') { deleteQuestion(el.getAttribute('data-id')); return; }
    if (act === 'del-confirm') { deleteConfirmed(el.getAttribute('data-id')); return; }
    if (act === 'save-q') { saveQuestion(); return; }
    if (act === 'close-sheet') { closeSheet(); return; }
    if (act === 'type') {
      syncDraftFromForm();
      editDraft.type = el.getAttribute('data-t');
      if (editDraft.type === 'mcq' && (!editDraft.options || editDraft.options.length < 2)) editDraft.options = ['', '', '', ''];
      if (editDraft.type === 'tf' && typeof editDraft.answer !== 'boolean') editDraft.answer = true;
      renderEditor();
      return;
    }
    if (act === 'set-answer') {
      syncDraftFromForm();
      if (el.hasAttribute('data-b')) editDraft.answer = el.getAttribute('data-b') === '1';
      else editDraft.answer = parseInt(el.getAttribute('data-i'), 10);
      renderEditor();
      return;
    }
    if (act === 'import') { openImport(); return; }
    if (act === 'import-mode') {
      importMode = el.getAttribute('data-m');
      var btns = modal.querySelectorAll('[data-act="import-mode"]');
      for (var k = 0; k < btns.length; k++) btns[k].classList.toggle('on', btns[k] === el);
      return;
    }
    if (act === 'do-import') { doImport(); return; }
    if (act === 'export') { exportBank(); return; }
    if (act === 'clear-mistakes') {
      openSheet('<h3>مسح سجل الأخطاء؟</h3><p class="hintline">وضع «راجع أخطائي» هيبقى فاضي لحد ما تغلط في أسئلة تاني.</p>' +
        '<div class="sheet-actions"><button class="btn soft" data-act="close-sheet">إلغاء</button>' +
        '<button class="btn danger" data-act="clear-mistakes-yes">امسح</button></div>');
      return;
    }
    if (act === 'clear-mistakes-yes') { mistakes = {}; persistMistakes(); closeSheet(); render(); toast('اتمسح'); return; }
  });

  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (t.id === 'bankSearch') {
      bankQuery = t.value;
      refreshBankList();
      return;
    }
    if (t.id === 'courseTitle') {
      bank.title = t.value.trim() || DEFAULT_TITLE;
      persistBank();
      return;
    }
    if (t.id === 'importFile') {
      var f = t.files && t.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var ta = document.getElementById('importText');
        if (ta) ta.value = String(r.result || '');
        toast('الملف اتقرأ — دوس «استورد»');
      };
      r.onerror = function () { toast('مش قادر أقرأ الملف', true); };
      r.readAsText(f);
      return;
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (view !== 'quiz' || !session) return;
    if (modal.hidden === false) return;
    if (ev.key === 'Enter') { ev.preventDefault(); if (session.idx === session.ids.length - 1) finishQuiz(); else nextQ(); return; }
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); nextQ(); return; }
    if (ev.key === 'ArrowRight') { ev.preventDefault(); prevQ(); return; }
    var q = currentQ();
    if (!q) return;
    var n = parseInt(ev.key, 10);
    if (!isNaN(n) && n >= 1 && n <= (q.type === 'tf' ? 2 : q.options.length)) {
      ev.preventDefault();
      if (q.type === 'tf') pick(n === 1); else pick(n - 1);
    }
  });

  modal.addEventListener('click', function (ev) {
    if (ev.target === modal) closeSheet();
  });

  /* progress bar width comes from a data attribute (CSP blocks inline style) */
  var origRender = render;
  render = function () {
    origRender();
    var bar = app.querySelector('.progress > i');
    if (bar) bar.style.width = (bar.getAttribute('data-w') || '0') + '%';
  };

  /* ------------------------------------------------------------------ */
  render();
  seedFromRepo();
})();

/* =====================================================================
   IIoT Академия — движок теста (владелец: Агент 3)
   Экспорт: window.initQuiz(rootElement)
   Данные: window.QUIZ (content/quiz.js), window.MODULES (content/lessons.js)
   Хранилище: localStorage["iiot-quiz"] = { v:1, current: попытка|null, history: [результаты] }
   Без внешних библиотек.
   ===================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'iiot-quiz';
  var HISTORY_MAX = 20;
  var WEAK_PCT = 70;

  /* ---------- утилиты ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function bank() {
    return arr(window.QUIZ).filter(function (q) {
      return q && q.id && Array.isArray(q.options) && q.options.length > 1 &&
        typeof q.answer === 'number' && q.answer >= 0 && q.answer < q.options.length;
    });
  }
  function modules() { return arr(window.MODULES).filter(function (m) { return m && m.id; }); }
  function moduleTitle(id) {
    var m = modules().filter(function (x) { return x.id === id; })[0];
    return m ? (m.title || id) : id;
  }
  function moduleOrder() {
    var ids = modules().map(function (m) { return m.id; });
    bank().forEach(function (q) { if (ids.indexOf(q.module) < 0) ids.push(q.module); });
    return ids;
  }
  function qById(id) { return bank().filter(function (q) { return q.id === id; })[0]; }
  function shuffled(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function range(n) { var r = []; for (var i = 0; i < n; i++) r.push(i); return r; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(ts) {
    var d = new Date(ts);
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ' ч ' : '') + (h || m ? m + ' мин ' : '') + s + ' с';
  }
  function grade(pct) {
    if (pct >= 85) return { label: 'Отлично', cls: 'run' };
    if (pct >= 70) return { label: 'Хорошо', cls: 'run' };
    if (pct >= 50) return { label: 'Удовлетворительно', cls: 'idle' };
    return { label: 'Нужно повторить', cls: 'alarm' };
  }
  function barCls(pct) { return pct >= WEAK_PCT ? 'run' : (pct >= 50 ? 'idle' : 'alarm'); }
  function plural(n, one, few, many) {
    var n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }

  /* ---------- хранилище ---------- */
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (s && typeof s === 'object') {
        return { v: 1, current: s.current || null, history: arr(s.history) };
      }
    } catch (e) { /* повреждённые данные — начинаем заново */ }
    return { v: 1, current: null, history: [] };
  }
  function save(state) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* приватный режим / нет места */ }
  }

  /* ---------- стили, специфичные для теста ---------- */
  function injectStyles() {
    if (document.getElementById('quiz-styles')) return;
    var css = '' +
      '.quiz .q-head{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px}' +
      '.quiz .q-text{font-size:1.15rem;line-height:1.45;margin:14px 0 16px;font-weight:600}' +
      '.quiz .q-options{display:flex;flex-direction:column;gap:10px;margin-bottom:16px}' +
      '.quiz .option{display:flex;gap:10px;align-items:flex-start;cursor:pointer;text-align:left;width:100%}' +
      '.quiz .option.locked{cursor:default}' +
      '.quiz .opt-key{font-family:var(--font-mono);color:var(--text-dim);min-width:1.4em}' +
      '.quiz .q-feedback{margin:0 0 16px}' +
      '.quiz .q-feedback.ok{border-left-color:var(--run);background:var(--run-soft)}' +
      '.quiz .q-feedback.bad{border-left-color:var(--alarm);background:var(--alarm-soft)}' +
      '.quiz .q-feedback.ok::before{content:"ВЕРНО";color:var(--run)}' +
      '.quiz .q-feedback.bad::before{content:"НЕВЕРНО";color:var(--alarm)}' +
      '.quiz .mode-list{display:flex;flex-direction:column;gap:10px}' +
      '.quiz .score{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}' +
      '.quiz .score-num{font-family:var(--font-mono);font-size:2.6rem;font-weight:700;line-height:1}' +
      '.quiz .score-num.run{color:var(--run)}.quiz .score-num.idle{color:var(--idle)}.quiz .score-num.alarm{color:var(--alarm)}' +
      '.quiz .result-table td,.quiz .result-table th{vertical-align:middle}' +
      '.quiz .result-table .progress{min-width:90px}' +
      '.quiz .err-list{padding-left:1.2em}' +
      '.quiz .err-list li{margin-bottom:14px}' +
      '.quiz .err-list .ans-bad{color:var(--alarm)}' +
      '.quiz .err-list .ans-ok{color:var(--run)}' +
      '.quiz textarea.report{width:100%;min-height:220px;font-family:var(--font-mono);font-size:.82rem;white-space:pre;resize:vertical}' +
      '.quiz .hist{list-style:none;padding:0;margin:0}' +
      '.quiz .hist li{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--border)}' +
      '.quiz .hist li:last-child{border-bottom:0}' +
      '.quiz .copy-msg{font-family:var(--font-mono);font-size:.8rem}' +
      '.quiz .field-error{color:var(--alarm);font-size:.85rem;min-height:1.2em}';
    var st = document.createElement('style');
    st.id = 'quiz-styles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- построение попытки ---------- */
  function createAttempt(name, mode, moduleId, doShuffle) {
    var list = bank();
    if (mode === 'module') list = list.filter(function (q) { return q.module === moduleId; });
    else {
      // по умолчанию — в порядке модулей курса
      var order = moduleOrder();
      list = list.slice().sort(function (a, b) { return order.indexOf(a.module) - order.indexOf(b.module); });
    }
    if (doShuffle) list = shuffled(list);
    return {
      name: name,
      mode: mode,
      moduleId: mode === 'module' ? moduleId : null,
      shuffle: !!doShuffle,
      startedAt: Date.now(),
      idx: 0,
      items: list.map(function (q) {
        var ord = range(q.options.length);
        return { id: q.id, order: doShuffle ? shuffled(ord) : ord };
      }),
      answers: {},      // id вопроса -> индекс выбранного варианта в ИСХОДНОМ массиве options
      pending: null     // выбранный, но ещё не подтверждённый вариант (исходный индекс)
    };
  }

  // убрать из попытки вопросы, которых уже нет в банке (банк мог обновиться)
  function sanitizeAttempt(a) {
    if (!a || !Array.isArray(a.items)) return null;
    a.items = a.items.filter(function (it) {
      var q = qById(it.id);
      return q && Array.isArray(it.order) && it.order.length === q.options.length;
    });
    if (!a.items.length) return null;
    if (typeof a.idx !== 'number' || a.idx < 0) a.idx = 0;
    if (a.idx >= a.items.length) a.idx = a.items.length - 1;
    a.answers = a.answers && typeof a.answers === 'object' ? a.answers : {};
    return a;
  }

  function modeLabel(r) {
    return r.mode === 'module'
      ? 'По модулю: ' + moduleTitle(r.moduleId) + ' (' + r.total + ' ' + plural(r.total, 'вопрос', 'вопроса', 'вопросов') + ')'
      : 'Полный тест (' + r.total + ' ' + plural(r.total, 'вопрос', 'вопроса', 'вопросов') + ')';
  }

  function buildResult(a) {
    var finishedAt = Date.now();
    var byMod = {};
    var answers = [];
    var correct = 0;
    a.items.forEach(function (it, i) {
      var q = qById(it.id);
      if (!q) return;
      var chosen = a.answers[it.id];
      var ok = chosen === q.answer;
      if (ok) correct++;
      if (!byMod[q.module]) byMod[q.module] = { id: q.module, title: moduleTitle(q.module), correct: 0, total: 0 };
      byMod[q.module].total++;
      if (ok) byMod[q.module].correct++;
      answers.push({
        n: i + 1, id: q.id, module: q.module, question: q.question,
        chosen: typeof chosen === 'number' ? q.options[chosen] : null,
        correctAnswer: q.options[q.answer],
        isCorrect: ok, explain: q.explain || ''
      });
    });
    var total = answers.length;
    var pct = total ? Math.round(correct / total * 100) : 0;
    var mods = moduleOrder().filter(function (id) { return byMod[id]; }).map(function (id) {
      var m = byMod[id];
      m.percent = m.total ? Math.round(m.correct / m.total * 100) : 0;
      return m;
    });
    return {
      app: 'IIoT Академия', version: 1,
      name: a.name, mode: a.mode, moduleId: a.moduleId, shuffle: a.shuffle,
      startedAt: a.startedAt, finishedAt: finishedAt,
      durationSec: Math.round((finishedAt - a.startedAt) / 1000),
      total: total, correct: correct, percent: pct, grade: grade(pct).label,
      modules: mods, answers: answers
    };
  }

  function reportText(r) {
    var L = [];
    L.push('IIoT Академия — отчёт о прохождении теста');
    L.push('==========================================');
    L.push('Кандидат:      ' + r.name);
    L.push('Дата и время:  ' + fmtDate(r.startedAt) + ' — ' + fmtDate(r.finishedAt));
    L.push('Режим:         ' + modeLabel(r));
    L.push('Перемешивание: ' + (r.shuffle ? 'да' : 'нет'));
    L.push('Длительность:  ' + fmtDuration(r.durationSec));
    L.push('Итог:          ' + r.correct + ' из ' + r.total + ' (' + r.percent + '%) — ' + r.grade);
    L.push('');
    L.push('По модулям:');
    r.modules.forEach(function (m) {
      L.push('  - ' + m.title + ': ' + m.correct + '/' + m.total + ' (' + m.percent + '%)' + (m.percent < WEAK_PCT ? '  <- повторить' : ''));
    });
    var errs = r.answers.filter(function (x) { return !x.isCorrect; });
    L.push('');
    L.push('Ошибки (' + errs.length + '):');
    if (!errs.length) L.push('  нет — все ответы верные');
    errs.forEach(function (x, i) {
      L.push('');
      L.push((i + 1) + '. [' + moduleTitle(x.module) + '] ' + x.question);
      L.push('   Ответ кандидата: ' + (x.chosen == null ? '(нет ответа)' : x.chosen));
      L.push('   Верный ответ:    ' + x.correctAnswer);
    });
    return L.join('\n');
  }

  function fileBase(r) {
    var d = new Date(r.finishedAt);
    var safe = String(r.name).replace(/[^0-9A-Za-zА-Яа-яЁё_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'candidate';
    return 'iiot-test-' + safe + '-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else fallback();
  }

  /* ---------- инициализация ---------- */
  window.initQuiz = function (root) {
    if (!root) return;
    injectStyles();
    root.classList.add('quiz');

    var state = load();
    state.current = sanitizeAttempt(state.current);
    var view = { screen: 'start', result: null, error: '' };

    function persist() { save(state); }

    function scrollTop() {
      var r = root.getBoundingClientRect();
      if (r.top < 0) window.scrollTo(0, window.scrollY + r.top - 80);
    }

    /* ----- экран старта ----- */
    function renderStart() {
      var qs = bank();
      if (!qs.length) {
        root.innerHTML = '<div class="empty"><span class="mono">NO DATA</span><strong>Вопросы теста пока не загружены</strong>' +
          '<p class="small" style="margin:6px 0 0">Файл content/quiz.js отсутствует или пуст.</p></div>';
        return;
      }
      var cur = state.current;
      var lastName = cur ? cur.name : (state.history[0] ? state.history[0].name : '');
      var modOpts = moduleOrder().map(function (id) {
        var n = qs.filter(function (q) { return q.module === id; }).length;
        return n ? '<option value="' + esc(id) + '">' + esc(moduleTitle(id)) + ' — ' + n + ' ' + plural(n, 'вопрос', 'вопроса', 'вопросов') + '</option>' : '';
      }).join('');

      var resume = cur ? '<div class="card stack">' +
          '<div><span class="badge badge-idle"><span class="status-dot idle"></span>Незаконченная попытка</span></div>' +
          '<p style="margin:0">' + esc(cur.name) + ' · ' + esc(cur.mode === 'module' ? 'модуль «' + moduleTitle(cur.moduleId) + '»' : 'полный тест') +
          ' · отвечено ' + Object.keys(cur.answers).length + ' из ' + cur.items.length + ' · начата ' + esc(fmtDate(cur.startedAt)) + '</p>' +
          '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="resume">Продолжить попытку</button>' +
          '<button type="button" class="btn btn-ghost" data-act="discard">Удалить попытку</button></div>' +
        '</div>' : '';

      var hist = state.history.length ? '<div class="card stack"><h3 style="margin:0">История результатов</h3><ul class="hist">' +
        state.history.map(function (h, i) {
          var g = grade(h.percent);
          return '<li><span>' + esc(fmtDate(h.finishedAt)) + ' · ' + esc(h.name) + ' · ' + esc(h.mode === 'module' ? moduleTitle(h.moduleId) : 'полный тест') + '</span>' +
            '<span><span class="badge badge-' + g.cls + '">' + h.percent + '% · ' + esc(g.label) + '</span> ' +
            '<button type="button" class="btn btn-sm btn-ghost" data-act="show-hist" data-i="' + i + '">Открыть</button></span></li>';
        }).join('') + '</ul>' +
        '<div class="btn-row"><button type="button" class="btn btn-sm btn-ghost" data-act="clear-hist">Очистить историю</button></div></div>' : '';

      root.innerHTML = '<div class="stack">' + resume +
        '<form class="card stack" data-form="start" novalidate>' +
          '<h3 style="margin:0">' + (cur ? 'Или начать новую попытку' : 'Начать тест') + '</h3>' +
          '<div class="field" style="margin:0"><label for="quiz-name">Ваше имя (обязательно — попадёт в отчёт)</label>' +
            '<input class="input" id="quiz-name" name="name" type="text" maxlength="60" autocomplete="name" required value="' + esc(lastName) + '" placeholder="Например: Иван Петров">' +
            '<div class="field-error" id="quiz-name-err" role="alert">' + esc(view.error) + '</div></div>' +
          '<fieldset style="border:0;padding:0;margin:0"><legend class="muted small" style="margin-bottom:8px">Режим</legend><div class="mode-list">' +
            '<label class="option selected"><input type="radio" name="mode" value="full" checked><span><strong>Полный тест (все ' + qs.length + ')</strong><br><span class="muted small">Вопросы по всем модулям курса</span></span></label>' +
            '<label class="option"><input type="radio" name="mode" value="module"><span><strong>По модулю</strong><br><span class="muted small">Только вопросы выбранного модуля</span></span></label>' +
          '</div></fieldset>' +
          '<div class="field hidden" id="quiz-mod-field" style="margin:0"><label for="quiz-mod">Модуль</label>' +
            '<select class="input" id="quiz-mod" name="module">' + modOpts + '</select></div>' +
          '<label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="shuffle" checked> Перемешать порядок вопросов и вариантов ответа</label>' +
          '<div class="btn-row"><button type="submit" class="btn btn-primary btn-lg">Начать тест</button></div>' +
        '</form>' + hist + '</div>';
      view.error = '';
    }

    /* ----- экран вопроса ----- */
    function renderQuestion() {
      var a = state.current;
      if (!a) { view.screen = 'start'; return render(); }
      var it = a.items[a.idx];
      var q = qById(it.id);
      var answered = typeof a.answers[it.id] === 'number';
      var chosen = answered ? a.answers[it.id] : a.pending;
      var n = a.items.length;
      var done = Object.keys(a.answers).length;
      var pct = Math.round(done / n * 100);
      var isLast = a.idx === n - 1;

      var opts = it.order.map(function (orig, k) {
        var cls = 'option';
        if (answered) {
          cls += ' locked';
          if (orig === q.answer) cls += ' correct';
          else if (orig === chosen) cls += ' wrong';
        } else if (orig === chosen) cls += ' selected';
        return '<label class="' + cls + '"><input type="radio" name="q-opt" value="' + orig + '"' +
          (orig === chosen ? ' checked' : '') + (answered ? ' disabled' : '') + '>' +
          '<span class="opt-key">' + 'ABCD'.charAt(k) + '</span><span>' + esc(q.options[orig]) + '</span></label>';
      }).join('');

      var ok = answered && chosen === q.answer;
      var fb = answered ? '<div class="note q-feedback ' + (ok ? 'ok' : 'bad') + '" role="status">' +
        (ok ? '' : '<p><strong>Верный ответ:</strong> ' + esc(q.options[q.answer]) + '</p>') +
        (q.explain ? '<p>' + esc(q.explain) + '</p>' : '') + '</div>' : '';

      root.innerHTML = '<div class="card">' +
        '<div class="q-head"><span class="kicker" style="margin:0">Вопрос ' + (a.idx + 1) + ' из ' + n + '</span>' +
          '<span class="badge">' + esc(moduleTitle(q.module)) + '</span></div>' +
        '<div class="progress-label"><span>' + esc(a.name) + '</span><span>отвечено ' + done + '/' + n + ' · ' + pct + '%</span></div>' +
        '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><div class="progress-bar" style="width:' + pct + '%"></div></div>' +
        (window.QKit ? window.QKit.aiTag() : '') + '<p class="q-text" id="q-text" tabindex="-1">' + esc(q.question) + '</p>' +
        '<div class="q-options" role="radiogroup" aria-labelledby="q-text">' + opts + '</div>' +
        fb +
        '<div class="btn-row">' +
          (answered
            ? '<button type="button" class="btn btn-primary" data-act="next">' + (isLast ? 'Завершить тест →' : 'Далее →') + '</button>'
            : '<button type="button" class="btn btn-primary" data-act="answer"' + (typeof chosen === 'number' ? '' : ' disabled') + '>Ответить</button>') +
          '<button type="button" class="btn btn-ghost" data-act="pause">Прервать (сохранится)</button>' +
          '<span class="muted small">Клавиши: 1–4 — выбор, Enter — ответить / далее</span>' +
        '</div></div>';
    }

    /* ----- экран результата ----- */
    function renderResult() {
      var r = view.result;
      if (!r) { view.screen = 'start'; return render(); }
      var g = grade(r.percent);
      var rows = r.modules.map(function (m) {
        var weak = m.percent < WEAK_PCT;
        return '<tr><td>' + esc(m.title) + '</td><td class="mono">' + m.correct + '/' + m.total + '</td>' +
          '<td><div class="progress-label" style="margin-bottom:4px"><span></span><span>' + m.percent + '%</span></div>' +
          '<div class="progress ' + barCls(m.percent) + '"><div class="progress-bar" style="width:' + m.percent + '%"></div></div></td>' +
          '<td>' + (weak ? '<a class="btn btn-sm" href="#/learn/' + encodeURIComponent(m.id) + '">Повторить уроки →</a>' : '<span class="badge badge-run">OK</span>') + '</td></tr>';
      }).join('');
      var errs = r.answers.filter(function (x) { return !x.isCorrect; });
      var errHtml = errs.length ? '<ol class="err-list">' + errs.map(function (x) {
        return '<li><strong>' + esc(x.question) + '</strong> <span class="badge">' + esc(moduleTitle(x.module)) + '</span><br>' +
          '<span class="ans-bad">Ваш ответ: ' + esc(x.chosen == null ? '(нет ответа)' : x.chosen) + '</span><br>' +
          '<span class="ans-ok">Верный ответ: ' + esc(x.correctAnswer) + '</span>' +
          (x.explain ? '<br><span class="muted small">' + esc(x.explain) + '</span>' : '') + '</li>';
      }).join('') + '</ol>' : '<p class="muted">Ошибок нет — отличная работа!</p>';

      root.innerHTML = '<div class="stack">' +
        '<div class="card stack">' +
          '<span class="kicker" style="margin:0">Результат · ' + esc(r.name) + '</span>' +
          '<div class="score"><span class="score-num ' + g.cls + '">' + r.percent + '%</span>' +
            '<span class="badge badge-' + g.cls + '">' + esc(g.label) + '</span>' +
            '<span class="muted">' + r.correct + ' из ' + r.total + ' верно · ' + esc(fmtDuration(r.durationSec)) + '</span></div>' +
          '<div class="progress ' + barCls(r.percent) + '"><div class="progress-bar" style="width:' + r.percent + '%"></div></div>' +
          '<p class="muted small" style="margin:0">' + esc(modeLabel(r)) + ' · ' + esc(fmtDate(r.finishedAt)) + '</p>' +
        '</div>' +
        '<div class="card stack"><h3 style="margin:0">По модулям</h3>' +
          '<div class="table-wrap"><table class="result-table"><thead><tr><th>Модуль</th><th>Верно</th><th>Результат</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          '<p class="muted small" style="margin:0">Модули ниже ' + WEAK_PCT + '% стоит повторить — ссылка ведёт к урокам модуля.</p></div>' +
        '<div class="card stack"><h3 style="margin:0">Ошибки (' + errs.length + ')</h3>' + errHtml + '</div>' +
        '<div class="card stack"><h3 style="margin:0">Отчёт для автора курса</h3>' +
          '<p class="muted small" style="margin:0">Скопируйте отчёт или скачайте файл и отправьте автору курса.</p>' +
          '<textarea class="input report" id="quiz-report" readonly aria-label="Текст отчёта">' + esc(reportText(r)) + '</textarea>' +
          '<div class="btn-row">' +
            '<button type="button" class="btn btn-primary" data-act="copy">Скопировать отчёт</button>' +
            '<button type="button" class="btn" data-act="dl-txt">Скачать .txt</button>' +
            '<button type="button" class="btn" data-act="dl-json">Скачать .json</button>' +
            '<span class="copy-msg muted" id="quiz-copy-msg" role="status"></span>' +
          '</div></div>' +
        '<div class="btn-row"><button type="button" class="btn btn-primary btn-lg" data-act="restart">Пройти заново</button>' +
          '<a class="btn btn-ghost" href="#/learn">К обучению</a></div>' +
      '</div>';
    }

    function render() {
      if (view.screen === 'question') renderQuestion();
      else if (view.screen === 'result') renderResult();
      else renderStart();
    }

    /* ----- действия ----- */
    function startFromForm(form) {
      var name = String(form.elements.name.value || '').replace(/\s+/g, ' ').trim();
      if (!name) {
        var err = root.querySelector('#quiz-name-err');
        if (err) err.textContent = 'Введите имя — без него отчёт нельзя будет отправить.';
        form.elements.name.focus();
        return;
      }
      var modeEl = form.querySelector('input[name="mode"]:checked');
      var mode = modeEl ? modeEl.value : 'full';
      var mod = form.elements.module ? form.elements.module.value : '';
      var shuffle = form.elements.shuffle ? form.elements.shuffle.checked : true;
      var a = createAttempt(name, mode, mod, shuffle);
      if (!a.items.length) return;
      state.current = a;
      persist();
      view.screen = 'question';
      render();
      scrollTop();
      var qt = root.querySelector('#q-text'); if (qt) qt.focus({ preventScroll: true });
    }

    function choose(orig) {
      var a = state.current; if (!a) return;
      var it = a.items[a.idx];
      if (typeof a.answers[it.id] === 'number') return;
      a.pending = orig;
      persist();
      // обновляем выделение без полной перерисовки
      var labels = root.querySelectorAll('.q-options .option');
      for (var i = 0; i < labels.length; i++) {
        var inp = labels[i].querySelector('input');
        var on = Number(inp.value) === orig;
        labels[i].classList.toggle('selected', on);
        inp.checked = on;
      }
      var btn = root.querySelector('[data-act="answer"]');
      if (btn) btn.disabled = false;
    }

    function submitAnswer() {
      var a = state.current; if (!a) return;
      var it = a.items[a.idx];
      if (typeof a.pending !== 'number') return;
      a.answers[it.id] = a.pending;
      a.pending = null;
      persist();
      render();
      var nb = root.querySelector('[data-act="next"]'); if (nb) nb.focus({ preventScroll: true });
    }

    function next() {
      var a = state.current; if (!a) return;
      // ищем следующий неотвеченный вопрос (после текущего, затем с начала)
      var n = a.items.length, k;
      for (k = 1; k <= n; k++) {
        var j = (a.idx + k) % n;
        if (typeof a.answers[a.items[j].id] !== 'number') { a.idx = j; a.pending = null; persist(); render(); scrollTop(); return; }
      }
      finish();
    }

    function finish() {
      var r = buildResult(state.current);
      state.history.unshift(r);
      if (state.history.length > HISTORY_MAX) state.history.length = HISTORY_MAX;
      state.current = null;
      persist();
      view.result = r;
      view.screen = 'result';
      render();
      scrollTop();
    }

    function flash(msg) {
      var el = root.querySelector('#quiz-copy-msg');
      if (el) { el.textContent = msg; setTimeout(function () { if (el) el.textContent = ''; }, 3000); }
    }

    root.addEventListener('submit', function (e) {
      var form = e.target;
      if (form && form.getAttribute('data-form') === 'start') { e.preventDefault(); startFromForm(form); }
    });

    root.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'mode') {
        var labels = root.querySelectorAll('.mode-list .option');
        for (var i = 0; i < labels.length; i++) labels[i].classList.toggle('selected', labels[i].querySelector('input').checked);
        var f = root.querySelector('#quiz-mod-field');
        if (f) f.classList.toggle('hidden', t.value !== 'module');
      } else if (t.name === 'q-opt') {
        choose(Number(t.value));
      }
    });

    root.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'quiz-name') {
        var err = root.querySelector('#quiz-name-err'); if (err) err.textContent = '';
      }
    });

    root.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b || !root.contains(b)) return;
      var act = b.getAttribute('data-act');
      switch (act) {
        case 'resume': view.screen = 'question'; render(); scrollTop(); break;
        case 'discard':
          if (window.confirm('Удалить незаконченную попытку? Ответы будут потеряны.')) { state.current = null; persist(); render(); }
          break;
        case 'answer': submitAnswer(); break;
        case 'next': next(); break;
        case 'pause': view.screen = 'start'; render(); scrollTop(); break;
        case 'restart': view.screen = 'start'; view.result = null; render(); scrollTop(); break;
        case 'show-hist':
          var h = state.history[Number(b.getAttribute('data-i'))];
          if (h) { view.result = h; view.screen = 'result'; render(); scrollTop(); }
          break;
        case 'clear-hist':
          if (window.confirm('Очистить историю результатов в этом браузере?')) { state.history = []; persist(); render(); }
          break;
        case 'copy':
          copyText(reportText(view.result), function (ok) {
            if (ok) flash('Скопировано ✓');
            else {
              var ta = root.querySelector('#quiz-report');
              if (ta) { ta.focus(); ta.select(); }
              flash('Не удалось скопировать автоматически — текст выделен, нажмите Ctrl+C');
            }
          });
          break;
        case 'dl-txt': download(fileBase(view.result) + '.txt', reportText(view.result), 'text/plain'); break;
        case 'dl-json': download(fileBase(view.result) + '.json', JSON.stringify(view.result, null, 2), 'application/json'); break;
      }
    });

    // Клавиатура: 1–4 — выбор варианта, Enter — ответить/далее (только когда тест виден и фокус не в поле ввода)
    document.addEventListener('keydown', function (e) {
      if (view.screen !== 'question' || !root.offsetParent) return;
      var tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag) && e.target.name !== 'q-opt') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var a = state.current; if (!a) return;
      var it = a.items[a.idx];
      var k = parseInt(e.key, 10);
      if (k >= 1 && k <= it.order.length) { e.preventDefault(); choose(it.order[k - 1]); return; }
      if (e.key === 'Enter') {
        if (e.target && e.target.tagName === 'BUTTON') return; // кнопка сама обработает
        var answered = typeof a.answers[it.id] === 'number';
        if (answered) { e.preventDefault(); next(); }
        else if (typeof a.pending === 'number') { e.preventDefault(); submitAnswer(); }
      }
    });

    render();
  };
})();

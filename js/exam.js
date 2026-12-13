/* Экзамен по главе: 50 заданий, без подсказок до конца, PDF-протокол по завершении.
   window.initExam(root, moduleId, ctx)
   ctx: { module: {id,title,icon}, lessons: [{id,title}], items: [...], onDone: fn } */
(function () {
  'use strict';

  var KEY = 'iiot-exam';
  var PASS = 0.8;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } }
  function store() {
    var d = load();
    d.profile = d.profile || {};
    d.attempts = d.attempts || {};
    d.progress = d.progress || {};
    return d;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(ts) {
    var d = new Date(ts);
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
  }
  function fmtTime(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ' ч ' : '') + m + ' мин ' + s + ' с';
  }
  function hash(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return ('00000000' + h.toString(16).toUpperCase()).slice(-8);
  }
  function gradeOf(pct) {
    if (pct >= 0.9) return 'Отлично';
    if (pct >= PASS) return 'Хорошо';
    if (pct >= 0.6) return 'Удовлетворительно — не зачтено';
    return 'Неудовлетворительно';
  }
  function fmtSec(sec) {
    sec = Math.max(0, Math.round(sec));
    return sec < 60 ? sec + ' с' : Math.floor(sec / 60) + ' мин ' + pad(sec % 60) + ' с';
  }
  var FAST = 5; // ответ быстрее 5 секунд — подозрительно быстро
  function safeName(s) { return String(s).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_').slice(0, 60); }

  window.initExam = function (root, moduleId, ctx) {
    var Q = window.QKit;
    var esc = Q.esc;
    var items = (ctx.items || []).filter(Q.valid);
    var mod = ctx.module || { id: moduleId, title: moduleId };
    var lessonTitle = {};
    (ctx.lessons || []).forEach(function (l) { lessonTitle[l.id] = l.title; });

    if (!items.length) {
      root.innerHTML = '<div class="empty"><b>Экзамен по этой главе ещё готовится</b><p>Вопросы появятся позже.</p></div>';
      return;
    }

    var st = null; // текущая попытка

    function persist() {
      var d = store();
      if (st && !st.finished) { st.lastSeen = Date.now(); d.progress[moduleId] = st; } else delete d.progress[moduleId];
      save(d);
    }

    /* ---------- Стартовый экран ---------- */
    function start() {
      var d = store();
      var saved = d.progress[moduleId];
      if (saved && (!saved.order || saved.order.length !== items.length)) saved = null;
      var atts = (d.attempts[moduleId] || []).slice().reverse();
      var best = atts.reduce(function (b, a) { return !b || a.pct > b.pct ? a : b; }, null);
      root.innerHTML =
        '<div class="ex-grid">' +
          '<div class="lc-card ex-start">' +
            '<span class="kicker">Экзамен по главе</span>' +
            '<h2>' + esc((mod.icon ? mod.icon + ' ' : '') + mod.title) + '</h2>' +
            '<ul class="ex-rules">' +
              '<li><b>' + items.length + ' заданий</b> по всем урокам главы, в случайном порядке</li>' +
              '<li>Подсказок «верно / неверно» во время экзамена <b>нет</b> — разбор будет в конце</li>' +
              '<li>Можно возвращаться к любому вопросу и менять ответ до нажатия «Завершить»</li>' +
              '<li>Зачёт — от <b>' + Math.round(PASS * 100) + '%</b> правильных (' + Math.ceil(items.length * PASS) + ' из ' + items.length + ')</li>' +
              '<li><b>Не уходите со страницы.</b> Сайт отмечает, сколько раз и на сколько вы переключались на другие вкладки или программы, и сколько времени ушло на каждый вопрос. Это попадёт в протокол</li>' +
              '<li>После завершения автоматически скачается <b>PDF-протокол</b> с результатом, датой и местом проведения</li>' +
            '</ul>' +
            (saved ?
              '<div class="note"><p><b>Есть незаконченный экзамен</b> от ' + fmtDate(saved.startedAt) + ' ' + fmtTime(saved.startedAt) +
              ' (' + esc(saved.name) + ', отвечено ' + countAnswered(saved) + ' из ' + items.length + ').</p>' +
              '<div class="btn-row"><button type="button" class="btn btn-primary" data-ex="resume">Продолжить</button>' +
              '<button type="button" class="btn btn-ghost" data-ex="discard">Удалить и начать заново</button></div></div>' : '') +
            '<form class="stack" data-ex-form' + (saved ? ' hidden' : '') + '>' +
              '<div class="field"><label for="ex-name">Фамилия и имя (попадут в протокол)</label>' +
                '<input class="input" id="ex-name" required maxlength="80" autocomplete="name" placeholder="Например: Иванов Пётр" value="' + esc(d.profile.name || '') + '"></div>' +
              '<div class="field"><label for="ex-place">Место проведения</label>' +
                '<input class="input" id="ex-place" required maxlength="120" placeholder="Например: Прага, офис компании" value="' + esc(d.profile.place || '') + '"></div>' +
              '<p class="small muted" data-ex-err role="alert"></p>' +
              '<div class="btn-row"><button type="submit" class="btn btn-primary btn-lg">Начать экзамен</button></div>' +
            '</form>' +
          '</div>' +
          '<div class="lc-card ex-side">' +
            '<span class="kicker">Ваши попытки</span>' +
            (atts.length ?
              '<p class="small">Лучший результат: <b>' + best.score + ' из ' + best.total + ' (' + Math.round(best.pct * 100) + '%)</b> ' +
                (best.passed ? '<span class="badge badge-run">зачтено</span>' : '<span class="badge badge-alarm">не зачтено</span>') + '</p>' +
              '<ul class="ex-attempts">' + atts.slice(0, 8).map(function (a) {
                return '<li><span class="status-dot ' + (a.passed ? 'run' : 'alarm') + '"></span>' +
                  '<span>' + fmtDate(a.finishedAt) + ' · ' + esc(a.place) + '</span><b class="mono">' + Math.round(a.pct * 100) + '%</b></li>';
              }).join('') + '</ul>' :
              '<p class="muted small">Вы ещё не сдавали этот экзамен. Перед экзаменом пройдите все уроки главы и мини-проверки после них.</p>') +
          '</div>' +
        '</div>';
      var form = root.querySelector('[data-ex-form]');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = root.querySelector('#ex-name').value.trim();
        var place = root.querySelector('#ex-place').value.trim();
        var err = root.querySelector('[data-ex-err]');
        if (name.length < 2) { err.textContent = 'Введите фамилию и имя.'; return; }
        if (place.length < 2) { err.textContent = 'Укажите место проведения экзамена.'; return; }
        var dd = store(); dd.profile = { name: name, place: place }; save(dd);
        begin(name, place);
      });
    }

    function countAnswered(s) {
      return s.order.filter(function (idx, k) { return Q.answered(items[idx], s.views[k]); }).length;
    }

    function begin(name, place) {
      var order = Q.shuffle(items.map(function (_, i) { return i; }));
      st = {
        name: name, place: place, startedAt: Date.now(), i: 0, finished: false,
        order: order, views: order.map(function (idx) { return Q.newView(items[idx]); })
      };
      ensureTrack(st);
      persist();
      question();
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /* ---------- Контроль: уходы со страницы и время по вопросам ---------- */
    function ensureTrack(s) {
      var n = s.order.length;
      if (!s.qtime || s.qtime.length !== n) s.qtime = s.order.map(function () { return 0; });
      if (!s.qaway || s.qaway.length !== n) s.qaway = s.order.map(function () { return 0; });
      if (!s.away) s.away = { count: 0, ms: 0 };
      if (!s.events) s.events = [];
    }
    var qStart = 0;     // когда начался отсчёт по текущему вопросу
    var awayAt = 0;     // когда ушли со страницы (0 — на странице)
    function active() { return !!(st && !st.finished && root.isConnected && root.querySelector('.ex-q')); }
    function tick() {   // прибавить прошедшее время к текущему вопросу
      if (!st || !qStart) return;
      var now = Date.now();
      st.qtime[st.i] += now - qStart;
      qStart = now;
    }
    function leave(kind) {
      if (!active() || awayAt) return;
      tick(); qStart = 0;
      awayAt = Date.now();
      st.away.count++; st.qaway[st.i]++;
      st.events.push({ at: awayAt, q: st.i + 1, kind: kind });
      if (st.events.length > 200) st.events.shift();
      persist();
    }
    function back() {
      if (!awayAt) return;
      if (!st || st.finished) { awayAt = 0; return; }
      var ms = Date.now() - awayAt;
      st.away.ms += ms;
      var ev = st.events[st.events.length - 1]; if (ev) ev.ms = ms;
      awayAt = 0; qStart = Date.now();
      persist();
      var c = root.querySelector('[data-ex-away]'); if (c) c.innerHTML = awayText();
    }
    function awayText() {
      var a = st.away;
      return a.count ? '<span class="badge badge-alarm">Уходов со страницы: ' + a.count + '</span>' : '';
    }
    function onVis() {
      if (!root.isConnected) { detach(); return; }
      if (document.hidden) leave('вкладка скрыта'); else if (document.hasFocus()) back();
    }
    function onBlur() { if (!root.isConnected) { detach(); return; } leave('окно потеряло фокус'); }
    function onFocus() { if (!root.isConnected) { detach(); return; } if (!document.hidden) back(); }
    function onHide() { if (active()) { tick(); st.lastSeen = Date.now(); persist(); } }
    function detach() {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pagehide', onHide);
    }
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('pagehide', onHide);

    // экзамен был прерван (закрыли вкладку, ушли на другую страницу сайта) и продолжен
    function resumeGap() {
      ensureTrack(st);
      var gap = st.lastSeen ? Date.now() - st.lastSeen : 0;
      if (gap > 3000) {
        st.away.count++; st.away.ms += gap; st.qaway[st.i]++;
        st.events.push({ at: st.lastSeen, q: st.i + 1, kind: 'экзамен прерван и продолжен позже', ms: gap });
      }
    }

    /* ---------- Вопрос ---------- */
    function question() {
      var it = items[st.order[st.i]], v = st.views[st.i];
      var n = items.length, done = countAnswered(st);
      root.innerHTML =
        '<div class="lc-card ex-q">' +
          '<div class="ex-top">' +
            '<span class="kicker">Вопрос ' + (st.i + 1) + ' из ' + n + ' · ' + esc(Q.TYPE_LABEL[it.type]) + '</span>' +
            '<span class="small muted">Отвечено ' + done + ' из ' + n + '</span>' +
            '<span data-ex-away>' + awayText() + '</span>' +
          '</div>' +
          '<div class="progress"><div class="progress-bar" style="width:' + Math.round(done / n * 100) + '%"></div></div>' +
          '<div class="ex-nav" role="navigation" aria-label="Номера вопросов">' + st.order.map(function (idx, k) {
            var cls = Q.answered(items[idx], st.views[k]) ? 'on' : '';
            if (k === st.i) cls += ' cur';
            return '<button type="button" class="' + cls + '" data-ex="go" data-k="' + k + '" aria-label="Вопрос ' + (k + 1) + '">' + (k + 1) + '</button>';
          }).join('') + '</div>' +
          Q.aiTag() + '<h3 class="lc-q">' + esc(it.q) + '</h3>' +
          Q.body(it, v, {}) +
          '<div class="btn-row ex-actions">' +
            '<button type="button" class="btn" data-ex="prev"' + (st.i === 0 ? ' disabled' : '') + '>← Назад</button>' +
            (st.i < n - 1 ? '<button type="button" class="btn btn-primary" data-ex="next">Дальше →</button>' : '') +
            '<span class="ex-spacer"></span>' +
            '<button type="button" class="btn ' + (done === n ? 'btn-success' : 'btn-ghost') + '" data-ex="finish">Завершить экзамен</button>' +
          '</div>' +
          '<div data-ex-confirm></div>' +
        '</div>';
      var inp = root.querySelector('[data-lc-num]');
      if (inp) {
        inp.addEventListener('input', function () { v.val = inp.value; persist(); refreshNav(); });
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(st.i + 1); } });
      }
      Q.bindDrag(root, v, function () { persist(); question(); });
      if (!qStart && !awayAt) qStart = Date.now();
    }

    function refreshNav() {
      var btn = root.querySelector('.ex-nav button[data-k="' + st.i + '"]');
      var it = items[st.order[st.i]];
      if (btn) btn.classList.toggle('on', Q.answered(it, st.views[st.i]));
      var done = countAnswered(st);
      var bar = root.querySelector('.progress-bar'); if (bar) bar.style.width = Math.round(done / items.length * 100) + '%';
      var lbl = root.querySelector('.ex-top .small.muted'); if (lbl) lbl.textContent = 'Отвечено ' + done + ' из ' + items.length;
    }

    function go(k) {
      if (k < 0 || k >= items.length) return;
      tick();
      st.i = k; persist(); question();
      var top = root.getBoundingClientRect().top;
      if (top < 0) root.scrollIntoView({ block: 'start' });
    }

    function askFinish() {
      var left = items.length - countAnswered(st);
      var box = root.querySelector('[data-ex-confirm]');
      box.innerHTML = '<div class="' + (left ? 'warn' : 'note') + ' ex-confirm"><p>' +
        (left ? '<b>Без ответа осталось ' + left + ' ' + Q.plural(left, 'вопрос', 'вопроса', 'вопросов') + '.</b> Они будут засчитаны как неверные. ' : '') +
        'Завершить экзамен? Изменить ответы после этого будет нельзя.</p>' +
        '<div class="btn-row"><button type="button" class="btn btn-primary" data-ex="finish-yes">Да, завершить и скачать PDF</button>' +
        '<button type="button" class="btn btn-ghost" data-ex="finish-no">Вернуться к вопросам</button></div></div>';
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    /* ---------- Результат ---------- */
    function finish() {
      tick(); qStart = 0;
      ensureTrack(st);
      var res = st.order.map(function (idx, k) { return Q.grade(items[idx], st.views[k]); });
      var score = res.filter(Boolean).length, total = items.length, pct = score / total;
      var finishedAt = Date.now();
      var byLesson = {};
      st.order.forEach(function (idx, k) {
        var lid = items[idx].lesson || '—';
        byLesson[lid] = byLesson[lid] || { ok: 0, total: 0 };
        byLesson[lid].total++; if (res[k]) byLesson[lid].ok++;
      });
      var lessonOrder = (ctx.lessons || []).map(function (l) { return l.id; }).filter(function (id) { return byLesson[id]; });
      Object.keys(byLesson).forEach(function (id) { if (lessonOrder.indexOf(id) < 0) lessonOrder.push(id); });
      var code = 'IIOT-' + moduleId.toUpperCase() + '-' + hash([st.name, st.place, moduleId, score, total, st.startedAt, finishedAt, st.away.count, Math.round(st.away.ms / 1000)].join('|'));
      var r = {
        module: moduleId, moduleTitle: mod.title, name: st.name, place: st.place,
        startedAt: st.startedAt, finishedAt: finishedAt, duration: (finishedAt - st.startedAt) / 1000,
        score: score, total: total, pct: pct, passed: pct >= PASS, grade: gradeOf(pct), code: code,
        lessons: lessonOrder.map(function (id) { return { id: id, title: lessonTitle[id] || id, ok: byLesson[id].ok, total: byLesson[id].total }; }),
        away: { count: st.away.count, sec: st.away.ms / 1000, events: st.events.slice() },
        times: st.order.map(function (idx, k) {
          return { n: k + 1, q: items[idx].q, sec: st.qtime[k] / 1000, away: st.qaway[k], ok: !!res[k], answered: Q.answered(items[idx], st.views[k]) };
        }),
        mistakes: st.order.map(function (idx, k) {
          if (res[k]) return null;
          var it = items[idx];
          return { n: k + 1, q: it.q, lesson: lessonTitle[it.lesson] || it.lesson || '', given: Q.givenText(it, st.views[k]), correct: Q.correctText(it), explain: it.explain || '' };
        }).filter(Boolean)
      };
      st.finished = true;
      var d = store();
      delete d.progress[moduleId];
      d.attempts[moduleId] = (d.attempts[moduleId] || []).concat([{
        finishedAt: finishedAt, score: score, total: total, pct: pct, passed: r.passed, place: st.place, name: st.name, code: code,
        away: r.away.count, awaySec: Math.round(r.away.sec)
      }]).slice(-30);
      save(d);
      st = null;
      showResult(r);
      downloadPdf(r);
      if (typeof ctx.onDone === 'function') { try { ctx.onDone(r); } catch (e) { /* ignore */ } }
    }

    function timeStats(r) {
      var ans = r.times.filter(function (t) { return t.answered; });
      var sum = ans.reduce(function (a, t) { return a + t.sec; }, 0);
      return {
        avg: ans.length ? sum / ans.length : 0,
        fast: r.times.filter(function (t) { return t.answered && t.sec < FAST; }).length,
        max: r.times.reduce(function (m, t) { return t.sec > m.sec ? t : m; }, { sec: 0, n: 0 })
      };
    }

    function showResult(r) {
      var ts = timeStats(r);
      root.innerHTML =
        '<div class="lc-card lc-result">' +
          Q.ring(r.pct, r.passed, 'зачтено', 'не зачтено') +
          '<div>' +
            '<span class="kicker">Результат экзамена · ' + esc(mod.title) + '</span>' +
            '<h2>' + r.score + ' из ' + r.total + ' · ' + esc(r.grade) + '</h2>' +
            '<p>' + (r.passed ? 'Поздравляем! Экзамен по главе сдан.' :
              'Для зачёта нужно ' + Math.ceil(r.total * PASS) + ' из ' + r.total + '. Посмотрите разбор ошибок, перечитайте уроки, где было больше всего ошибок, и попробуйте снова.') + '</p>' +
            '<dl class="ex-meta">' +
              '<dt>Экзаменуемый</dt><dd>' + esc(r.name) + '</dd>' +
              '<dt>Место</dt><dd>' + esc(r.place) + '</dd>' +
              '<dt>Дата</dt><dd>' + fmtDate(r.finishedAt) + ', ' + fmtTime(r.startedAt) + '–' + fmtTime(r.finishedAt) + '</dd>' +
              '<dt>Длительность</dt><dd>' + fmtDur(r.duration) + '</dd>' +
              '<dt>Уходы со страницы</dt><dd>' + (r.away.count ? '<b class="ex-flag">' + r.away.count + ' ' + Q.plural(r.away.count, 'раз', 'раза', 'раз') + ', всего ' + fmtDur(r.away.sec) + '</b>' : 'ни разу') + '</dd>' +
              '<dt>Время на вопрос</dt><dd>в среднем ' + fmtSec(ts.avg) + (ts.fast ? ' · <b class="ex-flag">быстрее ' + FAST + ' с: ' + ts.fast + '</b>' : '') + '</dd>' +
              '<dt>Код протокола</dt><dd class="mono">' + esc(r.code) + '</dd>' +
            '</dl>' +
            '<p class="small muted" data-ex-pdfmsg>PDF-протокол скачивается автоматически. Если загрузка не началась — нажмите кнопку ниже.</p>' +
            '<div class="btn-row">' +
              '<button type="button" class="btn btn-primary" data-ex="pdf">⬇ Скачать PDF-протокол</button>' +
              '<button type="button" class="btn" data-ex="again">Сдать ещё раз</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="lc-card ex-breakdown">' +
          '<h3>Результат по урокам</h3>' +
          '<table class="result-table"><thead><tr><th>Урок</th><th>Верно</th><th style="width:40%"></th></tr></thead><tbody>' +
          r.lessons.map(function (l) {
            var p = l.total ? l.ok / l.total : 0;
            var cls = p >= PASS ? 'run' : (p >= 0.5 ? 'idle' : 'alarm');
            return '<tr><td><a href="#/lesson/' + encodeURIComponent(l.id) + '">' + esc(l.title) + '</a></td>' +
              '<td class="mono">' + l.ok + '/' + l.total + '</td>' +
              '<td><div class="progress ' + cls + '"><div class="progress-bar" style="width:' + Math.round(p * 100) + '%"></div></div></td></tr>';
          }).join('') + '</tbody></table>' +
          (r.mistakes.length ?
            '<details class="ex-mistakes"><summary>Разбор ошибок (' + r.mistakes.length + ')</summary><ol>' +
            r.mistakes.map(function (m) {
              return '<li><p><b>' + esc(m.q) + '</b><br><span class="small muted">Урок: ' + esc(m.lesson) + '</span></p>' +
                '<p class="small"><span class="badge badge-alarm">ваш ответ</span> ' + esc(m.given) + '</p>' +
                '<p class="small"><span class="badge badge-run">правильно</span> ' + esc(m.correct) + '</p>' +
                (m.explain ? '<p class="small muted">' + esc(m.explain) + '</p>' : '') + '</li>';
            }).join('') + '</ol></details>' : '<p>Ошибок нет — превосходно!</p>') +
          '<details class="ex-mistakes"><summary>Время по вопросам</summary>' +
          '<table class="result-table ex-times"><thead><tr><th>№</th><th>Вопрос</th><th>Время</th><th>Уходы</th><th></th></tr></thead><tbody>' +
          r.times.map(function (t) {
            var fast = t.answered && t.sec < FAST;
            return '<tr><td class="mono">' + t.n + '</td><td>' + esc(t.q) + '</td>' +
              '<td class="mono' + (fast ? ' ex-flag' : '') + '">' + fmtSec(t.sec) + '</td>' +
              '<td class="mono' + (t.away ? ' ex-flag' : '') + '">' + (t.away || '—') + '</td>' +
              '<td>' + (t.ok ? '<span class="badge badge-run">верно</span>' : '<span class="badge badge-alarm">' + (t.answered ? 'неверно' : 'нет ответа') + '</span>') + '</td></tr>';
          }).join('') + '</tbody></table></details>' +
        '</div>';
      Q.animateRing(root);
      root.__lastResult = r;
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /* ---------- PDF ---------- */
    function downloadPdf(r) {
      var msg = root.querySelector('[data-ex-pdfmsg]');
      try {
        var doc = window.PagedCanvas.create({ footer: 'IIoT Академия · протокол ' + r.code });
        var col = r.passed ? '#15803d' : '#b91c1c';
        var ts = timeStats(r);
        doc.text('IIoT АКАДЕМИЯ · ОТ ДАТЧИКА ДО ОБЛАКА', { size: 20, weight: 700, color: '#0277bd', after: 6 });
        doc.text('Протокол экзамена', { size: 56, weight: 800, after: 4 });
        doc.text('Глава: ' + r.moduleTitle, { size: 30, weight: 500, color: '#374151', after: 24 });
        doc.banner(r.passed ? 'ЗАЧТЕНО' : 'НЕ ЗАЧТЕНО',
          r.score + ' из ' + r.total + ' правильных ответов · ' + Math.round(r.pct * 100) + '% · ' + r.grade, col);
        doc.space(10);
        doc.fields([
          ['Экзаменуемый', r.name, '#111827'],
          ['Место проведения', r.place],
          ['Дата проведения', fmtDate(r.finishedAt)],
          ['Время', fmtTime(r.startedAt) + ' – ' + fmtTime(r.finishedAt) + ' (' + fmtDur(r.duration) + ')'],
          ['Уходы со страницы', r.away.count ? r.away.count + ' ' + Q.plural(r.away.count, 'раз', 'раза', 'раз') + ', всего ' + fmtDur(r.away.sec) : 'ни разу', r.away.count ? '#b91c1c' : '#15803d'],
          ['Время на вопрос', 'в среднем ' + fmtSec(ts.avg) + ' · быстрее ' + FAST + ' с: ' + ts.fast + ' · дольше всего: №' + ts.max.n + ' (' + fmtSec(ts.max.sec) + ')', ts.fast >= 5 ? '#b91c1c' : null],
          ['Количество заданий', String(r.total)],
          ['Порог зачёта', Math.round(PASS * 100) + '% (' + Math.ceil(r.total * PASS) + ' из ' + r.total + ')'],
          ['Код протокола', r.code]
        ]);
        doc.space(16);
        doc.rule();
        doc.text('Результат по урокам', { size: 30, weight: 700, after: 8 });
        doc.table(
          [{ title: 'Урок', w: 620 }, { title: 'Верно', w: 140 }, { title: '%', w: 100 }, { title: '', w: 180 }],
          r.lessons.map(function (l) {
            var p = l.total ? l.ok / l.total : 0;
            var c = p >= PASS ? '#16a34a' : (p >= 0.5 ? '#d97706' : '#dc2626');
            return [l.title, l.ok + ' / ' + l.total, { text: Math.round(p * 100) + '%', color: c }, { bar: p, color: c }];
          })
        );
        doc.space(30);
        doc.text('Подпись экзаменуемого: ____________________          Подпись проверяющего: ____________________', { size: 22, color: '#374151' });

        if (r.mistakes.length) {
          doc.newPage();
          doc.text('Разбор ошибок', { size: 40, weight: 800, after: 4 });
          doc.text(r.name + ' · ' + r.moduleTitle + ' · ' + fmtDate(r.finishedAt), { size: 22, color: '#6b7280', after: 20 });
          r.mistakes.forEach(function (m, i) {
            doc.keep(Math.min(520, 190 + Math.ceil((m.q.length + m.given.length + m.correct.length + m.explain.length) / 70) * 30));
            doc.text((i + 1) + '. ' + m.q, { size: 24, weight: 700, after: 2 });
            if (m.lesson) doc.text('Урок: ' + m.lesson, { size: 19, color: '#6b7280', indent: 34 });
            doc.text('Ответ: ' + m.given, { size: 21, color: '#b91c1c', indent: 34 });
            doc.text('Правильно: ' + m.correct, { size: 21, color: '#15803d', indent: 34 });
            if (m.explain) doc.text(m.explain, { size: 19, color: '#4b5563', indent: 34 });
            doc.space(14);
          });
        }
        // Контроль времени и уходов со страницы
        doc.newPage();
        doc.text('Время по вопросам и уходы со страницы', { size: 40, weight: 800, after: 4 });
        doc.text('Уход — переключение на другую вкладку или программу во время экзамена. Красным: ответ быстрее ' + FAST + ' с или уход со страницы на этом вопросе.', { size: 20, color: '#6b7280', after: 16 });
        doc.table(
          [{ title: 'Вопрос', w: 680 }, { title: 'Время', w: 150 }, { title: 'Уходы', w: 100 }, { title: 'Итог', w: 110 }],
          r.times.map(function (t) {
            var q = t.n + '. ' + (t.q.length > 90 ? t.q.slice(0, 88) + '…' : t.q);
            var fast = t.answered && t.sec < FAST;
            return [q, { text: fmtSec(t.sec), color: fast ? '#b91c1c' : '#111827' },
              { text: t.away ? String(t.away) : '—', color: t.away ? '#b91c1c' : '#9ca3af' },
              { text: t.ok ? 'верно' : (t.answered ? 'неверно' : 'нет'), color: t.ok ? '#15803d' : '#b91c1c' }];
          })
        );
        if (r.away.events.length) {
          doc.space(10);
          doc.text('Журнал уходов со страницы', { size: 28, weight: 700, after: 8 });
          r.away.events.forEach(function (ev, i) {
            doc.text((i + 1) + '. ' + fmtTime(ev.at) + ':' + pad(new Date(ev.at).getSeconds()) + ' · вопрос №' + ev.q + ' · ' + ev.kind +
              (ev.ms != null ? ' · отсутствовал ' + fmtDur(ev.ms / 1000) : ''), { size: 20, color: '#374151' });
          });
        }

        var blob = doc.toPdf('Протокол экзамена — ' + r.moduleTitle + ' — ' + r.name);
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        var d = new Date(r.finishedAt);
        a.href = url;
        a.download = 'Экзамен_' + safeName(r.moduleTitle) + '_' + safeName(r.name) + '_' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.pdf';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        if (msg) msg.textContent = 'PDF-протокол сохранён в папку загрузок: ' + a.download;
      } catch (e) {
        if (window.console) console.error(e);
        if (msg) msg.textContent = 'Не удалось создать PDF: ' + e.message;
      }
    }

    /* ---------- События ---------- */
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ex],[data-lc]');
      if (!b || b.disabled || !root.contains(b)) return;
      var a = b.getAttribute('data-ex');
      if (a) {
        switch (a) {
          case 'resume': st = store().progress[moduleId]; resumeGap(); qStart = 0; awayAt = 0; persist(); question(); return;
          case 'discard': var d = store(); delete d.progress[moduleId]; save(d); start(); return;
          case 'go': go(Number(b.getAttribute('data-k'))); return;
          case 'prev': go(st.i - 1); return;
          case 'next': go(st.i + 1); return;
          case 'finish': askFinish(); return;
          case 'finish-no': root.querySelector('[data-ex-confirm]').innerHTML = ''; return;
          case 'finish-yes': finish(); return;
          case 'pdf': if (root.__lastResult) downloadPdf(root.__lastResult); return;
          case 'again': start(); root.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
        }
        return;
      }
      if (st && !st.finished && Q.act(b.getAttribute('data-lc'), b, items[st.order[st.i]], st.views[st.i])) {
        persist(); question();
      }
    });

    start();
  };
})();

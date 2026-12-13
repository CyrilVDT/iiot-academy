/* Мини-проверка после урока (использует js/qkit.js).
   window.initLessonCheck(root, lessonId, items, { onPass: function(id){} }) */
(function () {
  'use strict';

  var STORE_KEY = 'iiot-checks';
  var PASS = 0.8;

  function load() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { return {}; } }
  function save(d) { try { localStorage.setItem(STORE_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } }

  window.initLessonCheck = function (root, lessonId, rawItems, opts) {
    var Q = window.QKit;
    if (!Q) return;
    var esc = Q.esc;
    opts = opts || {};
    var items = (rawItems || []).filter(Q.valid);
    if (!root || !items.length) return;

    var st;
    function reset() {
      st = { i: 0, results: [], checked: false, view: items.map(Q.newView) };
    }

    function intro() {
      var best = load()[lessonId];
      var types = {};
      items.forEach(function (it) { types[it.type] = true; });
      root.innerHTML =
        '<div class="lc-card lc-intro">' +
          '<div class="lc-intro-text">' +
            '<span class="kicker">Проверка знаний</span>' +
            '<h2>Проверьте себя по этому уроку</h2>' +
            '<p class="muted">' + items.length + ' ' + Q.plural(items.length, 'задание', 'задания', 'заданий') +
              ' · для зачёта нужно ' + Math.round(PASS * 100) + '% правильных. Зачёт отмечает урок пройденным.</p>' +
            '<div class="lc-types">' + Object.keys(types).map(function (t) {
              return '<span class="badge"><b class="mono">' + Q.TYPE_ICON[t] + '</b> ' + esc(Q.TYPE_LABEL[t]) + '</span>';
            }).join('') + '</div>' +
            (best ? '<p class="small">Лучший результат: <b>' + best.score + ' из ' + best.total + '</b>' +
              (best.score / best.total >= PASS ? ' <span class="badge badge-run">зачёт</span>' : '') + '</p>' : '') +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-lg" data-lc="start">' + (best ? 'Пройти ещё раз' : 'Начать проверку') + '</button>' +
        '</div>';
    }

    function dots() {
      return '<div class="lc-dots" aria-hidden="true">' + items.map(function (_, k) {
        var r = st.results[k];
        var cls = r === true ? 'ok' : r === false ? 'bad' : (k === st.i ? 'cur' : '');
        return '<i class="' + cls + '"></i>';
      }).join('') + '</div>';
    }

    function question() {
      var it = items[st.i], v = st.view[st.i];
      var res = st.results[st.i];
      var last = st.i === items.length - 1;
      root.innerHTML =
        '<div class="lc-card">' +
          '<div class="lc-head">' +
            '<span class="kicker">Задание ' + (st.i + 1) + ' из ' + items.length + ' · ' + esc(Q.TYPE_LABEL[it.type]) + '</span>' +
            dots() +
          '</div>' +
          '<h3 class="lc-q">' + esc(it.q) + '</h3>' + Q.aiTag() +
          Q.body(it, v, { checked: st.checked, result: res }) +
          (st.checked ?
            '<div class="lc-feedback ' + (res ? 'ok' : 'bad') + '" role="status">' +
              '<b>' + (res ? '✓ Правильно!' : '✕ Не совсем так.') + '</b>' +
              (it.explain ? '<p>' + esc(it.explain) + '</p>' : '') +
            '</div>' : '') +
          '<div class="btn-row lc-actions">' +
            (st.checked ?
              '<button type="button" class="btn btn-primary" data-lc="next">' + (last ? 'Показать результат' : 'Дальше →') + '</button>' :
              '<button type="button" class="btn btn-primary" data-lc="check"' + (Q.ready(it, v) ? '' : ' disabled') + '>Проверить</button>') +
          '</div>' +
        '</div>';
      var inp = root.querySelector('[data-lc-num]');
      if (inp && !st.checked) {
        inp.addEventListener('input', function () {
          v.val = inp.value;
          var b = root.querySelector('[data-lc="check"]');
          if (b) b.disabled = !Q.ready(it, v);
        });
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' && Q.ready(it, v)) { e.preventDefault(); check(); }
        });
      }
      if (!st.checked) Q.bindDrag(root, v, question);
    }

    function check() {
      var it = items[st.i], v = st.view[st.i];
      if (!Q.ready(it, v)) return;
      st.results[st.i] = Q.grade(it, v);
      st.checked = true;
      question();
    }

    function result() {
      var score = st.results.filter(Boolean).length, total = items.length;
      var pct = score / total, ok = pct >= PASS;
      var data = load(), prev = data[lessonId];
      if (!prev || score >= prev.score) data[lessonId] = { score: score, total: total, ts: Date.now() };
      save(data);
      if (ok && typeof opts.onPass === 'function') { try { opts.onPass(lessonId); } catch (e) { /* ignore */ } }
      root.innerHTML =
        '<div class="lc-card lc-result">' +
          Q.ring(pct, ok) +
          '<div>' +
            '<span class="kicker">Результат проверки</span>' +
            '<h2>' + score + ' из ' + total + ' ' + Q.plural(total, 'задания', 'заданий', 'заданий') + '</h2>' +
            '<p>' + (ok ? 'Отлично! Урок засчитан и отмечен как пройденный.' :
              'Для зачёта нужно ' + Math.ceil(total * PASS) + ' из ' + total + '. Перечитайте урок — особенно то, где были ошибки, — и попробуйте ещё раз.') + '</p>' +
            '<ul class="lc-summary">' + items.map(function (it, k) {
              return '<li class="' + (st.results[k] ? 'ok' : 'bad') + '"><span>' + (st.results[k] ? '✓' : '✕') + '</span>' + esc(it.q) + '</li>';
            }).join('') + '</ul>' +
            '<div class="btn-row">' +
              '<button type="button" class="btn ' + (ok ? '' : 'btn-primary') + '" data-lc="start">Пройти ещё раз</button>' +
              (ok ? '' : '<button type="button" class="btn btn-ghost" data-lc="top">↑ К началу урока</button>') +
            '</div>' +
          '</div>' +
        '</div>';
      Q.animateRing(root);
    }

    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-lc]');
      if (!b || b.disabled || !root.contains(b)) return;
      var a = b.getAttribute('data-lc');
      switch (a) {
        case 'start': reset(); question(); root.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
        case 'top': window.scrollTo({ top: 0, behavior: 'smooth' }); return;
        case 'check': check(); return;
        case 'next':
          if (st.i < items.length - 1) { st.i++; st.checked = false; question(); }
          else result();
          root.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
      }
      if (!st.checked && Q.act(a, b, items[st.i], st.view[st.i])) question();
    });

    reset();
    intro();
  };
})();

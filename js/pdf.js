/* Минимальный PDF без библиотек: страницы A4 рисуются на canvas (кириллица — системными шрифтами)
   и вкладываются в PDF как JPEG-изображения.
   var doc = PagedCanvas.create();  doc.title(...); doc.text(...); ...; var blob = doc.toPdf('Заголовок'); */
(function () {
  'use strict';

  var W = 1240, H = 1754;              // A4 при 150 dpi
  var M = 100;                         // поля
  var FONT = '"Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif';
  var MONO = 'Consolas, "Courier New", monospace';

  function newCanvas() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.textBaseline = 'top';
    return c;
  }

  function wrap(g, text, maxW) {
    var out = [];
    String(text == null ? '' : text).split('\n').forEach(function (para) {
      var words = para.split(/\s+/), line = '';
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (g.measureText(test).width <= maxW || !line) {
          // очень длинное слово — режем по символам
          if (g.measureText(test).width > maxW && !line) {
            var chunk = '';
            for (var i = 0; i < w.length; i++) {
              if (g.measureText(chunk + w[i]).width > maxW) { out.push(chunk); chunk = ''; }
              chunk += w[i];
            }
            line = chunk;
          } else line = test;
        } else { out.push(line); line = w; }
      });
      out.push(line);
    });
    return out;
  }

  function create(opts) {
    opts = opts || {};
    var pages = [];
    var c, g, y;
    var footer = opts.footer || '';

    function page() {
      c = newCanvas(); g = c.getContext('2d'); y = M;
      pages.push(c);
      // верхняя полоса
      g.fillStyle = '#0b2540'; g.fillRect(0, 0, W, 18);
      g.fillStyle = '#29b6f6'; g.fillRect(0, 18, W, 5);
    }
    function ensure(h) { if (y + h > H - M - 40) page(); }
    function font(size, weight, family) { g.font = (weight || 400) + ' ' + size + 'px ' + (family || FONT); }

    page();

    var api = {
      W: W, M: M,
      get y() { return y; },
      space: function (h) { y += h; },
      keep: function (h) { ensure(h); },
      text: function (str, o) {
        o = o || {};
        var size = o.size || 26, lh = Math.round(size * (o.lh || 1.4));
        font(size, o.weight, o.mono ? MONO : null);
        var x = M + (o.indent || 0), maxW = (o.width || (W - 2 * M)) - (o.indent || 0);
        var lines = wrap(g, str, maxW);
        lines.forEach(function (ln) {
          ensure(lh);
          font(size, o.weight, o.mono ? MONO : null);
          g.fillStyle = o.color || '#111827';
          if (o.align === 'center') { g.textAlign = 'center'; g.fillText(ln, W / 2, y); g.textAlign = 'left'; }
          else g.fillText(ln, x, y);
          y += lh;
        });
        if (o.after) y += o.after;
      },
      rule: function (color, h) {
        ensure(20);
        g.fillStyle = color || '#d1d5db'; g.fillRect(M, y, W - 2 * M, h || 2);
        y += (h || 2) + 18;
      },
      // таблица «ключ — значение»
      fields: function (rows) {
        rows.forEach(function (r) {
          font(24, 400);
          var lines = wrap(g, r[1], W - 2 * M - 330);
          var h = Math.max(1, lines.length) * 36 + 10;
          ensure(h);
          font(22, 600); g.fillStyle = '#6b7280'; g.fillText(r[0], M, y + 2);
          font(26, r[2] ? 700 : 400); g.fillStyle = r[2] || '#111827';
          lines.forEach(function (ln, i) { g.fillText(ln, M + 330, y + i * 36); });
          y += h;
        });
      },
      // большая плашка с результатом
      banner: function (title, sub, color) {
        ensure(150);
        g.fillStyle = color; g.globalAlpha = 0.1; g.fillRect(M, y, W - 2 * M, 130); g.globalAlpha = 1;
        g.fillStyle = color; g.fillRect(M, y, 10, 130);
        font(52, 800); g.fillText(title, M + 40, y + 22);
        font(26, 500); g.fillStyle = '#374151'; g.fillText(sub, M + 40, y + 86);
        y += 150;
      },
      // таблица с колонками и полосой прогресса
      table: function (cols, rows) {
        var widths = cols.map(function (cl) { return cl.w; });
        var x0 = M;
        ensure(50);
        font(20, 700); g.fillStyle = '#6b7280';
        var x = x0;
        cols.forEach(function (cl, i) { g.fillText(cl.title, x + 8, y + 10); x += widths[i]; });
        y += 44;
        g.fillStyle = '#d1d5db'; g.fillRect(M, y - 4, W - 2 * M, 2);
        rows.forEach(function (r, ri) {
          font(22, 400);
          var lines = wrap(g, r[0], widths[0] - 16);
          var h = Math.max(1, lines.length) * 30 + 18;
          ensure(h);
          if (ri % 2 === 0) { g.fillStyle = '#f3f4f6'; g.fillRect(M, y, W - 2 * M, h); }
          var xx = x0;
          r.forEach(function (cell, ci) {
            if (cell && typeof cell === 'object' && cell.bar != null) {
              var bw = widths[ci] - 24;
              g.fillStyle = '#e5e7eb'; g.fillRect(xx + 8, y + h / 2 - 8, bw, 16);
              g.fillStyle = cell.color; g.fillRect(xx + 8, y + h / 2 - 8, Math.max(2, bw * cell.bar), 16);
            } else {
              font(22, ci === 0 ? 400 : 600);
              g.fillStyle = (cell && cell.color) || '#111827';
              var txt = cell && cell.text != null ? cell.text : cell;
              var ls = ci === 0 ? lines : [String(txt)];
              ls.forEach(function (ln, k) { g.fillText(ln, xx + 8, y + 10 + k * 30); });
            }
            xx += widths[ci];
          });
          y += h;
        });
        y += 16;
      },
      newPage: page,
      toPdf: function (title) {
        // нумерация и подвал
        pages.forEach(function (pc, i) {
          var pg = pc.getContext('2d');
          pg.textBaseline = 'top';
          pg.font = '400 18px ' + FONT; pg.fillStyle = '#9ca3af';
          pg.fillText(footer, M, H - M + 30);
          pg.textAlign = 'right';
          pg.fillText('стр. ' + (i + 1) + ' из ' + pages.length, W - M, H - M + 30);
          pg.textAlign = 'left';
        });
        return buildPdf(pages.map(function (pc) {
          return { bytes: dataUrlBytes(pc.toDataURL('image/jpeg', 0.9)), w: W, h: H };
        }), title);
      }
    };
    return api;
  }

  function dataUrlBytes(url) {
    var b64 = url.split(',')[1], bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function ascii(s) { var o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 0xff; return o; }
  function utf16hex(s) {
    var h = 'FEFF';
    for (var i = 0; i < s.length; i++) h += ('0000' + s.charCodeAt(i).toString(16).toUpperCase()).slice(-4);
    return '<' + h + '>';
  }

  function buildPdf(imgs, title) {
    var PW = 595.28, PH = 841.89;
    var chunks = [], offsets = [], pos = 0;
    function push(u8) { chunks.push(u8); pos += u8.length; }
    function obj(n, parts) {
      offsets[n] = pos;
      push(ascii(n + ' 0 obj\n'));
      parts.forEach(function (p) { push(typeof p === 'string' ? ascii(p) : p); });
      push(ascii('\nendobj\n'));
    }
    push(ascii('%PDF-1.4\n'));
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

    var n = imgs.length, kids = [];
    for (var k = 0; k < n; k++) kids.push((4 + 3 * k) + ' 0 R');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2, ['<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>']);
    obj(3, ['<< /Title ' + utf16hex(title || 'Document') + ' /Producer (IIoT Academy) /CreationDate (D:' +
      new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z) >>']);
    imgs.forEach(function (im, k) {
      var pg = 4 + 3 * k, img = pg + 1, cont = pg + 2;
      obj(pg, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] ' +
        '/Resources << /XObject << /Im0 ' + img + ' 0 R >> >> /Contents ' + cont + ' 0 R >>']);
      obj(img, ['<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n',
        im.bytes, '\nendstream']);
      var cs = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im0 Do Q';
      obj(cont, ['<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream']);
    });
    var total = 4 + 3 * n;
    var xref = pos;
    var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var i = 1; i < total; i++) x += ('0000000000' + offsets[i]).slice(-10) + ' 00000 n \n';
    x += 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    push(ascii(x));
    return new Blob(chunks, { type: 'application/pdf' });
  }

  window.PagedCanvas = { create: create };
})();

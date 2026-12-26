/* The connecting line: one thin line starts at the photo (vinaybi mark), runs down the left of the page
   and plugs into the icon of every section. It draws itself as you scroll, and a short glowing
   streak keeps running along the part that is on screen. */
(function () {
  var hero = document.querySelector('.hero .photo-frame');
  var main = document.getElementById('top');
  if (!hero || !main) return;
  var NS = 'http://www.w3.org/2000/svg', STEP = 4;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'thread');
  svg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(svg);
  if (getComputedStyle(document.body).position === 'static') document.body.style.position = 'relative';

  var trunk, len = 0, pts = [], branches = [], shown = 0, run = [], pos = -1, last = 0;

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(e);
    return e;
  }
  // position in the page layout; ignores the entrance / floating animations, so the line always meets its target
  function box(e) {
    var w = e.offsetWidth, h = e.offsetHeight, x = 0, y = 0;
    while (e) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return { l: x, t: y, r: x + w, b: y + h, cx: x + w / 2, cy: y + h / 2 };
  }

  function build() {
    svg.innerHTML = '';
    branches = []; run = []; pts = []; trunk = null;
    // collapse the drawing first, so its own old size is never counted as page height
    svg.setAttribute('width', 0); svg.setAttribute('height', 0);
    var W = document.documentElement.clientWidth, H = Math.ceil(document.body.getBoundingClientRect().height);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

    var list = [].filter.call(main.querySelectorAll('section .sec-ic'), function (e) { return e.offsetParent; });
    if (!list.length) return;
    var wrapEl = main.querySelector('.wrap'), pad = parseFloat(getComputedStyle(wrapEl).paddingLeft) || 16;
    var x = Math.max(6, box(wrapEl).l + pad - 26);      // the line's lane, just left of the content
    var p = box(hero), sx = p.cx, by = p.b + 4, sy = by + 17, r = 14;
    var first = box(list[0]), end = box(list[list.length - 1]);
    var dropY = Math.max(sy + 20, Math.min(box(hero.closest('.hero')).b - 20, first.t - 40));   // below the numbers, above the next section
    var q = Math.min(8, Math.max(3, end.l - x - 2));    // the bend into an icon
    var d = 'M' + sx + ',' + sy + 'V' + (dropY - r) + 'Q' + sx + ',' + dropY + ' ' + (sx - r) + ',' + dropY +
            'H' + (x + r) + 'Q' + x + ',' + dropY + ' ' + x + ',' + (dropY + r) + 'V' + (end.cy - q);

    el('path', { d: d, class: 'base' });
    trunk = el('path', { d: d });
    len = trunk.getTotalLength();
    trunk.style.strokeDasharray = len;
    for (var i = 0; i <= len; i += STEP) { var g = trunk.getPointAtLength(i); pts.push([Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10]); }

    list.forEach(function (t) {
      var b = box(t), y = b.cy, dark = t.closest('.hire-box'), x2 = dark ? box(dark).l : b.l;
      var els = [el('path', { d: 'M' + x + ',' + (y - q) + 'Q' + x + ',' + y + ' ' + (x + q) + ',' + y + 'H' + x2, class: 'br', pathLength: 1 })];
      if (dark) els.push(el('path', { d: 'M' + x2 + ',' + y + 'H' + b.l, class: 'br lite', pathLength: 1 }));
      els.push(t);
      branches.push({ y: y, els: els });
    });

    // the line starts from the vinaybi mark at the photo
    var s = el('g', { class: 'start', transform: 'translate(' + (sx - 17) + ',' + (by - 17) + ')' });
    el('rect', { width: 34, height: 34, rx: 10 }, s);
    var m = el('g', { transform: 'translate(5,5) scale(.5)' }, s);
    el('path', { d: 'M8.26,10.41 Q7.40,8.00 9.96,8.00 L15.04,8.00 Q17.60,8.00 18.45,10.42 L27.95,37.58 Q28.80,40.00 26.24,40.00 L21.36,40.00 Q18.80,40.00 17.94,37.59 Z', style: 'fill:#4F46E5' }, m);
    el('path', { d: 'M29.55,10.42 Q30.40,8.00 32.96,8.00 L38.04,8.00 Q40.60,8.00 39.74,10.41 L30.06,37.59 Q29.20,40.00 26.64,40.00 L21.76,40.00 Q19.20,40.00 20.05,37.58 Z', style: 'fill:#12C2AE' }, m);
    el('path', { d: 'M24,26.3 L27.95,37.58 Q28.80,40 26.24,40 L21.76,40 Q19.2,40 20.05,37.58 Z', style: 'fill:#1E1B4B' }, m);

    // the streak: [length in px, class], longest and faintest first
    if (!reduce) run = [[84, 'halo'], [92, 'halo2'], [100, 'halo3'], [120, 'tail'], [72, 'mid'], [22, 'head']].map(function (a) { return { n: a[0], e: el('polyline', { class: 'run ' + a[1], fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) }; });
    update();
  }

  // first point of the line at or below this height
  function at(y) { var a = 0, b = pts.length; while (a < b) { var m = (a + b) >> 1; if (pts[m][1] < y) a = m + 1; else b = m; } return a * STEP; }

  // how much of the line is drawn: everything down to ~75% of the screen
  function update() {
    if (!trunk) return;
    var limit = reduce ? Infinity : scrollY + innerHeight * 0.75;
    shown = Math.min(len, Math.max(60, at(limit)));
    trunk.style.strokeDashoffset = len - shown;
    branches.forEach(function (b) {
      var on = b.y <= limit;
      b.els.forEach(function (e) { e.classList.toggle('on', on); });
    });
  }

  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min(50, now - last); last = now;
    if (!trunk || !run.length) return;
    var from = at(scrollY - 20), to = shown;
    if (pos < from || pos > to + 120) pos = from;        // keep it running on the visible part
    pos += dt * 0.36;                                    // 360 px per second
    run.forEach(function (s) {
      var a = Math.max(0, pos - s.n), b = Math.min(to, pos);
      s.e.setAttribute('points', b - a > STEP ? pts.slice(Math.floor(a / STEP), Math.floor(b / STEP) + 1).join(' ') : '');
    });
  }

  var tm;
  function rebuild() { clearTimeout(tm); tm = setTimeout(build, 120); }
  addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', rebuild);
  addEventListener('load', rebuild);
  if (window.ResizeObserver) new ResizeObserver(rebuild).observe(main);
  if (document.fonts) document.fonts.ready.then(rebuild);
  build();
  if (!reduce) requestAnimationFrame(tick);
})();

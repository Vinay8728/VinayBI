/* The connecting line: one thin line starts behind the numbers card, runs down the left of the page
   and plugs into the icon of every section. It draws itself as you scroll, and a small soft
   light keeps gliding along the part that is on screen. */
(function () {
  var hero = document.querySelector('.hero .hero-meta');
  var main = document.getElementById('top');
  if (!hero || !main) return;
  var NS = 'http://www.w3.org/2000/svg', STEP = 4;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'thread');
  svg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(svg);
  if (getComputedStyle(document.body).position === 'static') document.body.style.position = 'relative';

  var trunk, len = 0, pts = [], branches = [], shown = 0, goal = 0, light, run = [], pos = -1, alpha = 0, last = 0;
  var TAIL = 46, SPEED = 0.2;                            // light: length in px, speed in px per ms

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
    var p = box(hero), sx = p.cx, sy = p.b - 34, r = 14;   // starts behind the numbers card, so it always looks attached
    var first = box(list[0]), end = box(list[list.length - 1]);
    var dropY = Math.max(p.b + 34, Math.min(box(hero.closest('.hero')).b - 20, first.t - 40));   // below the numbers, above the next section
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

    // the light: stacked soft layers, long and faint to short and bright, so the tail fades evenly
    if (!reduce) {
      light = el('g', { opacity: 0 });
      [[1, 13, .05], [.85, 9, .07], [.7, 6, .1]].forEach(function (a) { layer(a[0], a[1], a[2], '#6366f1'); });
      for (var k = 10; k >= 1; k--) layer(k / 10, 2.4, .2, k > 4 ? '#6366f1' : '#2bb7c4');
    }
    shown = 0;
    update();
  }

  function layer(part, width, op, color) {
    run.push({ n: TAIL * part, e: el('polyline', { class: 'run', 'stroke-width': width, 'stroke-opacity': op, style: 'stroke:' + color }) });
  }
  // exact point at any length (between the stored ones), so the light never moves in steps
  function pt(l) {
    var i = l / STEP, a = Math.min(pts.length - 1, Math.floor(i)), b = Math.min(pts.length - 1, a + 1), f = i - a;
    return (pts[a][0] + (pts[b][0] - pts[a][0]) * f).toFixed(2) + ',' + (pts[a][1] + (pts[b][1] - pts[a][1]) * f).toFixed(2);
  }
  function piece(a, b) {
    var out = [pt(a)];
    for (var i = Math.floor(a / STEP) + 1; i * STEP < b; i++) out.push(pts[i].join(','));
    out.push(pt(b));
    return out.join(' ');
  }

  // first point of the line at or below this height
  function at(y) { var a = 0, b = pts.length; while (a < b) { var m = (a + b) >> 1; if (pts[m][1] < y) a = m + 1; else b = m; } return a * STEP; }

  function draw(l) { shown = l; trunk.style.strokeDashoffset = len - l; }

  // how much of the line is drawn: everything down to ~75% of the screen
  function update() {
    if (!trunk) return;
    var limit = reduce ? Infinity : scrollY + innerHeight * 0.75;
    goal = Math.min(len, Math.max(60, at(limit)));
    if (reduce || !shown) draw(goal);                     // first time: at once; after that it eases in tick()
    branches.forEach(function (b) {
      var on = b.y <= limit;
      b.els.forEach(function (e) { e.classList.toggle('on', on); });
    });
  }

  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min(60, now - last); last = now;
    if (!trunk || !light) return;
    var gap = goal - shown;                               // the line follows the scroll softly
    if (gap) draw(Math.abs(gap) < 0.5 ? goal : shown + gap * (1 - Math.exp(-dt / 140)));
    var from = at(scrollY + 40), to = shown;
    if (pos < from - 60 || pos >= to) { pos = from; alpha = 0; }   // start again at the top of the screen
    pos = Math.min(to, pos + dt * SPEED);
    alpha = Math.min(1, alpha + dt / 450);                // fades in, and fades out before the end
    var o = alpha * Math.min(1, (to - pos) / 90);
    light.setAttribute('opacity', (o * o * (3 - 2 * o)).toFixed(3));
    run.forEach(function (s) { s.e.setAttribute('points', piece(Math.max(0, pos - s.n), pos)); });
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

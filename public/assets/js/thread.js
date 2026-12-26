/* The connecting line: one thin line starts at the photo, runs down the left of the page
   and branches into every section. It draws itself as you scroll; a small light travels along it. */
(function () {
  var hero = document.querySelector('.hero .photo-frame');
  var main = document.getElementById('top');
  if (!hero || !main) return;
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'thread');
  svg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(svg);
  if (getComputedStyle(document.body).position === 'static') document.body.style.position = 'relative';

  var trunk, base, comet, glow, len = 0, samples = [], branches = [], shown = 0, raf = 0, t0 = 0;

  function el(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    svg.appendChild(e);
    return e;
  }
  function rect(e) {
    var r = e.getBoundingClientRect();
    return { l: r.left + scrollX, t: r.top + scrollY, r: r.right + scrollX, b: r.bottom + scrollY, cx: (r.left + r.right) / 2 + scrollX };
  }
  // the label each section's branch points at
  function targets() {
    var out = [];
    main.querySelectorAll('section').forEach(function (s) {
      if (s.id === 'hero') return;
      var t = s.querySelector('.sec-tag') || s.querySelector('h2');
      if (t && t.offsetParent) out.push(t);
    });
    return out;
  }

  function build() {
    svg.innerHTML = '';
    branches = [];
    // collapse the drawing first, so its own old size is never counted as page height
    // (otherwise an empty area stays below the footer when the page gets shorter)
    svg.setAttribute('width', 0); svg.setAttribute('height', 0);
    var W = document.documentElement.clientWidth, H = Math.ceil(document.body.getBoundingClientRect().height);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

    var wrap = rect(main.querySelector('.wrap'));
    var pad = parseFloat(getComputedStyle(main.querySelector('.wrap')).paddingLeft) || 16;
    var x = Math.max(7, wrap.l + pad - 26);            // the line's lane, just left of the content
    var p = rect(hero), sx = p.cx, sy = p.b, r = 14;
    var list = targets(); if (!list.length) return;
    var first = rect(list[0]), endY = rect(list[list.length - 1]).t + 9;
    var dropY = Math.min(sy + 40, first.t - 40);       // leave the photo, then turn left to the lane
    var d = 'M' + sx + ',' + sy + 'V' + (dropY - r) + 'Q' + sx + ',' + dropY + ' ' + (sx - r) + ',' + dropY +
            'H' + (x + r) + 'Q' + x + ',' + dropY + ' ' + x + ',' + (dropY + r) + 'V' + endY;

    base = el('path', { d: d, class: 'base' });
    trunk = el('path', { d: d });
    len = trunk.getTotalLength();
    trunk.style.strokeDasharray = len;
    samples = [];
    for (var i = 0; i <= len; i += 6) samples.push([i, trunk.getPointAtLength(i).y]);

    el('circle', { cx: sx, cy: sy, r: 3.5, class: 'node on' });   // the line starts at the photo
    list.forEach(function (t) {
      var b = rect(t), y = b.t + Math.min(10, (b.b - b.t) / 2), x2 = b.l - 8;
      if (x2 - x < 6) return;
      var br = el('path', { d: 'M' + x + ',' + y + 'H' + x2, class: 'br', pathLength: 1 });
      var n = el('circle', { cx: x2 + 2, cy: y, r: 3, class: 'node' });
      var j = el('circle', { cx: x, cy: y, r: 2.5, class: 'node' });
      branches.push({ y: y, els: [br, n, j] });
    });
    glow = el('circle', { r: 8, class: 'glow' });
    comet = el('circle', { r: 2.6, class: 'comet' });
    shown = -1;
    update();
  }

  // how much of the line is drawn: everything down to ~75% of the screen
  function update() {
    if (!trunk) return;
    var limit = reduce ? Infinity : scrollY + innerHeight * 0.75, L = len;
    for (var i = 0; i < samples.length; i++) { if (samples[i][1] > limit && samples[i][0] > 60) { L = samples[i][0]; break; } }
    shown = L;
    trunk.style.strokeDashoffset = len - L;
    branches.forEach(function (b) {
      var on = b.y <= limit;
      b.els.forEach(function (e) { e.classList.toggle('on', on); });
    });
  }

  // a small light runs from the photo to the end of the drawn line, over and over
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!trunk || shown <= 0) return;
    var speed = 420;                                    // px per second
    var pos = ((now - t0) / 1000 * speed) % (shown + 200);
    var vis = pos <= shown;
    comet.style.opacity = glow.style.opacity = vis ? '' : 0;
    if (!vis) return;
    var pt = trunk.getPointAtLength(pos);
    comet.setAttribute('cx', pt.x); comet.setAttribute('cy', pt.y);
    glow.setAttribute('cx', pt.x); glow.setAttribute('cy', pt.y);
  }

  var tm;
  function rebuild() { clearTimeout(tm); tm = setTimeout(build, 120); }
  addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
  addEventListener('resize', rebuild);
  addEventListener('load', rebuild);
  if (window.ResizeObserver) new ResizeObserver(rebuild).observe(main);
  if (document.fonts) document.fonts.ready.then(rebuild);
  build();
  if (!reduce) { t0 = performance.now(); raf = requestAnimationFrame(tick); }
})();

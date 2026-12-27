/* Hero banner: small lights travel along the grid lines and end at the logo, which answers with a soft ring. */
(function () {
  var c = document.querySelector('.hb-bg canvas'), tile = document.querySelector('.hb-tile');
  if (!c || !tile) return;
  var g = c.getContext('2d'), G = 46, W, H, ox, oy, tx, ty, lights = [], last = 0, seen = true;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size() {
    var r = c.getBoundingClientRect(), t = tile.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    G = W < 700 ? 34 : 46;
    tx = t.left - r.left + t.width / 2; ty = t.top - r.top + t.height / 2;
    ox = tx % G; oy = ty % G;                              // the logo sits exactly on a grid crossing
    lights = [];
    if (still) frame(0, true);
  }
  // a route along the grid: from an edge to the logo, with a few right-angle turns
  function route() {
    var cols = Math.ceil((W - tx) / G) + 1, left = Math.random() < .22, top = !left && Math.random() < .3;
    var x = left ? -G : top ? Math.ceil(Math.random() * cols * .8) : cols, y = top ? -Math.ceil(ty / G) - 1 : Math.round((Math.random() * 1.0 - .22) * (H * .72) / G);
    if (left) x = -Math.ceil(tx / G) - 1;
    var p = [[x, y]], n = 0;
    while ((x || y) && n++ < 14) {
      if (top && n === 1) y = Math.round(-Math.random() * (ty / G - .6));
      else if (n % 2 === (top ? 0 : 1)) x = Math.abs(x) <= 3 ? 0 : x - Math.sign(x) * Math.max(2, Math.round(Math.abs(x) * (.25 + Math.random() * .4)));
      else y = Math.abs(y) <= 1 || !x ? 0 : y - Math.sign(y) * Math.ceil(Math.random() * Math.abs(y) * .7);
      p.push([x, y]);
    }
    if (x || y) p.push([0, y], [0, 0]);
    var q = p.map(function (a) { return [tx + a[0] * G, ty + a[1] * G]; }), len = 0, s = [0];
    for (var i = 1; i < q.length; i++) { len += Math.abs(q[i][0] - q[i - 1][0]) + Math.abs(q[i][1] - q[i - 1][1]); s.push(len); }
    return { q: q, s: s, len: len, pos: 0, v: .13 + Math.random() * .09, tail: 90 + Math.random() * 70, teal: Math.random() < .6 };
  }
  function at(l, d) {
    d = Math.max(0, Math.min(l.len, d));
    for (var i = 1; i < l.s.length - 1 && l.s[i] < d; i++);
    var k = (d - l.s[i - 1]) / ((l.s[i] - l.s[i - 1]) || 1), a = l.q[i - 1], b = l.q[i];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  function frame(now, once) {
    if (!once) requestAnimationFrame(frame);
    if (!seen && !once) { last = now; return; }
    var dt = Math.min(50, now - last), x, y, i; last = now;
    g.clearRect(0, 0, W, H);
    g.lineWidth = 1; g.strokeStyle = 'rgba(79,70,229,.085)'; g.beginPath();
    for (x = ox; x < W; x += G) { g.moveTo(Math.round(x) + .5, 0); g.lineTo(Math.round(x) + .5, H); }
    for (y = oy; y < H; y += G) { g.moveTo(0, Math.round(y) + .5); g.lineTo(W, Math.round(y) + .5); }
    g.stroke();
    // a slow wave of light over the crossings
    for (x = ox; x < W; x += G) for (y = oy; y < H; y += G) {
      var w = Math.sin(x * .006 - now * .0007 + Math.sin(y * .012) * 1.4);
      if (w > .55) { g.fillStyle = 'rgba(79,70,229,' + ((w - .55) * .8).toFixed(3) + ')'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); }
    }
    if (once) return;
    var max = W < 700 ? 4 : 9;
    if (lights.length < max && Math.random() < dt / 420) lights.push(route());
    g.lineCap = 'butt';
    lights = lights.filter(function (l) {
      l.pos += dt * l.v;
      var N = 26, rgb = l.teal ? '18,194,174' : '79,70,229';
      for (i = 0; i < N; i++) {
        var d0 = l.pos - l.tail * (1 - i / N), d1 = l.pos - l.tail * (1 - (i + 1) / N);
        if (d1 <= 0 || d0 >= l.len) continue;
        var a = at(l, d0), m = at(l, d1), o = Math.pow((i + 1) / N, 1.8);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(m[0], m[1]);
        g.lineWidth = 6; g.strokeStyle = 'rgba(' + rgb + ',' + (o * .13).toFixed(3) + ')'; g.stroke();
        g.lineWidth = 1.8; g.strokeStyle = 'rgba(' + rgb + ',' + (o * .95).toFixed(3) + ')'; g.stroke();
      }
      if (!l.hit && l.pos >= l.len - 40) { l.hit = 1; tile.classList.remove('hit'); void tile.offsetWidth; tile.classList.add('hit'); }
      return l.pos < l.len + l.tail;
    });
  }
  size(); addEventListener('resize', size); addEventListener('load', size);
  if (document.fonts) document.fonts.ready.then(size);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(c);
  if (!still) { for (var i = 0; i < 5; i++) { var l = route(); l.pos = Math.random() * l.len * .7; lights.push(l); } requestAnimationFrame(frame); }
})();

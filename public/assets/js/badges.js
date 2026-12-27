/* Photo bubbles (MBA, SAP, years): a new random place on every visit, and every few seconds they drift to new places
   like real soap bubbles: round up, float off and melt away, then swell up in the new place and wobble until still.
   There is always at least one on each side of the photo. The places themselves are in extra.css (.slot-...). */
(function () {
  var box = document.querySelector('.person'), b = box && [].slice.call(box.querySelectorAll('.float-badge'));
  if (!b || b.length < 3) return;
  var LEFT = ['slot-l1', 'slot-l2'], RIGHT = ['slot-r1', 'slot-r2', 'slot-r3'], now = [], seen = true, hover = false;
  var REST = 4600, OUT = 900, IN = 1700, STEP = 190;      // times in ms
  function mix(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick() {
    var l = mix(LEFT), r = mix(RIGHT), p, n = 0;
    do { p = mix([l[0], r[0], Math.random() < .5 ? l[1] : r[1]]); }
    while (n++ < 40 && p.some(function (s, i) { return s === now[i]; }));   // every bubble really moves
    return p;
  }
  function put(e, s) { e.classList.remove('slot-l1', 'slot-l2', 'slot-r1', 'slot-r2', 'slot-r3'); e.classList.add(s); }
  now = pick(); b.forEach(function (e, i) { put(e, now[i]); });
  if (!b[0].animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // both movements are worked out as many small steps, so they stay smooth in every browser
  function steps(fn) { var k = []; for (var i = 0; i <= 48; i++) k.push(fn(i / 48)); return k; }
  function frame(x, y, sx, sy, o, blur, round) {
    return { translate: x.toFixed(2) + 'px ' + y.toFixed(2) + 'px', scale: sx.toFixed(4) + ' ' + sy.toFixed(4), opacity: Math.max(0, Math.min(1, o)).toFixed(3),
      filter: 'blur(' + Math.max(0, blur).toFixed(2) + 'px)', borderRadius: round.toFixed(1) + 'px' };
  }
  function soft(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function leave(side) {
    return steps(function (t) {
      var e = t * t * (2.2 - 1.2 * t), w = Math.sin(t * Math.PI * 3) * .035 * (1 - t);     // small wobble first
      var s = 1 + .05 * Math.sin(Math.min(1, t * 2.4) * Math.PI) - .5 * e;
      return frame(side * 9 * Math.sin(t * Math.PI * 1.3), -44 * e, s + w, s - w, 1 - soft((t - .38) / .62), 5 * soft((t - .45) / .55), 12 + 20 * soft(t * 2));
    });
  }
  function arrive(side) {
    return steps(function (t) {
      var d = Math.exp(-5.2 * t), s = 1 - .78 * d * Math.cos(t * 9.5), w = .085 * Math.exp(-3.6 * t) * Math.sin(t * 19);
      var end = soft((1 - t) / .12); s = 1 + (s - 1) * end; w *= end;                       // ends exactly at rest
      return frame(side * 12 * Math.exp(-4 * t) * Math.cos(t * 7) * end, 40 * Math.exp(-5 * t) * end, s + w, s - w, soft(t / .24), 5 * (1 - soft(t / .26)), 12 + 20 * (1 - soft((t - .12) / .55)));
    });
  }
  // a few tiny bubbles where one melts away
  function drops(e) {
    var x = e.offsetLeft + e.offsetWidth / 2, y = e.offsetTop + e.offsetHeight / 2 - 24;
    for (var i = 0; i < 6; i++) {
      var d = document.createElement('i'), z = 5 + Math.random() * 8, dx = (Math.random() - .5) * e.offsetWidth * .9;
      d.className = 'drop'; d.style.cssText = 'left:' + (x + dx * .6) + 'px;top:' + (y + (Math.random() - .5) * 20) + 'px;width:' + z + 'px;height:' + z + 'px';
      box.appendChild(d);
      d.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }, { opacity: .95, transform: 'translate(calc(-50% + ' + dx * .2 + 'px),calc(-50% - 10px)) scale(1)', offset: .3 },
        { opacity: 0, transform: 'translate(calc(-50% + ' + dx * .5 + 'px),calc(-50% - ' + (34 + Math.random() * 26) + 'px)) scale(1.15)' }],
        { duration: 1000 + Math.random() * 500, delay: OUT * .42 + i * 45, easing: 'cubic-bezier(.25,.6,.35,1)', fill: 'both' }).onfinish = (function (n) { return function () { n.remove(); }; })(d);
    }
  }
  function move() {
    now = pick();
    var order = mix([0, 1, 2]);
    order.forEach(function (n, k) {
      var e = b[n], side = Math.random() < .5 ? -1 : 1;
      setTimeout(function () {
        drops(e);
        var out = e.animate(leave(side), { duration: OUT, fill: 'forwards' });
        setTimeout(function () {                          // the new place is free by now
          put(e, now[n]);
          e.animate(arrive(-side), { duration: IN, fill: 'backwards' });
          out.cancel();
        }, OUT + STEP * 2);
      }, k * STEP);
    });
  }
  box.addEventListener('mouseenter', function () { hover = true; });
  box.addEventListener('mouseleave', function () { hover = false; });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(box);
  (function loop(wait) {
    setTimeout(function () {
      if (!seen || hover || document.hidden) return loop(600);
      move(); loop(REST + OUT + STEP * 4 + IN * .55);
    }, wait);
  })(REST);
})();

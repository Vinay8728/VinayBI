/* Photo bubbles (MBA, SAP, years): a new random place on every visit, and they change places every 5 seconds.
   There is always at least one on each side of the photo. The places themselves are in extra.css (.slot-...). */
(function () {
  var box = document.querySelector('.person'), b = box && [].slice.call(box.querySelectorAll('.float-badge'));
  if (!b || b.length < 3) return;
  var LEFT = ['slot-l1', 'slot-l2'], RIGHT = ['slot-r1', 'slot-r2', 'slot-r3'], now = [], seen = true, hover = false;
  function mix(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick() {
    var l = mix(LEFT), r = mix(RIGHT), p, n = 0;
    do { p = mix([l[0], r[0], Math.random() < .5 ? l[1] : r[1]]); }
    while (n++ < 40 && p.some(function (s, i) { return s === now[i]; }));   // every bubble really moves
    return p;
  }
  function put(e, s) { e.classList.remove('slot-l1', 'slot-l2', 'slot-r1', 'slot-r2', 'slot-r3'); e.classList.add(s); }
  now = pick(); b.forEach(function (e, i) { put(e, now[i]); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  box.addEventListener('mouseenter', function () { hover = true; });
  box.addEventListener('mouseleave', function () { hover = false; });
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; }).observe(box);
  setInterval(function () {
    if (!seen || hover || document.hidden) return;
    now = pick();
    b.forEach(function (e) { e.classList.add('hop'); });          // all fade out, move, then come back one by one
    setTimeout(function () {
      b.forEach(function (e, i) { put(e, now[i]); setTimeout(function () { e.classList.remove('hop'); }, 60 + i * 140); });
    }, 420);
  }, 5000);
})();

/*
 * Phase 2 lesson helpers. Classic script, not an ES module (browsers block
 * module scripts on file://), no fetch(), no build, no dependencies.
 * Load it after quiz.js:
 *   <script defer src="../assets/quiz.js"></script>
 *   <script defer src="../assets/phase2.js"></script>
 *
 * quiz.js stays frozen: sliders keep using CourseKit.bindRange, and pass
 * Phase2.formatNumber as their `format`. This file adds only what Phase 2
 * lessons need on top. It grows when a slice has a concrete need (decision
 * Q17), never ahead of one.
 *
 * Numeric core (pure, no DOM; tested with node --test in scripts/__tests__,
 * which runs this file in a vm context exactly as a browser would):
 *   Phase2.linearScale([d0, d1], [r0, r1]) -> s(x), s.invert(y)
 *   Phase2.extent(series)                   -> { x: [min, max], y: [min, max] } | null
 *   Phase2.padExtent([min, max])            -> a non-zero-width interval
 *   Phase2.niceTicks(min, max, count)       -> round tick values (at most 51)
 *   Phase2.formatNumber(x, digits, { sci }) -> display string ('−' minus, '—' for non-finite)
 *   Phase2.polylineSegments(points, sx, sy) -> SVG "x,y x,y" strings, split at gaps
 *
 * DOM helpers (browser only):
 *   Phase2.plot(svgEl, spec) -> { update(spec) }
 *     spec = { xLabel, yLabel, series: [{ label, points: [[x, y], ...], className }],
 *              x?: [min, max], y?: [min, max] }   // fixed axes; else auto from data
 *     Draws axes, ticks, a legend and one polyline per series (CSS classes
 *     .p2-series-0, -1, ... unless className is given). It owns the <svg>'s
 *     content: everything except <title> and <desc> is redrawn on update. The <svg> must carry
 *     its own accessible name (aria-labelledby) and role="img"; a text summary
 *     next to it carries the numbers.
 *   Phase2.bindReset(button, inputs, onReset)
 *     Restores each input to its HTML default value and fires `input` on it,
 *     so CourseKit.bindRange outputs and plots update, then calls onReset.
 *   Phase2.announcer(el) -> (text) => void
 *     For a results region with aria-live="polite". Call it on `change`, not
 *     `input`, so dragging a slider announces only the slider's own value.
 *
 * Rounding is for display only: every function returns a new string and never
 * changes the numbers a lesson computes with.
 */
(function (root) {
  'use strict';

  var MINUS = '−';
  var SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function linearScale(domain, range) {
    var d0 = domain[0];
    var d1 = domain[1];
    var r0 = range[0];
    var r1 = range[1];
    var span = d1 - d0;
    function scale(x) {
      if (!isFiniteNumber(x)) return NaN;
      if (span === 0) return (r0 + r1) / 2;
      return r0 + ((x - d0) / span) * (r1 - r0);
    }
    scale.invert = function (y) {
      if (!isFiniteNumber(y) || r1 === r0) return NaN;
      return d0 + ((y - r0) / (r1 - r0)) * span;
    };
    return scale;
  }

  function extent(series) {
    var xs = [Infinity, -Infinity];
    var ys = [Infinity, -Infinity];
    (series || []).forEach(function (s) {
      (s.points || []).forEach(function (p) {
        if (!isFiniteNumber(p[0]) || !isFiniteNumber(p[1])) return;
        if (p[0] < xs[0]) xs[0] = p[0];
        if (p[0] > xs[1]) xs[1] = p[0];
        if (p[1] < ys[0]) ys[0] = p[1];
        if (p[1] > ys[1]) ys[1] = p[1];
      });
    });
    if (xs[0] === Infinity) return null;
    return { x: xs, y: ys };
  }

  function padExtent(interval) {
    var lo = interval[0];
    var hi = interval[1];
    if (lo !== hi) return [lo, hi];
    if (lo === 0) return [-1, 1];
    var pad = Math.abs(lo) * 0.1;
    return [lo - pad, hi + pad];
  }

  function niceStep(rawStep) {
    var magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    var normalized = rawStep / magnitude;
    var nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    return nice * magnitude;
  }

  var MAX_TICK_INTERVALS = 50;

  function niceTicks(min, max, count) {
    if (!isFiniteNumber(min) || !isFiniteNumber(max)) return [];
    if (min === max) return [min];
    var lo = Math.min(min, max);
    var hi = Math.max(min, max);
    var n = count === undefined ? 5 : Math.min(MAX_TICK_INTERVALS, Math.max(1, Math.floor(count) || 1));
    var step = niceStep((hi - lo) / n);
    var first = Math.ceil(lo / step - 1e-9);
    var last = Math.floor(hi / step + 1e-9);
    // Overflowing ranges, or ranges so far from zero that integer tick
    // indices lose precision (beyond 2^53), fall back to the two ends.
    if (!isFiniteNumber(step) || step <= 0 || !Number.isSafeInteger(first) || !Number.isSafeInteger(last) ||
        last - first > 2 * MAX_TICK_INTERVALS) {
      return [lo, hi];
    }
    // Integer multiples of the step, then rounded to the step's decimals, so
    // 0.1 + 0.2 never shows up as 0.30000000000000004. Steps below 1e-20 are
    // left unrounded (toFixed accepts at most 100 digits).
    var decimals = Math.max(0, -Math.floor(Math.log10(step)));
    var ticks = [];
    for (var i = first; i <= last; i += 1) {
      ticks.push(decimals <= 20 ? Number((i * step).toFixed(decimals)) : i * step);
    }
    return ticks;
  }

  function withMinus(text) {
    return text.charAt(0) === '-' ? MINUS + text.slice(1) : text;
  }

  function superscript(n) {
    return String(n).split('').map(function (c) { return SUPERSCRIPT[c]; }).join('');
  }

  function formatNumber(x, digits, options) {
    if (!isFiniteNumber(x)) return '\u2014';
    var d = digits === undefined ? 2 : Math.min(20, Math.max(0, Math.floor(digits) || 0));
    var opts = options || {};
    if (opts.sci && x !== 0) {
      // toExponential rounds first, so the exponent already includes any carry
      // (9.996e-4 -> 1.00e-3) and subnormals such as 5e-324 work.
      var parts = x.toExponential(d).split('e');
      var exponent = Number(parts[1]);
      if (exponent <= -3 || exponent >= 6) {
        return withMinus(parts[0]) + ' \u00D7 10' + superscript(exponent);
      }
    }
    var text = x.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
    // A value that rounds to zero is shown as zero, never as "−0.00".
    if (/^-0(\.0*)?$/.test(text)) text = text.slice(1);
    return withMinus(text);
  }

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function polylineSegments(points, sx, sy) {
    var segments = [];
    var current = [];
    (points || []).forEach(function (p) {
      var x = sx(p[0]);
      var y = sy(p[1]);
      if (isFiniteNumber(x) && isFiniteNumber(y)) {
        current.push(round2(x) + ',' + round2(y));
      } else if (current.length) {
        segments.push(current.join(' '));
        current = [];
      }
    });
    if (current.length) segments.push(current.join(' '));
    return segments;
  }

  // ---------------------------------------------------------------- DOM ----

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MARGIN = { top: 12, right: 12, bottom: 40, left: 56 };

  function el(name, attrs, text) {
    var node = document.createElementNS(SVG_NS, name);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function tickDigits(ticks) {
    if (ticks.length < 2) return 2;
    var step = Math.abs(ticks[1] - ticks[0]);
    return Math.max(0, -Math.floor(Math.log10(step)));
  }

  function plot(svg, initialSpec) {
    var width = Number(svg.getAttribute('width')) || 480;
    var height = Number(svg.getAttribute('height')) || 280;
    if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.classList.add('p2-plot');

    function render(spec) {
      while (svg.lastChild && svg.lastChild.nodeName !== 'title' && svg.lastChild.nodeName !== 'desc') {
        svg.removeChild(svg.lastChild);
      }
      var data = extent(spec.series);
      var xDomain = spec.x || (data ? padExtent(data.x) : [0, 1]);
      var yDomain = spec.y || (data ? padExtent(data.y) : [0, 1]);
      var sx = linearScale(xDomain, [MARGIN.left, width - MARGIN.right]);
      var sy = linearScale(yDomain, [height - MARGIN.bottom, MARGIN.top]);
      var g = el('g', { 'aria-hidden': 'true' });

      var xTicks = niceTicks(xDomain[0], xDomain[1], 6);
      var yTicks = niceTicks(yDomain[0], yDomain[1], 5);
      var xd = tickDigits(xTicks);
      var yd = tickDigits(yTicks);
      xTicks.forEach(function (t) {
        g.appendChild(el('line', { class: 'p2-grid', x1: sx(t), x2: sx(t), y1: MARGIN.top, y2: height - MARGIN.bottom }));
        g.appendChild(el('text', { class: 'p2-tick', x: sx(t), y: height - MARGIN.bottom + 16, 'text-anchor': 'middle' }, formatNumber(t, xd)));
      });
      yTicks.forEach(function (t) {
        g.appendChild(el('line', { class: 'p2-grid', x1: MARGIN.left, x2: width - MARGIN.right, y1: sy(t), y2: sy(t) }));
        g.appendChild(el('text', { class: 'p2-tick', x: MARGIN.left - 6, y: sy(t) + 4, 'text-anchor': 'end' }, formatNumber(t, yd)));
      });
      g.appendChild(el('line', { class: 'p2-axis', x1: MARGIN.left, x2: width - MARGIN.right, y1: height - MARGIN.bottom, y2: height - MARGIN.bottom }));
      g.appendChild(el('line', { class: 'p2-axis', x1: MARGIN.left, x2: MARGIN.left, y1: MARGIN.top, y2: height - MARGIN.bottom }));
      if (spec.xLabel) g.appendChild(el('text', { class: 'p2-label', x: (MARGIN.left + width - MARGIN.right) / 2, y: height - 6, 'text-anchor': 'middle' }, spec.xLabel));
      if (spec.yLabel) {
        g.appendChild(el('text', { class: 'p2-label', x: 14, y: (MARGIN.top + height - MARGIN.bottom) / 2, 'text-anchor': 'middle', transform: 'rotate(-90 14 ' + (MARGIN.top + height - MARGIN.bottom) / 2 + ')' }, spec.yLabel));
      }

      (spec.series || []).forEach(function (s, i) {
        var cls = s.className || 'p2-series-' + i;
        polylineSegments(s.points, sx, sy).forEach(function (pts) {
          g.appendChild(el('polyline', { class: 'p2-line ' + cls, points: pts }));
        });
        if (s.label) {
          var ly = MARGIN.top + 6 + i * 16;
          g.appendChild(el('line', { class: 'p2-line ' + cls, x1: width - MARGIN.right - 120, x2: width - MARGIN.right - 100, y1: ly, y2: ly }));
          g.appendChild(el('text', { class: 'p2-legend', x: width - MARGIN.right - 94, y: ly + 4 }, s.label));
        }
      });
      svg.appendChild(g);
    }

    render(initialSpec);
    return { update: render };
  }

  function bindReset(button, inputs, onReset) {
    button.addEventListener('click', function () {
      inputs.forEach(function (input) {
        input.value = input.defaultValue;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });
      if (onReset) onReset();
    });
  }

  function announcer(region) {
    return function (text) {
      region.textContent = text;
    };
  }

  var api = {
    linearScale: linearScale,
    extent: extent,
    padExtent: padExtent,
    niceTicks: niceTicks,
    formatNumber: formatNumber,
    polylineSegments: polylineSegments,
    plot: plot,
    bindReset: bindReset,
    announcer: announcer,
  };

  root.Phase2 = api;
})(typeof window !== 'undefined' ? window : globalThis);

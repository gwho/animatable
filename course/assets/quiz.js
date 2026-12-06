/*
 * Shared widget primitives for the bottom-up course. Classic script, not an ES
 * module (browsers block module scripts on file://), no fetch(), no build.
 * Load it with: <script defer src="../assets/quiz.js"></script>
 *
 * This API is frozen in Slice 01 so later slices can merge independently;
 * slice-specific widgets live in an inline <script> in their own lesson.
 *
 * 1. Retrieval-practice quiz (auto-initialised)
 *    <section data-quiz>
 *      <div class="question" data-answer="b">
 *        <p>Prompt</p>
 *        <div class="choices">
 *          <button type="button" data-choice="a">A</button>
 *          <button type="button" data-choice="b">B</button>
 *        </div>
 *        <p class="feedback" aria-live="polite"></p>
 *        <p class="explain" hidden>Why b is right.</p>
 *      </div>
 *      <p class="score" data-score aria-live="polite"></p>
 *      <button type="button" data-quiz-reset>Try again</button>
 *    </section>
 *
 * 2. Code tracer (auto-initialised)
 *    <section data-tracer>
 *      <pre><code><span class="line" data-line="1">…</span>…</code></pre>
 *      <button type="button" data-tracer-prev>Prev</button> (also -next, -reset)
 *      <p data-tracer-note aria-live="polite"></p>
 *      <table><tbody data-tracer-vars></tbody></table>
 *      <script type="application/json" data-tracer-steps>
 *        [{ "line": 1, "note": "…", "vars": { "x": "1" } }]
 *      </script>
 *    </section>
 *
 * 3. Parameter slider (called from a lesson's inline script)
 *    CourseKit.bindRange(inputEl, { format: (v) => `${v} rpm`, onInput: (v) => … })
 *    Keeps aria-valuetext and any <output for="inputId"> in sync, then calls
 *    onInput with the numeric value (also once immediately).
 */
(function () {
  'use strict';

  function initQuiz(root) {
    var questions = Array.prototype.slice.call(root.querySelectorAll('.question'));
    var scoreEl = root.querySelector('[data-score]');
    var resetBtn = root.querySelector('[data-quiz-reset]');

    function updateScore() {
      if (!scoreEl) return;
      var answered = 0;
      var correct = 0;
      questions.forEach(function (q) {
        if (q.dataset.result) answered += 1;
        if (q.dataset.result === 'correct') correct += 1;
      });
      scoreEl.textContent =
        answered === questions.length
          ? 'Score: ' + correct + ' / ' + questions.length
          : correct + ' correct so far · ' + answered + ' of ' + questions.length + ' answered';
    }

    questions.forEach(function (q) {
      var buttons = Array.prototype.slice.call(q.querySelectorAll('button[data-choice]'));
      var feedback = q.querySelector('.feedback');
      var explain = q.querySelector('.explain');
      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (q.dataset.result) return;
          var ok = btn.dataset.choice === q.dataset.answer;
          q.dataset.result = ok ? 'correct' : 'incorrect';
          buttons.forEach(function (b) {
            b.disabled = true;
            if (b.dataset.choice === q.dataset.answer) b.classList.add('correct');
          });
          if (!ok) btn.classList.add('incorrect');
          if (feedback) {
            feedback.textContent = ok ? 'Correct.' : 'Not quite: the answer is "' + q.querySelector('button[data-choice="' + q.dataset.answer + '"]').textContent.trim() + '".';
            feedback.classList.toggle('ok', ok);
            feedback.classList.toggle('bad', !ok);
          }
          if (explain) explain.hidden = false;
          updateScore();
        });
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        questions.forEach(function (q) {
          delete q.dataset.result;
          q.querySelectorAll('button[data-choice]').forEach(function (b) {
            b.disabled = false;
            b.classList.remove('correct', 'incorrect');
          });
          var feedback = q.querySelector('.feedback');
          if (feedback) {
            feedback.textContent = '';
            feedback.classList.remove('ok', 'bad');
          }
          var explain = q.querySelector('.explain');
          if (explain) explain.hidden = true;
        });
        updateScore();
        var first = root.querySelector('button[data-choice]');
        if (first) first.focus();
      });
    }
    updateScore();
  }

  function initTracer(root) {
    var stepsEl = root.querySelector('script[data-tracer-steps]');
    if (!stepsEl) return;
    var steps = JSON.parse(stepsEl.textContent);
    var lines = root.querySelectorAll('.line[data-line]');
    var note = root.querySelector('[data-tracer-note]');
    var vars = root.querySelector('[data-tracer-vars]');
    var prev = root.querySelector('[data-tracer-prev]');
    var next = root.querySelector('[data-tracer-next]');
    var reset = root.querySelector('[data-tracer-reset]');
    var i = 0;

    function render() {
      var step = steps[i];
      lines.forEach(function (l) {
        l.classList.toggle('current', Number(l.dataset.line) === step.line);
      });
      if (note) note.textContent = 'Step ' + (i + 1) + ' of ' + steps.length + ': ' + step.note;
      if (vars) {
        vars.textContent = '';
        Object.keys(step.vars || {}).forEach(function (name) {
          var tr = document.createElement('tr');
          var th = document.createElement('th');
          var td = document.createElement('td');
          th.scope = 'row';
          th.textContent = name;
          td.textContent = step.vars[name];
          tr.appendChild(th);
          tr.appendChild(td);
          vars.appendChild(tr);
        });
      }
      if (prev) prev.disabled = i === 0;
      if (next) next.disabled = i === steps.length - 1;
    }

    if (prev) prev.addEventListener('click', function () { if (i > 0) { i -= 1; render(); } });
    if (next) next.addEventListener('click', function () { if (i < steps.length - 1) { i += 1; render(); } });
    if (reset) reset.addEventListener('click', function () { i = 0; render(); });
    render();
  }

  function bindRange(input, options) {
    var opts = options || {};
    var format = opts.format || String;
    var outputs = input.id ? document.querySelectorAll('output[for~="' + input.id + '"]') : [];
    function update() {
      var v = Number(input.value);
      var text = format(v);
      input.setAttribute('aria-valuetext', text);
      outputs.forEach(function (o) { o.textContent = text; });
      if (opts.onInput) opts.onInput(v);
    }
    input.addEventListener('input', update);
    update();
    return update;
  }

  window.CourseKit = { bindRange: bindRange, initQuiz: initQuiz, initTracer: initTracer };

  function boot() {
    document.querySelectorAll('[data-quiz]').forEach(initQuiz);
    document.querySelectorAll('[data-tracer]').forEach(initTracer);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

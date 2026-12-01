/* UI: routing, screens, quiz runner */
(function (CH) {
  'use strict';
  const { esc, $, $$ } = CH;
  const app = $('#app');
  CH.settings = Object.assign({ showPy: true, showEn: true, strict: true, n: 20 }, CH.store.get('settings', {}));
  const saveSettings = () => CH.store.set('settings', CH.settings);
  const mockN = () => Math.min(60, CH.settings.n * 2);
  /* questions-per-quiz chips; changing one re-renders the current screen */
  const lenPicker = () => '<div class="row" style="flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0"><small>Questions per quiz:</small>' + [10, 20, 30, 50].map(v => '<button class="chip ' + (CH.settings.n === v ? 'on' : '') + '" data-n="' + v + '">' + v + '</button>').join('') + '</div>';
  const bindLen = () => $$('[data-n]').forEach(b => b.onclick = () => { CH.settings.n = +b.dataset.n; saveSettings(); route(); });
  /* which categories the full / mixed review includes; tapping a chip toggles it and re-renders */
  const catPicker = () => {
    const off = CH.reviewOff();
    return '<div style="margin:8px 0"><small>Include in review (tap to skip):</small><div class="chips" style="margin-top:4px">' +
      CH.REVIEW_CATS.map(c => '<button class="chip ' + (off.indexOf(c[0]) < 0 ? 'on' : '') + '" data-cat="' + c[0] + '">' + (off.indexOf(c[0]) < 0 ? '✓ ' : '') + esc(c[1]) + '</button>').join('') +
      '</div>' + (off.length ? '<div class="hint">Skipping: ' + esc(CH.REVIEW_CATS.filter(c => off.indexOf(c[0]) >= 0).map(c => c[1]).join(', ')) + '. Questions that test a skipped category are left out.</div>' : '') + '</div>';
  };
  const bindCats = () => $$('[data-cat]').forEach(b => b.onclick = () => {
    const off = CH.reviewOff(), k = b.dataset.cat, i = off.indexOf(k);
    if (i >= 0) off.splice(i, 1);
    else if (off.length + 1 >= CH.REVIEW_CATS.length) return toast('Keep at least one category');
    else off.push(k);
    CH.setReviewOff(off); route();
  });
  const han = (z, c) => '<span class="han ' + (c || '') + '">' + esc(z) + '</span>';
  const py = p => '<span class="py">' + esc(p) + '</span>';
  const spk = (t, extra) => '<button class="spk ' + (extra || '') + '" data-say="' + esc(t) + '" aria-label="Play">🔊</button>';
  const say = (t, o) => CH.tts.speak(t, o);

  CH.tts.init();
  CH.build();

  function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => t.hidden = true, 1800); }

  /* global delegated audio buttons */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-say]');
    if (b) { e.preventDefault(); if (!CH.tts.supported) return toast('Speech not supported in this browser'); say(b.dataset.say, { slow: b.dataset.slow === '1' }); }
  });

  /* ---------- scope sheet ---------- */
  function openScope() {
    const sh = $('#sheet'); sh.hidden = false;
    const draw = () => {
      const s = CH.scope, n = CH.DB.max;
      let chips = '';
      for (let i = 1; i <= n; i++) chips += '<button class="chip ' + (i >= s.from && i <= s.to ? 'on' : '') + '" data-l="' + i + '">' + i + '</button>';
      sh.innerHTML = '<div><h2>Quiz me on…</h2><p class="hint">Tap a lesson. Tap two lessons to select a range (e.g. 3 then 4). Single tap = just that lesson.</p><div class="chips" id="ch">' + chips + '</div>' +
        '<div class="row" style="margin:12px 0"><button class="btn alt" data-p="1,2">1–2</button><button class="btn alt" data-p="3,4">3–4</button><button class="btn alt" data-p="5,6">5–6</button><button class="btn alt" data-p="1,6">Final 1–6</button><button class="btn alt" data-p="1,' + n + '">All</button></div>' +
        '<label class="sw"><span>Include earlier lessons as review<br><small>Mixed in less often (foundational material)</small></span><input type="checkbox" id="rv" ' + (s.review ? 'checked' : '') + '></label>' +
        '<p><b>' + CH.scopeLabel() + '</b></p><button class="btn block" id="done">Done</button></div>';
    };
    let pending = null;
    draw();
    sh.onclick = e => {
      if (e.target === sh) { sh.hidden = true; return route(); }
      const c = e.target.closest('[data-l]'), p = e.target.closest('[data-p]');
      if (c) {
        const l = +c.dataset.l;
        if (pending == null) { pending = l; CH.setScope({ from: l, to: l }); } else { CH.setScope({ from: Math.min(pending, l), to: Math.max(pending, l) }); pending = null; }
        draw();
      } else if (p) { const [a, b] = p.dataset.p.split(',').map(Number); CH.setScope({ from: a, to: b }); pending = null; draw(); }
      else if (e.target.id === 'rv') { CH.setScope({ review: e.target.checked }); draw(); }
      else if (e.target.id === 'done') { sh.hidden = true; route(); }
    };
  }
  $('#scopeBtn').onclick = openScope;

  /* ---------- router ---------- */
  const routes = {};
  function route() {
    CH.tts.stop();
    $('#scopeBtn').textContent = CH.scopeLabel();
    const h = location.hash.replace(/^#\/?/, '');
    const [name, ...rest] = h.split('/');
    const r = routes[name || 'home'] || routes.home;
    $$('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.r === (name || 'home')));
    app.innerHTML = '';
    r(rest);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  /* ---------- home ---------- */
  routes.home = () => {
    const missing = [];
    for (let i = 1; i <= 14; i++) if (!CH.DB.lessons[i]) missing.push(i);
    let h = '<a class="btn block" href="#/final" style="margin-top:4px">🎓 Final exam review: Lessons 6 → 1</a>' +
      '<div class="card"><h2>Ready to practice</h2><p>Focus: <b>' + CH.scopeLabel() + '</b></p><p class="hint">' +
      (CH.scope.from > 1 && CH.scope.review ? 'Earlier lessons appear less often as review.' : 'Change the range with the red button above.') + '</p>' +
      '<a class="btn block" href="#/quiz/full">Full review: everything in ' + CH.scopeLabel().replace(' + review', '') + ' (' + CH.reviewUnits().length + ' questions)</a>' +
      '<p class="hint" style="margin:2px 0 8px">Every word, character and sentence once — each new full review asks them a different way.</p>' + catPicker() +
      '<a class="btn block" href="#/quiz/mock2">Mock quiz: Quiz 2 format (5 sections, 28 questions)</a>' +
      '<p class="hint" style="margin:2px 0 8px">Listening, tone marks, dictation + English, English → Chinese, pinyin + English for characters. Answer <b>every part</b> of each question.</p>' +
      '<a class="btn alt block" href="#/quiz/mock">Mock quiz: Quiz 1 format (6 sections)</a>' +
      '<a class="btn alt block" href="#/quiz/examTraps">Fix my Quiz 2 mistakes (不 bú shì, 他/她/你, 奶奶/外婆, -ng)</a>' +
      '<a class="btn alt block" href="#/quiz/mix">Mixed practice (' + mockN() + ' questions)</a>' + lenPicker() + '</div>';
    if (missing.length) h += '<div class="card hint">Lessons not loaded yet: ' + missing.join(', ') + '</div>';
    h += '<div class="grid">';
    CH.drills.forEach(c => { h += '<a class="tile" href="#/cat/' + c.id + '"><i>' + c.icon + '</i><b>' + esc(c.name) + '</b><small>' + esc(c.desc) + '</small></a>'; });
    h += '<a class="tile" href="#/chars"><i>字</i><b>Characters</b><small>' + CH.DB.allChars.length + ' characters from the book: memorize them</small></a>' +
      '<a class="tile" href="#/match"><i>🧩</i><b>Learn meanings</b><small>See Chinese, pick the English (with pinyin)</small></a>';
    h += '<a class="tile" href="#/oral"><i>🎤</i><b>Oral exam prep</b><small>Read aloud, role-play, answer questions</small></a>' +
      '<a class="tile" href="#/study"><i>📖</i><b>Study</b><small>Vocab, flashcards, grammar, pronunciation</small></a></div>';
    app.innerHTML = h;
    bindLen(); bindCats();
  };

  routes.cat = ([id]) => {
    const c = CH.drills.find(x => x.id === id); if (!c) return routes.home();
    let h = '<h2>' + c.icon + ' ' + esc(c.name) + '</h2><p class="hint">' + CH.scopeLabel() + ' · ' + esc(c.desc) + '</p>';
    h += '<a class="btn block" href="#/quiz/all:' + c.id + '">Mix everything in this section (' + CH.settings.n + ' questions)</a>' + lenPicker() + '<div class="card list">';
    c.items.forEach(i => { h += '<a class="item" style="text-decoration:none;color:inherit" href="' + (i.route || '#/quiz/' + i.id) + '"><span class="m">' + (i.audio ? '🔊 ' : '') + esc(i.name) + '</span><span>›</span></a>'; });
    app.innerHTML = h + '</div>';
    bindLen();
  };

  /* ---------- study ---------- */
  routes.study = ([sub, arg]) => {
    if (sub === 'vocab') return studyVocab();
    if (sub === 'flash') return flash();
    if (sub === 'grammar') return studyGrammar();
    if (sub === 'pron') return studyPron();
    if (sub === 'text') return studyText();
    app.innerHTML = '<h2>Study</h2><p class="hint">' + CH.scopeLabel() + '</p><div class="grid">' +
      '<a class="tile" href="#/study/vocab"><i>📚</i><b>Vocabulary</b><small>With audio</small></a>' +
      '<a class="tile" href="#/study/flash"><i>🃏</i><b>Flashcards</b></a>' +
      '<a class="tile" href="#/chars"><i>字</i><b>Characters</b><small>Memorize every character in the book</small></a>' +
      '<a class="tile" href="#/match"><i>🧩</i><b>Learn meanings</b><small>Chinese → English + pinyin</small></a>' +
      '<a class="tile" href="#/study/text"><i>💬</i><b>Dialogues</b><small>Read & listen</small></a>' +
      '<a class="tile" href="#/study/grammar"><i>🧩</i><b>Grammar</b></a>' +
      '<a class="tile" href="#/study/pron"><i>🔔</i><b>Pronunciation</b><small>Initials, finals, tones</small></a></div>';
  };
  const lessonsInRange = () => CH.DB.nums.filter(n => n >= CH.scope.from && n <= CH.scope.to);
  function studyVocab() {
    let h = '<h2>Vocabulary</h2>';
    lessonsInRange().forEach(n => {
      const l = CH.DB.lessons[n];
      h += '<h3>Lesson ' + n + ' ' + esc(CH.lessonTitle(n)) + '</h3><div class="card list">';
      (l.vocab || []).forEach(v => { h += '<div class="item">' + spk(v.zh) + '<div class="m">' + han(v.zh, 'md') + ' ' + py(v.py) + '<br><small>' + esc((v.pos ? v.pos + ' ' : '') + v.en) + '</small></div></div>'; });
      h += '</div>';
    });
    app.innerHTML = h;
  }
  function studyText() {
    let h = '<h2>Dialogues</h2><label class="sw"><span>Show pinyin</span><input type="checkbox" id="tp" ' + (CH.settings.showPy ? 'checked' : '') + '></label>';
    lessonsInRange().forEach(n => {
      (CH.DB.lessons[n].texts || []).forEach(t => {
        h += '<h3>L' + n + ' · ' + esc(t.title || '') + '</h3><div class="card">';
        (t.lines || []).forEach(l => { h += '<div class="dl row">' + spk(l.zh) + '<div class="m">' + (l.sp ? '<span class="sp">' + esc(l.sp) + '：</span>' : '') + han(l.zh, 'md') + '<div class="py pyl" ' + (CH.settings.showPy ? '' : 'hidden') + '>' + esc(l.py || '') + '</div><small>' + esc(l.en || '') + '</small></div></div>'; });
        h += '</div>';
      });
    });
    app.innerHTML = h;
    $('#tp').onchange = e => { CH.settings.showPy = e.target.checked; saveSettings(); $$('.pyl').forEach(x => x.hidden = !e.target.checked); };
  }
  function studyGrammar() {
    let h = '<h2>Grammar</h2>';
    lessonsInRange().forEach(n => {
      const g = CH.DB.lessons[n].grammar || [];
      if (!g.length) return;
      h += '<h3>Lesson ' + n + '</h3>';
      g.forEach(x => {
        h += '<div class="card"><b>' + esc(x.title) + '</b><p>' + esc(x.note) + '</p>';
        (x.examples || []).forEach(e => { h += '<div class="row">' + spk(e.zh) + '<div class="m">' + han(e.zh, 'md') + '<br>' + py(e.py || '') + '<br><small>' + esc(e.en || '') + '</small></div></div>'; });
        h += '</div>';
      });
    });
    app.innerHTML = h;
  }
  function studyPron() {
    let h = '<h2>Pronunciation</h2>';
    lessonsInRange().forEach(n => {
      const p = CH.DB.lessons[n].pron || {};
      const has = (p.initials || []).length || (p.finals || []).length || (p.notes || []).length || (p.drills || []).length;
      if (!has) return;
      h += '<h3>Lesson ' + n + '</h3><div class="card">';
      const fmt = a => a.map(x => esc(typeof x === 'string' ? x : (x.py || x.zh || x.name || JSON.stringify(x)))).join(' · ');
      if ((p.initials || []).length) h += '<p><b>Initials:</b> ' + fmt(p.initials) + '</p>';
      if ((p.finals || []).length) h += '<p><b>Finals:</b> ' + fmt(p.finals) + '</p>';
      (p.notes || []).forEach(x => { h += '<p>• ' + esc(typeof x === 'string' ? x : JSON.stringify(x)) + '</p>'; });
      if ((p.drills || []).length) {
        h += '<b>Drill (tap to hear):</b><div class="chips" style="margin-top:6px">';
        p.drills.forEach(d => { if (d && d.py) h += '<button class="chip" data-say="' + esc(CH.cleanZh(d.zh || '') || d.py) + '" data-py="' + esc(d.py) + '">' + esc(d.py) + '</button>'; });
        h += '</div>';
      }
      h += '</div>';
    });
    app.innerHTML = h + '<p class="hint">Chip audio uses the Chinese voice reading the pinyin syllable, which is best for tone listening on words. Tone/word drills in the Quiz tab use real characters.</p>';
  }
  function flash() {
    const words = CH.draw(CH.DB.words, 40);
    let i = 0, side = 0;
    const draw = () => {
      const w = words[i];
      if (!w) { app.innerHTML = '<h2>Done!</h2><a class="btn block" href="#/study">Back</a>'; return; }
      app.innerHTML = '<div class="row sp"><h2>Flashcards</h2><small>' + (i + 1) + '/' + words.length + '</small></div><div class="card flip" id="fc">' +
        (side === 0 ? '<div>' + han(w.zh, 'xxl') + '</div><div class="hint">tap to flip</div>' : '<div>' + han(w.zh, 'xl') + '</div><div class="py xl">' + esc(w.py) + '</div><div>' + esc(w.en) + '</div>') + '</div>' +
        '<div class="row" style="justify-content:center">' + spk(w.zh, 'big') + '</div><div class="grid" style="margin-top:12px"><button class="btn alt" id="no">Again</button><button class="btn" id="yes">Got it</button></div>';
      $('#fc').onclick = () => { side ^= 1; if (side) say(w.zh); draw(); };
      $('#no').onclick = () => { CH.stats.record('flash', w.id, false); words.push(w); i++; side = 0; draw(); };
      $('#yes').onclick = () => { CH.stats.record('flash', w.id, true); i++; side = 0; draw(); };
    };
    draw();
  }

  /* ---------- quiz runner ---------- */
  routes.quiz = ([id]) => {
    id = decodeURIComponent(id || 'mock');
    let ids, title, n = CH.settings.n;
    if (id === 'full') { const fq = CH.makeCoverage(); if (fq.length) return runQuiz(fq, 'Full review'); }
    if (id === 'mock' || id === 'mock2') { const ex = CH.makeExam(id === 'mock' ? 'q1' : 'q2'); if (ex.length) return runQuiz(ex, id === 'mock' ? 'Mock quiz (Quiz 1 format)' : 'Mock quiz (Quiz 2 format)'); }
    if (id === 'mix' || id === 'mock' || id === 'mock2') { ids = CH.MOCK.filter(CH.wayOk); n = mockN(); title = 'Mixed practice'; }
    else if (id.startsWith('all:')) { const c = CH.drills.find(x => x.id === id.slice(4)); ids = c.items.filter(i => i.gen).map(i => i.gen); title = c.name; }
    else { ids = [id]; title = (CH.genIndex[id] || {}).name || id; }
    const qs = CH.makeQuiz(ids, n);
    if (!qs.length) { app.innerHTML = '<div class="card"><h2>Not enough material</h2><p>Not enough content loaded for this drill in ' + CH.scopeLabel() + '. Try widening the lesson range.</p></div>'; return; }
    runQuiz(qs, title);
  };

  function runQuiz(qs, title) {
    let i = 0, score = 0; const missed = [];
    const next = () => {
      if (i >= qs.length) return finish();
      const q = qs[i];
      let h = '<div class="row sp"><b>' + esc(title) + '</b><small>' + (i + 1) + ' / ' + qs.length + '</small></div><div class="bar"><div style="width:' + (i / qs.length * 100) + '%"></div></div><div class="q card"><div class="title">' + esc(q.title) + '</div>';
      if (q.speak) h += '<div style="margin:8px 0">' + spk(q.speak, 'big') + (q.type === 'input' || q.drill.indexOf('listen') === 0 || q.drill === 'toneListen' || q.drill === 'soundListen' ? ' <button class="spk" data-say="' + esc(q.speak) + '" data-slow="1" title="Slow">🐢</button>' : '') + '</div>';
      h += q.prompt || '';
      if (q.type === 'mc') {
        h += '<div class="choices ' + (q.cls || '') + '">' + q.choices.map((c, k) => '<button class="choice" data-k="' + k + '">' + c.html + '</button>').join('') + '</div>';
      } else if (q.type === 'input') {
        h += '<input class="inp" id="in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="' + esc(q.placeholder || '') + '">';
        if (q.inputKind === 'py') h += '<div class="keys">' + ['ā', 'á', 'ǎ', 'à', 'ē', 'é', 'ě', 'è', 'ī', 'í', 'ǐ', 'ì', 'ō', 'ó', 'ǒ', 'ò', 'ū', 'ú', 'ǔ', 'ù', 'ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'].map(c => '<button data-ins="' + c + '">' + c + '</button>').join('') + '</div><div class="hint">Tip: typing numbers works too (ni3 hao3).</div>';
        if (q.tiles) h += '<div class="hint">Or tap characters:</div><div class="tiles">' + q.tiles.map(t => '<button data-ins="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div><button class="btn alt" id="clr">Clear</button>';
        h += '<button class="btn block" id="sub">Check</button>';
      } else if (q.type === 'multi') {
        q.fields.forEach((f, k) => {
          h += '<label class="flabel" for="in' + k + '">' + (k + 1) + '. ' + esc(f.label) + '</label><input class="inp" id="in' + k + '" data-f="' + k + '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="' + (f.kind === 'en') + '" placeholder="' + esc(f.placeholder || '') + '">';
          if (f.kind === 'py') h += '<div class="keys">' + ['ā', 'á', 'ǎ', 'à', 'ē', 'é', 'ě', 'è', 'ī', 'í', 'ǐ', 'ì', 'ō', 'ó', 'ǒ', 'ò', 'ū', 'ú', 'ǔ', 'ù', 'ǖ', 'ǘ', 'ǚ', 'ǜ', 'ü'].map(c => '<button data-ins="' + c + '" data-to="' + k + '">' + c + '</button>').join('') + '</div><div class="hint">Tip: numbers work too (ni3 hao3).</div>';
        });
        h += '<button class="btn block" id="sub">Check</button>';
      } else if (q.type === 'order') {
        h += '<div class="tiles ans" id="ans"></div><div class="tiles" id="bank">' + q.tiles.map((t, k) => '<button data-k="' + k + '">' + esc(t) + '</button>').join('') + '</div><button class="btn alt" id="clr">Reset</button><button class="btn block" id="sub">Check</button>';
      }
      h += '<div id="fb"></div></div>';
      app.innerHTML = h;
      if (q.speak && CH.settings.autoplay !== false && (q.drill.indexOf('listen') === 0 || q.drill === 'toneListen' || q.drill === 'soundListen' || q.type === 'input' || q.type === 'multi')) setTimeout(() => say(q.speak), 250);
      wire(q);
    };

    const feedback = (q, ok, extra) => {
      CH.stats.record(q.drill, q.item && q.item.id, ok);
      if (q.unit) CH.cover.mark(q.unit, q.way);
      if (q.onAnswer) q.onAnswer(ok);
      if (ok) score++; else missed.push(q);
      $('#fb').innerHTML = '<div class="fb ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? '✓ Correct' : '✗ Not quite') + '</b>' + (extra || '') + '<div style="margin-top:6px">' + (q.explain || '') + '</div></div><button class="btn block" id="nx">' + (i + 1 >= qs.length ? 'See results' : 'Next') + '</button>';
      $('#nx').onclick = () => { i++; next(); };
      $('#nx').focus();
    };

    function wire(q) {
      if (q.type === 'mc') {
        $$('.choice').forEach(b => b.onclick = () => {
          if (b.dataset.done) return;
          const ok = q.choices[+b.dataset.k].ok;
          $$('.choice').forEach((x, k) => { x.dataset.done = 1; if (q.choices[k].ok) x.classList.add('ok'); });
          if (!ok) b.classList.add('bad');
          feedback(q, ok);
        });
      } else if (q.type === 'input') {
        const inp = $('#in');
        $$('[data-ins]').forEach(b => b.onclick = () => { inp.value += b.dataset.ins; inp.focus(); });
        const clr = $('#clr'); if (clr) clr.onclick = () => { inp.value = ''; };
        const go = () => {
          if ($('#sub').disabled) return;
          const ok = q.check(inp.value);
          $('#sub').disabled = true; inp.disabled = true;
          const ref = q.pyRef || (q.inputKind === 'py' && q.item && q.item.py);
          feedback(q, ok, ok ? '' : '<div>Your answer: ' + esc(inp.value || '(empty)') + '<br>Correct: ' + q.answerHtml + '</div>' + (ref ? CH.pyDiff(inp.value, ref) : ''));
        };
        $('#sub').onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
        inp.focus();
      } else if (q.type === 'multi') {
        const ins = $$('[data-f]');
        let last = ins[0];
        ins.forEach((x, k) => { x.onfocus = () => { last = x; }; x.onkeydown = e => { if (e.key === 'Enter') { if (k + 1 < ins.length) ins[k + 1].focus(); else go(); } }; });
        $$('[data-ins]').forEach(b => b.onclick = () => { const t = ins[+b.dataset.to] || last; t.value += b.dataset.ins; t.focus(); });
        const go = () => {
          if ($('#sub').disabled) return;
          $('#sub').disabled = true; ins.forEach(x => { x.disabled = true; });
          const res = q.fields.map((f, k) => Object.assign({ f, v: ins[k].value }, f.check(ins[k].value)));
          const ok = res.every(r => r.ok);
          const parts = res.map(r => '<div class="part ' + (r.ok ? 'ok' : 'bad') + '">' + (r.ok ? '✓ ' : '✗ ') + '<b>' + esc(r.f.label) + '</b>' +
            (r.ok ? '' : '<br>You: ' + esc(r.v || '(empty)') + '<br>Answer: ' + r.f.answerHtml + (r.note ? '<div>' + r.note + '</div>' : '')) + '</div>').join('');
          /* the English check is loose: let the learner overrule it when only English parts failed */
          const canOverride = !ok && res.every(r => r.ok || r.f.loose) && res.some(r => r.v.trim());
          feedback(q, ok, parts + (canOverride ? '<button class="btn alt" id="ovr">My English means the same: count it</button>' : ''));
          const o = $('#ovr');
          if (o) o.onclick = () => { score++; missed.splice(missed.indexOf(q), 1); o.outerHTML = '<div class="hint">Counted as correct.</div>'; };
        };
        $('#sub').onclick = go;
        ins[0].focus();
      } else if (q.type === 'order') {
        const picked = [];
        const redraw = () => {
          $('#ans').innerHTML = picked.map(k => '<button data-u="' + k + '">' + esc(q.tiles[k]) + '</button>').join('');
          $$('#bank button').forEach(b => b.style.visibility = picked.indexOf(+b.dataset.k) >= 0 ? 'hidden' : 'visible');
          $$('#ans button').forEach(b => b.onclick = () => { picked.splice(picked.indexOf(+b.dataset.u), 1); redraw(); });
        };
        $$('#bank button').forEach(b => b.onclick = () => { picked.push(+b.dataset.k); redraw(); });
        $('#clr').onclick = () => { picked.length = 0; redraw(); };
        $('#sub').onclick = () => {
          if ($('#sub').disabled) return; $('#sub').disabled = true;
          const got = picked.map(k => q.tiles[k]).join('');
          feedback(q, CH.hanOnly(got) === q.answerText, '<div>Your order: ' + esc(got) + '</div>');
          say(q.item.zh);
        };
      }
    }

    function finish() {
      const pct = Math.round(score / qs.length * 100);
      CH.stats.data.history = (CH.stats.data.history || []).concat([{ t: Date.now(), title, scope: CH.scopeLabel(), score, n: qs.length }]).slice(-30); CH.stats.save();
      let h = '<div class="card q"><h2>' + score + ' / ' + qs.length + ' (' + pct + '%)</h2><p>' + (pct >= 90 ? '优秀! Excellent.' : pct >= 70 ? '不错! Good job.' : 'Keep practicing — review the misses below.') + '</p></div>';
      if (missed.length) {
        h += '<h3>Review misses</h3>';
        missed.forEach(q => { h += '<div class="card"><small>' + esc(q.title) + '</small><br>' + (q.explain || '') + (q.speak ? ' ' + spk(q.speak) : '') + '</div>'; });
      }
      h += '<a class="btn block" href="#/quiz/' + encodeURIComponent(location.hash.split('/').slice(2).join('/')) + '" id="again">Try again (new questions)</a><a class="btn alt block" href="#/">Home</a>';
      app.innerHTML = h;
      $('#again').onclick = e => { e.preventDefault(); route(); };
    }
    next();
  }

  /* ---------- oral ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listenOnce(onres, onerr) {
    if (!SR) return onerr && onerr('unsupported');
    const r = new SR(); r.lang = 'zh-CN'; r.interimResults = false; r.maxAlternatives = 3;
    r.onresult = e => onres(Array.from(e.results[0]).map(a => a.transcript));
    r.onerror = e => onerr && onerr(e.error);
    r.onend = () => onerr && onerr('end');
    try { r.start(); } catch (e) { onerr && onerr('error'); }
    return r;
  }
  routes.oral = ([mode]) => {
    if (mode === 'read') return oralRead();
    if (mode === 'role') return oralRole();
    if (mode === 'qa') return oralQA();
    if (mode === 'prompts') return oralPrompts();
    app.innerHTML = '<h2>Oral exam prep</h2><p class="hint">' + CH.scopeLabel() + (SR ? '' : ' · Speech recognition not available in this browser (use Chrome/Safari) — you can still self-check.') + '</p><div class="grid">' +
      '<a class="tile" href="#/oral/read"><i>📢</i><b>Read aloud</b><small>Shadow the audio, then record yourself</small></a>' +
      '<a class="tile" href="#/oral/role"><i>🎭</i><b>Role-play</b><small>Partner speaks, you reply</small></a>' +
      '<a class="tile" href="#/oral/qa"><i>❓</i><b>Answer questions</b><small>Respond like the exam</small></a>' +
      '<a class="tile" href="#/oral/prompts"><i>🗣️</i><b>Speaking topics</b><small>Introduce yourself, family…</small></a></div>';
  };
  function selfCheckUI(target, onRate) {
    return '<div class="row" style="justify-content:center;flex-wrap:wrap">' + (SR ? '<button class="btn" id="rec">🎙️ Record</button>' : '') + '<button class="btn alt" id="ok">I said it right</button><button class="btn alt" id="redo">Try again</button></div><div id="res" class="hint"></div>';
  }
  function bindRec(target, onDone) {
    const rec = $('#rec');
    if (rec) rec.onclick = () => {
      rec.disabled = true; rec.textContent = '🎙️ Listening…';
      let got = false;
      listenOnce(alts => {
        got = true;
        const best = Math.max.apply(null, alts.map(a => CH.similarity(a, target)));
        $('#res').innerHTML = 'Heard: <b>' + esc(alts[0]) + '</b> — match ' + Math.round(best * 100) + '%' + (best >= 0.8 ? ' ✓' : ' — listen again and retry');
        if (best >= 0.8) onDone(true);
      }, err => { rec.disabled = false; rec.textContent = '🎙️ Record'; if (!got && err !== 'end') $('#res').textContent = 'Could not hear you (' + err + ').'; });
    };
    $('#ok').onclick = () => onDone(true);
    $('#redo').onclick = () => { $('#res').textContent = ''; say(target); };
  }
  function oralRead() {
    const sents = CH.draw(CH.DB.sents.filter(s => CH.hanOnly(s.zh).length <= 20), 12);
    let i = 0;
    const draw = () => {
      const s = sents[i]; if (!s) { app.innerHTML = '<h2>Done!</h2><a class="btn block" href="#/oral">Back</a>'; return; }
      app.innerHTML = '<div class="row sp"><h2>Read aloud</h2><small>' + (i + 1) + '/' + sents.length + '</small></div><div class="card q">' + han(s.zh, 'lg') + '<div class="py">' + esc(s.py) + '</div><small>' + esc(s.en) + '</small><div style="margin:10px">' + spk(s.zh, 'big') + ' <button class="spk" data-say="' + esc(s.zh) + '" data-slow="1">🐢</button></div>' + selfCheckUI() + '</div><button class="btn block" id="nx">Next</button>';
      bindRec(s.zh, ok => { CH.stats.record('oral', s.id, ok); i++; draw(); });
      $('#nx').onclick = () => { i++; draw(); };
      setTimeout(() => say(s.zh), 200);
    };
    draw();
  }
  function oralRole() {
    const ds = CH.DB.dialogs.filter(d => d.lesson >= CH.scope.from && d.lesson <= CH.scope.to);
    if (!ds.length) { app.innerHTML = '<div class="card">No dialogues in range.</div>'; return; }
    let h = '<h2>Role-play</h2><p class="hint">Pick a dialogue.</p><div class="card list">';
    ds.forEach((d, k) => { h += '<a class="item" style="color:inherit;text-decoration:none" href="#/oral/role" data-d="' + k + '"><span class="m">L' + d.lesson + ' · ' + esc(d.title) + '<br><small>' + esc(d.lines[0].zh) + '</small></span>›</a>'; });
    app.innerHTML = h + '</div>';
    $$('[data-d]').forEach(a => a.onclick = e => { e.preventDefault(); playRole(ds[+a.dataset.d]); });
  }
  function playRole(d) {
    const sps = Array.from(new Set(d.lines.map(l => l.sp || 'A')));
    app.innerHTML = '<h2>' + esc(d.title) + '</h2><p>You play:</p><div class="chips">' + sps.map(s => '<button class="chip" data-me="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>';
    $$('[data-me]').forEach(b => b.onclick = () => runRole(d, b.dataset.me));
  }
  function runRole(d, me) {
    let i = 0;
    const step = () => {
      if (i >= d.lines.length) { app.innerHTML = '<h2>Finished!</h2><a class="btn block" href="#/oral/role">Another dialogue</a>'; return; }
      const l = d.lines[i], mine = (l.sp || 'A') === me;
      const hist = d.lines.slice(0, i).map(x => '<div class="dl">' + (x.sp ? '<span class="sp">' + esc(x.sp) + '：</span>' : '') + han(x.zh) + '</div>').join('');
      app.innerHTML = '<h2>' + esc(d.title) + '</h2><div class="card">' + hist + '</div>' +
        (mine ? '<div class="card q"><div class="title">Your line (' + esc(me) + ')</div><div class="hint">' + esc(l.en || '') + '</div><details><summary>Show hint</summary>' + han(l.zh, 'lg') + '<div class="py">' + esc(l.py || '') + '</div></details>' + selfCheckUI() + '</div>' :
          '<div class="card q"><div class="title">' + esc(l.sp || 'Partner') + ' says…</div>' + spk(l.zh, 'big') + '<div class="hint">' + esc(l.en || '') + '</div><button class="btn block" id="nx">Continue</button></div>');
      if (mine) bindRec(l.zh, () => { i++; step(); }); else { $('#nx').onclick = () => { i++; step(); }; setTimeout(() => say(l.zh), 200); }
    };
    step();
  }
  function oralQA() {
    const pairs = [];
    CH.DB.dialogs.filter(d => d.lesson <= CH.scope.to).forEach(d => d.lines.forEach((l, k) => { if (/[？?]/.test(l.zh) && d.lines[k + 1]) pairs.push({ id: 'qa' + d.id + k, lesson: d.lesson, q: l, a: d.lines[k + 1] }); }));
    const qs = CH.draw(pairs, 10); let i = 0;
    const draw = () => {
      const p = qs[i]; if (!p) { app.innerHTML = '<h2>Done!</h2><a class="btn block" href="#/oral">Back</a>'; return; }
      app.innerHTML = '<div class="row sp"><h2>Answer the question</h2><small>' + (i + 1) + '/' + qs.length + '</small></div><div class="card q">' + spk(p.q.zh, 'big') + '<div>' + han(p.q.zh, 'lg') + '</div><div class="hint">' + esc(p.q.en || '') + '</div>' + selfCheckUI() + '<details><summary>Sample answer</summary>' + han(p.a.zh, 'lg') + '<div class="py">' + esc(p.a.py || '') + '</div><small>' + esc(p.a.en || '') + '</small>' + spk(p.a.zh) + '</details></div><button class="btn block" id="nx">Next</button>';
      bindRec(p.a.zh, () => { i++; draw(); }); $('#nx').onclick = () => { i++; draw(); }; setTimeout(() => say(p.q.zh), 200);
    };
    draw();
  }
  function oralPrompts() {
    const all = [['Greet someone and ask how they are', '你好！你好吗？'], ['Say your name and ask someone\'s name', '我姓…，叫…。你贵姓？'], ['Say your nationality', '我是…人。'], ['Ask where something is', '…在哪儿？'], ['Introduce a friend', '这是我的朋友。'], ['Talk about your family', '我家有…口人。'], ['Ask the price / buy something', '多少钱？我要…。'], ['Tell the date or time', '今天几月几号？现在几点？'], ['Invite someone somewhere', '我们去…，好吗？']];
    let h = '<h2>Speaking topics</h2><p class="hint">Say 2–4 sentences out loud using vocabulary from ' + CH.scopeLabel() + '. Starters shown.</p>';
    all.forEach(a => { h += '<div class="card"><b>' + esc(a[0]) + '</b><div class="row">' + spk(a[1]) + han(a[1], 'md') + '</div></div>'; });
    app.innerHTML = h;
  }

  /* ---------- handwriting & strokes ---------- */
  routes.hand = () => {
    const chars = CH.draw(CH.DB.chars, 30);
    let i = 0, ghost = true;
    const draw = () => {
      const c = chars[i % chars.length];
      app.innerHTML = '<h2>Handwriting</h2><div class="card q"><div class="py xl">' + esc(c.py) + '</div><div class="hint">' + esc(c.en || (c.inWord && c.inWord.en) || '') + '</div>' + spk(c.zh) +
        '<div class="padwrap"><canvas class="pad" id="cv" width="600" height="600"></canvas>' + (ghost ? '<div class="ghost han">' + esc(c.zh) + '</div>' : '') + '</div>' +
        '<div class="row" style="margin-top:10px;justify-content:center"><button class="btn alt" id="und">Undo</button><button class="btn alt" id="clr">Clear</button><button class="btn alt" id="gh">' + (ghost ? 'Hide' : 'Show') + ' guide</button></div>' +
        '<button class="btn block" id="rev">Reveal answer</button><div id="ans"></div><button class="btn alt block" id="nx">Next character</button></div>';
      const cv = $('#cv'), ctx = cv.getContext('2d'); let strokes = [], cur = null;
      const render = () => { ctx.clearRect(0, 0, 600, 600); ctx.lineWidth = 14; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = getComputedStyle(document.body).color; strokes.forEach(s => { ctx.beginPath(); s.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }); };
      const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 600 / r.height]; };
      cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = [pos(e)]; strokes.push(cur); render(); };
      cv.onpointermove = e => { if (cur) { cur.push(pos(e)); render(); } };
      cv.onpointerup = cv.onpointercancel = () => { cur = null; };
      $('#und').onclick = () => { strokes.pop(); render(); };
      $('#clr').onclick = () => { strokes = []; render(); };
      $('#gh').onclick = () => { ghost = !ghost; draw(); };
      $('#rev').onclick = () => { $('#ans').innerHTML = '<div class="han xxl">' + esc(c.zh) + '</div><div class="hint">' + strokes.length + ' strokes drawn. Compare shape and stroke order (use Stroke-order practice for animation).</div>'; };
      $('#nx').onclick = () => { i++; draw(); };
    };
    draw();
  };
  /* handwrite a word from its English meaning: one canvas per character, then reveal + self-grade */
  routes.write = () => {
    const words = CH.draw(CH.DB.words.filter(w => w.han && !/[()（）]/.test(w.zh) && Array.from(w.han).length <= 4), CH.settings.n);
    if (!words.length) { app.innerHTML = '<div class="card">Not enough words in this range.</div>'; return; }
    let i = 0, right = 0, hintPy = CH.store.get('writePy', true);
    const draw = () => {
      const w = words[i];
      if (!w) { app.innerHTML = '<div class="card q"><h2>' + right + ' / ' + words.length + '</h2><p>Handwriting practice done.</p></div><a class="btn block" href="#/write" id="again">Again</a><a class="btn alt block" href="#/cat/write">Back</a>'; $('#again').onclick = e => { e.preventDefault(); routes.write(); }; return; }
      const chars = Array.from(w.han);
      app.innerHTML = '<div class="row sp"><b>Handwrite from English</b><small>' + (i + 1) + ' / ' + words.length + '</small></div><div class="bar"><div style="width:' + (i / words.length * 100) + '%"></div></div>' +
        '<div class="card q"><div class="big" style="font-size:1.6rem">' + esc(w.en) + '</div>' + (w.pos ? '<div class="hint">' + esc(w.pos) + ' · ' + chars.length + ' character' + (chars.length > 1 ? 's' : '') + '</div>' : '') +
        (hintPy ? '<div class="py lg">' + esc(w.py) + '</div>' : '') + '<label class="sw"><span>Show pinyin hint</span><input type="checkbox" id="hp" ' + (hintPy ? 'checked' : '') + '></label>' +
        '<div id="pads" style="display:grid;gap:10px;grid-template-columns:repeat(' + Math.min(2, chars.length) + ',1fr);margin-top:10px">' + chars.map((c, k) => '<div><canvas class="pad" data-k="' + k + '" width="400" height="400"></canvas></div>').join('') + '</div>' +
        '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn alt" id="und">Undo</button><button class="btn alt" id="clr">Clear</button><button class="btn alt" id="hear">🔊</button></div>' +
        '<button class="btn block" id="rev">Check my answer</button><div id="ans"></div></div>';
      $('#hp').onchange = e => { hintPy = e.target.checked; CH.store.set('writePy', hintPy); draw(); };
      const pads = $$('canvas.pad').map(cv => {
        const ctx = cv.getContext('2d'); const S = { strokes: [], cur: null };
        const render = () => { ctx.clearRect(0, 0, 400, 400); ctx.lineWidth = 10; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = getComputedStyle(document.body).color; S.strokes.forEach(s => { ctx.beginPath(); s.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }); };
        const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 400 / r.width, (e.clientY - r.top) * 400 / r.height]; };
        cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); S.cur = [pos(e)]; S.strokes.push(S.cur); S.last = S; render(); active = S; };
        cv.onpointermove = e => { if (S.cur) { S.cur.push(pos(e)); render(); } };
        cv.onpointerup = cv.onpointercancel = () => { S.cur = null; };
        S.render = render; return S;
      });
      let active = pads[0];
      $('#und').onclick = () => { active.strokes.pop(); active.render(); };
      $('#clr').onclick = () => { pads.forEach(p => { p.strokes = []; p.render(); }); };
      $('#hear').onclick = () => say(w.zh);
      $('#rev').onclick = () => {
        say(w.zh);
        $('#rev').hidden = true;
        $('#ans').innerHTML = '<div class="han xl">' + esc(w.zh) + '</div><div>' + py(w.py) + '</div><p class="hint">Strokes drawn: ' + pads.map(p => p.strokes.length).join(' + ') + '. Compare shapes and stroke order.</p>' +
          '<div id="hw" style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap"></div><button class="btn alt block" id="anim">▶ Show stroke order</button>' +
          '<div class="grid"><button class="btn alt" id="no">✗ Missed it</button><button class="btn" id="yes">✓ Got it</button></div>';
        const grade = ok => { CH.stats.record('writeEn', w.id, ok); if (ok) right++; i++; draw(); };
        $('#no').onclick = () => grade(false); $('#yes').onclick = () => grade(true);
        $('#anim').onclick = () => loadHW().then(() => {
          $('#hw').innerHTML = chars.map((c, k) => '<div id="hw' + k + '"></div>').join('');
          chars.forEach((c, k) => { const hw = HanziWriter.create('hw' + k, c, { width: 130, height: 130, padding: 5, strokeAnimationSpeed: 1.3, delayBetweenStrokes: 200 }); setTimeout(() => hw.animateCharacter(), k * 1500); });
          $('#anim').hidden = true;
        }).catch(() => toast('Stroke data needs internet'));
      };
    };
    draw();
  };
  let hwLoad = null;
  function loadHW() { return hwLoad || (hwLoad = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hanzi-writer@3.5/dist/hanzi-writer.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); })); }
  routes.strokes = () => {
    const chars = CH.draw(CH.DB.chars.filter(c => Array.from(c.zh).length === 1), 40); let i = 0;
    const draw = () => {
      const c = chars[i % chars.length];
      app.innerHTML = '<h2>Stroke order</h2><div class="card q"><div class="py xl">' + esc(c.py) + '</div><div class="hint">' + esc(c.en || '') + '</div><div id="hw" style="display:flex;justify-content:center"></div><div class="grid"><button class="btn alt" id="an">Animate</button><button class="btn" id="qz">Quiz me (trace)</button></div><button class="btn alt block" id="nx">Next</button><div class="hint">Needs internet for stroke data.</div></div>';
      loadHW().then(() => {
        const w = HanziWriter.create('hw', c.zh, { width: 260, height: 260, padding: 10, showOutline: true, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 250 });
        w.animateCharacter();
        $('#an').onclick = () => { w.cancelQuiz(); w.animateCharacter(); };
        $('#qz').onclick = () => w.quiz({ onComplete: () => toast('Nice! ✓') });
      }).catch(() => { $('#hw').innerHTML = '<div class="han xxl">' + esc(c.zh) + '</div><div class="hint">Stroke data unavailable offline.</div>'; });
      $('#nx').onclick = () => { i++; draw(); };
    };
    draw();
  };

  /* ---------- characters: memorize every character in the book ----------
     Leitner boxes kept per character: { b: box, d: due time }. Box 0 = still learning,
     each "Good" moves it up a box and pushes the next review further out. */
  const MEM = { data: CH.store.get('charMem', {}), save() { CH.store.set('charMem', this.data); } };
  const DAY = 864e5, GAPS = [0, 10 * 6e4, DAY, 3 * DAY, 7 * DAY, 21 * DAY, 60 * DAY];
  const MASTER = 4; /* box 4+ = remembered over several days */
  const memOf = c => MEM.data[c.zh];
  const memState = c => { const m = memOf(c); return !m ? 'new' : m.b >= MASTER ? 'known' : 'learn'; };
  const memGrade = (c, g) => { /* g: 0 again, 1 good, 2 easy */
    const m = memOf(c) || { b: 0, d: 0 };
    m.b = g === 0 ? 0 : Math.min(GAPS.length - 1, m.b + g);
    m.d = Date.now() + (g === 0 ? 0 : GAPS[m.b]);
    MEM.data[c.zh] = m; MEM.save();
  };
  /* which characters: the focus lessons, everything up to them, or the whole book */
  const charSetOpt = () => CH.store.get('charSet', 'range');
  const charSet = () => {
    const o = charSetOpt(), s = CH.scope;
    return CH.DB.allChars.filter(c => o === 'book' ? true : o === 'upto' ? c.lesson <= s.to : c.lesson >= s.from && c.lesson <= s.to);
  };
  const charSetLabel = () => ({ range: CH.scopeLabel().replace(' + review', ''), upto: 'Lessons 1–' + CH.scope.to, book: 'Whole book (1–' + CH.DB.max + ')' })[charSetOpt()];
  const charCard = (c, big) => '<div>' + han(c.zh, big || 'xxl') + '</div><div class="py xl">' + esc(c.py) + '</div><div style="font-size:1.1rem">' + esc(CH.charGloss(c)) + '</div>' +
    (c.note && !/strokes?$/i.test(c.note) ? '<div class="hint">' + esc(c.note) + '</div>' : '') +
    (c.words && c.words.length ? '<div class="cwords">' + c.words.map(w => '<div>' + spk(w.zh) + ' ' + han(w.zh, 'md') + ' ' + py(w.py) + ' <small>' + esc(w.en) + '</small></div>').join('') + '</div>' :
      c.ex ? '<div class="cwords"><div>' + spk(c.ex.zh) + ' ' + han(c.ex.zh, 'md') + '<br><small>' + esc(c.ex.en || '') + '</small></div></div>' : '') +
    '<div class="hint">First seen: Lesson ' + c.lesson + '</div>';

  routes.chars = ([sub]) => {
    if (sub === 'learn' || sub === 'more') return charLearn(sub === 'more');
    if (sub === 'browse') return charBrowse();
    if (sub === 'quiz') return charQuiz();
    const set = charSet(), now = Date.now();
    const cnt = { new: 0, learn: 0, known: 0 }; set.forEach(c => cnt[memState(c)]++);
    const due = set.filter(c => { const m = memOf(c); return m && m.d <= now; }).length;
    const pct = set.length ? Math.round(cnt.known / set.length * 100) : 0;
    app.innerHTML = '<h2>字 Characters</h2><p class="hint">Every character that appears in the textbook (vocabulary, dialogues, phrases, grammar examples): ' + CH.DB.allChars.length + ' in total.</p>' +
      '<div class="chips" style="margin:8px 0">' + [['range', 'Lesson range'], ['upto', 'Up to lesson ' + CH.scope.to], ['book', 'Whole book']].map(o => '<button class="chip ' + (charSetOpt() === o[0] ? 'on' : '') + '" data-cs="' + o[0] + '">' + o[1] + '</button>').join('') + '</div>' +
      '<div class="card"><b>' + esc(charSetLabel()) + '</b> · ' + set.length + ' characters<div class="bar" style="margin:10px 0"><div style="width:' + pct + '%;background:var(--ok)"></div></div>' +
      '<div class="cstats"><span><b>' + cnt.known + '</b><small>memorized</small></span><span><b>' + cnt.learn + '</b><small>learning</small></span><span><b>' + cnt.new + '</b><small>not seen</small></span><span><b>' + due + '</b><small>due now</small></span></div></div>' +
      '<a class="btn block" href="#/chars/learn">Memorize: ' + (due ? due + ' due' + (cnt.new ? ' + new' : '') : cnt.new ? 'learn new characters' : 'all caught up') + '</a>' +
      '<p class="hint" style="margin:2px 0 8px">Flashcards with spaced repetition: see the character, recall its pinyin and meaning, then flip. Ones you miss come back sooner.</p>' +
      '<a class="btn alt block" href="#/chars/more">Drill anyway (weakest first)</a>' +
      '<a class="btn alt block" href="#/match/chars">Learn meanings: character → English</a>' +
      '<a class="btn alt block" href="#/chars/quiz">Quick quiz (' + CH.settings.n + ' questions)</a>' +
      '<a class="btn alt block" href="#/chars/browse">Browse all characters</a>' +
      '<label class="sw"><span>Flashcard direction<br><small>' + (CH.store.get('charRev', false) ? 'Meaning → character (harder)' : 'Character → pinyin + meaning') + '</small></span><input type="checkbox" id="crev" ' + (CH.store.get('charRev', false) ? 'checked' : '') + '></label>' +
      '<button class="btn alt" id="creset" style="margin-top:8px">Reset character progress</button>';
    $$('[data-cs]').forEach(b => b.onclick = () => { CH.store.set('charSet', b.dataset.cs); routes.chars([]); });
    $('#crev').onchange = e => { CH.store.set('charRev', e.target.checked); routes.chars([]); };
    $('#creset').onclick = () => { if (confirm('Forget which characters you have memorized?')) { MEM.data = {}; MEM.save(); routes.chars([]); } };
  };

  function charLearn(anyway) {
    const set = charSet(), now = Date.now(), rev = CH.store.get('charRev', false);
    const SIZE = CH.settings.n, NEW = 10;
    let deck;
    if (anyway) {
      /* weakest first: lowest box, then random */
      deck = CH.shuffle(set).sort((a, b) => ((memOf(a) || { b: -1 }).b) - ((memOf(b) || { b: -1 }).b)).slice(0, SIZE);
    } else {
      const due = set.filter(c => { const m = memOf(c); return m && m.d <= now; }).sort((a, b) => memOf(a).d - memOf(b).d);
      const fresh = set.filter(c => !memOf(c)).slice(0, Math.max(0, Math.min(NEW, SIZE - due.length)));
      deck = due.slice(0, SIZE).concat(fresh);
    }
    if (!deck.length) {
      app.innerHTML = '<div class="card q"><h2>All caught up 🎉</h2><p>Nothing is due in ' + esc(charSetLabel()) + '. Come back later, widen the set, or drill anyway.</p></div><a class="btn block" href="#/chars/more">Drill anyway</a><a class="btn alt block" href="#/chars">Back</a>';
      return;
    }
    const total = deck.length; let done = 0, side = 0, right = 0;
    const draw = () => {
      const c = deck[0];
      if (!c) { app.innerHTML = '<div class="card q"><h2>Session done</h2><p>' + right + ' / ' + total + ' remembered first try.</p></div><a class="btn block" href="#/chars/learn" id="again">Next session</a><a class="btn alt block" href="#/chars">Back</a>'; $('#again').onclick = e => { e.preventDefault(); charLearn(false); }; return; }
      const isNew = !memOf(c);
      const front = rev ? '<div class="py xl">' + esc(c.py) + '</div><div style="font-size:1.2rem">' + esc(CH.charGloss(c).replace(new RegExp(c.zh, 'g'), '＿')) + '</div><div class="hint">Picture (or write) the character, then tap</div>'
        : '<div>' + han(c.zh, 'xxl') + '</div><div class="hint">Say the pinyin and meaning, then tap</div>';
      app.innerHTML = '<div class="row sp"><b>Memorize · ' + esc(charSetLabel()) + '</b><small>' + done + ' / ' + total + '</small></div><div class="bar"><div style="width:' + (done / total * 100) + '%"></div></div>' +
        (isNew ? '<div class="hint">New character</div>' : '') +
        '<div class="card flip" id="fc">' + (side ? charCard(c) : front) + '</div>' +
        (side ? '<div class="row" style="justify-content:center;gap:8px">' + spk(c.zh, 'big') + '<button class="btn alt" id="so">✍️ Stroke order</button></div><div id="hw" style="display:flex;justify-content:center"></div>' +
          '<div class="grid3"><button class="btn alt" id="g0">Again</button><button class="btn" id="g1">Good</button><button class="btn alt" id="g2">Easy</button></div>' +
          '<p class="hint" style="text-align:center">Again = didn\'t know it · Good = got it · Easy = knew it instantly</p>'
          : '<button class="btn block" id="flip">Show answer</button>');
      if (!side) { $('#fc').onclick = $('#flip').onclick = () => { side = 1; say(c.zh); draw(); }; return; }
      $('#so').onclick = () => loadHW().then(() => { $('#hw').innerHTML = ''; HanziWriter.create('hw', c.zh, { width: 180, height: 180, padding: 5, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 220 }).animateCharacter(); $('#so').hidden = true; }).catch(() => toast('Stroke data needs internet'));
      const grade = g => {
        if (!c._missed && g > 0) right++;
        CH.stats.record('charMem', c.id, g > 0);
        memGrade(c, g);
        deck.shift(); side = 0;
        if (g === 0) { c._missed = true; deck.splice(Math.min(3, deck.length), 0, c); } else { delete c._missed; done++; }
        draw();
      };
      $('#g0').onclick = () => grade(0); $('#g1').onclick = () => grade(1); $('#g2').onclick = () => grade(2);
    };
    draw();
  }

  function charBrowse() {
    const set = charSet();
    let h = '<h2>All characters</h2><p class="hint">' + esc(charSetLabel()) + ' · ' + set.length + ' characters. <span class="cdot known"></span> memorized <span class="cdot learn"></span> learning <span class="cdot"></span> not seen. Tap one for details.</p>';
    CH.DB.nums.forEach(n => {
      const cs = set.filter(c => c.lesson === n); if (!cs.length) return;
      h += '<h3>Lesson ' + n + ' <small>' + esc(CH.lessonTitle(n)) + ' · ' + cs.length + '</small></h3><div class="cgrid">' + cs.map(c => '<button class="cg ' + memState(c) + '" data-c="' + esc(c.zh) + '"><span class="han">' + esc(c.zh) + '</span><small>' + esc(c.py) + '</small></button>').join('') + '</div>';
    });
    app.innerHTML = h;
    $$('[data-c]').forEach(b => b.onclick = () => {
      const c = CH.DB.allChars.find(x => x.zh === b.dataset.c);
      const sh = $('#sheet'); sh.hidden = false;
      sh.innerHTML = '<div class="q">' + charCard(c) + '<div class="row" style="justify-content:center;margin-top:8px">' + spk(c.zh, 'big') + '</div><button class="btn block" id="cl">Close</button></div>';
      say(c.zh);
      sh.onclick = e => { if (e.target === sh || e.target.id === 'cl') sh.hidden = true; };
    });
  }

  function charQuiz() {
    const set = charSet();
    if (set.length < 4) { app.innerHTML = '<div class="card">Not enough characters in this set. Widen the range.</div>'; return; }
    /* weakest characters most likely to be picked */
    const w = c => { const m = memOf(c); return (m ? Math.max(0.3, 1.5 - m.b * 0.25) : 1) * CH.stats.weight(c.id); };
    const picks = CH.wsample(set, w, Math.min(CH.settings.n, set.length));
    const others = c => CH.shuffle(set.filter(x => x.zh !== c.zh));
    const mk = (c, title, prompt, cls, wrongs, show, speak) => ({
      id: 'cq:' + c.id, drill: 'charQuiz', title, prompt, cls, type: 'mc', speak, item: c,
      choices: CH.shuffle([{ html: show(c), ok: true }].concat(wrongs.slice(0, 3).map(o => ({ html: show(o), ok: false })))),
      explain: han(c.zh, 'lg') + ' ' + py(c.py) + ' — ' + esc(CH.charGloss(c)),
      onAnswer: ok => { if (!ok) memGrade(c, 0); }
    });
    const qs = picks.map((c, k) => {
      const t = k % 3, os = others(c);
      if (t === 0) return mk(c, 'Which pinyin is this character?', '<div class="big">' + han(c.zh, 'xxl') + '</div>', 'pychoice', CH.uniqBy(os, o => o.py).filter(o => o.py !== c.py), o => esc(o.py), null);
      if (t === 1) return mk(c, 'What does this character mean?', '<div class="big">' + han(c.zh, 'xxl') + '</div>', '', CH.uniqBy(os, o => CH.charGloss(o)).filter(o => CH.charGloss(o) !== CH.charGloss(c)), o => esc(CH.charGloss(o)), null);
      return mk(c, 'Which character is it?', '<div class="py xl">' + esc(c.py) + '</div><div class="hint">' + esc(CH.charGloss(c).replace(new RegExp(c.zh, 'g'), '＿')) + '</div>', 'hanchoice', os, o => han(o.zh, 'lg'), null);
    });
    runQuiz(qs, 'Characters quiz');
  }

  /* ---------- learn meanings: see Chinese, pick the English meaning (each choice shows its pinyin) ---------- */
  routes.match = ([m, go]) => {
    const mode = m === 'words' || m === 'chars' ? m : CH.store.get('matchMode', 'chars');
    CH.store.set('matchMode', mode);
    let pool = mode === 'chars'
      /* skip characters whose only meaning is borrowed from a word or a name (陆 → "in 陆雨平 (name of…)") */
      ? charSet().filter(c => !/^in |name of|used in names/i.test(CH.charGloss(c))).map(c => ({ id: c.id, zh: c.zh, py: c.py, en: CH.charGloss(c).replace(new RegExp(c.zh, 'g'), '＿') }))
      : CH.DB.words.filter(w => w.lesson >= CH.scope.from && w.lesson <= CH.scope.to && w.en).map(w => ({ id: w.id, zh: w.zh, py: w.py, en: w.en }));
    pool = CH.uniqBy(CH.uniqBy(pool.filter(p => p.en), p => p.en), p => p.zh);
    const label = mode === 'chars' ? charSetLabel() : CH.scopeLabel().replace(' + review', '');
    if (go !== 'go' || pool.length < 4) {
      app.innerHTML = '<h2>🧩 Learn meanings</h2><p class="hint">You see a Chinese ' + (mode === 'chars' ? 'character' : 'word') + ' and tap 🔊 to hear it. Pick its English meaning; each answer also shows its pinyin.</p>' +
        '<div class="chips" style="margin:8px 0"><button class="chip ' + (mode === 'chars' ? 'on' : '') + '" data-mm="chars">Characters</button><button class="chip ' + (mode === 'words' ? 'on' : '') + '" data-mm="words">Vocab words</button></div>' +
        '<div class="card"><b>' + esc(label) + '</b> · ' + pool.length + ' ' + (mode === 'chars' ? 'characters' : 'words') + '</div>' +
        (pool.length < 4 ? '<div class="card">Not enough items in this range. Widen the lesson range.</div>' : '<a class="btn block" href="#/match/' + mode + '/go">Start (' + Math.min(CH.settings.n, pool.length) + ' questions)</a>' + lenPicker());
      $$('[data-mm]').forEach(b => b.onclick = () => { location.hash = '#/match/' + b.dataset.mm; });
      bindLen();
      return;
    }
    const picks = CH.wsample(pool, p => CH.stats.weight(p.id), Math.min(CH.settings.n, pool.length));
    const opt = p => '<span class="py">' + esc(p.py) + '</span><br>' + esc(p.en);
    const qs = picks.map(p => {
      const wrong = CH.shuffle(pool.filter(o => o.zh !== p.zh && o.en !== p.en && o.py !== p.py)).slice(0, 3);
      return {
        id: 'lm:' + p.id, drill: 'learnMeaning', title: 'What does it mean?', type: 'mc', speak: p.zh, item: p,
        prompt: '<div class="big">' + han(p.zh, 'xxl') + '</div>',
        choices: CH.shuffle([{ html: opt(p), ok: true }].concat(wrong.map(o => ({ html: opt(o), ok: false })))),
        explain: han(p.zh, 'lg') + ' ' + py(p.py) + ' — ' + esc(p.en),
        onAnswer: () => say(p.zh)
      };
    });
    runQuiz(qs, 'Learn meanings · ' + label);
  };

  /* ---------- final exam review: Lessons 1–6, worked through from 6 back to 1 ---------- */
  const FINAL_TO = 6;
  /* coverage units for a lesson range, without disturbing the user's scope */
  const unitsFor = (from, to) => { const keep = Object.assign({}, CH.scope); CH.scope.from = from; CH.scope.to = to; try { return CH.coverageUnits(); } finally { Object.assign(CH.scope, keep); } };
  const doneOf = us => us.filter(u => CH.cover.data[u.id]).length;
  routes.final = () => {
    const all = unitsFor(1, FINAL_TO), done = doneOf(all);
    const askable = (() => { const keep = Object.assign({}, CH.scope); CH.scope.from = 1; CH.scope.to = FINAL_TO; try { return CH.reviewUnits().length; } finally { Object.assign(CH.scope, keep); } })();
    const chars = CH.DB.allChars.filter(c => c.lesson <= FINAL_TO), known = chars.filter(c => memState(c) === 'known').length;
    let h = '<h2>🎓 Final exam review</h2><p class="hint">Lessons 1–' + FINAL_TO + '. Work through one lesson at a time, starting with Lesson ' + FINAL_TO + ' and going back to Lesson 1, then do the mixed review.</p>' +
      '<div class="card"><b>Overall</b><div class="hint">Questions answered at least once: ' + done + ' / ' + all.length + ' · Characters memorized: ' + known + ' / ' + chars.length + '</div><div class="bar"><div style="width:' + (all.length ? done / all.length * 100 : 0) + '%;background:var(--ok)"></div></div>' +
      '<button class="btn block" data-go="1,' + FINAL_TO + ',full">Mixed review: everything in Lessons 1–' + FINAL_TO + ' (' + askable + ' questions)</button>' + catPicker() +
      '<button class="btn alt block" data-go="1,' + FINAL_TO + ',mock2">Mock quiz (Quiz 2 format) for Lessons 1–' + FINAL_TO + '</button>' +
      '<button class="btn alt block" data-go="1,' + FINAL_TO + ',chars">Memorize all ' + chars.length + ' characters from Lessons 1–' + FINAL_TO + '</button>' +
      '<button class="btn alt block" data-go="1,' + FINAL_TO + ',match">Learn meanings for Lessons 1–' + FINAL_TO + '</button></div>' +
      '<h3>One lesson at a time</h3>';
    for (let n = FINAL_TO; n >= 1; n--) {
      if (!CH.DB.lessons[n]) continue;
      const us = unitsFor(n, n), d = doneOf(us), cs = CH.DB.allChars.filter(c => c.lesson === n), ck = cs.filter(c => memState(c) === 'known').length;
      h += '<div class="card"><div class="row sp"><b>Lesson ' + n + ' <small>' + esc(CH.lessonTitle(n)) + '</small></b>' + (us.length && d >= us.length ? '<span style="color:var(--ok)">✓</span>' : '') + '</div>' +
        '<div class="bar"><div style="width:' + (us.length ? d / us.length * 100 : 0) + '%;background:var(--ok)"></div></div><small>' + d + ' / ' + us.length + ' questions · ' + ck + ' / ' + cs.length + ' characters memorized</small>' +
        '<div class="grid" style="margin-top:8px"><button class="btn" data-go="' + n + ',' + n + ',full">Full review</button><button class="btn alt" data-go="' + n + ',' + n + ',chars">Characters</button></div></div>';
    }
    app.innerHTML = h;
    bindCats();
    /* each button switches the lesson range (no extra review mixed in) and opens the activity */
    $$('[data-go]').forEach(b => b.onclick = () => {
      const [f, t, what] = b.dataset.go.split(',');
      CH.setScope({ from: +f, to: +t, review: false });
      if (what === 'chars' || what === 'match') CH.store.set('charSet', 'range');
      location.hash = what === 'chars' ? '#/chars/learn' : what === 'match' ? '#/match' : '#/quiz/' + what;
    });
  };

  /* ---------- progress / settings ---------- */
  routes.progress = () => {
    const d = CH.stats.data, modes = Object.keys(d.modes);
    let h = '<h2>Progress</h2>';
    if (!modes.length) h += '<p class="hint">Take a quiz and your stats will show up here.</p>';
    else { h += '<div class="card"><table class="t"><tr><th>Drill</th><th>Correct</th></tr>'; modes.forEach(m => { const x = d.modes[m]; h += '<tr><td>' + esc((CH.genIndex[m] || {}).name || m) + '</td><td>' + x.c + '/' + x.s + ' (' + Math.round(x.c / x.s * 100) + '%)</td></tr>'; }); h += '</table></div>'; }
    const weak = Object.keys(d.items).filter(k => d.items[k].miss > 0).sort((a, b) => d.items[b].miss - d.items[a].miss).slice(0, 12);
    if (weak.length) h += '<h3>Trouble spots</h3><div class="card">' + weak.map(k => esc(k.replace(/^[a-z]+\d*:/, '')) + ' <small>×' + d.items[k].miss + '</small>').join(' · ') + '</div>';
    if ((d.history || []).length) { h += '<h3>Recent quizzes</h3><div class="card">'; d.history.slice().reverse().slice(0, 8).forEach(x => { h += '<div>' + esc(x.title) + ' — ' + x.score + '/' + x.n + ' <small>' + esc(x.scope) + '</small></div>'; }); h += '</div>'; }
    h += '<h3>Settings</h3><div class="card"><label class="sw"><span>Show pinyin hints</span><input type="checkbox" data-s="showPy" ' + (CH.settings.showPy ? 'checked' : '') + '></label>' +
      '<label class="sw"><span>Strict tone marks when typing pinyin</span><input type="checkbox" data-s="strict" ' + (CH.settings.strict ? 'checked' : '') + '></label>' +
      '<p>Questions per quiz: <b id="nv">' + CH.settings.n + '</b></p><input type="range" min="5" max="50" step="5" value="' + CH.settings.n + '" id="nr">' +
      '<p>Speech speed: <b id="rv">' + CH.tts.rate.toFixed(2) + '</b></p><input type="range" min="0.4" max="1.2" step="0.05" value="' + CH.tts.rate + '" id="rr">' +
      '<p>Voice:</p><select id="vs"></select><p class="hint" id="vh"></p><button class="btn alt" id="tv">🔊 Test voice (你好，我是你的汉语老师)</button><br><br><button class="btn alt" id="rs">Reset progress</button></div>';
    app.innerHTML = h;
    $$('[data-s]').forEach(c => c.onchange = () => { CH.settings[c.dataset.s] = c.checked; saveSettings(); });
    $('#nr').oninput = e => { CH.settings.n = +e.target.value; $('#nv').textContent = e.target.value; saveSettings(); };
    $('#rr').oninput = e => { CH.tts.setRate(+e.target.value); $('#rv').textContent = (+e.target.value).toFixed(2); };
    const fillV = () => { $('#vs').innerHTML = CH.tts.voices.map(v => '<option value="' + esc(v.voiceURI) + '" ' + (CH.tts.voice === v ? 'selected' : '') + '>' + esc(v.name + ' (' + v.lang + ')') + '</option>').join(''); $('#vh').textContent = CH.tts.hasChinese ? '' : 'No Chinese voice found. On Windows: Settings › Time & language › Speech › add Chinese voices. On iPhone: Settings › Accessibility › Spoken Content › Voices › Chinese. Android: install Google Text-to-speech Mandarin.'; };
    fillV(); document.addEventListener('tts-voices', fillV, { once: true });
    $('#vs').onchange = e => CH.tts.setVoice(e.target.value);
    $('#tv').onclick = () => say('你好，我是你的汉语老师');
    $('#rs').onclick = () => { if (confirm('Reset all progress?')) { CH.stats.reset(); CH.cover.reset(); routes.progress(); } };
  };

  route();
})(window.CH);

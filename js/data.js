/* Builds quiz pools from window.LESSONS and handles lesson scoping */
(function (CH) {
  'use strict';

  const DB = CH.DB = { lessons: {}, nums: [], words: [], sents: [], syls: [], chars: [], dialogs: [], topics: [], max: 0 };

  /* align hanzi of a word with its pinyin syllables; returns [{ch, py}] or null */
  const VW = 'aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
  const SYL = new RegExp('^(?:(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?[' + VW + ']+(?:ng|n)?|[eēéěè]r)$', 'i');
  /* split a run-together pinyin string into exactly k syllables, or null */
  function segPy(s, k) {
    if (k === 1) return SYL.test(s) ? [s] : null;
    for (let len = Math.min(s.length - (k - 1), 8); len >= 1; len--) {
      const head = s.slice(0, len);
      if (!SYL.test(head)) continue;
      const rest = segPy(s.slice(len), k - 1);
      if (rest) return [head].concat(rest);
    }
    return null;
  }
  function align(zh, py) {
    const chars = Array.from(CH.cleanZh(zh)).filter(CH.isHan);
    let toks = CH.pyTokens(py);
    if (!chars.length) return null;
    if (chars.length !== toks.length && !(chars[chars.length - 1] === '儿' && chars.length - 1 === toks.length)) {
      const joined = toks.join('').replace(/['’]/g, '');
      const n = chars[chars.length - 1] === '儿' && /r$/i.test(joined) ? chars.length - 1 : chars.length;
      const seg = segPy(joined, n);
      if (seg) toks = seg;
    }
    if (chars.length === toks.length) return chars.map((c, i) => ({ ch: c, py: toks[i] }));
    /* 儿-hua: "nǎr" = 哪儿 */
    if (chars[chars.length - 1] === '儿' && chars.length - 1 === toks.length) {
      const out = chars.slice(0, -1).map((c, i) => ({ ch: c, py: toks[i] }));
      return out;
    }
    return null;
  }
  CH.align = align;

  CH.build = function () {
    const L = window.LESSONS || {};
    DB.lessons = L;
    DB.nums = Object.keys(L).map(Number).sort((a, b) => a - b);
    DB.max = DB.nums.length ? DB.nums[DB.nums.length - 1] : 14;
    DB.words = []; DB.sents = []; DB.syls = []; DB.chars = []; DB.dialogs = []; DB.topics = [];
    const seenChar = new Set(), seenSyl = new Set();

    DB.nums.forEach(n => {
      const les = L[n];
      (les.vocab || []).forEach((v, i) => {
        if (!v || !v.zh || !v.py) return;
        const w = { id: 'w' + n + ':' + v.zh, kind: 'word', zh: v.zh, py: v.py, en: v.en || '', pos: v.pos || '', lesson: n };
        w.al = align(v.zh, v.py);
        w.han = CH.hanOnly(v.zh);
        w.tones = w.al ? w.al.map(a => CH.toneOf(a.py)) : null;
        DB.words.push(w);
        if (w.al) w.al.forEach(a => {
          const sb = CH.splitSyl(a.py);
          const sk = a.py + '|' + a.ch;
          if (!seenSyl.has(sk)) { seenSyl.add(sk); DB.syls.push({ id: 's:' + sk, ch: a.ch, py: a.py, base: sb.base, init: sb.init, fin: sb.fin, tone: CH.toneOf(a.py), lesson: n }); }
          const ck = a.ch;
          if (!seenChar.has(ck)) {
            seenChar.add(ck);
            DB.chars.push({ id: 'c:' + a.ch, kind: 'char', zh: a.ch, py: a.py, en: (w.han === a.ch ? w.en : ''), inWord: w, lesson: n });
          } else if (w.han === a.ch) {
            const c = DB.chars.find(x => x.zh === a.ch); if (c && !c.en) c.en = w.en;
          }
        });
      });
      (les.chars || []).forEach(c => {
        if (!c || !c.zh || !c.py) return;
        if (Array.from(c.zh).length === 1 && !seenChar.has(c.zh)) {
          seenChar.add(c.zh);
          DB.chars.push({ id: 'c:' + c.zh, kind: 'char', zh: c.zh, py: c.py, en: c.en || '', note: c.note || '', lesson: n });
        } else if (c.en) {
          /* a character first seen inside a word has no meaning (妈 from 妈妈) or only a grammar note (吗): use the character list's */
          const ex = DB.chars.find(x => x.zh === c.zh);
          if (ex && (!ex.en || ex.en[0] === '(')) { ex.en = c.en; if (c.note) ex.note = c.note; }
        }
      });
      /* sentences from texts + phrases */
      (les.texts || []).forEach((t, ti) => {
        const lines = (t.lines || []).filter(l => l && l.zh);
        lines.forEach((l, li) => {
          if (CH.hanOnly(l.zh).length < 2) return;
          DB.sents.push({ id: 's' + n + ':t' + ti + ':' + li, kind: 'line', zh: l.zh, py: l.py || '', en: l.en || '', sp: l.sp || '', lesson: n, src: t.title || '' });
        });
        if (lines.length >= 2) DB.dialogs.push({ id: 'd' + n + ':' + ti, lesson: n, title: t.title || ('Text ' + (ti + 1)), lines });
      });
      (les.phrases || []).forEach((p, pi) => {
        if (!p || !p.zh || CH.hanOnly(p.zh).length < 2) return;
        if (/[_＿]{2,}|…|\.\.\./.test(p.zh + (p.py || ''))) return; /* skip fill-in-the-blank templates */
        DB.sents.push({ id: 'p' + n + ':' + pi, kind: 'phrase', zh: p.zh, py: p.py || '', en: p.en || '', sp: '', topic: p.topic || '', lesson: n });
        if (p.topic) {
          let t = DB.topics.find(x => x.lesson === n && x.topic === p.topic);
          if (!t) DB.topics.push(t = { lesson: n, topic: p.topic, items: [] });
          t.items.push(p);
        }
      });
    });
    DB.sents = CH.uniqBy(DB.sents, s => s.zh + '|' + s.lesson);
    buildAllChars();
    /* map toneless syllable -> hanzi (for sound drills) */
    DB.known = new Set(DB.syls.map(s => s.base));
  };

  /* ---------- every character in the book (for the Characters section) ----------
     Vocab/character-list characters come from DB.chars; characters that only show up in
     dialogues, phrases, poems or grammar examples get pinyin + meaning from this table
     (falling back to aligning the sentence's pinyin). */
  const EXTRA = {
    '黑': ['hēi', 'black'], '板': ['bǎn', 'board (黑板 blackboard)'], '同': ['tóng', 'same; together'], '议': ['yì', 'discuss; opinion'],
    '模': ['mó', 'imitate; model'], '仿': ['fǎng', 'imitate (模仿 imitate)'], '论': ['lùn', 'discuss; theory'], '李': ['Lǐ', '(a surname); plum'],
    '依': ['yī', 'lean on; depend on'], '山': ['shān', 'mountain; hill'], '尽': ['jìn', 'to the end; exhausted'], '黄': ['huáng', 'yellow'],
    '河': ['hé', 'river'], '入': ['rù', 'enter'], '流': ['liú', 'flow'], '欲': ['yù', 'wish; desire'], '穷': ['qióng', 'exhaust; poor'],
    '千': ['qiān', 'thousand'], '更': ['gèng', 'even more'], '玛': ['mǎ', '(used in names: 玛丽 Mary)'], '丽': ['lì', 'beautiful'],
    '芳': ['fāng', 'fragrant'], '清': ['qīng', 'clear'], '楚': ['chǔ', 'clear (清楚 qīngchu)'], '武': ['wǔ', 'martial; military'],
    '熊': ['xióng', 'bear'], '猫': ['māo', 'cat (熊猫 panda)'], '前': ['qián', 'front; before'], '减': ['jiǎn', 'subtract; minus'],
    '乘': ['chéng', 'multiply; ride'], '班': ['bān', 'class; shift'], '非': ['fēi', 'not; wrong (非常 very)'], '结': ['jié', 'tie; knot'],
    '婚': ['hūn', 'marriage (结婚 marry)'], '块': ['kuài', 'piece; yuan (money)'], '功': ['gōng', 'skill; merit'], '夫': ['fū', 'man (功夫 kung fu)'],
    '孙': ['sūn', 'grandchild; (a surname)'], '钟': ['zhōng', 'clock; bell'], '市': ['shì', 'city; market'], '极': ['jí', 'extreme; pole'],
    '拳': ['quán', 'fist; boxing (太极拳 tai chi)'], '与': ['yǔ', 'and; with'], '亲': ['qīn', 'relative; dear'], '燕': ['yàn', 'swallow (bird)'],
    '跑': ['pǎo', 'run'], '溜': ['liū', 'slide; slip'], '朵': ['duǒ', '(measure word for flowers, clouds)'], '哟': ['yo', '(exclamation)'],
    '世': ['shì', 'world; generation'], '端': ['duān', 'end; hold level'], '康': ['kāng', 'healthy'], '定': ['dìng', 'fix; decide'],
    '城': ['chéng', 'city; city wall'], '求': ['qiú', 'request; seek'], '弯': ['wān', 'bend; curved'], '第': ['dì', '(ordinal prefix: 第一 first)'],
    '次': ['cì', 'time (occurrence)'], '轻': ['qīng', 'light (not heavy)'], '接': ['jiē', 'receive; meet; pick up'],
    '张': ['zhāng', '(a surname); measure word for flat things'], '玉': ['yù', 'jade'], '手': ['shǒu', 'hand']
  };
  function buildAllChars() {
    const byZh = {};
    DB.allChars = [];
    const add = c => { byZh[c.zh] = c; DB.allChars.push(c); };
    /* radicals / components from the "learn to write" lists are not characters to memorize */
    const isComponent = c => /'|’|\s/.test(String(c.py).trim()) || /^\(?component|radical|\bside\b/i.test(c.en || '');
    DB.chars.forEach(c => { if (Array.from(c.zh).length === 1 && CH.isHan(c.zh) && !isComponent(c)) add(Object.assign({}, c, { py: String(c.py).toLowerCase() })); });
    DB.nums.forEach(n => {
      const L = DB.lessons[n], sents = [];
      /* character-list entries written with their traditional form, e.g. 页(頁) */
      (L.chars || []).forEach(x => {
        const z = CH.hanOnly(String(x && x.zh || '').replace(/[（(][^）)]*[）)]/g, ''));
        if (Array.from(z).length === 1 && !byZh[z] && x.py && !isComponent(x)) add({ id: 'c:' + z, kind: 'char', zh: z, py: String(x.py).toLowerCase(), en: x.en || '', note: x.note || '', lesson: n });
      });
      (L.texts || []).forEach(t => (t.lines || []).forEach(l => sents.push(l)));
      (L.phrases || []).forEach(p => sents.push(p));
      (L.grammar || []).forEach(g => (g.examples || []).forEach(e => sents.push(e)));
      sents.forEach(s => {
        if (!s || !s.zh || /[_＿]{2,}/.test(s.zh)) return;
        Array.from(CH.hanOnly(s.zh)).forEach(ch => {
          let c = byZh[ch];
          if (!c) {
            const x = EXTRA[ch];
            add(c = { id: 'c:' + ch, kind: 'char', zh: ch, py: x ? x[0].toLowerCase() : '', en: x ? x[1] : '', lesson: n, extra: true });
          }
          if (!c.py) { const al = CH.align(s.zh, s.py || ''); const a = al && al.find(z => z.ch === ch); if (a) c.py = a.py.toLowerCase(); }
          if (!c.ex && CH.hanOnly(s.zh).length <= 16) c.ex = s;
        });
      });
    });
    DB.allChars.forEach(c => { if (!c.en && EXTRA[c.zh]) c.en = EXTRA[c.zh][1]; });
    DB.allChars = DB.allChars.filter(c => c.py).sort((a, b) => a.lesson - b.lesson);
    DB.allChars.forEach(c => { c.words = DB.words.filter(w => w.han && w.han.length > 1 && w.han.indexOf(c.zh) >= 0).slice(0, 4); });
  }
  /* short meaning for a character; characters without their own gloss use a word they appear in */
  CH.charGloss = c => c.en || (c.words && c.words[0] ? 'in ' + c.words[0].zh + ' (' + c.words[0].en + ')' : (c.inWord ? 'in ' + c.inWord.zh + ' (' + c.inWord.en + ')' : ''));

  /* ---------- scope ---------- */
  CH.scope = Object.assign({ from: 1, to: 2, review: true }, CH.store.get('scope', {}));
  CH.setScope = function (s) {
    Object.assign(CH.scope, s);
    if (CH.scope.to < CH.scope.from) CH.scope.to = CH.scope.from;
    CH.store.set('scope', CH.scope);
  };
  CH.scopeLabel = function () {
    const s = CH.scope;
    const main = s.from === s.to ? 'Lesson ' + s.from : 'Lessons ' + s.from + '–' + s.to;
    return s.from > 1 && s.review ? main + ' + review' : main;
  };
  /* all items up to the focus range end */
  CH.inScope = list => list.filter(i => i.lesson <= CH.scope.to);
  /* weight an item: focus lessons 1.0 ; earlier lessons reduced if review is on, 0 if off */
  CH.itemWeight = function (it) {
    const s = CH.scope;
    let w;
    if (it.lesson > s.to) return 0;
    if (it.lesson >= s.from) w = 1;
    else w = s.review ? 0.35 : 0;
    return w * CH.stats.weight(it.id);
  };
  CH.pool = list => list.filter(i => CH.itemWeight(i) > 0);
  CH.draw = (list, n, filterFn) => {
    let p = CH.pool(list);
    if (filterFn) p = p.filter(filterFn);
    return CH.wsample(p, CH.itemWeight, n);
  };
  CH.lessonTitle = n => { const l = DB.lessons[n]; return l ? (l.titleZh || '') + (l.titleEn ? ' · ' + l.titleEn : '') : ''; };
})(window.CH);

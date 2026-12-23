// A small pretend browser for tools/check.js. This file runs INSIDE the game's own vm context (see world.js).
//
// The rule here: never be more forgiving than a real browser. Looking up an element that isn't in index.html gives
// null, an unknown method doesn't exist, a gradient with a NaN in it throws, a missing picture fires onerror. What's
// pretend is only the result nobody looks at: nothing is painted, and every element has a made-up size.
// Time is pretend too: it moves only when the check calls advance(), so a run never depends on the computer's speed.
(function (host, cfg) {
  const G = globalThis;
  const bad = (name, msg) => { const e = new Error(msg); e.name = name; return e; };

  // ------------------------------------------------------------------ time
  let now = cfg.clock || 0, seq = 0, raf = [];
  const tasks = [], errors = [];
  const run = (f, where, ...a) => { try { return f(...a); } catch (e) { uncaught(e, where); } };
  function uncaught(e, where) {
    errors.push({ where, error: e });
    for (const l of win._l.error || []) try { l.f({ message: String(e && e.message || e), error: e }); } catch (x) { errors.push({ where: 'error handler', error: x }); }
  }
  const addTask = (f, ms, every, a) => {
    if (typeof f !== 'function') throw new TypeError('timer callback is not a function');
    const t = { id: ++seq, at: now + Math.max(0, +ms || 0), every: every ? Math.max(4, +ms || 0) : 0, f, a };
    tasks.push(t);
    return t.id;
  };
  const clear = id => { const k = tasks.findIndex(t => t.id === id); if (k >= 0) tasks.splice(k, 1); };
  G.setTimeout = (f, ms, ...a) => addTask(f, ms, false, a);
  G.setInterval = (f, ms, ...a) => addTask(f, ms, true, a);
  G.clearTimeout = G.clearInterval = clear;
  G.requestAnimationFrame = f => { raf.push({ id: ++seq, f }); return seq; };
  G.cancelAnimationFrame = id => { raf = raf.filter(r => r.id !== id); };
  G.requestIdleCallback = f => addTask(() => f({ didTimeout: false, timeRemaining: () => 8 }), 1, false, []);
  // move time on by ms: the timers that come due, in order, then one screen frame if asked
  function advance(ms, frame = true) {
    const to = now + ms;
    for (let n = 0; ; n++) {
      let t = null;
      for (const q of tasks) if (q.at <= to && (!t || q.at < t.at || (q.at === t.at && q.id < t.id))) t = q;
      if (!t) break;
      if (n > 100000) throw new Error('timers never settle');
      now = Math.max(now, t.at);
      if (t.every) t.at = now + t.every; else clear(t.id);
      run(t.f, 'timer', ...t.a);
    }
    now = to;
    if (frame) { const q = raf; raf = []; for (const r of q) run(r.f, 'frame', now); }
  }
  const epoch = cfg.epoch || 1.7e12, RealDate = Date;
  G.performance = { now: () => now, timeOrigin: epoch };
  G.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(Math.round(epoch + now)); } static now() { return Math.round(epoch + now); } };
  // this screen's own dice: a different run of numbers on every copy, so anything in the world that uses them shows up
  let dice = cfg.dice | 0;
  Math.random = () => {
    dice = (dice + 0x6D2B79F5) | 0;
    let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  G.crypto = { getRandomValues(a) { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 4294967296); return a; } };

  // ------------------------------------------------------------------ the page
  const VOID = new Set(['br', 'img', 'input', 'meta', 'link', 'hr']);
  const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: '\u00a0', times: '×', middot: '·', hellip: '…', rarr: '→', larr: '←', minus: '−', ndash: '–', mdash: '—', bull: '•' };
  const unent = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
  const camel = s => s.replace(/-([a-z])/g, (m, c) => c.toUpperCase()), dash = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
  class Target {
    constructor() { Object.defineProperty(this, '_l', { value: {}, enumerable: false }); }
    addEventListener(t, f, o) {
      if (typeof f !== 'function') throw new TypeError('listener is not a function');
      (this._l[t] || (this._l[t] = [])).push({ f, capture: o === true || !!(o && o.capture), once: !!(o && o.once) });
    }
    removeEventListener(t, f) { if (this._l[t]) this._l[t] = this._l[t].filter(l => l.f !== f); }
    _fire(e, capture) {                            // capture: true = on the way down, false = on the way up, null = both
      for (const l of [...(this._l[e.type] || [])]) {
        if (capture != null && l.capture !== capture) continue;
        if (l.once) this.removeEventListener(e.type, l.f);
        run(l.f.bind(this), 'on ' + e.type, e);
        if (e._now) return;
      }
      if (capture !== true && typeof this['on' + e.type] === 'function') run(this['on' + e.type].bind(this), 'on ' + e.type, e);
    }
  }
  class Node extends Target {
    constructor() { super(); this.parentNode = null; this.childNodes = []; }
    get parentElement() { return this.parentNode instanceof Element ? this.parentNode : null; }
    get firstChild() { return this.childNodes[0] || null; }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get nextSibling() { const p = this.parentNode; return p ? p.childNodes[p.childNodes.indexOf(this) + 1] || null : null; }
    get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === G.document; }
    contains(o) { for (; o; o = o.parentNode) if (o === this) return true; return false; }
    _put(list, at) {
      for (let n of list) {
        if (!(n instanceof Node)) n = new Text(String(n));
        if (n.contains(this)) throw bad('HierarchyRequestError', 'node put inside itself');
        if (n.parentNode) n.remove();
        const k = at ? this.childNodes.indexOf(at) : -1;
        this.childNodes.splice(k < 0 ? this.childNodes.length : k, 0, n);
        n.parentNode = this;
        if (n.tagName === 'SCRIPT' && G.document.started && n.isConnected) host.addScript(n.src);
      }
    }
    appendChild(n) { if (!(n instanceof Node)) throw new TypeError("appendChild: parameter 1 is not of type 'Node'"); this._put([n]); return n; }
    append(...l) { this._put(l); }
    prepend(...l) { this._put(l, this.childNodes[0]); }
    insertBefore(n, at) { this._put([n], at); return n; }
    removeChild(n) { if (n.parentNode !== this) throw bad('NotFoundError', 'not a child of this node'); n.remove(); return n; }
    replaceChild(n, old) { if (old.parentNode !== this) throw bad('NotFoundError', 'not a child of this node'); if (n !== old) { const at = old.nextSibling === n ? n.nextSibling : old.nextSibling; old.remove(); this._put([n], at); } return old; }
    before(...l) { if (this.parentNode) this.parentNode._put(l, this); }
    after(...l) { if (this.parentNode) this.parentNode._put(l, this.nextSibling); }
    replaceChildren(...l) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this._put(l); }
    remove() { const p = this.parentNode; if (!p) return; p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null; }
    get textContent() { return this.childNodes.map(c => c.textContent).join(''); }
    set textContent(v) { this.replaceChildren(); if (v !== '' && v != null) this._put([new Text(String(v))]); }
    get children() { return this.childNodes.filter(c => c instanceof Element); }
    get firstElementChild() { return this.children[0] || null; }
    get lastElementChild() { return this.children.at(-1) || null; }
    querySelectorAll(sel) {
      const S = selector(sel), out = [];
      (function go(n) { for (const c of n.childNodes) if (c instanceof Element) { if (S(c)) out.push(c); go(c); } })(this);
      return out;
    }
    querySelector(sel) {
      const S = selector(sel);
      return (function go(n) { for (const c of n.childNodes) if (c instanceof Element) { if (S(c)) return c; const r = go(c); if (r) return r; } return null; })(this);
    }
  }
  class Text extends Node {
    constructor(t) { super(); this.data = t; }
    get nodeType() { return 3; } get nodeName() { return '#text'; } get nodeValue() { return this.data; } set nodeValue(v) { this.data = String(v); }
    get textContent() { return this.data; } set textContent(v) { this.data = String(v); }
    get _html() { return esc(this.data); }
  }
  const styleKey = k => k.startsWith('--') ? k : camel(k);
  class Style {
    setProperty(k, v) { this[styleKey(k)] = String(v); }
    removeProperty(k) { delete this[styleKey(k)]; }
    getPropertyValue(k) { return this[styleKey(k)] || ''; }
    get cssText() { return Object.keys(this).filter(k => this[k] !== '').map(k => `${k.startsWith('--') ? k : dash(k)}: ${this[k]};`).join(' '); }
    set cssText(t) { for (const k of Object.keys(this)) delete this[k]; for (const d of String(t).split(';')) { const c = d.indexOf(':'); if (c > 0) this.setProperty(d.slice(0, c).trim(), d.slice(c + 1).trim()); } }
  }
  class Element extends Node {
    constructor(tag) {
      super();
      this.tagName = tag.toUpperCase(); this.style = new Style(); this.scrollTop = 0; this._val = null;
      const a = this._a = new Map();
      this.dataset = new Proxy({}, {
        get: (t, k) => typeof k === 'string' ? a.get('data-' + dash(k)) : undefined, set: (t, k, v) => { a.set('data-' + dash(k), String(v)); return true; },
        has: (t, k) => a.has('data-' + dash(k)), deleteProperty: (t, k) => { a.delete('data-' + dash(k)); return true; },
      });
      const list = () => (a.get('class') || '').split(/\s+/).filter(Boolean), put = l => { a.set('class', l.join(' ')); };
      const ok = c => { c = String(c); if (c === '' || /\s/.test(c)) throw bad('SyntaxError', `bad class name "${c}"`); return c; };
      const cl = this.classList = {
        add: (...c) => put([...new Set([...list(), ...c.map(ok)])]), remove: (...c) => { c = c.map(ok); put(list().filter(x => !c.includes(x))); },
        contains: c => list().includes(c),
        toggle: (c, on) => { const has = list().includes(ok(c)), want = on === undefined ? !has : !!on; if (want !== has) { if (want) cl.add(c); else cl.remove(c); } return want; },
      };
    }
    get nodeType() { return 1; } get nodeName() { return this.tagName; }
    getAttribute(k) { return k === 'style' ? this.style.cssText || null : this._a.get(k) ?? null; }
    setAttribute(k, v) { if (k === 'style') this.style.cssText = v; else this._a.set(k, String(v)); }
    hasAttribute(k) { return this.getAttribute(k) !== null; }
    get attributes() { return [...this._a].map(([name, value]) => ({ name, value })).concat(this.style.cssText ? [{ name: 'style', value: this.style.cssText }] : []); }
    removeAttribute(k) { if (k === 'style') this.style.cssText = ''; else this._a.delete(k); }
    get className() { return this._a.get('class') || ''; } set className(v) { this._a.set('class', String(v)); }
    get value() { return this._val ?? this._a.get('value') ?? ''; } set value(v) { this._val = String(v); }
    get innerHTML() { return this.childNodes.map(c => c._html).join(''); }
    set innerHTML(h) { this.replaceChildren(); parse(String(h), this); }
    get _html() {
      const t = this.tagName.toLowerCase(), st = this.style.cssText, q = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      const at = [...this._a].map(([k, v]) => ` ${k}="${q(v)}"`).join('') + (st ? ` style="${q(st)}"` : '');
      return VOID.has(t) ? `<${t}${at}>` : `<${t}${at}>${this.innerHTML}</${t}>`;
    }
    get outerHTML() { return this._html; }
    insertAdjacentHTML(where, h) {
      const box = new Element('div');
      parse(String(h), box);
      const l = [...box.childNodes], f = { beforeend: 'append', afterbegin: 'prepend', beforebegin: 'before', afterend: 'after' }[where];
      if (!f) throw bad('SyntaxError', 'insertAdjacentHTML: ' + where);
      this[f](...l);
    }
    matches(sel) { return selector(sel)(this); }
    closest(sel) { const S = selector(sel); for (let e = this; e instanceof Element; e = e.parentNode) if (S(e)) return e; return null; }
    // every element is given a made-up size (nothing is laid out here); the game's canvas fills the window
    get offsetWidth() { return this.isConnected ? (this.id === 'game' ? G.innerWidth : 120) : 0; }
    get offsetHeight() { return this.isConnected ? (this.id === 'game' ? G.innerHeight : 40) : 0; }
    get clientWidth() { return this.offsetWidth; } get clientHeight() { return this.offsetHeight; } get scrollHeight() { return this.offsetHeight; }
    get offsetTop() { return 0; } get offsetLeft() { return 0; }
    get offsetParent() { return this.isConnected && !this.hidden && this.style.display !== 'none' ? G.document.body : null; }
    getClientRects() { return this.offsetWidth && this.offsetHeight ? [this.getBoundingClientRect()] : []; }
    getBoundingClientRect() { const w = this.offsetWidth, h = this.offsetHeight; return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: h, width: w, height: h }; }
    focus() { G.document.activeElement = this; } blur() { if (G.document.activeElement === this) G.document.activeElement = G.document.body; }
    select() {} setPointerCapture() {} releasePointerCapture() {} scrollIntoView() {}
    animate(frames) { if (!frames || typeof frames !== 'object') throw new TypeError('animate: no keyframes'); return { cancel() {} }; }
    click() { dispatch(this, 'click'); }
  }
  for (const n of ['id', 'title', 'type', 'src', 'href', 'placeholder', 'name', 'download']) Object.defineProperty(Element.prototype, n, { configurable: true, get() { return this._a.get(n) ?? ''; }, set(v) { this._a.set(n, String(v)); } });
  for (const n of ['hidden', 'disabled', 'checked', 'readonly', 'required']) Object.defineProperty(Element.prototype, n, { get() { return this._a.has(n); }, set(v) { if (v) this._a.set(n, ''); else this._a.delete(n); } });
  // send an event the way a browser does: down to the element, then back up, stopping when a listener says so
  function dispatch(el, type, props = {}) {
    const path = [];
    for (let n = el; n; n = n.parentNode) path.push(n);
    if (el !== win) path.push(win);
    const e = { type, target: el, button: 0, buttons: 0, clientX: 0, clientY: 0, pointerId: 1, pointerType: cfg.touch ? 'touch' : 'mouse', key: '', deltaY: 0, timeStamp: now, changedTouches: [], touches: [], ...props,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this._stop = true; }, stopImmediatePropagation() { this._stop = this._now = true; } };
    for (const n of [...path].reverse()) if (n !== el) { e.currentTarget = n; n._fire(e, true); if (e._stop) return e; }
    for (const n of path) { e.currentTarget = n; n._fire(e, n === el ? null : false); if (e._stop) return e; }
    return e;
  }
  function parse(html, into) {
    const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</gi;
    const stack = [into];
    let m;
    while ((m = re.exec(html))) {
      const top = stack[stack.length - 1];
      if (m[1]) {
        const t = m[1].toUpperCase();
        for (let k = stack.length - 1; k > 0; k--) if (stack[k].tagName === t) { stack.length = k; break; }
      } else if (m[2]) {
        const t = m[2].toLowerCase(), el = make(t);
        for (const a of m[3].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)) {
          const v = unent(a[2] ?? a[3] ?? a[4] ?? '');
          if (a[1] === 'style') el.style.cssText = v; else el._a.set(a[1], v);
        }
        top._put([el]);
        if (t === 'script' || t === 'style') {
          const end = html.indexOf(`</${t}`, re.lastIndex), b = html.slice(re.lastIndex, end);
          if (b) el._put([new Text(b)]);
          re.lastIndex = end < 0 ? html.length : html.indexOf('>', end) + 1;
        } else if (!VOID.has(t) && !m[4]) stack.push(el);
      } else if (m[5] || m[0] === '<') top._put([new Text(unent(m[0]))]);
    }
  }
  const selCache = new Map();
  function selector(text) {
    let f = selCache.get(text);
    if (f) return f;
    const compound = s => {
      const tests = [];
      let r = s, m;
      while (r) {
        if ((m = /^\*/.exec(r))) tests.push(() => true);
        else if ((m = /^:hover/.exec(r))) tests.push(() => false);   // no pointer resting over the simulated page
        else if ((m = /^:not\(([^()]*)\)/.exec(r))) { const n = compound(m[1].trim()); tests.push(e => !n(e)); }
        else if ((m = /^#([\w-]+)/.exec(r))) { const v = m[1]; tests.push(e => e.id === v); }
        else if ((m = /^\.([\w-]+)/.exec(r))) { const v = m[1]; tests.push(e => e.classList.contains(v)); }
        else if ((m = /^\[([\w-]+)(?:([*^$]?=)"?([^"\]]*)"?)?\]/.exec(r))) {
          const [, k, op, v] = m;
          tests.push(e => { const x = e.getAttribute(k); return x != null && (!op || (op === '=' ? x === v : op === '*=' ? x.includes(v) : op === '^=' ? x.startsWith(v) : x.endsWith(v))); });
        } else if ((m = /^[a-zA-Z][\w-]*/.exec(r))) { const v = m[0].toUpperCase(); tests.push(e => e.tagName === v); }
        else throw bad('SyntaxError', `the pretend browser doesn't know the selector "${text}" (add it to tools/check/browser.js)`);
        r = r.slice(m[0].length);
      }
      return e => tests.every(t => t(e));
    };
    const one = s => {
      const parts = s.trim().replace(/\s*>\s*/g, ' > ').split(/\s+(?![^(]*\))/), last = compound(parts.pop());
      const up = (e, k) => {
        if (k < 0) return true;
        const direct = parts[k] === '>', c = compound(parts[direct ? k - 1 : k]), next = direct ? k - 2 : k - 1;
        for (let p = e.parentNode; p instanceof Element; p = p.parentNode) { if (c(p) && up(p, next)) return true; if (direct) return false; }
        return false;
      };
      return e => last(e) && up(e, parts.length - 1);
    };
    const alts = text.split(',').map(one);
    selCache.set(text, f = e => alts.some(a => a(e)));
    return f;
  }

  // ------------------------------------------------------------------ canvas: nothing is painted, but what a real one refuses is refused
  const fin = (what, ...v) => { for (const x of v) if (!Number.isFinite(+x)) throw new TypeError(`${what}: the provided value is non-finite (${x})`); };
  const rad = (what, ...r) => { for (const x of r) if (x < 0) throw bad('IndexSizeError', `${what}: the radius provided (${x}) is negative`); };
  class Matrix {                                   // (a DOMMatrix, flat: what getTransform() gives)
    constructor(m = [1, 0, 0, 1, 0, 0]) { [this.a, this.b, this.c, this.d, this.e, this.f] = m; }
    multiply(o) { return new Matrix([this.a * o.a + this.c * o.b, this.b * o.a + this.d * o.b, this.a * o.c + this.c * o.d, this.b * o.c + this.d * o.d, this.a * o.e + this.c * o.f + this.e, this.b * o.e + this.d * o.f + this.f]); }
    translate(x = 0, y = 0) { return this.multiply(new Matrix([1, 0, 0, 1, x, y])); } scale(x = 1, y = x) { return this.multiply(new Matrix([x, 0, 0, y, 0, 0])); }
    rotate(deg = 0) { const c = Math.cos(deg * Math.PI / 180), n = Math.sin(deg * Math.PI / 180); return this.multiply(new Matrix([c, n, -n, c, 0, 0])); }
  }
  class Gradient {
    addColorStop(o, c) {
      fin('addColorStop', o);
      if (o < 0 || o > 1) throw bad('IndexSizeError', `addColorStop: ${o} is outside 0..1`);
      if (typeof c !== 'string' || /NaN|undefined|null|Infinity/.test(c)) throw bad('SyntaxError', `addColorStop: "${c}" is not a colour`);
    }
  }
  class PathLike {
    moveTo() {} lineTo() {} closePath() {} rect() {} quadraticCurveTo() {} bezierCurveTo() {}
    arc(x, y, r) { rad('arc', r); } arcTo(a, b, c, d, r) { rad('arcTo', r); } ellipse(x, y, r, q) { rad('ellipse', r, q); }
    roundRect(x, y, w, h, r) { if (typeof r === 'number' && r < 0) throw new RangeError('roundRect: the radius is negative'); }
  }
  class Path2D extends PathLike { addPath(p) { if (!(p instanceof Path2D)) throw new TypeError('addPath: not a Path2D'); } }
  class ImageData {
    constructor(a, b, c) {
      if (typeof a === 'number') { fin('ImageData', a, b); this.width = Math.trunc(a); this.height = Math.trunc(b); if (this.width < 1 || this.height < 1) throw bad('IndexSizeError', 'ImageData: size is 0'); this.data = new Uint8ClampedArray(this.width * this.height * 4); }
      else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b; if (a.length !== this.width * this.height * 4) throw bad('InvalidStateError', 'ImageData: wrong length'); }
    }
  }
  const STATE = { fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, globalAlpha: 1, globalCompositeOperation: 'source-over', lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, lineDashOffset: 0, font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', imageSmoothingEnabled: true, shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)', shadowOffsetX: 0, shadowOffsetY: 0, letterSpacing: '0px', filter: 'none' };
  class Context2D extends PathLike {
    constructor(canvas) { super(); this.canvas = canvas; this._reset(); }
    _reset() { Object.assign(this, STATE); this._m = new Matrix(); this._stack = []; }
    save() { const s = { _m: this._m }; for (const k in STATE) s[k] = this[k]; this._stack.push(s); if (this._stack.length > 2000) throw new Error('canvas: save() again and again without restore()'); }
    restore() { const s = this._stack.pop(); if (s) Object.assign(this, s); }
    beginPath() {} fill() {} stroke() {} clip() {} fillRect() {} strokeRect() {} clearRect() {} fillText() {} strokeText() {}
    setLineDash(d) { if (!d || typeof d[Symbol.iterator] !== 'function') throw new TypeError('setLineDash: not a list'); }
    transform(...m) { this._m = this._m.multiply(new Matrix(m)); }
    translate(x, y) { this._m = this._m.translate(x, y); } scale(x, y) { this._m = this._m.scale(x, y); } rotate(a) { this._m = this._m.rotate(a * 180 / Math.PI); }
    setTransform(...m) { this._m = !m.length ? new Matrix() : typeof m[0] === 'object' ? new Matrix([m[0].a, m[0].b, m[0].c, m[0].d, m[0].e, m[0].f]) : new Matrix(m); }
    resetTransform() { this.setTransform(); }
    getTransform() { return this._m; }
    measureText(t) { return { width: String(t).length * (parseFloat((/([\d.]+)px/.exec(this.font) || [])[1]) || 10) * 0.55, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }; }
    createLinearGradient(a, b, c, d) { fin('createLinearGradient', a, b, c, d); return new Gradient(); }
    createRadialGradient(a, b, r, c, d, q) { fin('createRadialGradient', a, b, r, c, d, q); rad('createRadialGradient', r, q); return new Gradient(); }
    createPattern(img) { image(img, 'createPattern'); return { setTransform() {} }; }
    drawImage(img) { image(img, 'drawImage'); }
    createImageData(w, h) { return new ImageData(w, h); }
    getImageData(x, y, w, h) { fin('getImageData', x, y, w, h); return new ImageData(Math.abs(w), Math.abs(h)); }
    putImageData(d, x, y) { if (!(d instanceof ImageData)) throw new TypeError('putImageData: not ImageData'); fin('putImageData', x, y); }
  }
  function image(img, what) {
    if (img instanceof Canvas) { if (!img.width || !img.height) throw bad('InvalidStateError', `${what}: the canvas is empty (${img.width}x${img.height})`); return; }
    if (!(img instanceof Img)) throw new TypeError(`${what}: not a picture (${img})`);
    if (img._broken) throw bad('InvalidStateError', `${what}: the picture is broken`);
  }
  class Canvas extends Element {
    constructor() { super('canvas'); this._w = 300; this._h = 150; this._c = null; }
    get width() { return this._w; } set width(v) { this._w = Math.max(0, Math.trunc(+v) || 0); if (this._c) this._c._reset(); }
    get height() { return this._h; } set height(v) { this._h = Math.max(0, Math.trunc(+v) || 0); if (this._c) this._c._reset(); }
    getContext(k) { if (k !== '2d') return null; return this._c || (this._c = new Context2D(this)); }
    toDataURL() { return `data:image/png;size=${this._w}x${this._h},`; }
  }
  class Img extends Element {
    constructor() { super('img'); this.width = 0; this.height = 0; this.complete = true; this._s = ''; }
    get naturalWidth() { return this.width; } get naturalHeight() { return this.height; }
    get src() { return this._s; }
    set src(v) {
      this._s = String(v); this.complete = false;
      addTask(() => {
        const m = /^data:image\/png;size=(\d+)x(\d+)/.exec(this._s);
        const s = m ? [+m[1], +m[2]] : this._s.startsWith('data:image/svg+xml') ? [64, 64] : host.imageSize(this._s.split('?')[0]);
        this.complete = true;
        if (s) [this.width, this.height] = s; else this._broken = true;
        this._fire({ type: s ? 'load' : 'error', target: this }, null);
      }, 1, false, []);
    }
    decode() { return Promise.resolve(); }
  }
  class Template extends Element {                  // (what's written into a <template> goes in its .content)
    constructor() { super('template'); this.content = new Node(); }
    get innerHTML() { return this.content.childNodes.map(c => c._html).join(''); }
    set innerHTML(h) { this.content.replaceChildren(); parse(String(h), this.content); }
  }
  const make = t => t === 'template' ? new Template() : t === 'canvas' ? new Canvas() : t === 'img' ? new Img() : new Element(t);
  class Doc extends Node {
    constructor() { super(); this.hidden = false; this.visibilityState = 'visible'; this.title = ''; this.activeElement = null; this._ids = new Map(); }
    createElement(t) { return make(String(t).toLowerCase()); }
    createTextNode(t) { return new Text(String(t)); }
    getElementById(id) {
      const c = this._ids.get(id);
      if (c && c.id === id && c.isConnected) return c;
      const e = (function go(n) { for (const x of n.childNodes) if (x instanceof Element) { if (x.id === id) return x; const r = go(x); if (r) return r; } return null; })(this);
      if (e) this._ids.set(id, e);
      return e;
    }
    get documentElement() { return this.children[0]; } get head() { return this.querySelector('head'); } get body() { return this.querySelector('body'); }
    elementFromPoint() { return this.getElementById('game'); }
  }
  const win = new Target();
  G.addEventListener = win.addEventListener.bind(win); G.removeEventListener = win.removeEventListener.bind(win);
  G.document = new Doc();
  G.window = G.self = G;
  parse(host.html, G.document);
  G.document.activeElement = G.document.body; G.document.started = true;
  Object.assign(G, { Image: Img, HTMLCanvasElement: Canvas, HTMLElement: Element, Path2D, ImageData, innerWidth: cfg.touch ? 390 : 1440, innerHeight: cfg.touch ? 844 : 900, devicePixelRatio: cfg.touch ? 2 : 1 });
  G.matchMedia = q => {
    const w = /max-width: *(\d+)px/.exec(q);
    if (!w && !/pointer|hover|reduced-motion/.test(q)) host.unexpected('matchMedia: ' + q);
    return { matches: /pointer: *coarse/.test(q) ? !!cfg.touch : /pointer: *fine|hover: *hover/.test(q) ? !cfg.touch : w ? G.innerWidth <= +w[1] : false, addEventListener() {}, removeEventListener() {} };
  };
  G.getComputedStyle = el => { if (!(el instanceof Element)) throw new TypeError('getComputedStyle: not an Element'); return { getPropertyValue: k => el.style.getPropertyValue(k) }; };
  const url = new host.URL(cfg.url), go = v => host.unexpected('the page tried to leave for ' + v);
  G.location = {
    get search() { return url.search; }, set search(v) { go(v); }, get href() { return url.href; }, set href(v) { go(v); },
    get origin() { return url.origin; }, get pathname() { return url.pathname; }, get hostname() { return url.hostname; }, get hash() { return url.hash; }, reload() { go('a reload'); },
  };
  G.history = { replaceState(a, b, u) { url.href = new host.URL(String(u), url.href).href; } };
  G.URL = class extends host.URL { static createObjectURL() { return 'blob:check'; } static revokeObjectURL() {} };
  G.navigator = { userAgent: 'check', maxTouchPoints: cfg.touch ? 5 : 0, language: 'en', onLine: true, vibrate: () => true, clipboard: { writeText: () => Promise.resolve() } };
  const store = new Map(Object.entries(cfg.storage || {}));
  G.localStorage = { getItem: k => store.get(String(k)) ?? null, setItem: (k, v) => { store.set(String(k), String(v)); }, removeItem: k => { store.delete(String(k)); } };
  G.alert = () => {}; G.confirm = () => true;
  // the game's one worker is a clock for while the tab is hidden: a message every 50 ms (see backgroundTicker in mp.js)
  G.Worker = class { constructor() { this._t = addTask(() => { if (this.onmessage) this.onmessage({ data: 0 }); }, 50, true, []); } postMessage() {} terminate() { clear(this._t); } };
  G.fetch = u => {
    const s = host.readText(String(u).split('?')[0]);
    if (s == null) host.unexpected('fetch found nothing at ' + u);
    return Promise.resolve({ ok: s != null, status: s != null ? 200 : 404, json: () => Promise.resolve(s).then(JSON.parse), text: () => Promise.resolve(s) });
  };
  Object.assign(G, host.shared);                              // URLSearchParams, Blob, Response, CompressionStream, TextEncoder...
  const say = (kind, a) => host.log(kind, a.map(x => x && x.stack ? x.stack : typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' '));
  G.console = { log() {}, info() {}, debug() {}, warn: (...a) => say('warn', a), error: (...a) => say('error', a) };
  return { advance, dispatch, errors, store, win, now: () => now };
})

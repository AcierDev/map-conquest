'use strict';
// Names the game's scripts use that don't exist anywhere: what's left behind when something shared is renamed or
// removed (mp.js uses many of the other files' names). A run only finds these on the lines it happens to reach; this reads
// every line. No real parser: it splits the code into words and, where it isn't sure, says nothing.
const WORDS = new Set(('break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof new null return static super switch this ' +
  'throw true try typeof var void while with yield let of async await get set undefined arguments NaN Infinity').split(' '));
const PLAIN = /^(Object|Array|String|Number|Boolean|Symbol|BigInt|Function|Math|JSON|Date|RegExp|Promise|Map|Set|WeakMap|WeakSet|WeakRef|Proxy|Reflect|Intl|Error|[A-Z]\w*Error|\w+Array|ArrayBuffer|DataView|Atomics|globalThis|sessionStorage|AbortSignal|prompt|parseInt|parseFloat|isNaN|isFinite|encodeURIComponent|decodeURIComponent|encodeURI|decodeURI|structuredClone)$/;

// the code as tokens [kind, text, line]: n a name, p punctuation, v a value (number, string, regular expression)
function tokens(code) {
  const out = [], braces = [];
  let i = 0, line = 1;
  const push = (k, t) => out.push([k, t, line]);
  const template = () => {                         // from just after a ` or a }, to the closing ` or the next ${
    while (i < code.length) {
      const c = code[i++];
      if (c === '\\') { i++; continue; }
      if (c === '\n') line++;
      if (c === '`') { push('v', '`'); return; }
      if (c === '$' && code[i] === '{') { i++; braces.push('t'); push('p', '('); return; }
    }
  };
  while (i < code.length) {
    const c = code[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i++; continue; }
    if (c === '/' && code[i + 1] === '*') { const e = code.indexOf('*/', i + 2), s = code.slice(i, e < 0 ? code.length : e + 2); line += s.split('\n').length - 1; i += s.length; continue; }
    if (c === '"' || c === "'") { i++; while (i < code.length && code[i] !== c) { if (code[i] === '\\') i++; i++; } i++; push('v', 's'); continue; }
    if (c === '`') { i++; template(); continue; }
    let m = /^[A-Za-z_$][\w$]*/.exec(code.slice(i, i + 80));
    if (m) { push('n', m[0]); i += m[0].length; continue; }
    if (/\d/.test(c) || (c === '.' && /\d/.test(code[i + 1] || ''))) { m = /^(0[xXbBoO][\da-fA-F_]+|(\d[\d_]*)?\.?\d*([eE][+-]?\d+)?)n?/.exec(code.slice(i, i + 60)); push('v', m[0]); i += m[0].length; continue; }
    if (c === '/') {                               // a regular expression, or a division?
      const p = out[out.length - 1], value = p && (p[0] === 'v' || (p[0] === 'n' && !/^(return|typeof|case|in|of|delete|void|throw|new|else|do|instanceof)$/.test(p[1])) || /^[)\]}]$/.test(p[1]));
      if (!value) {
        let k = i + 1, set = false;
        for (; k < code.length && code[k] !== '\n'; k++) { if (code[k] === '\\') { k++; continue; } if (code[k] === '[') set = true; else if (code[k] === ']') set = false; else if (code[k] === '/' && !set) break; }
        i = k + 1; while (/[a-z]/.test(code[i] || '')) i++;
        push('v', 'r'); continue;
      }
    }
    if (c === '{') braces.push('{');
    if (c === '}' && braces.pop() === 't') { i++; push('p', ')'); template(); continue; }
    const op = ['...', '=>', '?.'].find(o => code.startsWith(o, i) && !(o === '?.' && /\d/.test(code[i + 2] || '')));
    push('p', op || c); i += op ? op.length : 1;
  }
  return out;
}

// name -> first line, for every name the code uses that `known` and the code itself don't have
function missingNames(code, known) {
  const T = tokens(code), own = new Set(), tested = new Set(), is = (k, t) => T[k] && T[k][0] === 'p' && T[k][1] === t;
  const close = new Map(), open = [];
  T.forEach((t, k) => { if (t[0] !== 'p') return; if ('([{'.includes(t[1]) && t[1].length === 1) open.push(k); else if (')]}'.includes(t[1]) && t[1].length === 1) close.set(open.pop(), k); });
  const back = new Map([...close].map(([a, b]) => [b, a]));
  const all = (a, b) => { for (let k = a; k <= b; k++) if (T[k][0] === 'n') own.add(T[k][1]); };
  for (let k = 0; k < T.length; k++) {
    const [kind, t] = T[k], prop = is(k - 1, '.') || is(k - 1, '?.');
    if (kind === 'n' && !prop) {
      if (t === 'typeof' && T[k + 1] && T[k + 1][0] === 'n') tested.add(T[k + 1][1]);   // (asked whether it's there first)
      if (t === 'const' || t === 'let' || t === 'var') {
        // each name, or pattern of names, up to its `=`; then past its value to the next comma, or the end
        for (let j = k + 1; j < T.length;) {
          if (close.has(j)) { all(j, close.get(j)); j = close.get(j) + 1; } else { if (T[j][0] === 'n') own.add(T[j][1]); j++; }
          if (T[j] && T[j][0] === 'n' && (T[j][1] === 'of' || T[j][1] === 'in')) break;
          while (j < T.length && !is(j, ',') && !is(j, ';') && !is(j, ')') && !is(j, '}') && !is(j, ']')) j = close.has(j) ? close.get(j) + 1 : j + 1;
          if (!is(j, ',')) break;
          j++;
        }
      }
      if ((t === 'function' || t === 'class') && T[k + 1]) { const j = is(k + 1, '*') ? k + 2 : k + 1; if (T[j][0] === 'n') own.add(T[j][1]); }
    }
    if (is(k, '=>')) { if (is(k - 1, ')')) all(back.get(k - 1), k - 1); else if (T[k - 1][0] === 'n') own.add(T[k - 1][1]); }
    // name(...) { : a function's, a method's or a catch's own names (an if's or a for's brackets hold none of those)
    if (is(k, '{') && is(k - 1, ')')) { const o = back.get(k - 1), w = T[o - 1] && T[o - 1][1]; if (!/^(if|for|while|switch|with)$/.test(w)) all(o, k - 1); }
  }
  const out = new Map();
  T.forEach(([kind, t, line], k) => {
    if (kind !== 'n' || WORDS.has(t) || PLAIN.test(t) || own.has(t) || tested.has(t) || known(t) || out.has(t)) return;
    if (is(k - 1, '.') || is(k - 1, '?.')) return;                           // something.name
    if (is(k + 1, ':') && (is(k - 1, '{') || is(k - 1, ','))) return;       // { name: ... }
    if (is(k + 1, '(') && close.has(k + 1) && is(close.get(k + 1) + 1, '{')) return;   // a method, or a label
    if (/^(break|continue)$/.test(T[k - 1] && T[k - 1][1]) || (is(k + 1, ':') && /^(for|while|do)$/.test(T[k + 2] && T[k + 2][1]))) return;
    out.set(t, line);
  });
  return out;
}

// Names given to two things at the top level of the game's scripts ([{ name, code }]), which all share one scope: the later
// one silently wins, and whoever calls the earlier one gets the wrong thing. Returns 'name: file:line, file:line'.
function namedTwice(scripts) {
  const seen = new Map();
  for (const s of scripts) {
    const T = tokens(s.code);
    let deep = 0;
    T.forEach(([kind, t, line], k) => {
      if (kind === 'p' && '([{'.includes(t)) deep++;
      else if (kind === 'p' && ')]}'.includes(t)) deep--;
      if (deep || kind !== 'n' || !/^(function|var|let|const|class)$/.test(t)) return;
      const n = T[k + 1] && T[k + 1][1] === '*' ? T[k + 2] : T[k + 1], named = k && T[k - 1][0] === 'p' && !/^[;})]$/.test(T[k - 1][1]);   // (after = or ( it is a value)
      if (n && n[0] === 'n' && !named) seen.set(n[1], [...(seen.get(n[1]) || []), `prototype/${s.name}:${line}`]);
    });
  }
  return [...seen].filter(([, at]) => at.length > 1).map(([n, at]) => `${n}: ${at.join(', ')}`);
}
module.exports = { missingNames, namedTwice };

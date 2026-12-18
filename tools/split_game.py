#!/usr/bin/env python3
"""
Cut prototype/game.js into topic files, the same way every time, with no change to the code.

    python tools/split_game.py --test      # build the play-test copy in next/ (home page + game), from the current files
    python tools/split_game.py --switch    # switch-over: replace prototype/game.js with prototype/game/*.js for real
    python tools/split_game.py --check     # only cut in memory and run the checks

How it works
  * game.js is cut at its own section headings (CUTS below), in the order they appear, so the files joined back together
    are exactly game.js again (checked).
  * The files are plain <script> tags loaded one after another. Plain scripts share one global scope, so every
    `const`, `let` and `function` at the top of one file is seen by the others, as it was inside one file.
  * Each file starts with 'use strict' (game.js did, and the rule only covers the script it's written in).
  * One thing changes when a script is cut in two: a `function` is only "hoisted" (usable before its line) inside its own
    file. So code that RUNS while the page loads (not code inside a function) must not use a function from a later file.
    The script checks this with a small JavaScript reader and refuses to write anything if it finds such a use.
  * Every file gets the same ?v= number (game.js's own), so a change to any of them means bumping one number everywhere
    in index.html. mp.js's "same version?" check reads the number from game/main.js.

If a heading in CUTS is renamed or removed on main, the script stops and says which: fix CUTS, nothing else.
"""
import argparse
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (file, text of the heading it starts at). Headings must appear in this order in game.js. The first file starts at line 1.
CUTS = [
    ('config.js',    None),                                               # the error screen, CFG, small helpers
    ('sprites.js',   'sprites (same item models as the concept art)'),
    ('world.js',     'world state'),                                      # state, players, map making, territory layers
    ('countries.js', 'countries: every separate piece of your territory'), # countries, AI nations, elimination, truces, roads
    ('rockets.js',   'rockets: each launch pad assembles one'),           # rocket assembly, the fusion warship and its laser
    ('flight.js',    'rocket flight: real thrust, mass, gravity and air'), # flight, Moon pull, rocket effects, space stations
    ('economy.js',   "pipes: a country's ice drills join up"),            # pipes, settlements, cities, collectors, unlocks, supply
    ('buildings.js', 'buildings'),                                        # placing buildings, bridges
    ('pushes.js',    'pushes (left-click) and expeditions'),              # pushes, expeditions, select + copy/paste
    ('sim.js',       'simulation tick'),                                  # the game step, cheats, saving
    ('combat.js',    'weapons: mortars (short range, quick)'),            # weapons, nukes, effects, collectors at work
    ('space.js',     'terrain image'),                                    # terrain image, camera, outer space, Moon, sun, Vulcan
    ('bodies.js',    'the wider solar system: Aries, Zeus, Poseidon'),    # planets and moons, the seed world
    ('render.js',    'everything you can lock onto'),                     # lock-on, shuttles, fronts, render()
    ('plants.js',    'the nuclear plant: a landmark'),                    # nuclear and fusion plants, the far layer
    ('cards.js',     'pointing and picking'),                             # picking, building cards (PC and phone)
    ('input.js',     'input'),                                            # mouse, commands, touch, camera follow
    ('hud.js',       'HUD'),                                              # HUD, build menu, tech tree, tips
    ('missiles.js',  'missiles and nuclear bombs: drawing only'),
    ('main.js',      'main loop'),                                        # start-up, the frame loop, perf meter
]
STRICT = "'use strict';\n"


def fail(msg):
    sys.exit('split_game: ' + msg)


def read(path):
    with open(path, encoding='utf-8', newline='') as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write(text)


# ---------------------------------------------------------------- cutting
def find_cuts(lines):
    """Line index where each file starts. A big heading (// ==== / // title / // ====) starts at its first ==== line;
    a small one (// ---------- title ----------) at its own line."""
    starts, pos = [0], 0
    for name, head in CUTS[1:]:
        found = None
        for k in range(pos, len(lines)):
            ln = lines[k].rstrip('\r\n')
            small = re.match(r'^// -{5,} (.*?) -{5,}\s*$', ln)
            if small and small.group(1).startswith(head):
                found = k
                break
            if ln.startswith('// ') and not ln.startswith('// ===') and k > 0 and lines[k - 1].startswith('// ====='):
                title = ln[3:]
                if title == head or title.startswith(head + ' ') or title.startswith(head + ':') or title.startswith(head + '.') \
                        or title.startswith(head + ',') or (title.startswith(head) and len(head) > 20):
                    found = k - 1
                    while found > 0 and lines[found - 1].startswith('// ====='):
                        found -= 1
                    break
        if found is None:
            fail(f'heading for {name} not found after line {pos + 1}: "{head}". Update CUTS.')
        starts.append(found)
        pos = found + 1
    return starts


def cut(src):
    lines = src.splitlines(keepends=True)
    if not lines[0].startswith("'use strict'"):
        fail("game.js no longer starts with 'use strict': check how the files should start")
    starts = find_cuts(lines) + [len(lines)]
    strict = STRICT.replace('\n', '\r\n' if '\r\n' in lines[0] else '\n')
    parts = []
    for (name, _), a, b in zip(CUTS, starts, starts[1:]):
        body = ''.join(lines[a:b])
        parts.append((name, body if a == 0 else strict + body, a + 1, b))
    # joined back (without the added 'use strict' lines) they must be game.js exactly
    joined = ''.join(p[1] if p[2] == 1 else p[1][len(strict):] for p in parts)
    if joined != src:
        fail('the cut files do not join back into game.js (bug in this script)')
    return parts


# ---------------------------------------------------------------- the load-order check: a small JavaScript reader
KEYWORDS_BEFORE_REGEX = {'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'}
CONTROL = {'if', 'for', 'while', 'switch', 'catch', 'with'}
ID = re.compile(r'[A-Za-z_$][\w$]*')
NUM = re.compile(r'(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)n?')
PUNCT = re.compile(r'>>>=|\.\.\.|===|!==|\*\*=|<<=|>>=|>>>|\?\?=|&&=|\|\|=|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\+\+|--|\+=|-=|\*=|/=|%=|&=|\|=|\^=|\*\*|<<|>>|[{}()\[\];,<>+\-*/%&|^!~?:=.@#]')


def tokens(s):
    """(kind, text, pos): kind is id, num, str, tmpl, regex, p (punctuation). Template literals: the text between ${ }
    is read as code (yielded as tokens), the rest skipped."""
    i, n = 0, len(s)
    stack = []                     # brace depth at each open ${ (to know which } closes it)
    depth = 0
    prev = None                    # last significant token (kind, text)
    while i < n:
        c = s[i]
        if c in ' \t\r\n':
            i += 1
            continue
        if s.startswith('//', i):
            j = s.find('\n', i)
            i = n if j < 0 else j
            continue
        if s.startswith('/*', i):
            j = s.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if c in '\'"':
            j = i + 1
            while j < n and s[j] != c:
                j += 2 if s[j] == '\\' else 1
            yield ('str', s[i:j + 1], i)
            prev = ('str', '')
            i = j + 1
            continue
        if c == '`' or (c == '}' and stack and stack[-1] == depth):
            if c == '}':
                stack.pop()
            j = i + 1
            while j < n:
                if s[j] == '\\':
                    j += 2
                    continue
                if s[j] == '`':
                    break
                if s.startswith('${', j):
                    break
                j += 1
            if j < n and s[j] == '`':
                yield ('tmpl', '', i)
                prev = ('str', '')
                i = j + 1
            else:                  # a ${: code follows until its matching }
                stack.append(depth)
                prev = ('p', '(')
                i = j + 2
            continue
        if c == '/':
            regex = prev is None or (prev[0] == 'p' and prev[1] not in (')', ']', '}')) or (prev[0] == 'id' and prev[1] in KEYWORDS_BEFORE_REGEX)
            if regex:
                j, cls = i + 1, False
                while j < n:
                    if s[j] == '\\':
                        j += 2
                        continue
                    if s[j] == '[':
                        cls = True
                    elif s[j] == ']':
                        cls = False
                    elif s[j] == '/' and not cls:
                        break
                    j += 1
                j += 1
                while j < n and (s[j].isalnum()):
                    j += 1
                yield ('regex', s[i:j], i)
                prev = ('str', '')
                i = j
                continue
        m = ID.match(s, i)
        if m:
            yield ('id', m.group(), i)
            prev = ('id', m.group())
            i = m.end()
            continue
        m = NUM.match(s, i)
        if m and m.end() > i:
            yield ('num', m.group(), i)
            prev = ('num', '')
            i = m.end()
            continue
        m = PUNCT.match(s, i)
        if not m:
            fail(f'cannot read the character {c!r} at offset {i}')
        t = m.group()
        if t == '{':
            depth += 1
        elif t == '}':
            depth -= 1
        yield ('p', t, i)
        prev = ('p', t)
        i = m.end()


# calls that keep a function for later instead of running it now
DEFER_CALLS = {'addEventListener', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'requestIdleCallback', 'then', 'catch',
               'finally', 'Map', 'Set', 'WeakMap', 'observe', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver'}


def match_back(toks, k, close, open_):
    """Index of the bracket that opens the one closed at toks[k]."""
    d, j = 0, k
    while j >= 0:
        if toks[j][0] == 'p' and toks[j][1] == close:
            d += 1
        elif toks[j][0] == 'p' and toks[j][1] == open_:
            d -= 1
            if d == 0:
                return j
        j -= 1
    return 0


def deferred(toks, start):
    """Is the function starting at token `start` (its 'function'/'async' keyword, '(' of its parameters or its one
    parameter) kept for later, rather than run while the page loads? When unsure: no (it runs now), to be safe."""
    if start > 0 and toks[start - 1][1] == 'async':
        start -= 1
    if start == 0:
        return True
    pk, pt = toks[start - 1][0], toks[start - 1][1]
    if pk == 'p' and pt in ('=', ':'):                 # const f = ..., x.onclick = ..., { key: () => ... }
        return True
    if pk == 'p' and pt in (';', '}', '{') and toks[start][1] in ('function', 'async'):
        return True                                    # a function statement
    if pk == 'p' and pt in ('(', ','):                 # an argument: kept only by calls that keep it
        d, j = 0, start - 1
        while j >= 0:
            if toks[j][0] == 'p' and toks[j][1] in ')]}':
                d += 1
            elif toks[j][0] == 'p' and toks[j][1] in '([{':
                if d == 0:
                    break
                d -= 1
            j -= 1
        if j > 0 and toks[j][1] == '(' and toks[j - 1][0] == 'id':
            return toks[j - 1][1] in DEFER_CALLS
        return False
    return False


def load_time_uses(src):
    """Top-level declarations, and the names used by code that runs while the file loads: code outside any function,
    plus the bodies of functions run on the spot (IIFEs, .map/.forEach callbacks...). Returns (decls, uses)."""
    toks = list(tokens(src))
    N = len(toks)
    decls, uses = {}, []
    stack = []                     # open brackets: (char, deferred function body?)
    later = 0                      # how many deferred function bodies we're inside
    arrow_ends = []                # deferred `=> expr` bodies: the bracket depth they end at
    pending = None                 # the deferred-ness of the next '{', when it opens a function body
    k = 0
    while k < N:
        kind, t, pos = toks[k]
        depth = len(stack)
        if kind == 'p' and t in '([{':
            is_later = False
            if t == '{' and pending is not None:
                is_later, pending = pending, None
            elif t == '{' and k and toks[k - 1][1] == ')':
                j = match_back(toks, k - 1, ')', '(')
                if j > 0 and toks[j - 1][0] == 'id' and toks[j - 1][1] not in CONTROL:
                    is_later = True            # method(...) { in an object or class: called later
            stack.append((t, is_later))
            later += is_later
        elif kind == 'p' and t in ')]}':
            while arrow_ends and arrow_ends[-1] >= depth:
                arrow_ends.pop()
                later -= 1
            if stack:
                later -= stack.pop()[1]
        elif kind == 'p' and t in (',', ';'):
            while arrow_ends and arrow_ends[-1] == depth:
                arrow_ends.pop()
                later -= 1
        elif kind == 'p' and t == '=>':
            pk = toks[k - 1]
            start = match_back(toks, k - 1, ')', '(') if pk[1] == ')' else k - 1
            while uses and uses[-1][2] >= start:   # the parameters (their defaults run at call time)
                uses.pop()
            dl = deferred(toks, start)
            nxt = toks[k + 1] if k + 1 < N else None
            if nxt and nxt[1] == '{':
                pending = dl
            elif dl:
                arrow_ends.append(depth)
                later += 1
        elif kind == 'id' and t == 'function':
            dl = deferred(toks, k)
            j = k + 1
            if j < N and toks[j][0] == 'id':
                if depth == 0 and later == 0:
                    decls[toks[j][1]] = (toks[j][2], 'function')
                j += 1
            while j < N and toks[j][1] != '(':
                j += 1
            d = 0
            while j < N:                       # skip the parameters
                if toks[j][1] == '(':
                    d += 1
                elif toks[j][1] == ')':
                    d -= 1
                    if d == 0:
                        break
                j += 1
            pending = dl
            k = j
        elif kind == 'id':
            prevt = toks[k - 1] if k else None
            nxt = toks[k + 1] if k + 1 < N else None
            if depth == 0 and later == 0 and t in ('const', 'let', 'var', 'class') and nxt and nxt[0] == 'id':
                decls[nxt[1]] = (nxt[2], t)
                j, d = k + 2, 0                # more names in the same declaration
                while j < N:
                    kj, tj, _ = toks[j]
                    if kj == 'p' and tj in '([{':
                        d += 1
                    elif kj == 'p' and tj in ')]}':
                        d -= 1
                    elif kj == 'p' and tj == ';' and d == 0:
                        break
                    elif kj == 'p' and tj == ',' and d == 0 and j + 2 < N and toks[j + 1][0] == 'id' and toks[j + 2][1] == '=':
                        decls[toks[j + 1][1]] = (toks[j + 1][2], t)
                    j += 1
            elif later == 0 and not (prevt and prevt[0] == 'p' and prevt[1] in ('.', '?.')) \
                    and not (nxt and nxt[0] == 'p' and nxt[1] == ':' and prevt and prevt[0] == 'p' and prevt[1] in ('{', ',')):
                uses.append((t, pos, k))
        k += 1
    if stack or later or arrow_ends:
        fail(f'the JavaScript reader lost its place (open brackets {len(stack)}): fix the reader before trusting the check')
    return decls, uses


def check_load_order(parts):
    """Refuse a cut where code that runs on load uses a function (or anything) declared in a later file."""
    src = ''.join(p[1] for p in parts)
    offsets, o = [], 0
    for p in parts:
        offsets.append(o)
        o += len(p[1])
    decls, uses = load_time_uses(src)
    file_of = lambda pos: max(i for i, off in enumerate(offsets) if off <= pos)
    line_of = lambda pos: src.count('\n', 0, pos) + 1
    bad = []
    for name, pos, _ in uses:
        if name in decls:
            dpos, kind = decls[name]
            fu, fd = file_of(pos), file_of(dpos)
            if fd > fu:
                bad.append(f'  {parts[fu][0]} (joined line {line_of(pos)}) runs {name}, which is declared later in {parts[fd][0]}')
    return bad, len(decls), len(uses)


# ---------------------------------------------------------------- building the page
def script_tags(names, v, nl='\n'):
    return ''.join(f'  <script src="game/{n}?v={v}"></script>{nl}' for n in names)


def replace_once(text, old, new, where):
    if text.count(old) != 1:
        fail(f'expected exactly one "{old[:60]}" in {where}, found {text.count(old)}')
    return text.replace(old, new)


def make_index(index_html, names):
    m = re.search(r'  <script src="game\.js\?v=(\d+)"></script>(\r?\n)', index_html)
    if not m:
        fail('prototype/index.html has no <script src="game.js?v=N"> line')
    return index_html[:m.start()] + script_tags(names, m.group(1), m.group(2)) + index_html[m.end():], m.group(1)


def patch_mp(mp):
    return replace_once(mp, "['mp.js', 'game.js']", "['mp.js', 'game/main.js']", 'mp.js')


TEST_BANNER = ('<div id="test-version" style="position:fixed;left:50%;transform:translateX(-50%);top:0;z-index:99999;'
               'background:#ffe600;color:#111;font:700 12px/1 system-ui,sans-serif;padding:4px 10px;border-radius:0 0 6px 6px;'
               'pointer-events:none;opacity:.9">TEST VERSION</div>\n')


def test_patches(files):
    """The play-test copy: marked as a test, its own lobby and room network, and its own saves, so it never mixes
    with the live game (they share one web address, so one browser storage)."""
    g = files
    g['prototype/mp.js'] = g['prototype/mp.js'].replace("'factory-conquest-shared-worlds'", "'factory-conquest-next-worlds'")
    if 'factory-conquest-shared-worlds' in g['prototype/mp.js']:
        fail('mp.js still names the live room network')
    g['prototype/mp.js'] = g['prototype/mp.js'].replace("'mf-mp-myroom'", "'mf-mp-next-myroom'").replace("'mf-mp-left'", "'mf-mp-next-left'")
    g['home/home.js'] = replace_once(g['home/home.js'], "LOBBY_APP = 'factory-conquest-shared-worlds'", "LOBBY_APP = 'factory-conquest-next-worlds'", 'home.js')
    g['home/home.js'] = g['home/home.js'].replace("'map-factory-save-v1'", "'map-factory-save-next-v1'").replace("'mf-mp-left'", "'mf-mp-next-left'")
    g['home/home.js'] = g['home/home.js'].replace("'mf-mp-myroom'", "'mf-mp-next-myroom'")
    w = 'prototype/game/world.js'
    g[w] = replace_once(g[w], "const SAVE_KEY = 'map-factory-save-v1';", "const SAVE_KEY = 'map-factory-save-next-v1';", w)
    for page in ('prototype/index.html', 'index.html'):
        g[page] = re.sub(r'<title>(.*?)</title>', r'<title>TEST · \1</title>', g[page], count=1)
        g[page] = replace_once(g[page], '</body>', TEST_BANNER + '</body>', page)


def build(test):
    proto = os.path.join(ROOT, 'prototype')
    src = read(os.path.join(proto, 'game.js'))
    parts = cut(src)
    bad, nd, nu = check_load_order(parts)
    print(f'game.js: {src.count(chr(10))} lines -> {len(parts)} files; {nd} top-level names, {nu} uses while loading checked')
    for name, body, a, b in parts:
        print(f'  {name:13} lines {a:6}-{b:<6} ({b - a + 1} lines)')
    if bad:
        fail('code that runs while loading would use something from a later file:\n' + '\n'.join(bad) +
             '\nMove a cut in CUTS so these stay in order.')
    names = [p[0] for p in parts]
    index, v = make_index(read(os.path.join(proto, 'index.html')), names)
    files = {f'prototype/game/{n}': body for n, body, _, _ in parts}
    files['prototype/index.html'] = index
    files['prototype/mp.js'] = patch_mp(read(os.path.join(proto, 'mp.js')))
    return files, v


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--test', action='store_true', help='write the play-test copy to next/')
    ap.add_argument('--switch', action='store_true', help='replace prototype/game.js with prototype/game/*.js')
    ap.add_argument('--check', action='store_true', help='cut and check only')
    ap.add_argument('--root', help='the repository folder to read and write (default: the one this script is in)')
    a = ap.parse_args()
    if a.root:
        global ROOT
        ROOT = os.path.abspath(a.root)
    if a.test + a.switch + a.check != 1:
        ap.error('pick one of --test, --switch, --check')
    files, v = build(a.test)
    if a.check:
        print('ok: nothing written')
        return
    if a.switch:
        old = os.path.join(ROOT, 'prototype', 'game')
        if os.path.exists(old):
            shutil.rmtree(old)
        for path, text in files.items():
            write(os.path.join(ROOT, path), text)
        os.remove(os.path.join(ROOT, 'prototype', 'game.js'))
        print(f'switched: prototype/game/*.js at ?v={v}; prototype/game.js removed')
        return
    # --test: next/ = a copy of the home page and the game, with the game cut up and marked as a test
    out = os.path.join(ROOT, 'next')
    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(os.path.join(ROOT, 'home'), os.path.join(out, 'home'))
    shutil.copy(os.path.join(ROOT, 'index.html'), os.path.join(out, 'index.html'))
    shutil.copytree(os.path.join(ROOT, 'prototype'), os.path.join(out, 'prototype'),
                    ignore=shutil.ignore_patterns('game.js', 'sprite-review.html'))
    files['home/home.js'] = read(os.path.join(ROOT, 'home', 'home.js'))
    files['index.html'] = read(os.path.join(ROOT, 'index.html'))
    test_patches(files)
    for path, text in files.items():
        write(os.path.join(out, path), text)
    write(os.path.join(out, 'README.md'),
          '# next/: the play-test copy (generated, do not edit)\n\nMade by `python tools/split_game.py --test` on the '
          '`restructure` branch, from main\'s prototype/ and home page: the game cut into prototype/game/*.js, marked TEST '
          'VERSION, with its own lobby, rooms and saves. Edits here are overwritten at the next refresh: change prototype/ instead.\n')
    print(f'wrote next/ (game ?v={v})')


if __name__ == '__main__':
    main()

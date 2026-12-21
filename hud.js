'use strict';
// The working HUD on the page: the module catalogue, themes and drawing of the launcher's HUD editor,
// placed by the same layout rules as the game (hud-layout.js), over a picture taken in the game.
// FPS, clicks, keys, the clock and the playtime are the visitor's own; everything else is a sample.

(() => {
  const L = window.HudLayout;
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  if (!L || !stage) return;

  // ------------------------------------------------------------------ catalogue
  const PRESETS = {
    null: ['Null', '#ff2a3d', '#f4f4f6', '#b6b6c2', '#0a0a0f', 0.65],
    ember: ['Ember', '#ff8a1f', '#fff5ea', '#cfb79f', '#140800', 0.65],
    static: ['Static', '#3dfff2', '#eefffe', '#a4c8c5', '#001214', 0.65],
    corrupt: ['Corrupt', '#b14cff', '#f6f0ff', '#bfaed3', '#0a0012', 0.65],
    void: ['Void', '#ffffff', '#f0f0f2', '#aaaab4', '#000000', 0.65],
    classic: ['Classic', '#ffffff', '#ffffff', '#aaaaaa', '#000000', 0.4],
  };
  // id: [group, name, anchor, x, y, on, background], in the order modules take within a column.
  const MODULES = {
    watermark: ['Info', 'Watermark', 'top-left', 4, 4, true],
    fps: ['Info', 'FPS', 'top-left', 4, 19, true],
    graph: ['Info', 'FPS graph', 'top-left', 4, 34, false],
    cps: ['Info', 'CPS', 'top-left', 4, 34, true],
    ping: ['Info', 'Ping', 'top-left', 4, 49, true],
    coords: ['World', 'Coordinates', 'top-left', 4, 64, true],
    rotation: ['World', 'Rotation', 'top-left', 4, 99, false],
    light: ['World', 'Light level', 'top-left', 4, 99, false],
    potions: ['Player', 'Potion effects', 'top-left', 4, 99, true],
    keystrokes: ['Player', 'Keystrokes', 'top-right', 4, 4, true],
    compass: ['World', 'Compass', 'top', 0, 4, true],
    lookingat: ['World', 'Looking at', 'top', 0, 23, false],
    speed: ['World', 'Speed', 'top', 0, 23, false],
    server: ['Info', 'Server', 'top', 0, 23, false],
    clock: ['Info', 'Clock', 'bottom-right', 4, 4, true],
    gametime: ['World', 'Game time', 'bottom-right', 4, 19, false],
    day: ['World', 'Day counter', 'bottom-right', 4, 19, false],
    session: ['Info', 'Playtime', 'bottom-right', 4, 19, false],
    memory: ['Info', 'Memory', 'bottom-right', 4, 19, false],
    saturation: ['Player', 'Saturation', 'bottom-right', 4, 19, false],
    armor: ['Player', 'Armor status', 'bottom-right', 4, 19, true],
    items: ['Player', 'Item counter', 'bottom-right', 4, 109, false],
    sprint: ['Player', 'Movement', 'bottom-left', 4, 4, true],
    combo: ['Player', 'Combo', 'center', 0, 26, true, false],
    reach: ['Player', 'Reach', 'center', 0, 37, false, false],
  };
  const ORDER = Object.keys(MODULES);
  const theme = { style: 'panels', font: 'smooth' };
  const usePreset = (id) => { const [, accent, text, label, background, opacity] = PRESETS[id]; Object.assign(theme, { preset: id, accent, text, label, background, opacity }); };
  let modules;
  function reset() {
    usePreset('null');
    Object.assign(theme, { style: 'panels', font: 'smooth' });
    modules = Object.fromEntries(ORDER.map((id) => { const [, , anchor, x, y, enabled, background = true] = MODULES[id]; return [id, { anchor, x, y, enabled, background, scale: 1 }]; }));
  }
  reset();

  // ------------------------------------------------------------------ small helpers
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined) continue;
      if (k === 'style') Object.assign(n.style, v);
      else if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v; // only ever this file's own drawings
      else if (k === 'onclick') n.addEventListener('click', v);
      else n.setAttribute(k, v);
    }
    n.append(...kids.filter((x) => x !== null && x !== undefined));
    return n;
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const rgba = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;
  const contrastOn = (hex) => { const [r, g, b] = rgb(hex); return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? '#0a0a0f' : '#ffffff'; };

  // ------------------------------------------------------------------ type and shapes
  const LINE = 11;
  const PAD_X = 7;
  const PAD_Y = 3;
  const GAP = 9;
  const MIDDLE = 6.5;
  const TYPE = {
    vl: [600, 8.5, 'vl'], ac: [600, 8.5, 'ac'], lb: [400, 8.5, 'lb'], point: [600, 7.25, 'lb'],
    name: [700, 8.5, 'vl'], count: [700, 8, 'vl'], main: [700, 9, 'vl'], mainac: [700, 9, 'ac'], time: [600, 8.5, 'lb'], key: [600, 7.25, 'vl'],
  };
  const typeOf = (kind) => TYPE[kind] || [600, 8.5, ''];
  const FACE = '"Segoe UI", "Open Sans", system-ui, sans-serif';
  const MONO = '"Cascadia Mono", Consolas, Menlo, monospace';
  const pen = { scale: 1, blocky: false };
  const GUI = 3;

  const ADVANCE = {};
  for (const [w, chars] of [[2, "!',.:;i|"], [3, 'l`'], [4, ' "()*I[]t{}'], [5, '<>fk\u00b0'], [7, '@~']]) for (const ch of chars) ADVANCE[ch] = w;
  const blockyWidth = (s) => { let w = 0; for (const ch of s) w += ADVANCE[ch] || 6; return w; };
  const blockyScale = (size) => Math.max(1, Math.round((size * pen.scale * GUI) / 9)) / (pen.scale * GUI);

  const ruler = document.createElement('canvas').getContext('2d');
  const advances = {};
  function textWidth(s, kind = 'vl') {
    const [weight, size] = typeOf(kind);
    if (pen.blocky) return Math.max(0, blockyWidth(s) - 1) * blockyScale(size);
    const table = advances[weight] || (advances[weight] = {});
    let w = 0;
    for (const ch of s) {
      if (table[ch] === undefined) { ruler.font = `${weight} 200px ${FACE}`; table[ch] = ruler.measureText(ch).width / 200; }
      w += table[ch];
    }
    return w * size;
  }
  const partsWidth = (parts) => parts.reduce((w, p) => w + (Array.isArray(p) ? textWidth(p[0], p[1]) : textWidth(p)), 0);

  let monoAdvance = 0;
  function spacing(s, size) {
    if (!monoAdvance) { ruler.font = `700 90px ${MONO}`; monoAdvance = ruler.measureText('0').width / 10; }
    return `${((blockyWidth(s) / s.length - monoAdvance) * blockyScale(size)).toFixed(3)}px`;
  }
  function run(s, kind = 'vl') {
    const [weight, size, cls] = typeOf(kind);
    const style = { fontWeight: weight };
    if (!cls) style.color = kind;
    if (pen.blocky) { style.fontWeight = 700; style.letterSpacing = spacing(s, size); }
    return h('span', { class: cls || null, style }, s);
  }
  /** One line of text, the middle of its capitals at y: from x, up to x from the right, or centred on x. */
  function text(node, parts, { x = PAD_X, y = MIDDLE, right = false, center = false, style = null } = {}) {
    const [, size] = typeOf(Array.isArray(parts[0]) ? parts[0][1] : 'vl');
    const line = h('div', { class: `tx${pen.blocky ? ' blocky' : ''}`, style: {
      top: `${y}px`, fontSize: `${pen.blocky ? 9 * blockyScale(size) : size}px`,
      ...(right ? { right: `${x}px` } : { left: `${center ? x - partsWidth(parts) / 2 : x}px` }), ...style,
    } });
    for (const p of parts) line.append(Array.isArray(p) ? run(p[0], p[1]) : run(p));
    node.append(line);
    return line;
  }
  const shape = (node, x, y, w, hgt, cls, { opacity = 1, radius = 0 } = {}) => node.append(h('i', { class: `fl ${cls}`, style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hgt}px`, opacity, borderRadius: `${radius}px` } }));

  // Small pixel art drawn for this preview, in place of the game's own item pictures.
  const ART = {
    helmet: ['        ', ' aaaaaa ', 'aabbbbaa', 'abbbbbba', 'abb  bba', 'ab    ba', 'aa    aa', '        '],
    chest: ['aa    aa', 'abb  bba', 'aabbbbaa', ' abbbba ', ' abbbba ', ' abbbba ', ' aabbaa ', '        '],
    legs: [' aaaaaa ', ' abbbba ', ' abaaba ', ' ab  ba ', ' ab  ba ', ' ab  ba ', ' aa  aa ', '        '],
    boots: ['        ', '        ', ' aa  aa ', ' ab  ba ', ' ab  ba ', 'aab  baa', 'aaa  aaa', '        '],
    sword: ['      aa', '     aba', '    aba ', 'c  aba  ', 'ccaba   ', ' cca    ', ' dcc    ', 'd       '],
    arrow: ['     aaa', '      aa', '     d a', '    d   ', '   d    ', ' wd     ', 'www     ', ' w      '],
    apple: ['    d   ', '   dd   ', ' aabaaa ', 'aabbaaaa', 'abbaaaac', 'aaaaaacc', ' aaaacc ', '  accc  '],
    pearl: ['  aaaa  ', ' abbaaa ', 'abbaaaac', 'abaaaacc', 'aaaaaacc', 'aaaacccc', ' aacccc ', '  cccc  '],
    grass: ['aaaaaaaa', 'abaaabaa', 'acaccaca', 'cccccccc', 'cdcccdcc', 'cccdcccc', 'ccccccdc', 'cdcccccc'],
  };
  const INK = {
    sword: { a: '#2bb8ab', b: '#6ff2e4', c: '#7a5a2e', d: '#5b4323' }, helmet: { a: '#2bb8ab', b: '#6ff2e4' },
    chest: { a: '#3a3438', b: '#5d555b' }, legs: { a: '#a9a9ad', b: '#dcdce0' }, boots: { a: '#d9a520', b: '#ffe070' },
    arrow: { a: '#c8c8cc', d: '#8a6a3a', w: '#f0f0f0' }, apple: { a: '#f2c531', b: '#fff2a8', c: '#c08a16', d: '#7a5a2e' },
    pearl: { a: '#1c7a6b', b: '#6fe0c4', c: '#0d4a42' }, grass: { a: '#6aa84a', b: '#82c45e', c: '#8a6242', d: '#6d4b31' },
  };
  function art(name, x, y, size = 16) {
    const rects = [];
    ART[name].forEach((line, row) => [...line].forEach((ch, col) => { if (INK[name][ch]) rects.push(`<rect x="${col}" y="${row}" width="1.02" height="1.02" fill="${INK[name][ch]}"/>`); }));
    return h('i', { class: 'item', style: { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` }, html: `<svg viewBox="0 0 8 8" shape-rendering="crispEdges">${rects.join('')}</svg>` });
  }
  const HOOD = 'M32 2C48 10 58 24 58 41C58 49 56 56 53 62H11C8 56 6 49 6 41C6 24 16 10 32 2ZM32 17C22 22.5 17.5 31 17.5 40C17.5 45 18.5 48.6 20.5 52H43.5C45.5 48.6 46.5 45 46.5 40C46.5 31 42 22.5 32 17Z';
  const EYES = 'M29.2 37.7L20 34.1V40.6L29.2 44.2ZM34.8 37.7L44 34.1V40.6L34.8 44.2Z';
  const wordmark = document.querySelector('.logo svg:last-of-type');

  // ------------------------------------------------------------------ live values
  const live = { fps: 60, low: 60, clicks: [[], []], keys: {}, start: Date.now(), frames: [] };
  const two = (n) => String(n).padStart(2, '0');
  const clicksPerSecond = (button) => { const now = performance.now(); const list = live.clicks[button]; while (list.length && now - list[0] > 1000) list.shift(); return String(list.length); };
  function clock() { const d = new Date(); return `${two(d.getHours())}:${two(d.getMinutes())}`; }
  function playtime() { const s = Math.floor((Date.now() - live.start) / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; }
  const LIVE = new Set(['fps', 'graph', 'cps', 'keystrokes', 'clock', 'session']);

  // ------------------------------------------------------------------ modules
  const view = (w, hgt, draw, more = {}) => ({ w: Math.ceil(w - 0.01), h: hgt, draw, ...more });
  const stat = (label, ...parts) => view(Math.max(58, PAD_X * 2 + textWidth(label, 'lb') + GAP + partsWidth(parts)), LINE + 2, (node) => { text(node, [[label, 'lb']]); text(node, parts, { right: true }); }, { stat: true });
  const note = (...parts) => view(PAD_X * 2 + partsWidth(parts), LINE + 2, (node, w) => text(node, parts, { center: true, x: w / 2 }));

  const VIEWS = {
    watermark() {
      const own = !pen.blocky;
      const markW = own ? (814.5 / 100) * 5.6 : textWidth('NULLSCAPE', 'name');
      return view(markW + 13 + PAD_X * 2, LINE + 2, (node) => {
        node.append(h('i', { class: 'item vl drop', html: `<svg viewBox="0 0 64 64"><path d="${HOOD}" fill="currentColor" fill-rule="evenodd"/><path d="${EYES}" fill="${theme.accent}"/></svg>`, style: { left: `${PAD_X}px`, top: `${MIDDLE - 4.3}px`, width: '8.6px', height: '8.6px' } }));
        if (!own) { text(node, [['NULLSCAPE', 'name']], { x: PAD_X + 13 }); return; }
        const mark = h('i', { class: 'item vl drop', style: { left: `${PAD_X + 13}px`, top: `${MIDDLE - 2.8}px`, width: `${markW}px`, height: '5.6px' } });
        const letters = wordmark.cloneNode(true);
        letters.querySelector('[id]')?.removeAttribute('id');
        mark.append(letters);
        node.append(mark);
      });
    },
    fps: () => stat('FPS', String(live.fps)),
    graph: () => view(PAD_X * 2 + 64, LINE + 20, (node, w) => {
      text(node, [['1% low', 'lb']]);
      text(node, [String(live.low)], { right: true });
      const bars = live.frames.slice(0, Math.floor(w - PAD_X * 2));
      if (!bars.length) return;
      const spike = Math.max(20, (bars.reduce((a, b) => a + b, 0) / bars.length) * 2);
      const path = (test) => bars.map((ms, i) => { const hgt = Math.max(0.4, Math.min(14, (ms / 33.3) * 14)); return test(ms) ? `M${bars.length - 1 - i} ${(14 - hgt).toFixed(1)}h1V14h-1z` : ''; }).join('');
      node.append(h('i', { class: 'item', style: { left: `${w - PAD_X - bars.length}px`, top: `${LINE + 2}px`, width: `${bars.length}px`, height: '14px' }, html: `<svg viewBox="0 0 ${bars.length} 14"><path class="vl" fill="currentColor" fill-opacity=".36" d="${path((ms) => ms <= spike)}"/><path class="ac" fill="currentColor" d="${path((ms) => ms > spike)}"/></svg>` }));
    }),
    cps: () => stat('CPS', clicksPerSecond(0), ['  |  ', 'lb'], clicksPerSecond(1)),
    ping: () => stat('Ping', '23', [' ms', 'lb']),
    speed: () => stat('Speed', '5.6', [' b/s', 'lb']),
    memory: () => stat('Memory', '43', ['%', 'lb']),
    server: () => stat('Server', 'play.example.net'),
    day: () => stat('Day', '12'),
    gametime: () => stat('World', '18:39'),
    clock: () => stat('Time', clock()),
    session: () => stat('Played', playtime()),
    saturation: () => stat('Saturation', '8.4'),
    light: () => stat('Light', '0', ['  sky ', 'lb'], '15'),
    rotation: () => stat('Angle', '75.0', ['  /  ', 'lb'], '7.0'),
    coords() {
      const values = ['-7', '126', '5'];
      const inner = 11 + Math.max(...values.map((v) => textWidth(v))) + GAP + Math.max(textWidth('W'), textWidth('-X', 'lb'));
      return view(Math.max(74, inner + PAD_X * 2), 3 * LINE + 2, (node) => {
        values.forEach((v, i) => { text(node, [['XYZ'[i], 'lb']], { y: MIDDLE + i * LINE }); text(node, [v], { x: PAD_X + 11, y: MIDDLE + i * LINE }); });
        text(node, [['W', 'ac']], { right: true });
        text(node, [['-X', 'lb']], { right: true, y: MIDDLE + LINE });
      });
    },
    compass: () => view(133, 16, (node) => {
      const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
      for (let i = -5; i <= 5; i++) {
        const opacity = 1 - ((i * 12) / 62) ** 2;
        const x = 66.5 + i * 12;
        if (i % 3 === 0) text(node, [[points[(i / 3 + 14) % 8], i === 0 ? 'mainac' : i % 6 === 0 ? 'main' : 'point']], { x, y: 8.7, center: true, style: { opacity } });
        else shape(node, x - 0.25, 7.2, 0.5, 3, 'lb', { opacity: opacity * 0.55 });
      }
      shape(node, 63.5, 0, 6, 1.5, 'ac', { radius: 0.7 });
    }, { solo: true }),
    lookingat() {
      const tw = textWidth('Grass Block');
      return view(PAD_X * 2 + 19 + tw, 20, (node, w) => { const x = (w - 19 - tw) / 2; node.append(art('grass', x, 3, 14)); text(node, ['Grass Block'], { x: x + 19, y: 10 }); });
    },
    sprint: () => note('Sprinting'),
    combo: () => note('5', [' combo', 'lb']),
    reach: () => note('2.87', [' blocks', 'lb']),
    potions() {
      const rows = [['#7cafc6', 'Speed II', '1:24'], ['#c93635', 'Strength', '0:45']];
      const nw = Math.max(...rows.map((r) => textWidth(r[1])));
      const tw = Math.max(...rows.map((r) => textWidth(r[2])));
      return view(PAD_X * 2 + 14 + nw + GAP + tw, rows.length * LINE + 2, (node) => rows.forEach(([c, name, time], i) => {
        const y = MIDDLE + i * LINE;
        node.append(h('i', { class: 'item', style: { left: `${PAD_X}px`, top: `${y - 4.5}px`, width: '9px', height: '9px', borderRadius: '50%', background: `radial-gradient(circle at 38% 34%, #fff8, ${c} 30%, #0a0a0f 105%)` } }));
        text(node, [name], { x: PAD_X + 14, y });
        text(node, [[time, 'time']], { y, right: true });
      }));
    },
    armor() {
      const cells = [['helmet', '92%', 'vl'], ['chest', '85%', 'vl'], ['legs', '38%', '#ffb02e'], ['boots', '11%', '#ff4545'], ['sword', '98%', 'vl']];
      const tw = Math.max(...cells.map((c) => textWidth(c[1])));
      return view(PAD_X * 2 + 16 + 5 + tw, cells.length * 17 + 5, (node) => cells.forEach(([name, value, kind], i) => { node.append(art(name, PAD_X, PAD_Y + i * 17)); text(node, [[value, kind]], { right: true, y: PAD_Y + i * 17 + 8 }); }));
    },
    items: () => view(PAD_X * 2 + 3 * 19 - 3, 22, (node) => [['arrow', '64'], ['apple', '8'], ['pearl', '16']].forEach(([name, n], i) => {
      const x = PAD_X + i * 19;
      node.append(art(name, x, PAD_Y));
      text(node, [[n, 'count']], { x: x + 16.5 - textWidth(n, 'count'), y: PAD_Y + 13.3 }).classList.add('drop');
    })),
    keystrokes: (m) => view(58, 66, (node) => {
      const filled = m.background && theme.style !== 'minimal';
      const key = (k, label, x, y, w, hgt) => {
        const on = Boolean(live.keys[k]);
        const cap = h('div', { class: `key${on ? ' on' : ''}`, style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hgt}px`,
          background: on ? rgba(theme.accent, 0.95) : rgba(theme.background, filled ? theme.opacity : 0.12), boxShadow: `inset 0 0 0 .34px rgba(255,255,255,${filled ? 0.08 : 0.38})` } });
        if (on) cap.style.setProperty('--hm-text', contrastOn(theme.accent));
        if (label) text(cap, [[label, label.length > 1 ? 'key' : 'main']], { x: w / 2, y: hgt / 2, center: true });
        else shape(cap, w / 2 - 9, hgt / 2 - 0.7, 18, 1.4, 'vl', { opacity: 0.9, radius: 0.7 });
        node.append(cap);
      };
      key('w', 'W', 20, 0, 18, 18);
      key('a', 'A', 0, 20, 18, 18);
      key('s', 'S', 20, 20, 18, 18);
      key('d', 'D', 40, 20, 18, 18);
      key('lmb', 'LMB', 0, 40, 28, 14);
      key('rmb', 'RMB', 30, 40, 28, 14);
      key('space', '', 0, 56, 58, 10);
    }, { solo: true }),
  };

  // ------------------------------------------------------------------ stage
  const panels = h('div');
  const layer = h('div', { class: 'hud-layer' }, panels);
  stage.append(layer);
  const nodes = {};
  const size = { w: 640, h: 360, k: 1 };
  let frame = { boxes: [], columns: [] };
  let selected = null;
  const boxOf = (id) => frame.boxes.find((b) => b.id === id);

  /** The picture is 640 x 360 GUI pixels. A narrow screen shows its middle, so the text stays readable. */
  function fit() {
    const W = stage.clientWidth;
    if (!W) return;
    const narrow = W < 700;
    size.h = narrow ? 300 : 360;
    size.k = narrow ? Math.max(1.09, W / 640) : W / 640;
    size.w = Math.round(W / size.k);
    stage.style.height = `${size.h * size.k}px`;
    stage.style.backgroundSize = `${640 * size.k}px auto`;
    layer.style.transform = `scale(${size.k})`;
    layer.style.width = `${size.w}px`;
    layer.style.height = `${size.h}px`;
    render();
  }

  function render(liveOnly = false) {
    layer.style.setProperty('--hm-accent', theme.accent);
    layer.style.setProperty('--hm-text', theme.text);
    layer.style.setProperty('--hm-label', theme.label);
    const views = {};
    const boxes = [];
    ORDER.forEach((id, i) => {
      const m = modules[id];
      Object.assign(pen, { scale: m.scale, blocky: theme.font === 'minecraft' });
      if (!m.enabled) { nodes[id]?.remove(); delete nodes[id]; return; }
      const v = views[id] = VIEWS[id](m);
      boxes.push(new L.Box(id, m, i, { w: v.w, h: v.h, stat: v.stat, solo: v.solo }));
    });
    frame = { boxes, columns: L.arrange(boxes, theme.style, size.w, size.h) };
    for (const b of boxes) {
      let node = nodes[b.id];
      const fresh = !node;
      if (fresh) {
        node = nodes[b.id] = h('div', { tabindex: '0', role: 'group', 'aria-label': `${MODULES[b.id][1]}. Arrow keys move it, Delete hides it.` });
        node.addEventListener('pointerdown', (e) => startDrag(e, b.id));
        node.addEventListener('focus', () => { if (node.matches(':focus-visible')) select(b.id); });
        layer.append(node);
      }
      node.className = `hm${selected === b.id ? ' sel' : ''}${theme.style === 'minimal' || !b.module.background ? ' shadow' : ''}`;
      if (fresh || !liveOnly || LIVE.has(b.id)) {
        pen.scale = b.module.scale;
        node.replaceChildren();
        views[b.id].draw(node, b.width);
      }
      node.style.transform = `translate(${b.left}px, ${b.top}px) scale(${b.module.scale})`;
      node.style.width = `${b.width}px`;
      node.style.height = `${b.h}px`;
    }
    panels.replaceChildren(...L.panels(frame.columns, theme.style).map((p) => h('div', { class: 'hud-panel', style: {
      left: `${p.left}px`, top: `${p.top}px`, width: `${p.right - p.left}px`, height: `${p.bottom - p.top}px`, background: rgba(theme.background, theme.opacity) } },
    ...p.dividers.map((y) => h('hr', { style: { top: `${y - p.top}px` } })))));
  }

  // ------------------------------------------------------------------ dragging and keys
  const EDGE = 4;
  const SPACE = 2;
  const SNAP = 4;
  function startDrag(e, id) {
    if (e.button !== 0) return;
    // On a touch screen the first tap picks a module; only then does a drag move it instead of the page.
    const wasSelected = selected === id;
    select(id);
    if (e.pointerType === 'touch' && !wasSelected) return;
    e.preventDefault();
    const rect = stage.getBoundingClientRect();
    const at = (ev) => [(ev.clientX - rect.left) / size.k, (ev.clientY - rect.top) / size.k];
    const [px, py] = at(e);
    let grabX = px - boxOf(id).left;
    const grabY = py - boxOf(id).top;
    let moved = false;
    let guides = [];
    const clearGuides = () => { guides.forEach((g) => g.remove()); guides = []; };
    const move = (ev) => {
      const [mx, my] = at(ev);
      if (!moved && Math.hypot(mx - px, my - py) < 1.5) return;
      moved = true;
      const b = boxOf(id);
      const w = b.screenWidth;
      const hgt = b.screenHeight;
      if (grabX > w) grabX = w / 2;
      const maxL = Math.max(0, size.w - w);
      const maxT = Math.max(0, size.h - hgt);
      const left = Math.round(Math.min(maxL, Math.max(0, mx - grabX)));
      const top = Math.round(Math.min(maxT, Math.max(0, my - grabY)));
      const X = { d: SNAP + 1, v: left, g: -1 };
      const Y = { d: SNAP + 1, v: top, g: -1 };
      const snap = (best, value, cand, guide) => { const d = Math.abs(value - cand); if (d <= SNAP && d < best.d) Object.assign(best, { d, v: cand, g: guide }); };
      snap(X, left, EDGE, 0); snap(X, left, maxL - EDGE, size.w - 1); snap(X, left, Math.trunc(maxL / 2), size.w / 2);
      snap(Y, top, EDGE, 0); snap(Y, top, maxT - EDGE, size.h - 1); snap(Y, top, Math.trunc(maxT / 2), size.h / 2);
      for (const o of frame.boxes) {
        if (o.column === b.column) continue;
        const l = o.left;
        const r = l + o.screenWidth;
        const t = o.top;
        const u = t + o.screenHeight;
        snap(X, left, l, l); snap(X, left, r - w, r - 1); snap(X, left, r + SPACE, r + 1); snap(X, left, l - SPACE - w, l - 1);
        snap(Y, top, t, t); snap(Y, top, u - hgt, u - 1); snap(Y, top, u + SPACE, u + 1); snap(Y, top, t - SPACE - hgt, t - 1);
      }
      clearGuides();
      if (X.g >= 0) guides.push(h('div', { class: 'guide v', style: { left: `${X.g * size.k}px` } }));
      if (Y.g >= 0) guides.push(h('div', { class: 'guide h', style: { top: `${Y.g * size.k}px` } }));
      stage.append(...guides);
      L.dragTo(frame.columns, b, Math.max(0, Math.min(maxL, X.v)), Math.max(0, Math.min(maxT, Y.v)), size.w, size.h);
      render(true);
    };
    const up = () => {
      clearGuides();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (moved) render();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  stage.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.hm')) select(null);
    const button = e.button === 2 ? 1 : 0;
    live.clicks[button].push(performance.now());
    live.keys[button ? 'rmb' : 'lmb'] = true;
    render(true);
  });
  window.addEventListener('pointerup', () => { if (live.keys.lmb || live.keys.rmb) { live.keys.lmb = live.keys.rmb = false; render(true); } });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener('dragstart', (e) => e.preventDefault());

  const KEYS = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: 'space' };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = KEYS[e.code];
    if (k && watching && !live.keys[k]) { live.keys[k] = true; render(true); }
    const id = Object.keys(nodes).find((key) => nodes[key] === document.activeElement);
    if (!id) return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) { e.preventDefault(); L.nudge(boxOf(id), ...dir, e.shiftKey ? 10 : 1, size.w, size.h); render(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); setEnabled(id, false); toggles[id].focus(); }
    else if (e.key === 'Escape') { nodes[id].blur(); select(null); }
    else if (e.key === ' ') e.preventDefault();
  });
  addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k && live.keys[k]) { live.keys[k] = false; render(true); } });
  addEventListener('blur', () => { live.keys = {}; render(true); });

  // ------------------------------------------------------------------ controls
  const toggles = {};
  const picked = $('picked');
  const sizer = $('picked-size');

  function select(id) {
    if (selected === id) return;
    selected = id;
    for (const key of Object.keys(nodes)) nodes[key].classList.toggle('sel', key === id);
    drawPicked();
  }
  function drawPicked() {
    picked.classList.toggle('on', Boolean(selected));
    $('picked-name').textContent = selected ? MODULES[selected][1] : 'Drag a module, or click one to resize it.';
    for (const n of [sizer, $('picked-hide')]) n.disabled = !selected;
    const percent = Math.round((selected ? modules[selected].scale : 1) * 100);
    sizer.value = String(percent);
    $('picked-percent').textContent = `${percent}%`;
  }
  function setEnabled(id, on) {
    const m = modules[id];
    const b = boxOf(id);
    if (!on && b) L.lift(b); // the rest of its column closes up
    m.enabled = on;
    if (!on && selected === id) select(null);
    render();
    if (on) select(id);
    drawControls();
  }
  function drawControls() {
    for (const id of ORDER) toggles[id].setAttribute('aria-pressed', String(modules[id].enabled));
    $('count').textContent = `${ORDER.filter((id) => modules[id].enabled).length} of ${ORDER.length} on`;
    for (const b of document.querySelectorAll('[data-style]')) b.setAttribute('aria-pressed', String(b.dataset.style === theme.style));
    for (const b of document.querySelectorAll('[data-font]')) b.setAttribute('aria-pressed', String(b.dataset.font === theme.font));
    for (const b of $('presets').children) b.setAttribute('aria-pressed', String(b.dataset.preset === theme.preset));
    drawPicked();
  }

  for (const [id, m] of Object.entries(MODULES)) {
    const b = toggles[id] = $(`m-${id}`);
    b.addEventListener('click', () => setEnabled(id, !modules[id].enabled));
    if (m[1] !== b.textContent) console.warn('label', id);
  }
  for (const b of document.querySelectorAll('[data-style]')) b.addEventListener('click', () => { theme.style = b.dataset.style; render(); drawControls(); });
  for (const b of document.querySelectorAll('[data-font]')) b.addEventListener('click', () => { theme.font = b.dataset.font; render(); drawControls(); });
  for (const b of $('presets').children) b.addEventListener('click', () => { usePreset(b.dataset.preset); render(); drawControls(); });
  sizer.addEventListener('input', () => { if (!selected) return; modules[selected].scale = Number(sizer.value) / 100; $('picked-percent').textContent = `${sizer.value}%`; render(); });
  $('picked-hide').addEventListener('click', () => { if (selected) setEnabled(selected, false); });
  $('reset').addEventListener('click', () => { reset(); select(null); render(); drawControls(); });

  // ------------------------------------------------------------------ measuring, only while the HUD is on screen
  let watching = false;
  let last = 0;
  let shown = 0;
  function tick(now) {
    if (!watching) return;
    requestAnimationFrame(tick);
    if (last && now - last < 500) { live.frames.unshift(now - last); live.frames.length = Math.min(live.frames.length, 600); }
    last = now;
    if (now - shown < 250) return;
    shown = now;
    const recent = live.frames.slice(0, 60);
    if (recent.length) live.fps = Math.round(1000 / (recent.reduce((a, b) => a + b, 0) / recent.length));
    const slow = [...live.frames].sort((a, b) => b - a)[Math.floor(live.frames.length / 100)];
    if (slow) live.low = Math.round(1000 / slow);
    render(true);
  }
  function watch(on) {
    if (on === watching) return;
    watching = on;
    if (on) { last = 0; requestAnimationFrame(tick); } else live.keys = {};
  }
  let near = false;
  new IntersectionObserver((list) => { near = list[list.length - 1].isIntersecting; watch(near && !document.hidden); }, { threshold: 0.25 }).observe(stage);
  document.addEventListener('visibilitychange', () => watch(near && !document.hidden));

  stage.classList.add('ready');
  new ResizeObserver(fit).observe(stage.closest('.try'));
  fit();
  drawControls();
})();

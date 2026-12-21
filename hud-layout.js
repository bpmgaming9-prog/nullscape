'use strict';
// Where every HUD module goes: pure geometry, no drawing. The HUD editor's copy of
// mod/src/common/java/app/nullscape/core/hud/HudLayout.java, step for step; keep them in sync.
// (scripts/test-hud-layout.js compares the two.)
//
// Modules with the same top or bottom anchor and the same x form a column. A column closes up: each
// module follows the one before it, whatever its stored y, as long as it is not more than JOIN px
// away. Modules in a column share one width, and in the "panels" style one background.
// Distances run from the anchored edge inward, so columns at the bottom grow upward. Where one meets
// a column from the top, the shorter of the two moves aside.

(() => {
  const ANCHORS = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
  const JOIN = 6;
  const ALIGN = 2;
  const SPACE = 2;
  const HOTBAR_W = 182;
  const HOTBAR_H = 22;

  const col = (a) => Math.max(0, ANCHORS.indexOf(a)) % 3;
  const row = (a) => Math.floor(Math.max(0, ANCHORS.indexOf(a)) / 3);
  const anchorOf = (c, r) => ANCHORS[Math.max(0, Math.min(2, r)) * 3 + Math.max(0, Math.min(2, c))];
  const half = (v) => Math.trunc(v / 2);
  const clamp = (v, max) => Math.max(0, Math.min(Math.max(0, max), v));

  /** One enabled module: its size going in (w, h before scaling), its place coming out. */
  class Box {
    constructor(id, module, order, { w = 0, h = 0, slot = 13, visible = true, stat = false, solo = false }) {
      Object.assign(this, { id, module, order, w, h, slot, visible, stat, solo, width: w, left: 0, top: 0, start: 0, column: null });
      /** Width on screen, shared with the column; width is the same before scaling. */
      this.screenWidth = this.px(w);
    }

    px(v) { return Math.round(v * this.module.scale); }

    get screenHeight() { return this.px(this.h); }
  }

  function arrange(boxes, style, sw, sh, topInset = 0) {
    const out = [];
    for (const anchor of ANCHORS) {
      const list = boxes.filter((b) => b.module.anchor === anchor);
      if (!list.length) continue;
      if (row(anchor) === 1) {
        for (const b of list) {
          if (!b.visible) continue;
          b.column = { anchor, x: b.module.x, start: 0, members: [b], last: null, end: 0, reach: 0 };
          [b.left, b.top] = place(b.module, b.screenWidth, b.screenHeight, sw, sh);
          out.push(b.column);
        }
        continue;
      }
      out.push(...columns(anchor, list, style, sw, sh, topInset));
    }
    for (const t of out) {
      if (row(t.anchor) !== 0 || col(t.anchor) === 1) continue;
      for (const b of out) {
        if (row(b.anchor) !== 2 || col(b.anchor) !== col(t.anchor) || !meet(t, b)) continue;
        const [short, tall] = height(t) <= height(b) ? [t, b] : [b, t];
        if (!aside(short, tall, out, sw, sh)) aside(tall, short, out, sw, sh);
      }
    }
    return out;
  }

  const overlap = (l, t, w, h, l2, t2, w2, h2) => l < l2 + w2 && l2 < l + w && t < t2 + h2 && t2 < t + h;

  const covers = (left, a, b) => overlap(left, a.top, a.screenWidth, a.screenHeight, b.left, b.top, b.screenWidth, b.screenHeight);

  const meet = (a, b) => visible(a).some((x) => visible(b).some((y) => covers(x.left, x, y)));

  const height = (c) => visible(c).reduce((sum, b) => sum + b.screenHeight, 0);

  /** Move a column inward, next to another one, if nothing is in the way there. */
  function aside(c, other, all, sw, sh) {
    const list = visible(c);
    const left = col(c.anchor) === 0;
    let by = 0;
    for (const b of list) {
      for (const o of visible(other)) by = Math.max(by, left ? o.left + o.screenWidth + SPACE - b.left : b.left + b.screenWidth + SPACE - o.left);
    }
    if (!left) by = -by;
    for (const b of list) {
      const x = b.left + by;
      if (x < 0 || x + b.screenWidth > sw) return false;
      if (overlap(x, b.top, b.screenWidth, b.screenHeight, half(sw - HOTBAR_W), sh - HOTBAR_H, HOTBAR_W, HOTBAR_H)) return false;
      if (all.some((k) => k !== c && visible(k).some((o) => covers(x, b, o)))) return false;
    }
    for (const b of list) b.left += by;
    return true;
  }

  function columns(anchor, list, style, sw, sh, topInset) {
    list.sort((a, b) => a.module.y - b.module.y || a.order - b.order);
    const here = [];
    for (const b of list) {
      const y = Math.max(0, b.module.y);
      let c = null;
      for (let i = here.length - 1; i >= 0 && !c; i--) {
        const k = here[i];
        if (Math.abs(k.x - b.module.x) <= ALIGN && y <= k.reach + JOIN) c = k;
      }
      if (!c) {
        const start = b.visible ? clear(here, b, y) : y;
        c = { anchor, x: b.module.x, start, members: [], last: null, end: 0, reach: start };
        here.push(c);
      }
      c.members.push(b);
      b.column = c;
      if (b.visible) {
        b.start = c.last ? c.end + gapPx(c.last, b, style) : c.start;
        c.end = b.start + b.screenHeight;
        c.last = b;
        c.reach = Math.max(c.reach, c.end);
      }
      c.reach = Math.max(c.reach, y + b.px(Math.max(b.visible ? b.h : 0, b.slot)));
    }
    const cc = col(anchor);
    const r = row(anchor);
    const inset = cc === 1 && r === 0 ? topInset : 0;
    for (const c of here) {
      for (const run of runs(c)) {
        const w = Math.max(...run.map((b) => b.px(b.w)));
        for (const b of run) {
          b.screenWidth = w;
          b.width = Math.max(b.w, Math.floor(w / b.module.scale + 1e-6));
          const pw = b.screenWidth;
          const ph = b.screenHeight;
          b.left = clamp(cc === 0 ? c.x : cc === 1 ? half(sw - pw) + c.x : sw - pw - c.x, sw - pw);
          b.top = clamp(r === 0 ? b.start + inset : sh - b.start - ph, sh - ph);
        }
      }
    }
    return here;
  }

  /** Where a new column can start without covering modules of other columns at the same anchor. */
  function clear(others, b, y) {
    let start = y;
    const h = b.screenHeight;
    for (let pass = 0; pass < 32; pass++) {
      let moved = false;
      for (const c of others) {
        for (const o of c.members) {
          if (!o.visible || !besides(b, o)) continue;
          const end = o.start + o.screenHeight;
          if (start < end && o.start < start + h) {
            start = end + SPACE;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
    return start;
  }

  /** Whether two modules at the same anchor overlap horizontally. */
  function besides(a, b) {
    const aw = a.px(a.w);
    const bw = b.px(b.w);
    if (col(a.module.anchor) === 1) return Math.abs(2 * a.module.x - 2 * b.module.x) < aw + bw;
    return a.module.x < b.module.x + bw && b.module.x < a.module.x + aw;
  }

  /** The same on screen, at the smaller scale of the two. */
  const gapPx = (a, b, style) => Math.round(gap(a, b, style) * Math.min(a.module.scale, b.module.scale));

  /** Space between two neighbours in a column, before scaling. */
  function gap(a, b, style) {
    if (a.solo || b.solo || style === 'boxes') return SPACE;
    const same = a.module.background === b.module.background;
    // The paddings of two one-line stats overlap, for an even line pitch.
    if (a.stat && b.stat && (same || style === 'minimal')) return -2;
    return same || style === 'minimal' ? 1 : SPACE;
  }

  const visible = (c) => c.members.filter((b) => b.visible);

  /** The visible modules of a column, split where a solo module stands. */
  function runs(c) {
    const out = [];
    let run = null;
    for (const b of visible(c)) {
      if (!run || b.solo || run[run.length - 1].solo) out.push(run = []);
      run.push(b);
    }
    return out;
  }

  /** Screen position of a module of size w x h (already scaled) from its anchor and offset alone. */
  function place(m, w, h, sw, sh) {
    const c = col(m.anchor);
    const r = row(m.anchor);
    return [
      clamp(c === 0 ? m.x : c === 1 ? half(sw - w) + m.x : sw - w - m.x, sw - w),
      clamp(r === 0 ? m.y : r === 1 ? half(sh - h) + m.y : sh - h - m.y, sh - h),
    ];
  }

  // ------------------------------------------------------------------ backgrounds

  /** Backgrounds in screen px: {left, top, right, bottom, edge: ''|'left'|'right', dividers: [y]}. */
  function panels(cols, style) {
    const out = [];
    if (style === 'minimal') return out;
    for (const c of cols) {
      const r = row(c.anchor);
      const cc = col(c.anchor);
      for (const run of runs(c)) {
        let p = null;
        let prev = null;
        for (const b of run) {
          // The keys have backgrounds of their own.
          if (!b.module.background || b.id === 'keystrokes') {
            p = null;
            prev = null;
            continue;
          }
          if (!p || style === 'boxes') {
            p = { left: b.left, right: b.left + b.screenWidth, top: b.top, bottom: b.top + b.screenHeight, edge: cc === 0 ? 'left' : cc === 2 ? 'right' : '', dividers: [] };
            out.push(p);
          } else {
            p.top = Math.min(p.top, b.top);
            p.bottom = Math.max(p.bottom, b.top + b.screenHeight);
            if (gap(prev, b, style) > 0) p.dividers.push(r === 2 ? b.top + b.screenHeight : prev.top + prev.screenHeight);
          }
          prev = b;
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ editing

  /**
   * Make the stored positions of a column match what is on screen, in strictly rising order so it
   * stays the same column. With a module to skip, the ones after it close the gap it leaves.
   */
  function settle(c, skip) {
    let y = c.start - 1;
    let by = 0;
    let after = false;
    for (const b of c.members) {
      if (b === skip) {
        after = true;
        continue;
      }
      if (after && by === 0 && b.visible) by = b.start - skip.start;
      y = Math.max(y + 1, b.visible ? b.start - by : 0);
      b.module.x = c.x;
      b.module.y = y;
    }
  }

  /**
   * Drag a module to a screen position. Dropped on a column, or right above or below it, the module
   * joins it (over the upper half of a module it goes in front of that one, over the lower half
   * behind it); anywhere else it is anchored to the nearest of the nine points.
   */
  function dragTo(cols, b, left, top, sw, sh) {
    for (const c of cols) if (row(c.anchor) !== 1) settle(c, c === b.column ? b : null);
    const m = b.module;
    const w = b.screenWidth;
    const h = b.screenHeight;
    for (const c of cols) {
      if (row(c.anchor) === 1) continue;
      setPosition(m, left, top, w, h, sw, sh, c.anchor);
      let near = false;
      let first = null;
      let before = null;
      for (const o of c.members) {
        if (o === b || !o.visible) continue;
        if (!first) first = o;
        const ow = o.screenWidth;
        const over = Math.min(left + w, o.left + ow) - Math.max(left, o.left);
        if (over * 2 < Math.min(w, ow)) continue;
        const y = o.module.y;
        const oh = o.screenHeight;
        if (m.y + h >= y - JOIN && m.y <= y + oh + JOIN) near = true;
        if (!before && m.y < y + half(oh)) before = o;
      }
      if (!near) continue;
      m.x = c.x;
      if (before) {
        m.y = before === first ? Math.min(m.y, before.module.y) : before.module.y;
        if (before.module.y <= m.y) {
          let behind = false;
          for (const o of c.members) {
            if (o === before) behind = true;
            if (behind && o !== b) o.module.y++;
          }
        }
      }
      return;
    }
    const cx = left + half(w);
    const cy = top + half(h);
    const c = cx < Math.trunc(sw / 3) ? 0 : cx > Math.trunc((sw * 2) / 3) ? 2 : 1;
    const r = cy < Math.trunc(sh / 3) ? 0 : cy > Math.trunc((sh * 2) / 3) ? 2 : 1;
    setPosition(m, left, top, w, h, sw, sh, anchorOf(c, r));
  }

  /** Store a screen position on the module relative to the given anchor. */
  function setPosition(m, left, top, w, h, sw, sh, anchor) {
    const c = col(anchor);
    const r = row(anchor);
    m.anchor = anchor;
    m.x = c === 0 ? left : c === 1 ? left - half(sw - w) : sw - w - left;
    m.y = r === 0 ? top : r === 1 ? top - half(sh - h) : sh - h - top;
  }

  /** Before hiding a module: the ones after it in its column close the gap. */
  function lift(b) {
    const c = b.column;
    if (c && row(c.anchor) !== 1 && b.visible) settle(c, b);
  }

  /**
   * Arrow keys: dx, dy in screen directions. Along a column a module trades places with its
   * neighbour, and leaves the column past its end; on its own it simply moves.
   */
  function nudge(b, dx, dy, step, sw, sh) {
    const m = b.module;
    const cc = col(m.anchor);
    const r = row(m.anchor);
    if (dx) {
      const room = Math.max(0, sw - b.screenWidth);
      const x = m.x + (cc === 2 ? -dx : dx) * step;
      m.x = cc === 1 ? Math.max(-half(room), Math.min(half(room), x)) : clamp(x, room);
    }
    if (!dy) return;
    const room = Math.max(0, sh - b.screenHeight);
    const dir = r === 2 ? -dy : dy;
    const c = b.column;
    const list = !c || r === 1 ? [] : visible(c);
    if (list.length < 2) {
      const y = m.y + dir * step;
      m.y = r === 1 ? Math.max(-half(room), Math.min(half(room), y)) : clamp(y, room);
      return;
    }
    settle(c, null);
    const i = list.indexOf(b);
    const j = i + dir;
    if (j >= 0 && j < list.length) {
      const all = c.members;
      const p = all.indexOf(b);
      const q = all.indexOf(list[j]);
      [all[p], all[q]] = [all[q], all[p]];
      let at = c.start;
      let y = c.start - 1;
      for (const o of all) {
        y = Math.max(y + 1, o.visible ? at : 0);
        o.module.y = y;
        if (o.visible) at = y + o.screenHeight;
      }
    } else if (j < 0) {
      m.y = clamp(m.y - step, room);
    } else {
      let reach = 0;
      for (const o of c.members) if (o !== b) reach = Math.max(reach, o.module.y + o.px(Math.max(o.visible ? o.h : 0, o.slot)));
      m.y = clamp(Math.max(reach + JOIN + 1, m.y), room);
    }
  }

  const api = { ANCHORS, Box, col, row, anchorOf, arrange, panels, dragTo, setPosition, lift, nudge };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.HudLayout = api;
})();

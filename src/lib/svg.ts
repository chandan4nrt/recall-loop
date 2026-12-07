import type { Flow } from "./schemas";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function wrap(label: string, max = 22): string[] {
  const words = label.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2).map((l, i, arr) => (i === arr.length - 1 && lines.length > 2 ? l.slice(0, max - 1) + "…" : l.slice(0, max + 4)));
}

const STYLE =
  'font-family="ui-sans-serif,system-ui,sans-serif" font-size="13"';
const DEFS =
  '<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M2 1L8 5L2 9" fill="none" stroke="#5b6b7a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>';

/** Layered top-down flowchart. Nodes in `hidden` are drawn as dashed "?" boxes. */
export function renderFlowSvg(flow: Flow, hidden: Set<string> = new Set()): string {
  const ids = new Set(flow.nodes.map((n) => n.id));
  const edges = flow.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);

  const layer = new Map<string, number>(flow.nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass < flow.nodes.length; pass++) {
    let changed = false;
    for (const e of edges) {
      const next = (layer.get(e.from) ?? 0) + 1;
      if (next > (layer.get(e.to) ?? 0) && next < flow.nodes.length) {
        layer.set(e.to, next);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const rows: string[][] = [];
  for (const n of flow.nodes) {
    const l = layer.get(n.id) ?? 0;
    (rows[l] ??= []).push(n.id);
  }
  const compact = rows.filter((r) => r && r.length);

  const W = 150;
  const H = 46;
  const GX = 28;
  const GY = 54;
  const maxCols = Math.max(...compact.map((r) => r.length));
  const width = Math.max(560, maxCols * (W + GX) + GX);
  const height = compact.length * (H + GY) + GY - 10;

  const pos = new Map<string, { x: number; y: number }>();
  compact.forEach((row, ri) => {
    const total = row.length * W + (row.length - 1) * GX;
    const start = (width - total) / 2;
    row.forEach((id, ci) => pos.set(id, { x: start + ci * (W + GX), y: 24 + ri * (H + GY) }));
  });

  const label = new Map(flow.nodes.map((n) => [n.id, n.label]));
  let body = "";
  for (const e of edges) {
    const a = pos.get(e.from)!;
    const b = pos.get(e.to)!;
    body += `<line x1="${a.x + W / 2}" y1="${a.y + H}" x2="${b.x + W / 2}" y2="${b.y - 2}" stroke="#5b6b7a" stroke-width="1.3" marker-end="url(#ah)"/>`;
  }
  for (const n of flow.nodes) {
    const p = pos.get(n.id)!;
    const isHidden = hidden.has(n.id);
    body += `<rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="7" fill="${isHidden ? "#fff7d6" : "#eef6f5"}" stroke="${isHidden ? "#b58a00" : "#0f766e"}" stroke-width="1.3"${isHidden ? ' stroke-dasharray="5 4"' : ""}/>`;
    const lines = isHidden ? ["?"] : wrap(label.get(n.id) ?? "");
    const cy = p.y + H / 2;
    lines.forEach((ln, i) => {
      const y = cy + (i - (lines.length - 1) / 2) * 16;
      body += `<text x="${p.x + W / 2}" y="${y}" text-anchor="middle" dominant-baseline="central" ${STYLE} fill="#1c2733"${isHidden ? ' font-size="18"' : ""}>${esc(ln)}</text>`;
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${esc(flow.title)} flowchart">${DEFS}${body}</svg>`;
}

type MapNode = { nodeKey: string; title: string; prerequisiteKeys: string[] };

/** Radial concept map. Hidden nodes show "?" so the student has to name them. */
export function renderConceptMapSvg(title: string, nodes: MapNode[], hidden: Set<string> = new Set()): string {
  const cx = 350;
  const cy = 210;
  const rx = 255;
  const ry = 150;
  const pos = new Map<string, { x: number; y: number }>();
  nodes.forEach((n, i) => {
    const a = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    pos.set(n.nodeKey, { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  });
  let body = "";
  for (const n of nodes) {
    const p = pos.get(n.nodeKey)!;
    body += `<line x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}" stroke="#c4d0da" stroke-width="1"/>`;
    for (const k of n.prerequisiteKeys) {
      const q = pos.get(k);
      if (q) body += `<line x1="${q.x}" y1="${q.y}" x2="${p.x}" y2="${p.y}" stroke="#5b6b7a" stroke-width="1.2" marker-end="url(#ah)"/>`;
    }
  }
  body += `<ellipse cx="${cx}" cy="${cy}" rx="78" ry="34" fill="#0f766e"/>`;
  wrap(title, 18).forEach((ln, i, arr) => {
    body += `<text x="${cx}" y="${cy + (i - (arr.length - 1) / 2) * 16}" text-anchor="middle" dominant-baseline="central" ${STYLE} fill="#ffffff">${esc(ln)}</text>`;
  });
  for (const n of nodes) {
    const p = pos.get(n.nodeKey)!;
    const isHidden = hidden.has(n.nodeKey);
    body += `<rect x="${p.x - 66}" y="${p.y - 20}" width="132" height="40" rx="8" fill="${isHidden ? "#fff7d6" : "#ffffff"}" stroke="${isHidden ? "#b58a00" : "#0f766e"}" stroke-width="1.2"${isHidden ? ' stroke-dasharray="5 4"' : ""}/>`;
    const lines = isHidden ? ["?"] : wrap(n.title, 19);
    lines.forEach((ln, i) => {
      body += `<text x="${p.x}" y="${p.y + (i - (lines.length - 1) / 2) * 15}" text-anchor="middle" dominant-baseline="central" ${STYLE} font-size="${isHidden ? 18 : 12}" fill="#1c2733">${esc(ln)}</text>`;
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 420" width="100%" role="img" aria-label="${esc(title)} concept map">${DEFS}${body}</svg>`;
}

/** Hide roughly every second inner node, always keeping the first and last visible. */
export function pickHidden<T>(items: T[], idOf: (t: T) => string): Set<string> {
  const hidden = new Set<string>();
  if (items.length < 4) return hidden;
  items.forEach((it, i) => {
    if (i > 0 && i < items.length - 1 && i % 2 === 1) hidden.add(idOf(it));
  });
  return hidden;
}

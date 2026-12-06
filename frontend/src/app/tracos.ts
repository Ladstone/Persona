// Geometria dos traços, usada no desenho das notas e na canetinha.
export type Ponto = [number, number];
export interface Linha {
  pts: Ponto[];
  larg: number;
}
export interface Retangulo {
  x: number;
  y: number;
  w: number;
  h: number;
}

// curva passando pelos pontos médios: o traço fica liso em vez de quebrado
export function suavizar(pts: Ponto[]) {
  if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]}l0.01 0`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    d += `Q${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  return d + `L${lx} ${ly}`;
}

function distPontoSegmento([px, py]: Ponto, [ax, ay]: Ponto, [bx, by]: Ponto) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function cruzam(a: Ponto, b: Ponto, c: Ponto, d: Ponto) {
  const lado = (p: Ponto, q: Ponto, r: Ponto) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return lado(a, b, c) !== lado(a, b, d) && lado(c, d, a) !== lado(c, d, b);
}
function distSegmentos(a: Ponto, b: Ponto, c: Ponto, d: Ponto) {
  if (cruzam(a, b, c, d)) return 0;
  return Math.min(distPontoSegmento(a, c, d), distPontoSegmento(b, c, d), distPontoSegmento(c, a, b), distPontoSegmento(d, a, b));
}
export function tocaTraco(t: Linha, a: Ponto, b: Ponto, alcance: number) {
  if (t.pts.length === 1) return distPontoSegmento(t.pts[0], a, b) < alcance;
  for (let i = 1; i < t.pts.length; i++) if (distSegmentos(t.pts[i - 1], t.pts[i], a, b) < alcance) return true;
  return false;
}
// borracha por pixel: tira só os pedaços do traço que a borracha cobriu; o que sobra vira traços separados
export function cortar<T extends Linha>(t: T, a: Ponto, b: Ponto, alcance: number): T[] {
  // perto da borracha, os pontos ficam mais juntos para o corte sair no lugar certo
  const passo = Math.max(2, alcance / 3);
  const pts: Ponto[] = [t.pts[0]];
  for (let i = 1; i < t.pts.length; i++) {
    const p = t.pts[i - 1];
    const q = t.pts[i];
    const n = distSegmentos(p, q, a, b) < alcance + passo ? Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / passo) : 0;
    for (let k = 1; k <= n; k++) {
      const f = k / (n + 1);
      pts.push([Math.round(p[0] + (q[0] - p[0]) * f), Math.round(p[1] + (q[1] - p[1]) * f)]);
    }
    pts.push(q);
  }
  const pedacos: T[] = [];
  let atual: Ponto[] = [];
  const fechar = () => {
    if (atual.length > 1 || (atual.length === 1 && t.pts.length === 1)) pedacos.push({ ...t, pts: atual });
    atual = [];
  };
  for (const p of pts) {
    if (distPontoSegmento(p, a, b) < alcance) fechar();
    else atual.push(p);
  }
  fechar();
  return pedacos;
}

// ---------- seleção com o quadradinho ----------
// basta o traço encostar no retângulo, como na área de trabalho
export function encosta(t: Linha, r: Retangulo) {
  if (t.pts.some(([x, y]) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) return true;
  const cantos: Ponto[] = [
    [r.x, r.y],
    [r.x + r.w, r.y],
    [r.x + r.w, r.y + r.h],
    [r.x, r.y + r.h],
  ];
  return t.pts.some((p, i) => i > 0 && cantos.some((c, k) => cruzam(t.pts[i - 1], p, c, cantos[(k + 1) % 4])));
}
// retângulo em volta dos traços, com uma folga
export function contorno(tracos: Iterable<Linha>, folga = 8): Retangulo | null {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const t of tracos) {
    const f = t.larg / 2 + folga;
    for (const [x, y] of t.pts) {
      x1 = Math.min(x1, x - f);
      y1 = Math.min(y1, y - f);
      x2 = Math.max(x2, x + f);
      y2 = Math.max(y2, y + f);
    }
  }
  return x1 === Infinity ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

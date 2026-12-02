import type { AvlState, FloydState, HanoiState, HashState, HeapState, QuadState, ShuntingState, TraversalState } from '@shared/engines';
import { LOTES, avlDiagnostico, avlFactor, etiquetaNodo, hashDe, hijoMayor, quadDentro } from '@shared/engines';
import { Fuegos } from './Buildings';
import { useNarrow } from './useNarrow';

/** Escenas de los algoritmos del sílabo (Heap, hash, recorridos, AVL, quadtree, Hanói, Floyd y Shunting-Yard). */

const SENAL = 'var(--f-senal)';
const CODIGO = 'var(--f-codigo)';

function Atasco({ W, y = 12 }: { W: number; y?: number }) {
  return (
    <g>
      <rect x={W - 260} y={y} width={248} height={40} rx={8} fill="var(--coral)" />
      <text x={W - 136} y={y + 27} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="20" fill="#fff">¡Embotellamiento!</text>
    </g>
  );
}

function Fondo({ W, H }: { W: number; H: number }) {
  return <rect width={W} height={H} fill="var(--cielo)" />;
}

interface NodoArbol {
  l: number | null;
  r: number | null;
}

/** Posiciones de un árbol binario: x por orden de recorrido inorden, y por profundidad. */
function layoutArbol(nodes: NodoArbol[], root: number | null, W: number, top: number, nivel: number) {
  const pos = new Map<number, { x: number; y: number; d: number }>();
  const orden: number[] = [];
  let maxD = 0;
  const walk = (i: number | null, d: number) => {
    if (i === null) return;
    walk(nodes[i].l, d + 1);
    orden.push(i);
    pos.set(i, { x: 0, y: top + d * nivel, d });
    maxD = Math.max(maxD, d);
    walk(nodes[i].r, d + 1);
  };
  walk(root, 0);
  orden.forEach((i, rank) => (pos.get(i)!.x = orden.length === 1 ? W / 2 : 46 + (rank * (W - 92)) / (orden.length - 1)));
  return { pos, maxD };
}

function Avenidas({ nodes, pos }: { nodes: NodoArbol[]; pos: Map<number, { x: number; y: number }> }) {
  return (
    <>
      {nodes.map((nd, i) =>
        [nd.l, nd.r].map((h, k) => {
          if (h === null || !pos.has(i) || !pos.has(h)) return null;
          const a = pos.get(i)!, b = pos.get(h)!;
          return (
            <g key={`${i}-${k}`}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--asfalto)" strokeWidth={14} strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--ambar)" strokeWidth={2} strokeDasharray="10 10" />
            </g>
          );
        }),
      )}
    </>
  );
}

// ------------------------------------------------------------------ Heap Sort

export function HeapScene({ s, jam, done, ariaLabel }: { s: HeapState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const n = s.a.length;
  const nodes: NodoArbol[] = s.a.map((_, i) => ({ l: 2 * i + 1 < s.m ? 2 * i + 1 : null, r: 2 * i + 2 < s.m ? 2 * i + 2 : null }));
  const prof = Math.floor(Math.log2(Math.max(1, s.m)));
  const top = 70, nivel = 70;
  // Posición de montículo: cada nivel reparte su ancho entre 2^d lugares.
  const pos = new Map<number, { x: number; y: number }>();
  for (let i = 0; i < s.m; i++) {
    const d = Math.floor(Math.log2(i + 1));
    const k = i + 1 - 2 ** d;
    pos.set(i, { x: 30 + ((k + 0.5) * (W - 60)) / 2 ** d, y: top + d * nivel });
  }
  const yArr = top + (prof + 1) * nivel + 10;
  const H = yArr + 110;
  const foco = done ? [] : s.c === null ? [0, s.m - 1] : [s.c, hijoMayor(s, s.c) ?? s.c];
  const celda = Math.min(90, (W - 40) / n);
  const x0 = (W - celda * n) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={32} fontFamily={SENAL} fontWeight="800" fontSize="18" fill="var(--fg)">
        {done ? 'Avenida ordenada' : s.fase === 'construir' ? 'Construyendo el montículo (heapify)' : `Extrayendo la raíz · montículo de ${s.m}`}
      </text>
      <Avenidas nodes={nodes} pos={pos} />
      {[...pos.entries()].map(([i, p]) => {
        const f = foco.includes(i);
        return (
          <g key={i} className={jam && f ? 'atasco' : undefined}>
            <circle cx={p.x} cy={p.y} r={24} fill={f ? 'var(--ambar-suave)' : 'var(--tarjeta)'} stroke={jam && f ? 'var(--coral)' : f ? 'var(--ambar)' : 'var(--fg)'} strokeWidth={f ? 6 : 3} />
            <text x={p.x} y={p.y + 7} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="19" fill="var(--fg)">{s.a[i]}</text>
          </g>
        );
      })}
      {/* El mismo arreglo como avenida: el montículo vive dentro de A[0..m) */}
      <text x={x0} y={yArr - 8} fontFamily={SENAL} fontWeight="700" fontSize="14" fill="var(--tenue)">Arreglo · montículo A[0..{s.m - 1}]{s.m < n ? ` · fijos A[${s.m}..${n - 1}]` : ''}</text>
      {s.a.map((v, i) => {
        const fijo = i >= s.m;
        const f = foco.includes(i);
        return (
          <g key={i}>
            <rect x={x0 + i * celda + 3} y={yArr} width={celda - 6} height={52} rx={8} fill={fijo || done ? 'var(--verde)' : f ? 'var(--ambar)' : 'var(--tarjeta)'} stroke="var(--fg)" strokeWidth={2} />
            <text x={x0 + i * celda + celda / 2} y={yArr + 34} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="20" fill={fijo || done ? '#fff' : f ? '#1d2430' : 'var(--fg)'}>{v}</text>
            <text x={x0 + i * celda + celda / 2} y={yArr + 72} textAnchor="middle" fontFamily={CODIGO} fontSize="13" fill="var(--tenue)">{i}</text>
          </g>
        );
      })}
      {jam && <Atasco W={W} />}
      {done && <Fuegos W={W} y={40} />}
    </svg>
  );
}

// ------------------------------------------------------------------ Hash

export function HashScene({ s, jam, done, ariaLabel }: { s: HashState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const H = 360;
  const lote = Math.min(84, (W - 40) / s.m);
  const x0 = (W - lote * s.m) / 2;
  const ySuelo = 250;
  const x = s.claves[s.k];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={32} fontFamily={SENAL} fontWeight="800" fontSize="18" fill="var(--fg)">Por ubicar:</text>
      {s.claves.slice(s.k).map((v, k) => (
        <g key={k}>
          <rect x={130 + k * 62} y={12} width={54} height={32} rx={8} fill={k === 0 ? 'var(--ambar)' : 'var(--tarjeta)'} stroke="var(--linea)" strokeWidth={2} />
          <text x={157 + k * 62} y={34} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="18" fill={k === 0 ? '#1d2430' : 'var(--fg)'}>{v}</text>
        </g>
      ))}
      {done && <text x={130} y={34} fontFamily={SENAL} fontWeight="700" fontSize="18" fill="var(--verde)">nada, ¡calle completa!</text>}
      {!done && (
        <text x={20} y={74} fontFamily={CODIGO} fontSize="17" fill="var(--fg)">
          h({x}) = {x} mod {s.m} = {hashDe(x, s.m)}{s.sonda !== hashDe(x, s.m) ? `  →  sondeo lineal: lote ${s.sonda}` : ''}
        </text>
      )}
      <rect x={x0 - 10} y={ySuelo} width={lote * s.m + 20} height={22} fill="var(--asfalto)" rx={4} />
      {s.tabla.map((v, i) => {
        const cx = x0 + i * lote + lote / 2;
        const sonda = !done && i === s.sonda;
        const casa = !done && i === hashDe(x, s.m);
        return (
          <g key={i} className={jam && sonda ? 'atasco' : undefined}>
            {v !== null ? (
              <>
                <rect x={cx - lote * 0.36} y={ySuelo - 70 - (v % 5) * 8} width={lote * 0.72} height={70 + (v % 5) * 8} fill="var(--edif-2)" stroke="var(--fg)" strokeWidth={2} />
                <text x={cx} y={ySuelo - 26} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="18" fill="#fff">{v}</text>
              </>
            ) : (
              <rect x={cx - lote * 0.36} y={ySuelo - 40} width={lote * 0.72} height={40} fill="none" stroke="var(--tenue)" strokeWidth={2} strokeDasharray="5 5" />
            )}
            <text x={cx} y={ySuelo + 46} textAnchor="middle" fontFamily={CODIGO} fontWeight="700" fontSize="16" fill={casa ? 'var(--azul)' : 'var(--tenue)'}>{i}</text>
            {casa && <text x={cx} y={ySuelo + 66} textAnchor="middle" fontFamily={SENAL} fontSize="12" fill="var(--azul)">casa</text>}
            {sonda && (
              <g>
                <rect x={cx - lote / 2 + 2} y={ySuelo - 130} width={lote - 4} height={152} fill="none" stroke={jam ? 'var(--coral)' : 'var(--ambar)'} strokeWidth={5} rx={8} />
                <path d={`M${cx} ${ySuelo - 158} l-9 -14 h18 z`} fill="var(--ambar)" transform={`rotate(180 ${cx} ${ySuelo - 165})`} />
                <text x={cx} y={ySuelo - 178} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="14" fill="var(--fg)">sonda</text>
              </g>
            )}
          </g>
        );
      })}
      {jam && <Atasco W={W} y={56} />}
      {done && <Fuegos W={W} y={60} />}
    </svg>
  );
}

// ------------------------------------------------------------------ Recorridos

export function TraversalScene({ s, jam, jamNode, done, onVisit, ariaLabel }: { s: TraversalState; jam: boolean; jamNode?: string | null; done: boolean; onVisit?: (n: string) => void; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const top = 110, nivel = 86;
  const { pos, maxD } = layoutArbol(s.nodes, s.root, W, top, nivel);
  const H = Math.max(400, top + (maxD + 1) * nivel + 30);
  const visitado = new Map(s.orden.slice(0, s.k).map((i, k) => [i, k + 1]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={32} fontFamily={SENAL} fontWeight="800" fontSize="18" fill="var(--fg)">Recorrido {s.tipo}:</text>
      <text x={20} y={62} fontFamily={CODIGO} fontSize="18" fill="var(--verde)">{s.orden.slice(0, s.k).map((i) => etiquetaNodo(s, i)).join(' → ') || '…'}</text>
      <Avenidas nodes={s.nodes} pos={pos} />
      {[...pos.entries()].map(([i, p]) => {
        const k = visitado.get(i);
        const lab = etiquetaNodo(s, i);
        const atasco = jam && jamNode === lab;
        return (
          <g key={i} className={atasco ? 'atasco' : undefined} style={onVisit && !k ? { cursor: 'pointer' } : undefined}
            onClick={onVisit && !k && !done ? () => onVisit(lab) : undefined} role={onVisit && !k ? 'button' : undefined} aria-label={onVisit && !k ? `Visitar ${lab}` : undefined}>
            <circle cx={p.x} cy={p.y} r={27} fill={k ? 'var(--verde)' : 'var(--tarjeta)'} stroke={atasco ? 'var(--coral)' : k ? 'var(--verde)' : 'var(--ambar)'} strokeWidth={atasco ? 7 : 4} strokeDasharray={k ? undefined : '6 4'} />
            <text x={p.x} y={p.y + 7} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="20" fill={k ? '#fff' : 'var(--fg)'}>{lab}</text>
            {k && (
              <g>
                <rect x={p.x + 14} y={p.y - 42} width={28} height={22} rx={11} fill="var(--asfalto)" />
                <text x={p.x + 28} y={p.y - 26} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="13" fill="#fff">{k}</text>
              </g>
            )}
          </g>
        );
      })}
      {jam && <Atasco W={W} y={14} />}
      {done && <Fuegos W={W} y={40} />}
    </svg>
  );
}

// ------------------------------------------------------------------ AVL

export function AvlScene({ s, jam, done, ariaLabel }: { s: AvlState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const top = 165, nivel = 86;
  const { pos, maxD } = layoutArbol(s.nodes, s.root, W, top, nivel);
  const H = Math.max(420, top + (maxD + 1) * nivel + 40);
  const llega = s.done ? null : s.queue[s.k];
  const pendientes = s.queue.slice(s.k + 1);
  const desb = s.fase === 'balance' ? avlDiagnostico(s).z : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={34} fontFamily={SENAL} fontWeight="800" fontSize="18" fill="var(--fg)">Por construir:</text>
      {llega !== null && (
        <g>
          <rect x={150} y={12} width={64} height={34} rx={8} fill="var(--ambar)" />
          <text x={182} y={36} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="20" fill="#1d2430">{llega}</text>
        </g>
      )}
      {pendientes.map((v, k) => (
        <g key={k}>
          <rect x={226 + k * 58} y={14} width={50} height={30} rx={6} fill="var(--tarjeta)" stroke="var(--linea)" strokeWidth={2} />
          <text x={251 + k * 58} y={35} textAnchor="middle" fontFamily={CODIGO} fontSize="16" fill="var(--fg)">{v}</text>
        </g>
      ))}
      <text x={20} y={74} fontFamily={SENAL} fontSize="14" fill="var(--tenue)">Junto a cada cruce: factor de balance = altura izquierda − altura derecha (válido: −1, 0, +1)</text>
      <Avenidas nodes={s.nodes} pos={pos} />
      {[...pos.entries()].map(([i, p]) => {
        const f = avlFactor(s, i);
        const malo = Math.abs(f) > 1;
        const actual = (s.fase === 'bajar' && i === s.cursor) || (s.fase === 'balance' && i === s.nuevo);
        return (
          <g key={i} className={jam && (actual || i === desb) ? 'atasco' : undefined}>
            <circle cx={p.x} cy={p.y} r={26} fill={actual ? 'var(--ambar-suave)' : 'var(--tarjeta)'} stroke={malo ? 'var(--coral)' : actual ? 'var(--ambar)' : 'var(--fg)'} strokeWidth={malo || actual ? 6 : 3} />
            <text x={p.x} y={p.y + 7} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="19" fill="var(--fg)">{s.nodes[i].v}</text>
            <rect x={p.x + 16} y={p.y - 44} width={34} height={22} rx={11} fill={malo ? 'var(--coral)' : 'var(--asfalto)'} />
            <text x={p.x + 33} y={p.y - 28} textAnchor="middle" fontFamily={CODIGO} fontWeight="700" fontSize="13" fill="#fff">{f > 0 ? `+${f}` : f}</text>
          </g>
        );
      })}
      {s.fase === 'bajar' && s.cursor !== null && llega !== null && (() => {
        const p = pos.get(s.cursor)!;
        return (
          <g>
            <rect x={p.x - 54} y={p.y - 76} width={108} height={28} rx={14} fill="var(--asfalto)" />
            <text x={p.x} y={p.y - 56} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="15" fill="#fff">llega el {llega}</text>
          </g>
        );
      })()}
      {jam && <Atasco W={W} y={14} />}
      {done && <Fuegos W={W} y={40} />}
    </svg>
  );
}

// ------------------------------------------------------------------ Quadtree

export function QuadScene({ s, jam, done, ariaLabel }: { s: QuadState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const lado = narrow ? 560 : 480;
  const H = lado + 50;
  const ox = narrow ? (W - lado) / 2 : 40, oy = 30;
  const X = (v: number) => ox + (v / 100) * lado;
  const Y = (v: number) => oy + (v / 100) * lado;
  const [rx0, ry0, rx1, ry1] = s.rango;
  const actual = s.actual !== null ? s.nodos[s.actual] : null;
  const encontrados = new Set(s.encontrados);
  const descartado = (k: number) => s.descartados.includes(k);
  const leyendaX = ox + lado + 30;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <rect x={ox} y={oy} width={lado} height={lado} fill="var(--tarjeta)" stroke="var(--fg)" strokeWidth={3} />
      {/* Barrios descartados (sombreados) */}
      {s.nodos.map((n, k) => descartado(k) && (
        <rect key={`d${k}`} x={X(n.x0)} y={Y(n.y0)} width={X(n.x1) - X(n.x0)} height={Y(n.y1) - Y(n.y0)} fill="var(--edif)" opacity={0.35} />
      ))}
      {/* Divisiones del quadtree */}
      {s.nodos.map((n, k) => n.hijos && (
        <g key={`g${k}`} stroke="var(--fg)" strokeWidth={1.6} opacity={0.75}>
          <line x1={X((n.x0 + n.x1) / 2)} y1={Y(n.y0)} x2={X((n.x0 + n.x1) / 2)} y2={Y(n.y1)} />
          <line x1={X(n.x0)} y1={Y((n.y0 + n.y1) / 2)} x2={X(n.x1)} y2={Y((n.y0 + n.y1) / 2)} />
        </g>
      ))}
      {/* Zona de búsqueda */}
      <rect x={X(rx0)} y={Y(ry0)} width={X(rx1) - X(rx0)} height={Y(ry1) - Y(ry0)} fill="var(--azul)" fillOpacity={0.14} stroke="var(--azul)" strokeWidth={3} strokeDasharray="10 6" />
      {/* Barrio actual */}
      {actual && !done && (
        <rect x={X(actual.x0) + 2} y={Y(actual.y0) + 2} width={X(actual.x1) - X(actual.x0) - 4} height={Y(actual.y1) - Y(actual.y0) - 4} fill="var(--ambar)" fillOpacity={0.18}
          stroke={jam ? 'var(--coral)' : 'var(--ambar)'} strokeWidth={6} className={jam ? 'atasco' : undefined} />
      )}
      {s.puntos.map((p, k) => {
        const en = encontrados.has(k);
        const act = s.fase === 'punto' && actual?.punto === k;
        const fuera = done && !en;
        return (
          <g key={p.id}>
            <circle cx={X(p.x)} cy={Y(p.y)} r={act ? 11 : 8} fill={en ? 'var(--verde)' : fuera ? 'var(--edif)' : 'var(--coral)'} stroke="var(--fg)" strokeWidth={2} />
            <text x={X(p.x) + 12} y={Y(p.y) - 8} fontFamily={SENAL} fontWeight="700" fontSize={narrow ? 17 : 14} fill="var(--fg)" paintOrder="stroke" stroke="var(--tarjeta)" strokeWidth={4}>{p.id}</text>
          </g>
        );
      })}
      {!narrow && (
        <g fontFamily={SENAL} fill="var(--fg)">
          <text x={leyendaX} y={50} fontWeight="800" fontSize="18">Zona de búsqueda</text>
          <text x={leyendaX} y={76} fontFamily={CODIGO} fontSize="16">x {rx0}–{rx1}, y {ry0}–{ry1}</text>
          {actual && !done && (
            <>
              <text x={leyendaX} y={124} fontWeight="800" fontSize="18">Barrio {actual.nombre}</text>
              <text x={leyendaX} y={150} fontFamily={CODIGO} fontSize="16">x {Math.round(actual.x0)}–{Math.round(actual.x1)}, y {Math.round(actual.y0)}–{Math.round(actual.y1)}</text>
            </>
          )}
          <text x={leyendaX} y={204} fontWeight="800" fontSize="18">Encontrados</text>
          {s.encontrados.map((k, j) => <text key={k} x={leyendaX} y={230 + j * 24} fontSize="16" fill="var(--verde)">✓ {s.puntos[k].id} ({s.puntos[k].x}, {s.puntos[k].y})</text>)}
          <text x={leyendaX} y={H - 60} fontSize="14" fill="var(--tenue)">Sombreado: barrio descartado sin revisar</text>
          <text x={leyendaX} y={H - 38} fontSize="14" fill="var(--tenue)">Lugares: {s.puntos.filter((p) => quadDentro(p, s.rango)).length} de {s.puntos.length} están en la zona</text>
        </g>
      )}
      {jam && <Atasco W={W} y={H - 52} />}
      {done && <Fuegos W={W} y={40} />}
    </svg>
  );
}

// ------------------------------------------------------------------ Hanói

const COLORES_PISO = ['var(--coral)', 'var(--ambar)', 'var(--azul)', 'var(--verde)', 'var(--edif-2)', 'var(--asfalto)'];

export function HanoiScene({ s, jam, done, ariaLabel }: { s: HanoiState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const H = 380;
  const suelo = 320;
  const ancho = W / 3;
  const alto = 34;
  const sig = done ? null : s.plan[s.k];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={32} fontFamily={SENAL} fontWeight="800" fontSize="18" fill="var(--fg)">Movimiento {Math.min(s.k + 1, s.plan.length)} de {s.plan.length}</text>
      <rect x={0} y={suelo} width={W} height={H - suelo} fill="var(--asfalto)" />
      {LOTES.map((l, j) => {
        const cx = ancho * j + ancho / 2;
        const origen = jam && sig?.[0] === l;
        return (
          <g key={l}>
            <rect x={cx - 5} y={suelo - (s.n + 1.5) * alto} width={10} height={(s.n + 1.5) * alto} fill="var(--fg)" opacity={0.55} />
            {s.torres[l].map((piso, k) => {
              const w = 40 + (piso / s.n) * (ancho - 70);
              const tope = k === s.torres[l].length - 1;
              return (
                <g key={piso} className={origen && tope ? 'atasco' : undefined}>
                  <rect x={cx - w / 2} y={suelo - (k + 1) * alto} width={w} height={alto - 4} rx={6} fill={COLORES_PISO[(piso - 1) % COLORES_PISO.length]} stroke="var(--fg)" strokeWidth={2} />
                  {Array.from({ length: Math.max(1, Math.floor(w / 26)) }, (_, v) => (
                    <rect key={v} x={cx - w / 2 + 8 + v * 26} y={suelo - (k + 1) * alto + 8} width={12} height={12} fill="#fff" opacity={done ? 0.95 : 0.55} />
                  ))}
                  <text x={cx} y={suelo - k * alto - 11} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="15" fill="#1d2430">{piso}</text>
                </g>
              );
            })}
            <text x={cx} y={suelo + 40} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="22" fill="#fff">Lote {l}</text>
            <text x={cx} y={suelo + 58} textAnchor="middle" fontFamily={SENAL} fontSize="13" fill="#fff" opacity={0.85}>{l === 'A' ? 'origen' : l === 'B' ? 'auxiliar' : 'destino'}</text>
          </g>
        );
      })}
      {jam && <Atasco W={W} />}
      {done && <Fuegos W={W} y={50} />}
    </svg>
  );
}

// ------------------------------------------------------------------ Floyd

export function FloydScene({ s, jam, done, ariaLabel }: { s: FloydState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const n = s.labels.length;
  const ultimo = s.next[n - 1];
  const cicloEn = ultimo === null ? n : ultimo;
  const cola = cicloEn; // nodos antes del ciclo
  const enCiclo = n - cola;
  const H = narrow ? 470 : 430;
  const cy = narrow ? 270 : 240;
  const R = enCiclo > 0 ? Math.min(narrow ? 170 : 150, Math.max(70, enCiclo * 26)) : 0;
  const paso = enCiclo > 0 ? Math.min(110, (W - 2 * R - 120) / Math.max(1, cola)) : Math.min(110, (W - 80) / Math.max(1, n - 1));
  const cx = enCiclo > 0 ? 60 + cola * paso + R : 0;
  const pos = s.labels.map((_, i) => {
    if (i < cola) return { x: 50 + i * paso, y: cy };
    const k = i - cola;
    const ang = Math.PI - (2 * Math.PI * k) / enCiclo; // empieza a la izquierda del círculo
    return { x: cx + R * Math.cos(ang), y: cy - R * Math.sin(ang) };
  });
  if (enCiclo === 0) pos.forEach((p, i) => (p.x = 40 + i * paso));
  const etiq = (i: number) => s.labels[i];
  const flecha = (a: { x: number; y: number }, b: { x: number; y: number }, key: string) => {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const x1 = a.x + ux * 28, y1 = a.y + uy * 28, x2 = b.x - ux * 32, y2 = b.y - uy * 32;
    return (
      <g key={key}>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--asfalto)" strokeWidth={12} strokeLinecap="round" />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ambar)" strokeWidth={2} strokeDasharray="8 8" />
        <path d={`M${x2 + ux * 12} ${y2 + uy * 12} L${x2 - uy * 10} ${y2 + ux * 10} L${x2 + uy * 10} ${y2 - ux * 10} Z`} fill="var(--ambar)" stroke="var(--fg)" strokeWidth={1.5} />
      </g>
    );
  };
  const inicioCiclo = done && s.resultado === 'ciclo' ? s.t : null;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={32} fontFamily={SENAL} fontWeight="800" fontSize="18" fill="var(--fg)">
        {done ? (s.resultado === 'ciclo' ? `Ciclo encontrado: empieza en ${etiq(s.t)}` : 'Sin ciclo: la avenida termina') : s.fase === 1 ? 'Fase 1 · ¿hay ciclo?' : 'Fase 2 · ¿dónde empieza el ciclo?'}
      </text>
      <g fontFamily={SENAL} fontSize="15" fill="var(--fg)">
        <circle cx={W - 250} cy={26} r={9} fill="var(--verde)" /><text x={W - 236} y={31}>Tortuga (+1)</text>
        <circle cx={W - 120} cy={26} r={9} fill="var(--coral)" /><text x={W - 106} y={31}>Liebre (+2)</text>
      </g>
      {s.labels.map((_, i) => (s.next[i] === null ? null : flecha(pos[i], pos[s.next[i]!], `e${i}`)))}
      {ultimo === null && (
        <g>
          <line x1={pos[n - 1].x + 28} y1={pos[n - 1].y} x2={pos[n - 1].x + 60} y2={pos[n - 1].y} stroke="var(--asfalto)" strokeWidth={10} />
          <text x={pos[n - 1].x + 66} y={pos[n - 1].y + 6} fontFamily={SENAL} fontWeight="800" fontSize="16" fill="var(--coral)">FIN</text>
        </g>
      )}
      {s.labels.map((l, i) => {
        const tortuga = i === s.t, liebre = i === s.h;
        const atasco = jam && (tortuga || liebre);
        return (
          <g key={l} className={atasco ? 'atasco' : undefined}>
            <circle cx={pos[i].x} cy={pos[i].y} r={l.length > 3 ? 32 : 26} fill={i === inicioCiclo ? 'var(--verde)' : 'var(--tarjeta)'} stroke={atasco ? 'var(--coral)' : 'var(--fg)'} strokeWidth={3} />
            <text x={pos[i].x} y={pos[i].y + 6} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize={l.length > 3 ? 14 : 19} fill={i === inicioCiclo ? '#fff' : 'var(--fg)'}>{l.length > 7 ? l.slice(0, 7) : l}</text>
            {tortuga && <g><circle cx={pos[i].x - 16} cy={pos[i].y - 38} r={13} fill="var(--verde)" stroke="#fff" strokeWidth={2} /><text x={pos[i].x - 16} y={pos[i].y - 33} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="13" fill="#fff">T</text></g>}
            {liebre && <g><circle cx={pos[i].x + 16} cy={pos[i].y - 38} r={13} fill="var(--coral)" stroke="#fff" strokeWidth={2} /><text x={pos[i].x + 16} y={pos[i].y - 33} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="13" fill="#fff">L</text></g>}
          </g>
        );
      })}
      {jam && <Atasco W={W} y={H - 52} />}
      {done && <Fuegos W={W} y={60} />}
    </svg>
  );
}

// ------------------------------------------------------------------ Shunting-Yard

export function ShuntingScene({ s, jam, done, ariaLabel }: { s: ShuntingState; jam: boolean; done: boolean; ariaLabel: string }) {
  const narrow = useNarrow();
  const W = narrow ? 620 : 1000;
  const H = 420;
  const vag = narrow ? 40 : 48;
  const vagon = (t: string, x: number, y: number, color: string, key: string | number, cls?: string) => (
    <g key={key} className={cls}>
      <rect x={x} y={y} width={vag - 6} height={36} rx={6} fill={color} stroke="var(--fg)" strokeWidth={2} />
      <circle cx={x + 9} cy={y + 40} r={4} fill="var(--fg)" />
      <circle cx={x + vag - 15} cy={y + 40} r={4} fill="var(--fg)" />
      <text x={x + (vag - 6) / 2} y={y + 25} textAnchor="middle" fontFamily={CODIGO} fontWeight="800" fontSize="18" fill={color === 'var(--tarjeta)' ? 'var(--fg)' : '#1d2430'}>{t}</text>
    </g>
  );
  const esOp = (t: string) => '+-*/^'.includes(t);
  const color = (t: string) => (t === '(' || t === ')' ? 'var(--edif)' : esOp(t) ? 'var(--ambar)' : 'var(--tarjeta)');
  const pilaX = W / 2 - vag / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <Fondo W={W} H={H} />
      <text x={20} y={30} fontFamily={SENAL} fontWeight="800" fontSize="16" fill="var(--fg)">Vía de entrada</text>
      <line x1={10} y1={98} x2={W - 10} y2={98} stroke="var(--asfalto)" strokeWidth={4} />
      {s.tokens.slice(s.k).map((t, k) => vagon(t, 20 + k * vag, 50, color(t), `in${s.k + k}`, k === 0 && jam ? 'atasco' : undefined))}
      {s.k < s.tokens.length && <rect x={16} y={44} width={vag + 2} height={56} rx={8} fill="none" stroke="var(--ambar)" strokeWidth={4} />}
      {/* Vía muerta (pila) */}
      <text x={W / 2} y={140} textAnchor="middle" fontFamily={SENAL} fontWeight="800" fontSize="16" fill="var(--fg)">Vía de espera (pila)</text>
      <rect x={pilaX - 14} y={150} width={vag + 22} height={180} fill="none" stroke="var(--asfalto)" strokeWidth={4} rx={6} />
      {s.pila.map((t, k) => vagon(t, pilaX, 286 - k * 44 + (s.pila.length > 4 ? (s.pila.length - 4) * 44 : 0), color(t), `p${k}`, k === s.pila.length - 1 && jam ? 'atasco' : undefined))}
      {s.pila.length > 0 && <text x={pilaX + vag + 18} y={Math.min(310, 306 - (s.pila.length - 1) * 44 + (s.pila.length > 4 ? (s.pila.length - 4) * 44 : 0))} fontFamily={SENAL} fontSize="13" fill="var(--tenue)">← cima</text>}
      {/* Salida */}
      <text x={20} y={H - 68} fontFamily={SENAL} fontWeight="800" fontSize="16" fill="var(--fg)">Vía de salida (postfija)</text>
      <line x1={10} y1={H - 8} x2={W - 10} y2={H - 8} stroke="var(--asfalto)" strokeWidth={4} />
      {s.salida.map((t, k) => vagon(t, 20 + k * vag, H - 44 - 12, done ? 'var(--verde)' : color(t), `o${k}`))}
      {jam && <Atasco W={W} y={120} />}
      {done && <Fuegos W={W} y={150} />}
    </svg>
  );
}

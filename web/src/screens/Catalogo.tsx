import { useState } from 'react';
import { ENGINES, ES_GRAFO } from '@shared/engines';
import { exercisesFor, NOMBRES, parseCustom } from '@shared/exercises';
import { ALGORITHMS, FAMILIAS, type AlgorithmId, type ErrorType } from '@shared/types';
import { useNav } from '../App';
import { useStore } from '../state/store';
import { Bar, Dialog } from '../components/ui';
import { llm, providerLabel } from '../llm/client';

const ICONO: Record<AlgorithmId, JSX.Element> = {
  bubble: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect x="3" y="14" width="6" height="13" fill="var(--edif-2)" /><rect x="12" y="6" width="6" height="21" fill="var(--ambar)" /><rect x="21" y="18" width="6" height="9" fill="var(--edif-2)" /></svg>,
  insertion: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect x="3" y="18" width="6" height="9" fill="var(--edif-2)" /><rect x="12" y="12" width="6" height="15" fill="var(--edif-2)" /><rect x="21" y="6" width="6" height="21" fill="var(--verde)" /><path d="M24 3 H8 l3 -2 M8 3 l3 2" stroke="var(--fg)" strokeWidth="1.8" fill="none" /></svg>,
  binary: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect x="2" y="20" width="4" height="7" fill="var(--edif)" opacity=".5" /><rect x="8" y="16" width="4" height="11" fill="var(--edif)" opacity=".5" /><rect x="13" y="11" width="5" height="16" fill="var(--azul)" /><rect x="20" y="8" width="4" height="19" fill="var(--edif-2)" /><rect x="25" y="4" width="4" height="23" fill="var(--edif-2)" /><circle cx="15.5" cy="6" r="3.5" fill="none" stroke="var(--fg)" strokeWidth="2" /></svg>,
  dfs: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 4 V12 M15 12 L8 19 V26 M15 12 L22 19" stroke="var(--coral)" strokeWidth="3" fill="none" /><circle cx="15" cy="4" r="3" fill="var(--fg)" /><circle cx="8" cy="26" r="3" fill="var(--coral)" /><circle cx="22" cy="19" r="3" fill="var(--edif-2)" /></svg>,
  merge: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M4 6 L15 16 L26 6 M15 16 V27" stroke="var(--verde)" strokeWidth="4" fill="none" /></svg>,
  quick: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect x="3" y="16" width="5" height="11" fill="var(--edif-2)" /><rect x="10" y="12" width="5" height="15" fill="var(--edif-2)" /><line x1="17.5" y1="3" x2="17.5" y2="27" stroke="var(--azul)" strokeWidth="2" strokeDasharray="3 2" /><rect x="20" y="6" width="6" height="21" fill="var(--azul)" /></svg>,
  bst: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 6 L7 16 M15 6 L23 16 M7 16 L4 25 M7 16 L11 25" stroke="var(--fg)" strokeWidth="2.5" fill="none" /><circle cx="15" cy="6" r="4" fill="var(--ambar)" /><circle cx="7" cy="16" r="3.5" fill="var(--edif-2)" /><circle cx="23" cy="16" r="3.5" fill="var(--edif-2)" /></svg>,
  bfs: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="3.5" fill="var(--coral)" /><circle cx="15" cy="15" r="8" fill="none" stroke="var(--coral)" strokeWidth="2" /><circle cx="15" cy="15" r="13" fill="none" stroke="var(--coral)" strokeWidth="2" opacity=".5" /></svg>,
  dijkstra: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M5 22 L13 8 L25 12 L20 25 Z" stroke="var(--edif-2)" strokeWidth="2.5" fill="none" /><path d="M5 22 L13 8 L25 12" stroke="var(--ambar)" strokeWidth="4" fill="none" /><circle cx="5" cy="22" r="3" fill="var(--fg)" /><circle cx="25" cy="12" r="3" fill="var(--fg)" /></svg>,
  heap: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 6 L8 15 M15 6 L22 15 M8 15 L5 24 M8 15 L11 24" stroke="var(--fg)" strokeWidth="2" fill="none" /><circle cx="15" cy="6" r="4.5" fill="var(--ambar)" /><circle cx="8" cy="15" r="3.5" fill="var(--edif-2)" /><circle cx="22" cy="15" r="3.5" fill="var(--edif-2)" /><circle cx="5" cy="24" r="2.5" fill="var(--edif)" /><circle cx="11" cy="24" r="2.5" fill="var(--edif)" /></svg>,
  hash: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">{[0, 1, 2, 3, 4].map((k) => <rect key={k} x={2 + k * 5.5} y="16" width="4.5" height="10" fill={k === 2 || k === 3 ? 'var(--azul)' : 'var(--edif)'} opacity={k === 2 || k === 3 ? 1 : 0.45} />)}<path d="M15 4 V12 M15 12 l-3 -3 M15 12 l3 -3 M20 12 q3 -6 6 0" stroke="var(--fg)" strokeWidth="2" fill="none" /></svg>,
  traversal: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 6 L7 16 M15 6 L23 16 M7 16 L4 25" stroke="var(--fg)" strokeWidth="2" fill="none" /><circle cx="15" cy="6" r="4" fill="var(--verde)" /><circle cx="7" cy="16" r="3.5" fill="var(--verde)" /><circle cx="23" cy="16" r="3.5" fill="var(--edif-2)" /><circle cx="4" cy="25" r="3" fill="var(--verde)" /><text x="22" y="28" fontSize="9" fontWeight="800" fill="var(--fg)">123</text></svg>,
  avl: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 8 L8 18 M15 8 L22 18" stroke="var(--fg)" strokeWidth="2.5" fill="none" /><circle cx="15" cy="8" r="4" fill="var(--edif-2)" /><circle cx="8" cy="18" r="3.5" fill="var(--edif-2)" /><circle cx="22" cy="18" r="3.5" fill="var(--edif-2)" /><path d="M5 9 A 11 11 0 0 1 12 3" stroke="var(--ambar)" strokeWidth="2.5" fill="none" /><path d="M12 3 l-3.5 0.5 M12 3 l-1 3.2" stroke="var(--ambar)" strokeWidth="2.5" /><line x1="4" y1="27" x2="26" y2="27" stroke="var(--fg)" strokeWidth="2" /></svg>,
  quadtree: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><rect x="3" y="3" width="24" height="24" fill="none" stroke="var(--fg)" strokeWidth="2" /><path d="M15 3 V27 M3 15 H27 M21 3 V15 M15 9 H27" stroke="var(--fg)" strokeWidth="1.2" /><rect x="9" y="7" width="12" height="13" fill="var(--azul)" opacity=".25" stroke="var(--azul)" strokeWidth="1.5" strokeDasharray="2 1.5" /><circle cx="12" cy="11" r="2" fill="var(--verde)" /><circle cx="24" cy="23" r="2" fill="var(--edif-2)" /></svg>,
  hanoi: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><line x1="2" y1="27" x2="28" y2="27" stroke="var(--fg)" strokeWidth="2" /><line x1="7" y1="8" x2="7" y2="27" stroke="var(--fg)" strokeWidth="1.5" /><line x1="15" y1="8" x2="15" y2="27" stroke="var(--fg)" strokeWidth="1.5" /><line x1="23" y1="8" x2="23" y2="27" stroke="var(--fg)" strokeWidth="1.5" /><rect x="1.5" y="22" width="11" height="4" rx="1" fill="var(--coral)" /><rect x="3" y="17.5" width="8" height="4" rx="1" fill="var(--ambar)" /><rect x="19.5" y="22" width="7" height="4" rx="1" fill="var(--azul)" /></svg>,
  floyd: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M3 22 H12" stroke="var(--fg)" strokeWidth="2" /><circle cx="19" cy="15" r="8" fill="none" stroke="var(--fg)" strokeWidth="2" /><circle cx="3" cy="22" r="2.5" fill="var(--edif-2)" /><circle cx="12" cy="20" r="3" fill="var(--verde)" /><circle cx="25" cy="9" r="3" fill="var(--coral)" /></svg>,
  shunting: <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M2 8 H28 M2 24 H28 M15 8 V20" stroke="var(--fg)" strokeWidth="2" fill="none" /><rect x="11" y="13" width="8" height="5" fill="var(--ambar)" /><rect x="3" y="4" width="6" height="5" fill="var(--edif-2)" /><rect x="20" y="20" width="6" height="5" fill="var(--verde)" /><text x="13" y="17.6" fontSize="6" fontWeight="800" fill="#1d2430">+</text></svg>,
};

const ENFOQUE: Record<AlgorithmId, ErrorType[]> = {
  bubble: ['decidir-intercambio', 'pareja-equivocada'], insertion: ['insertar-clave'], binary: ['buscar-mitad'], dfs: ['visitar-profundidad'], merge: ['fusionar'], quick: ['elegir-pivote'], bst: ['insertar-bst'], bfs: ['visitar-nodo'], dijkstra: ['visitar-nodo'],
  heap: ['hundir-heap'], hash: ['sondeo-lineal'], traversal: ['orden-recorrido'], avl: ['rotacion-avl'], quadtree: ['rango-quadtree'], hanoi: ['mover-disco'], floyd: ['detectar-ciclo'], shunting: ['precedencia'],
};

/** Formulario de "Usar mis datos" de cada algoritmo: ejemplo, ayuda y campo extra. */
const FORM: Partial<Record<AlgorithmId, { datos: string; ayuda: string; extra?: string; extraValor?: string; extraAyuda?: string; multilinea?: boolean }>> = {
  binary: { datos: '4, 9, 15, 21, 30, 38, 47', ayuda: 'Escribe entre 2 y 12 números y el valor que quieres buscar. Se ordenan solos, porque la búsqueda binaria necesita la avenida ordenada.', extra: 'Valor a buscar', extraValor: '30' },
  bst: { datos: '50, 30, 70, 20, 40', ayuda: 'Escribe entre 2 y 12 números: se insertan en ese orden.' },
  heap: { datos: '4, 10, 3, 5, 1', ayuda: 'Escribe entre 2 y 12 números separados por comas o espacios.' },
  hash: { datos: '10, 22, 31, 4, 15', ayuda: 'Escribe las claves (enteros distintos) y el tamaño de la tabla.', extra: 'Tamaño de la tabla (m)', extraValor: '7' },
  traversal: { datos: '50, 30, 70, 20, 40, 60', ayuda: 'Escribe los valores (distintos) que forman el árbol, en el orden en que se insertan.', extra: 'Recorrido (preorden, inorden o postorden)', extraValor: 'inorden' },
  avl: { datos: '10, 20, 30, 40, 50', ayuda: 'Escribe los valores (distintos) en el orden en que se insertan en el AVL.' },
  quadtree: { datos: 'Biblioteca 40 80\nComedor 65 70\nPab. Central 38 42\nCTIC 90 48', ayuda: 'Escribe un lugar por línea: nombre, x y y (de 0 a 100).', extra: 'Zona de búsqueda: x0 y0 x1 y1', extraValor: '30 35 75 85', multilinea: true },
  hanoi: { datos: '3', ayuda: 'Escribe cuántos pisos tiene la torre (de 1 a 6).' },
  floyd: { datos: '6', ayuda: 'Escribe cuántas cuadras tiene la avenida (de 2 a 12) y, si quieres un ciclo, a qué cuadra regresa la última.', extra: 'La última cuadra regresa a la n.º (vacío = sin ciclo)', extraValor: '3' },
  shunting: { datos: '(2 + 3) * 4 - 6 / 2', ayuda: 'Escribe una expresión con números, + - * / ^ y paréntesis.' },
};

const NIVEL = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' };

/** P04 · Catálogo: algoritmos, variantes de la IA y ejercicios con datos propios. */
export function Catalogo({ algoritmo }: { algoritmo?: string }) {
  const { profile } = useStore();
  const { startPractice } = useNav();
  const [examen, setExamen] = useState(false);
  const [cargando, setCargando] = useState<AlgorithmId | null>(null);
  const [propio, setPropio] = useState<AlgorithmId | null>(null);
  if (!profile) return null;

  const variante = async (alg: AlgorithmId) => {
    setCargando(alg);
    const weak = ENFOQUE[alg].filter((e) => (profile.errores[e] ?? 0) > 0);
    const r = await llm.variant({ algorithm: alg, level: profile.nivel, weakSpots: weak });
    setCargando(null);
    startPractice({ ...r.exercise, metafora: `${r.exercise.metafora} (Creado por: ${providerLabel(r.provider)}.)` }, examen);
  };

  const destacado = algoritmo && ALGORITHMS.includes(algoritmo as AlgorithmId) ? (algoritmo as AlgorithmId) : null;

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.7rem,3.4vw,2.5rem)' }}>Elige un barrio de la ciudad</h1>
          <p className="tenue">{ALGORITHMS.length} algoritmos, cada uno con su escena urbana. Practica con el catálogo, con una variante hecha para ti o con los datos de tu propia práctica.</p>
        </div>
        <label className="interruptor tarjeta" style={{ padding: '6px 14px', gap: 14 }}>
          <span><b>Modo examen</b><br /><span className="tenue" style={{ fontSize: '.85rem' }}>Sin pistas ni retrocesos, con nota vigesimal</span></span>
          <input type="checkbox" checked={examen} onChange={(e) => setExamen(e.target.checked)} />
        </label>
      </div>

      <nav className="familias" aria-label="Familias de algoritmos">
        {FAMILIAS.map((f) => <a key={f.titulo} href={`#fam-${f.titulo}`} onClick={(e) => { e.preventDefault(); document.getElementById(`fam-${f.titulo}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{f.titulo} <span className="tenue">({f.algoritmos.length})</span></a>)}
      </nav>
      {FAMILIAS.map((f) => (
      <section key={f.titulo} id={`fam-${f.titulo}`} className="familia" aria-labelledby={`h-${f.titulo}`}>
      <h2 id={`h-${f.titulo}`} className="familia-titulo">{f.titulo}</h2>
      <div className="rejilla">
        {(destacado && f.algoritmos.includes(destacado) ? [destacado, ...f.algoritmos.filter((x) => x !== destacado)] : f.algoritmos).map((alg) => {
          const eng = ENGINES[alg];
          const prog = profile.progreso[alg];
          return (
            <section key={alg} className="tarjeta alg-card" aria-labelledby={`t-${alg}`} style={alg === algoritmo ? { borderColor: 'var(--verde)' } : undefined}>
              <header>
                <div className="alg-ico">{ICONO[alg]}</div>
                <div>
                  <h3 id={`t-${alg}`} style={{ fontSize: '1.2rem', margin: 0 }}>{NOMBRES[alg]}</h3>
                  <div className="tenue" style={{ fontSize: '.85rem' }}>{prog ? `${prog.completados} completados · dominio ${Math.round(prog.dominio * 100)} %` : 'Sin practicar todavía'}</div>
                </div>
              </header>
              <p style={{ fontSize: '.95rem' }}>{eng.escena}</p>
              {prog && <Bar value={prog.dominio} label={`Dominio de ${NOMBRES[alg]}`} />}
              <div className="ejercicios">
                {exercisesFor(alg).map((ex) => (
                  <button key={ex.id} className="ejercicio-btn" onClick={() => startPractice(ex, examen)}>
                    <span><b>{ex.titulo}</b>{ex.titulo.includes('UNI') && <span className="chip" style={{ marginLeft: 6 }}>campus</span>}</span>
                    <span className="chip">{NIVEL[ex.nivel]}</span>
                  </button>
                ))}
              </div>
              <div className="fila">
                <button className="btn chico prim" onClick={() => variante(alg)} disabled={cargando !== null}>{cargando === alg ? 'Creando…' : 'Variante para mí'}</button>
                <button className="btn chico" onClick={() => setPropio(alg)}>Usar mis datos</button>
              </div>
            </section>
          );
        })}
      </div>
      </section>
      ))}
      {propio && <DatosPropios alg={propio} onClose={() => setPropio(null)} onStart={(ex) => startPractice(ex, examen)} />}
    </>
  );
}

function DatosPropios({ alg, onClose, onStart }: { alg: AlgorithmId; onClose: () => void; onStart: (ex: ReturnType<typeof parseCustom>['exercise'] & object) => void }) {
  const grafo = ES_GRAFO(alg);
  const f = FORM[alg] ?? { datos: '9, 4, 7, 1, 8', ayuda: 'Escribe entre 2 y 12 números separados por comas o espacios, por ejemplo los de tu práctica.' };
  const [texto, setTexto] = useState(grafo ? (alg === 'dijkstra' ? 'A B 4\nA C 2\nC B 1\nB D 5\nC D 8' : 'A B\nA C\nB D\nC D\nD E') : f.datos);
  const [inicio, setInicio] = useState(grafo ? 'A' : f.extraValor ?? '');
  const [destino, setDestino] = useState('');
  const [error, setError] = useState('');
  const ok = () => {
    const r = parseCustom(alg, texto, inicio, destino);
    if (!r.ok || !r.exercise) return setError(r.error ?? 'Datos no válidos');
    onStart(r.exercise);
  };
  const corto = !grafo && !f.multilinea && !texto.includes('\n');
  return (
    <Dialog titulo={`Tus datos · ${NOMBRES[alg]}`} onClose={onClose}>
      <p className="tenue" style={{ marginBottom: 10 }}>
        {grafo ? `Escribe un tramo por línea: “A B${alg === 'dijkstra' ? ' 4' : ''}”. Si los nombres tienen espacios usa guion: “Puerta 3 - Biblioteca${alg === 'dijkstra' ? ' : 4' : ''}”.` : f.ayuda}
      </p>
      <label className="campo">
        Datos
        {corto
          ? <input className="input" value={texto} onChange={(e) => { setTexto(e.target.value); setError(''); }} />
          : <textarea className="input" value={texto} onChange={(e) => { setTexto(e.target.value); setError(''); }} />}
      </label>
      {!grafo && f.extra && (
        <label className="campo" style={{ marginTop: 10 }}>{f.extra}<input className="input" value={inicio} onChange={(e) => { setInicio(e.target.value); setError(''); }} /></label>
      )}
      {grafo && (
        <div className="fila" style={{ marginTop: 10 }}>
          <label className="campo" style={{ flex: 1 }}>Estación de inicio<input className="input" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
          <label className="campo" style={{ flex: 1 }}>Destino (opcional)<input className="input" value={destino} onChange={(e) => setDestino(e.target.value)} /></label>
        </div>
      )}
      {error && <p role="alert" style={{ color: 'var(--coral)', marginTop: 8 }}>{error}</p>}
      <div className="fila" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn prim" onClick={ok}>Construir mi ciudad</button>
      </div>
    </Dialog>
  );
}

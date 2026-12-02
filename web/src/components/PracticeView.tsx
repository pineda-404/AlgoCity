import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Exercise } from '@shared/types';
import { ES_GRAFO, etiquetaNodo, type GraphState, type TraversalState } from '@shared/engines';
import { useNarrow } from '../city/useNarrow';
import { GuiaInicial, guiaVista } from './GuiaInicial';
import { Scene } from '../city/Scene';
import { CommandBar } from './CommandBar';
import { Bar, Dialog, HelpDialog, Toast, fmtTiempo } from './ui';
import { usePractice, type CoopBridge, type PracticeResult, type ProgressReport } from '../practice/usePractice';

const BOTONES: Record<string, { label: string; atajo: string; key: string }> = {
  swap: { label: 'Intercambia', atajo: 'I', key: 'i' },
  skip: { label: 'Avanza', atajo: 'A', key: 'a' },
  left: { label: '← Izquierda', atajo: '←', key: 'ArrowLeft' },
  right: { label: 'Derecha →', atajo: '→', key: 'ArrowRight' },
  found: { label: '✓ Encontrado', atajo: 'E', key: 'e' },
};

/** Pantalla de ejecución guiada (P05): ciudad, asistente, pseudocódigo y mando. */
export function PracticeView({ exercise, examen, coop, onProgress, onFinish, extraPanel }: {
  exercise: Exercise;
  examen: boolean;
  coop?: CoopBridge;
  onProgress?: (p: ProgressReport) => void;
  onFinish?: (r: PracticeResult) => void;
  extraPanel?: ReactNode;
}) {
  const p = usePractice({ exercise, examen, coop, onProgress, onFinish });
  const { eng, state, stats } = p;
  const grafo = ES_GRAFO(exercise.algoritmo);
  const angosto = useNarrow(980);
  const [guia, setGuia] = useState(() => !guiaVista());
  const ultimo = [...p.msgs].reverse().find((m) => m.kind !== 'tu' && m.kind !== 'pensando');
  // Baja al último mensaje solo cuando cambia la lista (antes se hacía en cada render y forzaba
  // un recálculo de diseño de toda la página: Lighthouse lo marcaba como "forced reflow").
  const mensajesRef = useRef<HTMLDivElement>(null);
  const ultimoMsg = p.msgs[p.msgs.length - 1];
  useEffect(() => {
    const el = mensajesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [p.msgs.length, ultimoMsg?.text]);
  const arbol = exercise.algoritmo === 'traversal';
  const ops = eng.opciones?.(state) ?? null;
  const pendientes = grafo
    ? (state as GraphState).nodes.filter((n) => !(state as GraphState).order.includes(n))
    : arbol
      ? (() => {
          const t = state as TraversalState;
          const ya = new Set(t.orden.slice(0, t.k));
          return t.nodes.map((_, i) => i).filter((i) => !ya.has(i)).sort((a, b) => t.nodes[a].v - t.nodes[b].v).map((i) => etiquetaNodo(t, i));
        })()
      : [];
  const clicMapa = grafo || arbol;
  const bloqueado = !!coop && !coop.miTurno;

  // Atajos de teclado (RF-05)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable], [role="dialog"]') || e.ctrlKey || e.metaKey || e.altKey) return;
      const opcion = ops?.find((o) => o.atajo === e.key);
      if (opcion) {
        e.preventDefault();
        return p.run({ type: 'action', action: opcion.action }, 'teclado');
      }
      const accion = eng.acciones.find((a) => BOTONES[a] && (e.key === BOTONES[a].key || e.key === BOTONES[a].key.toUpperCase()));
      if (accion) {
        e.preventDefault();
        return p.run({ type: 'action', action: { kind: accion } as never }, 'teclado');
      }
      const mapa: Record<string, () => void> = {
        z: () => p.run({ type: 'undo', steps: 1 }, 'teclado'),
        p: () => p.run({ type: 'hint' }, 'teclado'),
        r: () => p.run({ type: 'repeat' }, 'teclado'),
        '?': () => p.setHelpOpen(true),
      };
      const f = mapa[e.key.toLowerCase()];
      if (f) {
        e.preventDefault();
        f();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [eng, p, ops]);

  const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const sugerencias = [
    ...(ops
      ? ops.slice(0, 3).map((o) => mayus(o.alias[0] ?? o.label))
      : eng.acciones.flatMap((a) => ({ swap: ['Intercambia'], skip: ['Avanza'], left: ['Izquierda'], right: ['Derecha'], found: ['Encontrado'], visit: pendientes.length ? [`Visita ${pendientes[0]}`] : [], pick: [] }[a] ?? []))),
    ...(examen ? [] : ['Retrocede el tiempo', 'Dame una pista', '¿Por qué?']),
    '¿Qué puedo decir?',
  ];

  return (
    <div className="practica">
      <section aria-labelledby="titulo-ej">
        <div className="titulo-ej">
          <h1 id="titulo-ej">{exercise.titulo}</h1>
          <span className="chip">{eng.nombre}</span>
          {examen && <span className="chip coral">Modo examen · {fmtTiempo(p.segundos)}</span>}
          {exercise.origen === 'llm' && <span className="chip verde">Variante de la IA</span>}
          {exercise.origen === 'generador' && <span className="chip verde">Variante para ti</span>}
          {exercise.origen === 'propio' && <span className="chip ambar">Tus datos</span>}
        </div>
        <p className="tenue" style={{ marginBottom: 10 }}>{eng.escena}</p>

        <div className="lienzo">
          <Scene ex={exercise} state={state} jam={!!p.jam} jamNode={p.jam?.node} onVisit={clicMapa && !bloqueado ? (n) => p.run({ type: 'action', action: { kind: 'visit', node: n } }, 'boton') : undefined} />
          <div className="lienzo-pie">
            {!examen && <button className="btn chico" onClick={() => p.run({ type: 'undo', steps: 1 }, 'boton')} disabled={bloqueado || (!!coop && !coop.puedeDeshacer)}>⟲ Retroceder <kbd>Z</kbd></button>}
            {!examen && <button className="btn chico" onClick={() => p.run({ type: 'hint' }, 'boton')} disabled={p.done}>Pista <kbd>P</kbd></button>}
            {!coop && <button className="btn chico fantasma" onClick={() => p.run({ type: 'restart' }, 'boton')}>Reiniciar</button>}
            <button className="btn chico fantasma" onClick={() => p.setHelpOpen(true)}>¿Qué puedo decir? <kbd>?</kbd></button>
            <button className="btn chico fantasma" onClick={() => setGuia(true)}>Guía rápida</button>
            <span className="der tenue num" aria-live="off">{p.progreso !== null ? `Paso ${stats.pasos} de ${p.total}` : ''}</span>
          </div>
        </div>

        <p className="pregunta" aria-live="polite">{p.done ? eng.final(state) : bloqueado ? `Turno de ${coop!.turnoDe}. ${eng.intro(state)}` : eng.intro(state)}</p>
        {/* En celular el panel del asistente queda abajo: se muestra aquí su último mensaje. */}
        {/* Antes del primer mensaje se reserva el mismo bloque con la bienvenida: evita el salto de diseño (CLS). */}
        {angosto && (
          <div className={`msg ${ultimo?.kind ?? 'info'} ultimo-msg`} aria-hidden="true">
            <small>{ultimo?.who ?? 'Arquitecto Jefe'}</small>{ultimo?.text ?? `${exercise.titulo}. ${exercise.metafora} ${eng.intro(state)}`}
          </div>
        )}

        {!p.done && (
          <div className="acciones-alg" role="group" aria-label="Acciones del algoritmo">
            {ops
              ? ops.map((o) => (
                  <button key={o.label} className="btn ambar" disabled={bloqueado} onClick={() => p.run({ type: 'action', action: o.action }, 'boton')}>
                    {o.label} {o.atajo && <kbd>{o.atajo}</kbd>}
                  </button>
                ))
              : eng.acciones.filter((a) => BOTONES[a]).map((a) => (
                  <button key={a} className="btn ambar" disabled={bloqueado} onClick={() => p.run({ type: 'action', action: { kind: a } as never }, 'boton')}>
                    {BOTONES[a].label} <kbd>{BOTONES[a].atajo}</kbd>
                  </button>
                ))}
            {arbol && (
              <div className="nodos-btns" role="group" aria-label="Cruce a visitar">
                <span className="tenue">Visitar cruce (o clic en el árbol):</span>
                {pendientes.map((n) => (
                  <button key={n} className="btn chico" disabled={bloqueado} onClick={() => p.run({ type: 'action', action: { kind: 'visit', node: n } }, 'boton')}>{n}</button>
                ))}
              </div>
            )}
            {grafo && (
              <label className="campo" style={{ flex: '1 1 260px' }}>
                <span className="sr-only">Estación a visitar</span>
                <select className="input" value="" disabled={bloqueado} onChange={(e) => e.target.value && p.run({ type: 'action', action: { kind: 'visit', node: e.target.value } }, 'boton')}>
                  <option value="">Visitar estación… (o haz clic en el mapa)</option>
                  {pendientes.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
            )}
            {coop && (
              coop.miTurno
                ? <button className="btn" onClick={() => coop.turno('ceder')}>Ceder turno</button>
                : <button className="btn prim" onClick={() => coop.turno('pedir')}>Pedir turno</button>
            )}
          </div>
        )}

        <CommandBar onInput={p.input} sugerencias={sugerencias} disabled={p.done && !coop}
          onSugerencia={(s) => p.input([{ text: s, confidence: 1 }], 'texto')} />
      </section>

      <aside aria-label="Asistente y estado">
        <div className="panel">
          <div className="asistente-cab">
            <div className={`avatar ${p.tono}`} aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24"><path fill="#fff" d="M4 11h16v2H4zM7 6h10l1 4H6zM8 14h8v5H8z" /></svg>
            </div>
            <div>
              <div className="etiqueta">Arquitecto Jefe</div>
              <div className="tenue" style={{ fontSize: '.85rem' }}>Tono {p.tono === 'calmo' ? 'calmado' : p.tono === 'entusiasta' ? 'entusiasta' : 'neutral'}</div>
            </div>
          </div>
          <div className="mensajes" role="log" aria-live="polite" aria-label="Mensajes del asistente" ref={mensajesRef}>
            {p.msgs.map((m) => (
              <div key={m.id} className={`msg ${m.kind}`}>
                <small>{m.who}</small>
                {m.kind === 'pensando' ? <span className="pensando" aria-label="Pensando"><i /><i /><i /></span> : m.text}
              </div>
            ))}
          </div>
        </div>

        <details className="panel plegable" open>
          <summary className="etiqueta">Plano del algoritmo</summary>
          <pre className="pseudo" aria-label="Pseudocódigo">
            {eng.pseudocodigo.map((l, k) => <div key={k} className={k === eng.line(state) ? 'on' : ''} aria-current={k === eng.line(state) ? 'step' : undefined}>{l}</div>)}
          </pre>
        </details>

        <ReferenciaRapida acciones={ops ? ops.filter((o) => o.atajo).map((o) => ({ label: o.label, atajo: o.atajo! })) : eng.acciones.filter((a) => BOTONES[a]).map((a) => BOTONES[a])} grafo={clicMapa} examen={examen} abierta={!angosto} />

        <details className="panel plegable" open>
          <summary className="etiqueta">Estado</summary>
          <p style={{ fontSize: '.92rem', marginTop: 4 }}>{eng.describe(state)}</p>
          {p.progreso !== null && <div style={{ marginTop: 10 }}><Bar value={p.progreso} label="Progreso del ejercicio" /></div>}
          <div className="contadores num">
            <span><b>{stats.pasos}</b> pasos</span>
            <span><b>{stats.errores}</b> errores</span>
            {!examen && <span><b>{stats.pistas}</b> pistas</span>}
            <span><b>{fmtTiempo(p.segundos)}</b></span>
          </div>
        </details>
        {extraPanel}
      </aside>

      {guia && !p.helpOpen && <GuiaInicial algoritmo={eng.nombre} grafo={grafo} onClose={() => setGuia(false)} />}
      {p.helpOpen && <HelpDialog acciones={ops ? eng.acciones.filter((a) => a !== 'left' && a !== 'right') : eng.acciones} nodo={pendientes[0]} opciones={ops} onClose={() => p.setHelpOpen(false)} />}
      {p.confirm && (
        <Dialog titulo="¿Quisiste decir esto?" onClose={() => p.confirmar(false)}>
          <p style={{ fontSize: '1.2rem', marginBottom: 16 }}>“{p.confirm.text}”</p>
          <div className="fila">
            <button className="btn prim" onClick={() => p.confirmar(true)}>Sí, hazlo</button>
            <button className="btn" onClick={() => p.confirmar(false)}>No</button>
          </div>
        </Dialog>
      )}
      {p.calmOffer && (
        <Toast>
          ¿Activo el modo calma? (colores suaves, voz pausada)
          <button className="btn chico ambar" onClick={p.acceptCalm}>Sí</button>
          <button className="btn chico" style={{ color: '#fff', borderColor: '#fff', background: 'transparent' }} onClick={() => p.setCalmOffer(false)}>No, gracias</button>
        </Toast>
      )}
    </div>
  );
}

/**
 * Referencia rápida persistente de atajos y comandos (Lab 13, recomendación 2:
 * reducir el esfuerzo para encontrar la información, ítems 10 y 12 del PSSUQ).
 */
function ReferenciaRapida({ acciones, grafo, examen, abierta }: { acciones: { label: string; atajo: string }[]; grafo: boolean; examen: boolean; abierta: boolean }) {
  const filas: [string, string][] = [
    ...acciones.map((a): [string, string] => [a.atajo, a.label.replace(/[←→✓]\s?|\s?[←→]/g, '').trim()]),
    ...(grafo ? [['Clic', 'Visitar el nodo del mapa'] as [string, string]] : []),
    ...(examen ? [] : [['Z', 'Retroceder el tiempo'], ['P', 'Pedir una pista']] as [string, string][]),
    ['R', 'Repetir lo último'],
    ['S', 'Parar la voz'],
    ['M', 'Hablar por micrófono'],
    ['?', 'Ver todo lo que puedo decir'],
  ];
  return (
    <details className="panel plegable" open={abierta}>
      <summary className="etiqueta">Atajos y comandos</summary>
      <ul className="ref-rapida">
        {filas.map(([k, t]) => <li key={k + t}><kbd>{k}</kbd><span>{t}</span></li>)}
      </ul>
      <p className="tenue" style={{ fontSize: '.85rem', marginTop: 6 }}>Por voz di lo mismo: “intercambia”, “dame una pista”, “¿por qué?”, “para”.</p>
    </details>
  );
}

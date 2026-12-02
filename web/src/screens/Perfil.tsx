import { useState } from 'react';
import { BADGES, urbanistTitle } from '@shared/profile';
import { ERROR_LABEL, NOMBRES } from '@shared/exercises';
import { ALGORITHMS, type ErrorType } from '@shared/types';
import { useNav } from '../App';
import { useStore } from '../state/store';
import { Bar, Dialog, MOODS, fmtTiempo } from '../components/ui';
import { CambiarClave, CerrarSesion, EstadoGuardado, FormCuenta } from '../components/Sesion';
import { borrarCuenta, leerToken } from '../state/sync';

/** P10 · Mi perfil: progreso, errores, emociones, historial y control de mis datos (RF-13, RF-20). */
export function Perfil() {
  const { profile, update, guardarAhora, sync, conSesion, salir: salirStore } = useStore();
  const { go } = useNav();
  const [borrar, setBorrar] = useState(false);
  const [salir, setSalir] = useState(false);
  const [clave, setClave] = useState(false);
  const [errorBorrar, setErrorBorrar] = useState('');
  const [nombre, setNombre] = useState(profile?.nombre ?? '');
  if (!profile) return null;

  const errores = (Object.entries(profile.errores) as [ErrorType, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const maxErr = Math.max(1, ...errores.map(([, v]) => v));
  const descargar = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `algocity-mis-datos-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const icono = (m: string) => MOODS.find((x) => x.id === m)?.icono ?? '';

  return (
    <>
      <div className="fila" style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.7rem,3.4vw,2.5rem)' }}>Mi perfil</h1>
          <p className="tenue">{urbanistTitle(profile)} · nivel {profile.nivel} · ritmo promedio {profile.ritmo.segPorPaso ? `${profile.ritmo.segPorPaso.toFixed(1)} s por paso` : 'por medir'}</p>
        </div>
        <button className="btn" onClick={() => go('preferencias')}>Preferencias y accesibilidad</button>
      </div>

      <div className="dos">
        <div className="pila">
          <section className="tarjeta" aria-labelledby="t-prog">
            <h2 id="t-prog">Dominio por algoritmo</h2>
            <div className="barras" style={{ marginTop: 8 }}>
              {ALGORITHMS.map((a) => {
                const p = profile.progreso[a];
                return (
                  <div key={a} className="b">
                    <span>{NOMBRES[a]}</span>
                    <Bar value={p?.dominio ?? 0} label={`Dominio de ${NOMBRES[a]}`} />
                    <span className="num tenue" style={{ fontSize: '.85rem' }}>{p ? `${Math.round(p.dominio * 100)} % · ${p.completados}✓` : '—'}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="tarjeta" aria-labelledby="t-err">
            <h2 id="t-err">En qué me equivoco</h2>
            {errores.length === 0 ? <p className="vacio">Sin errores registrados.</p> : (
              <div className="barras" style={{ marginTop: 8 }}>
                {errores.map(([k, v]) => (
                  <div key={k} className="b"><span>{ERROR_LABEL[k]}</span><Bar value={v / maxErr} label={ERROR_LABEL[k]} /><b className="num">{v}</b></div>
                ))}
              </div>
            )}
          </section>

          <section className="tarjeta" aria-labelledby="t-hist">
            <h2 id="t-hist">Historial</h2>
            {profile.sesiones.length === 0 ? <p className="vacio">Aún no completas ejercicios.</p> : (
              <div className="desplaza">
                <table className="tabla">
                  <thead><tr><th>Fecha</th><th>Ejercicio</th><th>Errores</th><th>Pistas</th><th>Tiempo</th><th>Ánimo</th></tr></thead>
                  <tbody>
                    {[...profile.sesiones].reverse().slice(0, 15).map((s) => (
                      <tr key={s.id}>
                        <td className="num">{new Date(s.fecha).toLocaleDateString('es-PE')}</td>
                        <td>{s.titulo}{s.examen ? <span className="chip" style={{ marginLeft: 6 }}>examen {s.nota}/20</span> : null}<div className="tenue" style={{ fontSize: '.8rem' }}>{NOMBRES[s.algoritmo]}</div></td>
                        <td className="num">{s.errores}</td>
                        <td className="num">{s.pistas}</td>
                        <td className="num">{fmtTiempo(s.duracionSeg)}</td>
                        <td aria-label={`Inicio ${s.animoInicio}, fin ${s.animoFin ?? 'sin registrar'}`}>{icono(s.animoInicio)} → {s.animoFin ? icono(s.animoFin) : '·'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="pila">
          <section className="tarjeta" aria-labelledby="t-cuenta">
            <h2 id="t-cuenta">Mi cuenta</h2>
            {profile.simulado ? (
              <p className="tenue" style={{ fontSize: '.92rem' }}>Perfil simulado de demostración: no se guarda en el servidor.</p>
            ) : !conSesion ? (
              <>
                <p style={{ fontSize: '.95rem', marginBottom: 8 }}>Este perfil solo está en este dispositivo. <b>Crea una cuenta</b> para guardar tu progreso y entrar desde cualquier equipo.</p>
                <FormCuenta modo="crear" perfilActual={profile} onListo={() => undefined} />
              </>
            ) : sync.estado === 'vencida' ? (
              <>
                <p style={{ fontSize: '.95rem', marginBottom: 8 }}>Tu sesión venció. Vuelve a escribir tu contraseña para seguir guardando; no se pierde lo que hiciste en este dispositivo.</p>
                <FormCuenta modo="entrar" usuarioFijo={profile.usuario} onListo={() => undefined} />
              </>
            ) : (
              <p style={{ fontSize: '.95rem', marginBottom: 6 }}>Usuario: <b className="mono">{profile.usuario}</b></p>
            )}
            <EstadoGuardado />
            <div className="fila">
              {conSesion && !profile.simulado && <button className="btn chico" onClick={() => void guardarAhora()} disabled={sync.estado === 'guardando'}>Guardar ahora</button>}
              {conSesion && !profile.simulado && <button className="btn chico" onClick={() => setClave(true)}>Cambiar contraseña</button>}
              <button className="btn chico peligro" onClick={() => setSalir(true)}>Cerrar sesión</button>
            </div>
          </section>

          <section className="tarjeta" aria-labelledby="t-yo">
            <h2 id="t-yo">Mis datos</h2>
            <label className="campo">Nombre
              <div className="fila">
                <input className="input" style={{ flex: 1 }} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} />
                <button className="btn chico" disabled={!nombre.trim() || nombre === profile.nombre} onClick={() => update((p) => ({ ...p, nombre: nombre.trim() }))}>Guardar</button>
              </div>
            </label>
            <p className="tenue" style={{ fontSize: '.9rem', margin: '10px 0' }}>Tu perfil se guarda en este dispositivo y en la base de datos de AlgoCity. Nunca guardamos tu voz: solo el texto de los comandos.</p>
            <div className="fila">
              <button className="btn chico" onClick={descargar}>Descargar mis datos (JSON)</button>
              <button className="btn chico peligro" onClick={() => setBorrar(true)}>Borrar mis datos</button>
            </div>
          </section>

          <section className="tarjeta" aria-labelledby="t-animo">
            <h2 id="t-animo">Cómo me he sentido</h2>
            {profile.animo.historial.length === 0 ? <p className="vacio">Sin registros todavía.</p> : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
                {[...profile.animo.historial].reverse().slice(0, 8).map((m, k) => (
                  <li key={k} className="fila" style={{ gap: 8 }}>
                    <span aria-hidden="true">{icono(m.animo)}</span>
                    <span><b>{MOODS.find((x) => x.id === m.animo)?.label}</b> <span className="tenue">· {m.fuente === 'inferido' ? 'inferido por la app' : 'lo dijiste tú'} · {m.contexto}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="tarjeta" aria-labelledby="t-ins">
            <h2 id="t-ins">Insignias</h2>
            <div className="pila">
              {Object.entries(BADGES).map(([k, b]) => {
                const tiene = profile.insignias.includes(k);
                return (
                  <div key={k} className={`insignia${tiene ? '' : ' bloqueada'}`}>
                    <span className="icono" aria-hidden="true">{tiene ? '★' : '?'}</span>
                    <div><b>{b.nombre}</b><span className="sr-only">{tiene ? ' (obtenida)' : ' (por obtener)'}</span><div className="tenue" style={{ fontSize: '.88rem' }}>{b.desc}</div></div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {salir && <CerrarSesion onClose={() => setSalir(false)} onSalir={() => go('bienvenida')} />}
      {clave && <CambiarClave onClose={() => setClave(false)} />}
      {borrar && (
        <Dialog titulo="¿Borrar todos tus datos?" onClose={() => setBorrar(false)}>
          <p style={{ marginBottom: 16 }}>Se eliminarán tu cuenta, tu perfil, tu historial, tus insignias y tus preferencias de este dispositivo y del servidor. No se puede deshacer. Te recomendamos descargar tus datos antes.</p>
          {errorBorrar && <p role="alert" style={{ color: 'var(--coral)', marginBottom: 12 }}>{errorBorrar}</p>}
          <div className="fila" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setBorrar(false)}>Cancelar</button>
            <button className="btn peligro" onClick={async () => {
              const t = leerToken();
              if (t && !profile.simulado) {
                try {
                  await borrarCuenta(t);
                } catch (err) {
                  return setErrorBorrar(`No se pudo borrar tu cuenta del servidor: ${(err as Error).message}`);
                }
              }
              await salirStore();
              go('bienvenida');
            }}>Sí, borrar todo</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

import { useState } from 'react';
import { useStore } from '../state/store';
import type { EstadoSync } from '../state/sync';
import { tts } from '../voice/voice';
import { Dialog } from './ui';

/** Texto corto del estado de la copia en el servidor. */
export function textoSync(s: EstadoSync): string {
  switch (s.estado) {
    case 'local': return 'Perfil simulado: no se guarda en el servidor';
    case 'pendiente': return 'Cambios por guardar…';
    case 'guardando': return 'Guardando en el servidor…';
    case 'guardado': return `Guardado en el servidor a las ${new Date(s.cuando).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
    case 'error': return `No se pudo guardar: ${s.mensaje}`;
  }
}

export function EstadoGuardado() {
  const { sync } = useStore();
  const ok = sync.estado === 'guardado' || sync.estado === 'local';
  return (
    <p className={`estado-guardado ${sync.estado}`} role="status">
      <span className={`punto ${ok ? 'on' : sync.estado === 'error' ? 'off' : 'espera'}`} aria-hidden="true" />
      {textoSync(sync)}
    </p>
  );
}

/**
 * Cerrar sesión: primero sube los cambios pendientes a la base de datos y recuerda el código
 * personal para volver a entrar; luego borra el perfil de este dispositivo.
 */
export function CerrarSesion({ onClose, onSalir }: { onClose: () => void; onSalir: () => void }) {
  const { profile, sync, guardarAhora, setProfile } = useStore();
  const [estado, setEstado] = useState<'pregunta' | 'guardando' | 'fallo' | 'listo'>('pregunta');
  if (!profile) return null;
  const simulado = !!profile.simulado;

  const salir = () => {
    tts.cancel();
    try {
      sessionStorage.removeItem('algocity.sesion.practica');
      sessionStorage.removeItem('algocity.sesion.resultado');
    } catch {
      /* sin almacenamiento */
    }
    setProfile(null);
    onSalir();
  };

  const confirmar = async () => {
    if (simulado) return salir();
    const teniaCodigo = !!profile.codigo;
    setEstado('guardando');
    const ok = await guardarAhora();
    if (!ok) return setEstado('fallo');
    // Si el código se acaba de asignar, se muestra antes de salir para que el estudiante lo anote.
    if (teniaCodigo) salir();
    else setEstado('listo');
  };

  return (
    <Dialog titulo="¿Cerrar sesión?" onClose={onClose}>
      {simulado ? (
        <p style={{ marginBottom: 14 }}>Estás usando un perfil simulado de demostración: al salir se descartan los cambios de esta prueba.</p>
      ) : estado === 'listo' ? (
        <>
          <p style={{ marginBottom: 10 }}>Tu progreso quedó guardado. Este es tu código personal para volver a entrar:</p>
          <p className="codigo-personal">{profile.codigo}</p>
          <p className="tenue" style={{ fontSize: '.9rem', margin: '8px 0 14px' }}>Anótalo antes de salir.</p>
        </>
      ) : estado === 'fallo' ? (
        <p role="alert" style={{ marginBottom: 14, color: 'var(--coral)' }}>
          {sync.estado === 'error' ? sync.mensaje : 'No se pudo guardar en el servidor.'} Si cierras sesión ahora, perderás el progreso que no se guardó.
        </p>
      ) : (
        <>
          <p style={{ marginBottom: 10 }}>Tu progreso se guarda en el servidor antes de salir. Para volver a entrar, en este u otro dispositivo, usa tu código personal:</p>
          <p className="codigo-personal" aria-label={`Código personal ${profile.codigo ?? 'por asignar'}`}>{profile.codigo ?? 'se asignará al guardar'}</p>
          <p className="tenue" style={{ fontSize: '.9rem', margin: '8px 0 14px' }}>Anótalo: también lo ves en Mi perfil.</p>
        </>
      )}
      <div className="fila" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose} disabled={estado === 'guardando'}>Cancelar</button>
        {estado === 'listo'
          ? <button className="btn prim" onClick={salir}>Ya lo anoté, cerrar sesión</button>
          : estado === 'fallo'
          ? <>
              <button className="btn" onClick={confirmar}>Reintentar</button>
              <button className="btn peligro" onClick={salir}>Salir sin guardar</button>
            </>
          : <button className="btn prim" onClick={confirmar} disabled={estado === 'guardando'}>{estado === 'guardando' ? 'Guardando…' : 'Guardar y cerrar sesión'}</button>}
      </div>
    </Dialog>
  );
}

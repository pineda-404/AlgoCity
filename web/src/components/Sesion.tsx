import { useId, useState } from 'react';
import { newProfile, type Profile } from '@shared/profile';
import { useStore } from '../state/store';
import { cambiarClave, crearCuenta, ErrorCuenta, iniciarSesion, leerToken, problemaClave, USUARIO_VALIDO, type EstadoSync } from '../state/sync';
import { tts } from '../voice/voice';
import { Dialog } from './ui';

/** Texto corto del estado de la copia en el servidor. */
export function textoSync(s: EstadoSync): string {
  switch (s.estado) {
    case 'local': return 'Perfil simulado: no se guarda en el servidor';
    case 'sin-cuenta': return 'Sin cuenta: tu progreso solo está en este dispositivo';
    case 'pendiente': return 'Cambios por guardar…';
    case 'guardando': return 'Guardando en el servidor…';
    case 'guardado': return `Guardado en el servidor a las ${new Date(s.cuando).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
    case 'vencida': return 'Tu sesión venció: vuelve a iniciar sesión para seguir guardando';
    case 'error': return `No se pudo guardar: ${s.mensaje}`;
  }
}

export function EstadoGuardado() {
  const { sync } = useStore();
  const ok = sync.estado === 'guardado' || sync.estado === 'local';
  const mal = sync.estado === 'error' || sync.estado === 'vencida' || sync.estado === 'sin-cuenta';
  return (
    <p className={`estado-guardado ${sync.estado}`} role="status">
      <span className={`punto ${ok ? 'on' : mal ? 'off' : 'espera'}`} aria-hidden="true" />
      {textoSync(sync)}
    </p>
  );
}

type Campo = 'nombre' | 'usuario' | 'clave' | 'confirmar' | 'general';

/**
 * Formulario de cuenta: crear cuenta (nombre, rol, usuario, contraseña y confirmación) o
 * iniciar sesión (usuario y contraseña). Valida en el cliente con las mismas reglas que el
 * servidor y marca el campo con error (aria-invalid + mensaje asociado).
 *
 * - `perfilActual`: al crear la cuenta desde un perfil que ya existe en el dispositivo, se sube
 *   ese perfil (no se pierde el progreso). Sin él, se crea un perfil nuevo.
 * - `usuarioFijo`: para volver a iniciar sesión cuando venció; conserva los cambios locales.
 */
export function FormCuenta({ modo, perfilActual, usuarioFijo, onListo }: {
  modo: 'crear' | 'entrar';
  perfilActual?: Profile;
  usuarioFijo?: string;
  onListo: (p: Profile, nueva: boolean) => void;
}) {
  const { entrar, profile } = useStore();
  const id = useId();
  const [nombre, setNombre] = useState(perfilActual?.nombre ?? '');
  const [rol, setRol] = useState<Profile['rol']>(perfilActual?.rol ?? 'estudiante');
  const [usuario, setUsuario] = useState(usuarioFijo ?? '');
  const [clave, setClave] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  const [enviando, setEnviando] = useState(false);
  const crear = modo === 'crear';

  const validar = (): Partial<Record<Campo, string>> => {
    const e: Partial<Record<Campo, string>> = {};
    const u = usuario.trim().toLowerCase();
    if (!u) e.usuario = 'Escribe tu usuario.';
    else if (crear && !USUARIO_VALIDO.test(u)) e.usuario = 'De 3 a 20 caracteres: letras minúsculas, números, punto, guion o guion bajo (sin espacios ni tildes).';
    if (!clave) e.clave = 'Escribe tu contraseña.';
    else if (crear) {
      const p = problemaClave(clave);
      if (p) e.clave = p;
      else if (clave !== confirmar) e.confirmar = 'Las contraseñas no coinciden.';
    }
    if (crear && !perfilActual && !nombre.trim()) e.nombre = 'Escribe cómo te llamamos.';
    return e;
  };

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) {
      document.getElementById(`${id}-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    setEnviando(true);
    try {
      const u = usuario.trim().toLowerCase();
      if (crear) {
        const base = perfilActual ?? newProfile(nombre, rol);
        const r = await crearCuenta(u, clave, base);
        entrar(r.token, r.perfil, r.guardado);
        onListo(r.perfil, true);
      } else {
        const r = await iniciarSesion(u, clave);
        // Sesión vencida con el mismo perfil en el dispositivo: se conservan los cambios locales y se suben.
        const local = usuarioFijo && profile && profile.id === r.perfil.id ? { ...profile, usuario: r.usuario } : null;
        entrar(r.token, local ?? r.perfil, r.guardado, !!local);
        onListo(local ?? r.perfil, false);
      }
    } catch (err) {
      const campo = err instanceof ErrorCuenta && err.campo ? (err.campo as Campo) : 'general';
      setErrores({ [campo]: (err as Error).message });
      document.getElementById(`${id}-${campo}`)?.focus();
    } finally {
      setEnviando(false);
    }
  };

  const ayuda = (c: Campo) => (errores[c] ? <span id={`${id}-${c}-error`} className="campo-error" role="alert">{errores[c]}</span> : null);
  const attrs = (c: Campo) => ({ id: `${id}-${c}`, 'aria-invalid': !!errores[c] || undefined, 'aria-describedby': errores[c] ? `${id}-${c}-error` : c === 'usuario' && crear ? `${id}-usuario-pista` : c === 'clave' && crear ? `${id}-clave-pista` : undefined });

  return (
    <form className="form-cuenta pila" onSubmit={enviar} noValidate>
      {crear && !perfilActual && (
        <>
          <label className="campo">
            ¿Cómo te llamamos?
            <input className="input" {...attrs('nombre')} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} autoComplete="given-name" />
            {ayuda('nombre')}
          </label>
          <div role="radiogroup" aria-label="Rol" className="opciones">
            {(['estudiante', 'docente'] as const).map((r) => (
              <label key={r} className="opcion">
                <input type="radio" name={`${id}-rol`} checked={rol === r} onChange={() => setRol(r)} />
                <span>{r === 'estudiante' ? 'Soy estudiante' : 'Soy docente'}</span>
              </label>
            ))}
          </div>
        </>
      )}
      <label className="campo">
        Usuario
        <input className="input" {...attrs('usuario')} value={usuario} readOnly={!!usuarioFijo}
          onChange={(e) => { setUsuario(e.target.value); setErrores((x) => ({ ...x, usuario: undefined, general: undefined })); }}
          maxLength={20} autoComplete="username" autoCapitalize="none" spellCheck={false} />
        {crear && !errores.usuario && <span id={`${id}-usuario-pista`} className="campo-pista">Por ejemplo: ana.quispe. Minúsculas, números, punto o guion.</span>}
        {ayuda('usuario')}
      </label>
      <label className="campo">
        Contraseña
        <input className="input" {...attrs('clave')} type={ver ? 'text' : 'password'} value={clave}
          onChange={(e) => { setClave(e.target.value); setErrores((x) => ({ ...x, clave: undefined, general: undefined })); }}
          maxLength={128} autoComplete={crear ? 'new-password' : 'current-password'} />
        {crear && !errores.clave && <span id={`${id}-clave-pista`} className="campo-pista">Al menos 8 caracteres, con letras y números.</span>}
        {ayuda('clave')}
      </label>
      {crear && (
        <label className="campo">
          Repite la contraseña
          <input className="input" {...attrs('confirmar')} type={ver ? 'text' : 'password'} value={confirmar}
            onChange={(e) => { setConfirmar(e.target.value); setErrores((x) => ({ ...x, confirmar: undefined })); }} maxLength={128} autoComplete="new-password" />
          {ayuda('confirmar')}
        </label>
      )}
      <label className="interruptor" style={{ justifyContent: 'flex-start' }}>
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} />
        <span>Mostrar contraseña</span>
      </label>
      {errores.general && <p id={`${id}-general`} tabIndex={-1} role="alert" className="campo-error">{errores.general}</p>}
      <div className="fila">
        <button className="btn prim" type="submit" disabled={enviando}>
          {enviando ? (crear ? 'Creando cuenta…' : 'Entrando…') : crear ? 'Crear cuenta' : 'Iniciar sesión'}
        </button>
      </div>
    </form>
  );
}

/**
 * Cerrar sesión: primero sube los cambios pendientes a la base de datos; luego invalida la
 * sesión en el servidor y borra el perfil de este dispositivo.
 */
export function CerrarSesion({ onClose, onSalir }: { onClose: () => void; onSalir: () => void }) {
  const { profile, sync, guardarAhora, salir: salirStore, conSesion } = useStore();
  const [estado, setEstado] = useState<'pregunta' | 'guardando' | 'fallo'>('pregunta');
  if (!profile) return null;
  const simulado = !!profile.simulado;
  const sinCuenta = !simulado && !conSesion;

  const salir = async () => {
    tts.cancel();
    try {
      sessionStorage.removeItem('algocity.sesion.practica');
      sessionStorage.removeItem('algocity.sesion.resultado');
    } catch {
      /* sin almacenamiento */
    }
    await salirStore();
    onSalir();
  };

  const confirmar = async () => {
    if (simulado || sinCuenta) return salir();
    setEstado('guardando');
    const ok = await guardarAhora();
    if (!ok) return setEstado('fallo');
    await salir();
  };

  return (
    <Dialog titulo="¿Cerrar sesión?" onClose={onClose}>
      {simulado ? (
        <p style={{ marginBottom: 14 }}>Estás usando un perfil simulado de demostración: al salir se descartan los cambios de esta prueba.</p>
      ) : sinCuenta ? (
        <p role="alert" style={{ marginBottom: 14, color: 'var(--coral)' }}>
          Este perfil no tiene cuenta: si cierras sesión, se borra tu progreso de este dispositivo. Para conservarlo, crea una cuenta en <b>Mi perfil → Mi cuenta</b>.
        </p>
      ) : estado === 'fallo' ? (
        <p role="alert" style={{ marginBottom: 14, color: 'var(--coral)' }}>
          {sync.estado === 'error' ? sync.mensaje : sync.estado === 'vencida' ? 'Tu sesión venció.' : 'No se pudo guardar en el servidor.'} Si cierras sesión ahora, perderás el progreso que no se guardó.
        </p>
      ) : (
        <p style={{ marginBottom: 14 }}>
          Tu progreso se guarda en el servidor antes de salir. Para volver a entrar, en este u otro dispositivo, inicia sesión con tu usuario <b>{profile.usuario}</b> y tu contraseña.
        </p>
      )}
      <div className="fila" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose} disabled={estado === 'guardando'}>Cancelar</button>
        {estado === 'fallo' ? (
          <>
            <button className="btn" onClick={confirmar}>Reintentar</button>
            <button className="btn peligro" onClick={() => void salir()}>Salir sin guardar</button>
          </>
        ) : sinCuenta ? (
          <button className="btn peligro" onClick={() => void salir()}>Salir y borrar este perfil</button>
        ) : (
          <button className="btn prim" onClick={confirmar} disabled={estado === 'guardando'}>
            {estado === 'guardando' ? 'Guardando…' : simulado ? 'Cerrar sesión' : 'Guardar y cerrar sesión'}
          </button>
        )}
      </div>
    </Dialog>
  );
}

/** Cambiar la contraseña (pide la actual). Cierra las demás sesiones abiertas de la cuenta. */
export function CambiarClave({ onClose }: { onClose: () => void }) {
  const { renovarToken } = useStore();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState<{ campo: 'actual' | 'nueva' | 'confirmar' | 'general'; msg: string } | null>(null);
  const [estado, setEstado] = useState<'form' | 'enviando' | 'listo'>('form');

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!actual) return setError({ campo: 'actual', msg: 'Escribe tu contraseña actual.' });
    const p = problemaClave(nueva);
    if (p) return setError({ campo: 'nueva', msg: p });
    if (nueva !== confirmar) return setError({ campo: 'confirmar', msg: 'Las contraseñas no coinciden.' });
    const t = leerToken();
    if (!t) return setError({ campo: 'general', msg: 'No hay una sesión iniciada.' });
    setEstado('enviando');
    try {
      const r = await cambiarClave(t, actual, nueva);
      renovarToken(r.token);
      setEstado('listo');
    } catch (err) {
      const campo = err instanceof ErrorCuenta && (err.campo === 'actual' || err.campo === 'nueva') ? err.campo : 'general';
      setError({ campo, msg: (err as Error).message });
      setEstado('form');
    }
  };

  const err = (c: 'actual' | 'nueva' | 'confirmar') => (error?.campo === c ? <span id={`cc-${c}-error`} className="campo-error" role="alert">{error.msg}</span> : null);
  const attrs = (c: 'actual' | 'nueva' | 'confirmar') => ({ 'aria-invalid': error?.campo === c || undefined, 'aria-describedby': error?.campo === c ? `cc-${c}-error` : undefined });

  return (
    <Dialog titulo="Cambiar contraseña" onClose={onClose}>
      {estado === 'listo' ? (
        <>
          <p role="status" style={{ marginBottom: 14 }}>Listo: tu contraseña cambió. Se cerraron las sesiones abiertas en otros dispositivos.</p>
          <div className="fila" style={{ justifyContent: 'flex-end' }}><button className="btn prim" onClick={onClose}>Entendido</button></div>
        </>
      ) : (
        <form className="pila" onSubmit={enviar} noValidate>
          <label className="campo">Contraseña actual
            <input className="input" type="password" value={actual} onChange={(e) => { setActual(e.target.value); setError(null); }} autoComplete="current-password" {...attrs('actual')} />
            {err('actual')}
          </label>
          <label className="campo">Contraseña nueva
            <input className="input" type="password" value={nueva} onChange={(e) => { setNueva(e.target.value); setError(null); }} autoComplete="new-password" maxLength={128} {...attrs('nueva')} />
            {err('nueva') ?? <span className="campo-pista">Al menos 8 caracteres, con letras y números.</span>}
          </label>
          <label className="campo">Repite la contraseña nueva
            <input className="input" type="password" value={confirmar} onChange={(e) => { setConfirmar(e.target.value); setError(null); }} autoComplete="new-password" maxLength={128} {...attrs('confirmar')} />
            {err('confirmar')}
          </label>
          {error?.campo === 'general' && <p role="alert" className="campo-error">{error.msg}</p>}
          <div className="fila" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" type="button" onClick={onClose}>Cancelar</button>
            <button className="btn prim" type="submit" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Guardando…' : 'Cambiar contraseña'}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

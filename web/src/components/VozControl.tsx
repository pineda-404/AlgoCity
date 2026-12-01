import { useEffect, useState } from 'react';
import { tts } from '../voice/voice';
import { useStore } from '../state/store';

/** true mientras el Arquitecto Jefe está hablando. */
export function useHablando(): boolean {
  const [h, setH] = useState(tts.hablando);
  useEffect(() => tts.subscribe(setH), []);
  return h;
}

/** Teclas que no deben dispararse mientras se escribe. */
export const escribiendo = (e: KeyboardEvent) =>
  !!(e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey;

/**
 * Control de voz global (mejora del modelo de audio):
 * - Botón flotante "Parar voz" visible solo mientras el asistente habla, en todas las pantallas.
 * - Atajo S en cualquier pantalla para cortar la narración en el acto.
 * - Botón para apagar o encender la narración sin ir a Preferencias.
 */
export function VozFlotante() {
  const hablando = useHablando();
  const { profile, update } = useStore();

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (escribiendo(e)) return;
      if (e.key === 's' || e.key === 'S') {
        if (!tts.hablando) return;
        e.preventDefault();
        tts.cancel();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  if (!hablando) return null;
  return (
    <div className="voz-flotante" role="region" aria-label="Control de la voz del asistente">
      <span className="onda" aria-hidden="true"><i /><i /><i /><i /></span>
      <span className="voz-txt">El Arquitecto Jefe está hablando</span>
      <button type="button" className="btn chico ambar" onClick={() => tts.cancel()}>
        <IconoParar /> Parar voz <kbd>S</kbd>
      </button>
      {profile && (
        <button type="button" className="btn chico voz-mute" onClick={() => { tts.cancel(); update((p) => ({ ...p, prefs: { ...p.prefs, narracion: false } })); }}>
          Silenciar siempre
        </button>
      )}
    </div>
  );
}

/** Botón dentro del mando de práctica: parar la voz o volver a activar la narración. */
export function BotonVoz() {
  const hablando = useHablando();
  const { profile, update } = useStore();
  const narracion = profile?.prefs.narracion ?? true;
  if (hablando) {
    return (
      <button type="button" className="btn chico ambar" onClick={() => tts.cancel()} aria-label="Parar la voz del asistente (S)">
        <IconoParar /> Parar voz <kbd>S</kbd>
      </button>
    );
  }
  return (
    <button type="button" className="btn chico fantasma" aria-pressed={narracion}
      onClick={() => update((p) => ({ ...p, prefs: { ...p.prefs, narracion: !narracion } }))}
      title={narracion ? 'La narración por voz está activada' : 'La narración por voz está apagada'}>
      {narracion ? <IconoAltavoz /> : <IconoMudo />} {narracion ? 'Narración: sí' : 'Narración: no'}
    </button>
  );
}

const IconoParar = () => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor" /></svg>;
const IconoAltavoz = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Z" /></svg>;
const IconoMudo = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4Zm12.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4L16.6 12Z" /></svg>;

import { useState } from 'react';
import { Dialog } from './ui';

const KEY = 'algocity.guia.v1';

/** ¿El estudiante ya vio (o cerró) la guía rápida? */
export function guiaVista(): boolean {
  try {
    return localStorage.getItem(KEY) === 'si';
  } catch {
    return false;
  }
}

function marcarVista() {
  try {
    localStorage.setItem(KEY, 'si');
  } catch {
    /* sin almacenamiento: se vuelve a mostrar la próxima vez */
  }
}

/**
 * Micro-guía opcional de 3 pasos al entrar por primera vez a una práctica
 * (Lab 13, recomendación 3: acelerar la productividad inicial, ítem 6 del PSSUQ).
 */
export function GuiaInicial({ algoritmo, grafo, onClose }: { algoritmo: string; grafo: boolean; onClose: () => void }) {
  const [paso, setPaso] = useState(0);
  const pasos = [
    {
      titulo: '1 · Mira la ciudad',
      texto: grafo
        ? `En ${algoritmo} cada estación del mapa es un nodo. Las estaciones con borde ámbar punteado son las candidatas: entre ellas está tu siguiente paso.`
        : `En ${algoritmo} cada edificio es un valor del arreglo. Los edificios con borde ámbar son los que debes comparar ahora.`,
    },
    {
      titulo: '2 · Decide como prefieras',
      texto: grafo
        ? 'Haz clic en la estación, elígela en la lista, escríbela ("visita B") o dila con el micrófono (tecla M). Todo hace lo mismo.'
        : 'Usa los botones ámbar, sus atajos de teclado, escribe el comando o dilo con el micrófono (tecla M). Todo hace lo mismo.',
    },
    {
      titulo: '3 · Si te equivocas, no pasa nada',
      texto: 'Aparece un embotellamiento con la explicación. Puedes retroceder el tiempo (Z), pedir una pista (P) o preguntar "¿por qué?". Para cortar la voz del asistente pulsa S o el botón "Parar voz".',
    },
  ];
  const cerrar = () => {
    marcarVista();
    onClose();
  };
  const p = pasos[paso];
  return (
    <Dialog titulo="Guía rápida" onClose={cerrar}>
      <div className="guia-pasos" aria-hidden="true">
        {pasos.map((_, k) => <i key={k} className={k <= paso ? 'on' : ''} />)}
      </div>
      <h3 style={{ fontSize: '1.15rem', margin: '8px 0 6px' }}>{p.titulo}</h3>
      <p aria-live="polite" style={{ fontSize: '1.02rem' }}>{p.texto}</p>
      <div className="fila" style={{ marginTop: 18, justifyContent: 'space-between' }}>
        <button className="btn fantasma" onClick={cerrar}>Saltar guía</button>
        <div className="fila">
          {paso > 0 && <button className="btn" onClick={() => setPaso(paso - 1)}>Anterior</button>}
          {paso < pasos.length - 1
            ? <button className="btn prim" onClick={() => setPaso(paso + 1)}>Siguiente</button>
            : <button className="btn prim" onClick={cerrar}>¡A practicar!</button>}
        </div>
      </div>
    </Dialog>
  );
}

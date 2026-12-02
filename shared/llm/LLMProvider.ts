/**
 * Capa de abstracción del LLM (RF-10, RF-11, RF-12, RNF-08).
 * Todos los módulos piden texto a través de esta interfaz; el proveedor se elige
 * con la variable de entorno LLM_PROVIDER y, si falla o tarda más de 3 s, se usa
 * el siguiente de la cadena (remoto → local → textos predefinidos).
 *
 * El motor de algoritmos es la fuente de verdad: el LLM recibe los hechos del paso
 * (estado, condición incumplida, pistas base) y solo los explica con el tono adecuado.
 */
import type { AlgorithmId, ErrorType, Exercise, Level, Mood } from '../types';
import { generateVariant, validateExercise } from '../exercises';
import { buildPrompt, SYSTEM_PROMPT, type PromptKind } from './prompts';

export type { AlgorithmId, ErrorType, Mood };

export interface StepEvent {
  algorithm: AlgorithmId;
  exerciseTitle: string;
  /** Estado actual en texto (engine.describe). */
  context: string;
  /** Qué debe decidir el estudiante (engine.intro). */
  question: string;
  /** Lo que hizo o dijo el estudiante. */
  userAction: string;
  correct: boolean;
  error?: ErrorType;
  /** Condición incumplida calculada por el motor (RF-08). */
  why?: string;
  /** Pistas deterministas del motor: orientación, pregunta guiada, ejemplo. */
  hints: [string, string, string];
  pseudocode: string[];
  line: number;
}

export interface LearnerProfile {
  name?: string;
  level: Level;
  mood: Mood;
  frequentErrors: Partial<Record<ErrorType, number>>;
  calmMode: boolean;
}

export interface VariantRequest {
  algorithm: AlgorithmId;
  level: Level;
  weakSpots: ErrorType[];
}

export interface SessionRecap {
  algorithm: AlgorithmId;
  exerciseTitle: string;
  steps: number;
  errors: number;
  hints: number;
  undos: number;
  seconds: number;
  errorTypes: Partial<Record<ErrorType, number>>;
  completed: boolean;
}

export interface LLMProvider {
  readonly name: string;
  /** Explica un error (o felicita un acierto) con el tono del perfil. */
  narrate(step: StepEvent, profile: LearnerProfile): Promise<string>;
  /** Pista de nivel 1 (orientación), 2 (pregunta guiada) o 3 (ejemplo resuelto). */
  hint(step: StepEvent, level: 1 | 2 | 3, profile?: LearnerProfile): Promise<string>;
  /** Nuevo ejercicio ajustado al nivel y a los errores del estudiante (RF-12). */
  variant(req: VariantRequest): Promise<Exercise>;
  /** Pregunta libre del estudiante sobre el paso actual. */
  ask(question: string, step: StepEvent | null, profile: LearnerProfile): Promise<string>;
  /** Comentario de cierre y pregunta de reflexión (RF-18). */
  reflect(recap: SessionRecap, profile: LearnerProfile): Promise<string>;
}

/** Intenta cada proveedor en orden; si uno no responde a tiempo, pasa al siguiente. */
export class FallbackProvider implements LLMProvider {
  readonly name = 'fallback';
  /** Nombre del último proveedor que respondió (para mostrarlo en la interfaz). */
  lastUsed = '';
  constructor(private providers: LLMProvider[], private opts = { timeoutMs: 3000 }) {}

  private async first<T>(call: (p: LLMProvider) => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (const p of this.providers) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const r = await Promise.race([
          call(p),
          new Promise<T>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`${p.name}: tiempo agotado`)), this.opts.timeoutMs);
          }),
        ]);
        this.lastUsed = p.name;
        return r;
      } catch (err) {
        lastError = err;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    throw lastError;
  }

  narrate(step: StepEvent, profile: LearnerProfile) { return this.first((p) => p.narrate(step, profile)); }
  hint(step: StepEvent, level: 1 | 2 | 3, profile?: LearnerProfile) { return this.first((p) => p.hint(step, level, profile)); }
  variant(req: VariantRequest) { return this.first((p) => p.variant(req)); }
  ask(question: string, step: StepEvent | null, profile: LearnerProfile) { return this.first((p) => p.ask(question, step, profile)); }
  reflect(recap: SessionRecap, profile: LearnerProfile) { return this.first((p) => p.reflect(recap, profile)); }
}

/** Proveedores que solo saben completar texto: los prompts se arman aquí, igual para todos. */
export abstract class PromptedProvider implements LLMProvider {
  abstract readonly name: string;
  protected abstract complete(system: string, user: string, json?: boolean): Promise<string>;

  private run(kind: PromptKind, data: Record<string, unknown>, json = false) {
    return this.complete(SYSTEM_PROMPT, buildPrompt(kind, data), json).then((t) => t.trim());
  }

  async narrate(step: StepEvent, profile: LearnerProfile) {
    return clean(await this.run('narrate', { step, profile }));
  }
  async hint(step: StepEvent, level: 1 | 2 | 3, profile?: LearnerProfile) {
    return clean(await this.run('hint', { step, level, profile }));
  }
  async ask(question: string, step: StepEvent | null, profile: LearnerProfile) {
    return clean(await this.run('ask', { question, step, profile }));
  }
  async reflect(recap: SessionRecap, profile: LearnerProfile) {
    return clean(await this.run('reflect', { recap, profile }));
  }
  async variant(req: VariantRequest): Promise<Exercise> {
    const raw = await this.run('variant', { req }, true);
    const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
    const ex = { ...JSON.parse(json), algoritmo: req.algorithm, nivel: req.level, id: `llm-${req.algorithm}-${Date.now()}`, origen: 'llm' } as Exercise;
    if (!ex.titulo) ex.titulo = 'Variante del Arquitecto Jefe';
    if (!ex.metafora) ex.metafora = 'Ejercicio creado para ti.';
    if (!validateExercise(ex, req.algorithm)) throw new Error(`${this.name}: variante inválida`);
    return ex;
  }
}

const clean = (t: string) => t.replace(/^["“]|["”]$/g, '').replace(/\*\*/g, '').trim();

/**
 * Cliente para cualquier API compatible con OpenAI Chat Completions:
 * OpenAI, Groq, Gemini (endpoint OpenAI), OpenRouter, LM Studio u Ollama (/v1).
 */
export class OpenAICompatibleProvider extends PromptedProvider {
  constructor(
    readonly name: string,
    private cfg: { baseUrl: string; apiKey?: string; model: string; temperature?: number },
  ) {
    super();
  }

  protected async complete(system: string, user: string, json = false): Promise<string> {
    const res = await fetch(`${this.cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(this.cfg.apiKey ? { Authorization: `Bearer ${this.cfg.apiKey}` } : {}) },
      body: JSON.stringify({
        model: this.cfg.model,
        temperature: this.cfg.temperature ?? 0.4,
        max_tokens: json ? 400 : 220,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (!res.ok) throw new Error(`${this.name}: HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error(`${this.name}: respuesta vacía`);
    return text;
  }
}

/** Regla de decisión de cada algoritmo: responde "¿por qué?" aunque no haya error (Lab 13, recomendación 4). */
const REGLA: Record<AlgorithmId, string> = {
  bubble: 'En Bubble Sort se intercambian dos vecinos solo si el de la izquierda es más alto (A[j] > A[j+1]).',
  insertion: 'En Insertion Sort la clave sigue caminando a la izquierda mientras su vecino izquierdo sea más alto.',
  merge: 'Al fusionar, entra primero el más bajo de los dos frentes, porque cada barrio ya está ordenado.',
  quick: 'En Quick Sort cada edificio se compara con el pivote: los menores o iguales van a la izquierda.',
  binary: 'En la búsqueda binaria se compara el objetivo con el edificio del medio y se descarta la mitad donde no puede estar.',
  bst: 'En un BST los valores menores giran a la izquierda en cada cruce y los mayores o iguales a la derecha.',
  bfs: 'BFS visita primero la estación que está al frente de la cola: así termina un nivel antes de pasar al siguiente.',
  dfs: 'DFS avanza siempre a una vecina sin visitar de la estación actual y solo regresa cuando no hay salida.',
  dijkstra: 'Dijkstra fija la estación sin fijar con menor tiempo conocido: ningún camino por otra estación puede mejorarlo.',
  heap: 'En Heap Sort cada padre debe ser mayor que sus hijos: si su hijo mayor lo supera, se intercambian (el padre se hunde).',
  hash: 'Con sondeo lineal la clave va a x mod m; si ese lote está ocupado, se prueba el siguiente hasta hallar uno libre.',
  traversal: 'Preorden: cruce, izquierda, derecha. Inorden: izquierda, cruce, derecha. Postorden: izquierda, derecha, cruce.',
  avl: 'Un AVL exige factor de balance −1, 0 o 1 en cada cruce; si uno llega a ±2 se rota según el camino del nuevo valor (LL, RR, LR o RL).',
  quadtree: 'En la búsqueda por rango se descarta un barrio completo si no toca la zona; si la toca, se exploran sus sub-barrios.',
  hanoi: 'En Hanói nunca va un piso ancho sobre uno angosto; el piso más angosto se mueve un turno sí y otro no, siempre en el mismo sentido.',
  floyd: 'Floyd mueve la tortuga 1 y la liebre 2: si hay ciclo, la liebre termina alcanzándola; si no, llega al final.',
  shunting: 'Shunting-Yard: los números van a la salida; un operador saca de la pila a los de mayor o igual precedencia y luego espera.',
};

/** Último eslabón: textos predefinidos, siempre disponible y sin red (RF-22). */
export class CannedProvider implements LLMProvider {
  readonly name = 'canned';

  async narrate(step: StepEvent, profile: LearnerProfile) {
    if (step.correct) return profile.mood === 'ganas' ? '¡Excelente ritmo, sigue así!' : 'Bien hecho.';
    const apoyo = profile.calmMode || profile.mood === 'frustrado'
      ? 'Tranquilo, equivocarse es parte de construir la ciudad. '
      : '';
    return `${apoyo}${step.why ?? 'Ese paso no cumple la condición del algoritmo.'} Si quieres, di "retrocede el tiempo" o "dame una pista".`;
  }

  async hint(step: StepEvent, level: 1 | 2 | 3) {
    return step.hints[level - 1] || 'Observa los elementos resaltados en la ciudad.';
  }

  async variant(req: VariantRequest) {
    return generateVariant(req.algorithm, req.level, req.weakSpots);
  }

  async ask(question: string, step: StepEvent | null) {
    const q = question.toLowerCase();
    if (!step) return 'Ahora mismo respondo sin conexión al modelo de lenguaje. Elige un algoritmo en el catálogo y te guío paso a paso.';
    if (/por ?qu[eé]/.test(q)) return step.why ? `${step.why}` : `${REGLA[step.algorithm]} ${step.question}`;
    if (/pivote/.test(q)) return 'El pivote es el valor de referencia: los menores o iguales quedan a su izquierda y los mayores a su derecha. Aquí el pivote es el último edificio del tramo.';
    if (/frente|fusion|merge/.test(q)) return 'Cada barrio ya está ordenado, así que su edificio del frente es el más bajo de ese barrio. Por eso el más bajo de todos los que faltan tiene que ser uno de los dos frentes: basta compararlos.';
    if (/pila/.test(q)) return 'En DFS la pila guarda el camino del explorador: siempre se avanza desde la cima y, si no hay vecinas nuevas, se desapila para regresar.';
    if (/medio|mitad/.test(q)) return 'En la búsqueda binaria el medio es (bajo + alto) / 2. Si el objetivo es menor que A[medio] se descarta la mitad derecha; si es mayor, la izquierda.';
    if (/hund|monticulo|heap/.test(q)) return 'Hundir un padre es compararlo con su hijo mayor y bajarlo mientras sea menor: así el montículo recupera la regla "padre ≥ hijos".';
    if (/colisi|sonde|mod/.test(q)) return 'Hay colisión cuando el lote x mod m ya está ocupado. El sondeo lineal prueba el lote siguiente (y vuelve al 0 al final) hasta hallar uno libre.';
    if (/rotaci|balance|avl/.test(q)) return 'El factor de balance es altura izquierda menos altura derecha. Si llega a +2 o −2, se rota: simple si el nuevo valor bajó en línea recta (LL o RR) y doble si hizo zigzag (LR o RL).';
    if (/preorden|inorden|postorden|recorrido/.test(q)) return 'Preorden anota el cruce antes de sus avenidas; inorden, entre la izquierda y la derecha; postorden, después de las dos.';
    if (/precedencia|operador|parentesis|paréntesis/.test(q)) return 'La precedencia dice qué operación va primero: ^ antes que * y /, y estos antes que + y −. Un operador saca de la pila a los de mayor (o igual, si asocia a la izquierda) precedencia.';
    if (/liebre|tortuga|ciclo/.test(q)) return 'Dentro del ciclo la liebre se acerca a la tortuga una cuadra por turno, así que no puede saltársela: tarde o temprano caen en la misma cuadra.';
    if (/disco|piso|torre|hanoi|hanói/.test(q)) return 'Para mover n pisos de A a C: se mueven n − 1 a B, el más ancho a C y luego los n − 1 de B a C. Por eso la cantidad de movimientos se duplica con cada piso.';
    if (/cuadrante|barrio|zona|rango/.test(q)) return 'Un barrio toca la zona si se superponen en x y también en y. Si no la toca, ninguno de sus lugares puede estar dentro y se descarta completo.';
    if (/cola/.test(q)) return 'En BFS la cola guarda las estaciones descubiertas en el orden en que se descubrieron; siempre se visita primero la que llegó antes.';
    if (/complejidad|big ?o|eficien/.test(q)) {
      return {
        bubble: 'Bubble Sort hace O(n²) comparaciones en el peor caso y O(n) si ya está ordenado (gracias a la parada temprana).',
        insertion: 'Insertion Sort hace O(n²) en el peor caso, pero O(n) si la avenida ya está casi ordenada: por eso se usa en arreglos pequeños.',
        binary: 'La búsqueda binaria hace O(log n) consultas: cada paso descarta la mitad. Con 1000 edificios bastan unas 10.',
        dfs: 'DFS cuesta O(V + E), igual que BFS, pero usa una pila (o recursión) en lugar de una cola.',
        merge: 'Merge Sort siempre hace O(n log n) comparaciones, pero usa memoria extra O(n) para la nueva avenida.',
        quick: 'Quick Sort hace O(n log n) en promedio y O(n²) en el peor caso, cuando el pivote siempre queda en un extremo.',
        bst: 'Insertar en un BST cuesta O(altura): O(log n) si está balanceado y O(n) si crece como una sola avenida.',
        bfs: 'BFS cuesta O(V + E): visita cada estación y revisa cada tramo una vez.',
        dijkstra: 'Dijkstra con cola de prioridad cuesta O((V + E) log V). No funciona con tramos de duración negativa.',
        heap: 'Heap Sort cuesta O(n log n) siempre y ordena en el mismo arreglo (memoria O(1)); construir el montículo cuesta solo O(n).',
        hash: 'Insertar y buscar con hash cuesta O(1) en promedio; con sondeo lineal empeora a medida que se llena la tabla (factor de carga alto).',
        traversal: 'Cualquier recorrido visita cada cruce una vez: O(n) tiempo y O(altura) de memoria para la recursión.',
        avl: 'En un AVL la altura es O(log n), así que insertar y buscar cuestan O(log n); cada rotación es O(1).',
        quadtree: 'Una búsqueda por rango en un quadtree balanceado cuesta en promedio O(√n + k), con k lugares encontrados, en vez de revisar los n.',
        hanoi: 'Hanói necesita 2^n − 1 movimientos: con 4 pisos son 15 y con 20 pisos más de un millón. Es exponencial.',
        floyd: 'Floyd cuesta O(n) pasos y solo O(1) de memoria: no necesita marcar los nodos visitados.',
        shunting: 'Shunting-Yard lee cada símbolo una vez y cada operador entra y sale de la pila una vez: O(n).',
      }[step.algorithm];
    }
    return `Sin un modelo de lenguaje conectado no puedo responder preguntas libres, pero te cuento lo que sé del paso: ${step.question} ${step.hints[0]}`;
  }

  async reflect(recap: SessionRecap) {
    const pregunta: Record<AlgorithmId, string> = {
      bubble: '¿Por qué después de la primera pasada el edificio más alto ya está al final?',
      insertion: '¿Por qué Insertion Sort es muy rápido cuando la avenida ya está casi ordenada?',
      binary: '¿Qué pasaría si la avenida no estuviera ordenada? ¿Seguiría funcionando la búsqueda binaria?',
      dfs: '¿En qué se diferencia el orden de visita de DFS del de BFS en esta misma red?',
      merge: '¿Por qué basta con mirar el frente de cada barrio al fusionar?',
      quick: '¿Qué pasaría si el pivote fuera siempre el edificio más alto del tramo?',
      bst: '¿Cómo quedaría el árbol si insertaras los valores ya ordenados?',
      bfs: '¿Por qué BFS encuentra el camino con menos tramos, pero no necesariamente el más rápido?',
      dijkstra: '¿Por qué una vez fijada una estación su tiempo ya no puede mejorar?',
      heap: '¿Por qué la raíz del montículo siempre es la torre más alta de las que faltan?',
      hash: '¿Qué pasaría con las búsquedas si la tabla estuviera casi llena?',
      traversal: '¿Por qué el recorrido inorden de un árbol de búsqueda sale ordenado?',
      avl: '¿Cómo distingues un caso de rotación simple de uno de rotación doble?',
      quadtree: '¿Por qué descartar un barrio completo ahorra trabajo frente a revisar todos los lugares?',
      hanoi: '¿Por qué mover n pisos exige mover dos veces una torre de n − 1 pisos?',
      floyd: '¿Por qué la liebre no puede "saltarse" a la tortuga dentro del ciclo sin encontrarla?',
      shunting: '¿Por qué en 2 ^ 3 ^ 2 el segundo ^ no saca al primero de la pila?',
    };
    const balance = recap.errors === 0 ? 'Sin embotellamientos: tráfico perfecto.' : `Tuviste ${recap.errors} embotellamiento${recap.errors === 1 ? '' : 's'} y los resolviste.`;
    return `${balance} Para pensar: ${pregunta[recap.algorithm]}`;
  }
}

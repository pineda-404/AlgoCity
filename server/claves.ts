import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Contraseñas: nunca se guardan en texto plano. Se guarda `scrypt$N$r$p$sal$hash` (scrypt de
 * node:crypto, sal aleatoria de 16 bytes, hash de 64 bytes). Para comprobar se recalcula y se
 * compara en tiempo constante.
 */
const N = 16384;
const R = 8;
const P = 1;
const LARGO = 64;

const scrypt = (clave: string, sal: Buffer, largo: number, o: ScryptOptions) =>
  new Promise<Buffer>((ok, mal) => scryptCb(clave.normalize('NFC'), sal, largo, o, (e, k) => (e ? mal(e) : ok(k))));

export async function cifrarClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const h = await scrypt(clave, sal, LARGO, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${h.toString('base64')}`;
}

export async function comprobarClave(clave: string, guardada: string): Promise<boolean> {
  const [alg, n, r, p, sal, hash] = guardada.split('$');
  if (alg !== 'scrypt' || !sal || !hash) return false;
  const esperado = Buffer.from(hash, 'base64');
  const h = await scrypt(clave, Buffer.from(sal, 'base64'), esperado.length, { N: Number(n), r: Number(r), p: Number(p) });
  return h.length === esperado.length && timingSafeEqual(h, esperado);
}

/** Hash de una contraseña que no existe: se usa cuando el usuario no existe, para tardar lo mismo. */
export const CLAVE_FICTICIA = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

/**
 * Freno a quien prueba contraseñas: tras 5 intentos fallidos con el mismo usuario (o desde la
 * misma IP) se bloquea 1 minuto, luego 2, 4… hasta 15 minutos.
 */
export class Freno {
  private fallos = new Map<string, { n: number; hasta: number }>();
  constructor(private max = 5, private base = 60_000, private tope = 15 * 60_000) {}

  /** Milisegundos que faltan para poder intentar de nuevo (0 si puede). */
  espera(claves: string[], t = Date.now()): number {
    return Math.max(0, ...claves.map((k) => (this.fallos.get(k)?.hasta ?? 0) - t));
  }

  fallo(claves: string[], t = Date.now()) {
    for (const k of claves) {
      const f = this.fallos.get(k) ?? { n: 0, hasta: 0 };
      f.n++;
      if (f.n >= this.max) f.hasta = t + Math.min(this.tope, this.base * 2 ** (f.n - this.max));
      this.fallos.set(k, f);
    }
    if (this.fallos.size > 10_000) this.fallos.clear(); // evita crecer sin límite
  }

  exito(claves: string[]) {
    for (const k of claves) this.fallos.delete(k);
  }
}

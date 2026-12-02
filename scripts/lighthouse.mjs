/**
 * Auditoría Lighthouse de todas las pantallas de AlgoCity (entrega final, observación de
 * métricas: Performance ≥ 80). Mismo procedimiento que el Lab 13 —Performance, Accessibility y
 * Best Practices, en Desktop y en Mobile— pero sobre la build de producción y por cada pantalla.
 *
 * Uso (con la app compilada corriendo: npm run build && npm start):
 *   npm i --no-save lighthouse@12 puppeteer-core@23
 *   node scripts/lighthouse.mjs [url-base] [carpeta-salida]
 *
 * Variables: CHROME_PATH (ruta de Chrome). Guarda un informe HTML por pantalla y modo,
 * una captura del informe, otra de la pantalla al terminar de cargar y resultados.md con la tabla.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import lighthouse, { desktopConfig } from 'lighthouse';
import puppeteer from 'puppeteer-core';

const BASE = process.argv[2] ?? 'http://localhost:3001';
const OUT = process.argv[3] ?? 'docs/lighthouse';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CATEGORIAS = ['performance', 'accessibility', 'best-practices'];

// Perfil de prueba con una sesión terminada (para que Mi ciudad, Mi perfil y Resumen tengan datos).
const ejercicios = JSON.parse(readFileSync('data/mock/ejercicios.json', 'utf8'));
const ex = (id) => ejercicios.find((e) => e.id === id);
const sesion = {
  id: 'x-lh0001', fecha: '2026-12-02T05:46:43.047Z', algoritmo: 'hanoi', ejercicio: 'e22', titulo: ex('e22').titulo,
  pasos: 7, errores: 0, pistas: 0, retrocesos: 0, duracionSeg: 40, completado: true, examen: false, nota: null,
  animoInicio: 'ganas', animoFin: null, erroresPorTipo: {},
};
const perfil = {
  version: 1, id: 'u-lighthouse01', nombre: 'Lighthouse', rol: 'estudiante', nivel: 'basico', creado: '2026-12-02T05:40:13.257Z',
  prefs: { texto: 'normal', contraste: 'estandar', tema: 'auto', narracion: false, velocidadVoz: 1, modoCalma: false, motorVoz: 'auto', consentimientoLLM: true, reducirMovimiento: false },
  animo: { actual: 'normal', historial: [] }, errores: {},
  progreso: { hanoi: { intentos: 1, completados: 1, pasos: 7, errores: 0, pistas: 0, mejorTiempoSeg: 40, dominio: 1, ultimaVez: sesion.fecha } },
  ritmo: { segPorPaso: 5, muestras: 7 }, sesiones: [sesion], insignias: ['primera-ciudad'], racha: { dias: 1, ultimoDia: '2026-12-02' },
};
const practica = { exercise: ex('e01'), examen: false };
const resultado = { summary: sesion, exercise: ex('e22'), nuevas: [] };

// [nombre, ruta, ¿con sesión iniciada?]
const PANTALLAS = [
  ['bienvenida', '#/bienvenida', false],
  ['preferencias', '#/preferencias', true],
  ['inicio', '#/inicio', true],
  ['catalogo', '#/catalogo', true],
  ['practica', '#/practica', true],
  ['resumen', '#/resumen', true],
  ['salas', '#/salas', true],
  ['sala', '#/sala/URB-4821', true],
  ['perfil', '#/perfil', true],
];

// Una cuenta de prueba nueva para esta corrida (usuario y contraseña al azar): cada pantalla se
// mide con la sesión iniciada, igual que la usaría un estudiante.
const corrida = Date.now().toString(36);
const clave = `Lh${Math.random().toString(36).slice(2, 10)}9`;
const alta = await fetch(`${BASE}/api/cuentas`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ usuario: `lh-${corrida}`, clave, perfil: { ...perfil, id: `u-lh-${corrida}` } }),
});
if (!alta.ok) throw new Error(`No se pudo crear la cuenta de prueba: ${alta.status} ${await alta.text()}`);
const cuenta = await alta.json();

const sembrar = (conPerfil) => `(() => {
  try {
    // La guía rápida no se marca como vista: se mide la primera visita, el peor caso.
    ${conPerfil ? `localStorage.setItem('algocity.perfil.v1', ${JSON.stringify(JSON.stringify(cuenta.perfil))});
    localStorage.setItem('algocity.token.v1', ${JSON.stringify(cuenta.token)});
    sessionStorage.setItem('algocity.sesion.practica', ${JSON.stringify(JSON.stringify(practica))});
    sessionStorage.setItem('algocity.sesion.resultado', ${JSON.stringify(JSON.stringify(resultado))});` : `localStorage.removeItem('algocity.perfil.v1'); localStorage.removeItem('algocity.token.v1');`}
  } catch {}
})();`;

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-first-run', '--lang=es-PE'] });
const filas = [];

for (const modo of ['desktop', 'mobile']) {
  for (const [nombre, ruta, conPerfil] of PANTALLAS) {
    const page = await browser.newPage();
    // Se siembra el almacenamiento al inicio de cada documento: Lighthouse limpia caché y
    // almacenamiento antes de medir (carga en frío), y el perfil vuelve a escribirse al cargar.
    await page.evaluateOnNewDocument(sembrar(conPerfil));
    const flags = { output: ['html'], onlyCategories: CATEGORIAS, logLevel: 'error', locale: 'es' };
    const config = modo === 'desktop' ? desktopConfig : undefined;
    const r = await lighthouse(`${BASE}/${ruta}`, flags, config, page);
    const lhr = r.lhr;
    const [html] = r.report;
    const base = join(OUT, `${modo}-${nombre}`);
    writeFileSync(`${base}.html`, html);
    const foto = lhr.audits['final-screenshot']?.details?.data;
    if (foto) writeFileSync(`${base}-pantalla.jpg`, Buffer.from(foto.split(',')[1], 'base64'));
    // Captura del informe (las tres puntuaciones y las métricas), como en el Lab 13.
    const inf = await browser.newPage();
    await inf.setViewport({ width: 1100, height: 900 });
    await inf.setContent(html, { waitUntil: 'load' });
    await inf.evaluate(() => document.querySelectorAll('.lh-metrics-toggle__input').forEach((i) => i.click()));
    await inf.screenshot({ path: `${base}-informe.png`, clip: { x: 0, y: 0, width: 1100, height: 900 } });
    await inf.close();
    const p = (k) => Math.round((lhr.categories[k]?.score ?? 0) * 100);
    const m = (k) => lhr.audits[k]?.displayValue ?? '—';
    const fila = { modo, nombre, performance: p('performance'), accesibilidad: p('accessibility'), buenas: p('best-practices'), fcp: m('first-contentful-paint'), lcp: m('largest-contentful-paint'), tbt: m('total-blocking-time'), cls: m('cumulative-layout-shift'), final: lhr.finalDisplayedUrl };
    filas.push(fila);
    console.log(`${modo.padEnd(7)} ${nombre.padEnd(13)} P ${fila.performance}  A ${fila.accesibilidad}  BP ${fila.buenas}  FCP ${fila.fcp}  LCP ${fila.lcp}  TBT ${fila.tbt}  CLS ${fila.cls}`);
    await page.close();
  }
}
await browser.close();
// Se borra la cuenta de prueba al terminar.
await fetch(`${BASE}/api/perfil`, { method: 'DELETE', headers: { Authorization: `Bearer ${cuenta.token}` } }).catch(() => undefined);

writeFileSync(join(OUT, 'resultados.json'), JSON.stringify(filas, null, 2));
const tabla = [
  '| Modo | Pantalla | Performance | Accesibilidad | Buenas prácticas | FCP | LCP | TBT | CLS |',
  '|---|---|---|---|---|---|---|---|---|',
  ...filas.map((f) => `| ${f.modo === 'desktop' ? 'Desktop' : 'Mobile'} | ${f.nombre} | **${f.performance}** | ${f.accesibilidad} | ${f.buenas} | ${f.fcp} | ${f.lcp} | ${f.tbt} | ${f.cls} |`),
].join('\n');
writeFileSync(join(OUT, 'resultados.md'), `${tabla}\n`);
console.log('\n' + tabla);

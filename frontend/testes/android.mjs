// Testa o app num Android de verdade ou emulado, ligado pelo adb, com o APK de teste (debug).
// Uso: node testes/android.mjs <app-debug.apk> [pasta para as capturas de tela]
// ATENÇÃO: desinstala o app de teste e apaga os dados dele. Não rode com o celular que tem os seus dados.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const [apk, capturas = 'capturas'] = process.argv.slice(2);
const APP = 'app.persona.pessoal';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...args) => execFileSync('adb', args, { maxBuffer: 1 << 28 }).toString().trim();
const shell = (comando) => adb('shell', comando);
const tentar = (f) => { try { return f(); } catch (e) { return `(falhou: ${String(e.message).split('\n')[0]})`; } };
mkdirSync(capturas, { recursive: true });
const tela = (nome) => writeFileSync(`${capturas}/${nome}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));

const resultados = [];
let falhas = 0;
function conferir(nome, certo, detalhe = '') {
  if (!certo) falhas++;
  resultados.push(`${certo ? 'OK   ' : 'ERRO '} ${nome}${detalhe === '' ? '' : `: ${detalhe}`}`);
  console.log(resultados.at(-1));
}

function encerrar() {
  writeFileSync(`${capturas}/resultado.txt`, resultados.join('\n') + '\n');
  // no GitHub, o resumo aparece na página da execução
  if (process.env.GITHUB_ACTIONS) console.log(`::${falhas ? 'error' : 'notice'} title=Teste no Android::${resultados.join('%0A')}`);
  process.exit(falhas ? 1 : 0);
}
// parou no meio: mostra até onde foi
for (const evento of ['uncaughtException', 'unhandledRejection']) {
  process.on(evento, (e) => {
    conferir('o teste vai até o fim', false, String(e?.stack ?? e).split('\n').slice(0, 3).join(' ').slice(0, 600));
    encerrar();
  });
}

// ---------- conversa com a página dentro do app ----------
let ws, n = 0;
const pendentes = new Map();
const avisos = [];
async function ligar() {
  ws?.close();
  for (let i = 0; i < 60; i++, await espera(1000)) {
    try {
      const pid = shell(`pidof ${APP}`);
      adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
      const paginas = await (await fetch('http://127.0.0.1:9222/json')).json();
      const pagina = paginas.find((p) => p.url.startsWith('https://localhost'));
      if (!pagina) continue;
      ws = new WebSocket(pagina.webSocketDebuggerUrl);
      await new Promise((ok, falhou) => { ws.onopen = ok; ws.onerror = falhou; });
      ws.onmessage = async ({ data }) => {
        const m = JSON.parse(data);
        if (m.id) { pendentes.get(m.id)?.(m); pendentes.delete(m.id); }
        if (m.method === 'Runtime.exceptionThrown') avisos.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) avisos.push((await Promise.all(m.params.args.map(texto))).join(' '));
      };
      await cdp('Runtime.enable');
      await ate('document.querySelector("main") && !document.querySelector(".carregando")', 30);
      return;
    } catch { /* ainda abrindo */ }
  }
  throw new Error('O app não abriu');
}
// objetos aparecem com o conteúdo, não como "Object"
async function texto(a) {
  if (a.subtype === 'error' || !a.objectId) return a.value ?? a.description;
  const { result } = await cdp('Runtime.getProperties', { objectId: a.objectId, ownProperties: true });
  return JSON.stringify(Object.fromEntries((result?.result ?? []).map((p) => [p.name, p.value?.value])));
}
const cdp = (method, params = {}) => new Promise((ok) => { pendentes.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
async function js(expressao) {
  const { result } = await cdp('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'erro na página');
  return result.result.value;
}
async function ate(expressao, segundos = 20) {
  for (let i = 0; i < segundos * 4; i++, await espera(250)) if (await js(`!!(${expressao})`).catch(() => false)) return true;
  return false;
}
const clicar = (texto) => js(`(() => { const b = [...document.querySelectorAll('button, a')].find((e) => e.offsetParent && e.textContent.trim().replace(/\\s+/g, ' ') === ${JSON.stringify(texto)}); b?.click(); return !!b; })()`);
const ir = async (rota) => { await js(`document.querySelector('a[href="${rota}"]').click()`); await espera(700); };
const ler = (tabela) => js(`new Promise((ok) => { const q = indexedDB.open('persona'); q.onsuccess = () => { const r = q.result.transaction('${tabela}').objectStore('${tabela}').getAll(); r.onsuccess = () => { q.result.close(); ok(r.result.map(({ arquivo, ...x }) => x)); }; }; })`);
const abrir = async () => { shell(`am start -W -n ${APP}/.MainActivity`); await ligar(); };
const naFrente = () => shell('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity"');

// O modo avião demora um tempo variável: espera a rede cair ou voltar de fato (com os endereços sendo encontrados)
// e continuar assim por 10 segundos seguidos, porque logo depois de mudar ela ainda oscila.
async function internet(ligar) {
  shell(`cmd connectivity airplane-mode ${ligar ? 'disable' : 'enable'}`);
  let firmeDesde = 0;
  for (const inicio = Date.now(); Date.now() - inicio < 150_000; await espera(1000)) {
    const semRede = /Active default network: none/.test(shell('dumpsys connectivity | grep -m1 "Active default network"'));
    const achaEndereco = shell('ping -c 1 -W 1 api.deezer.com 2>&1 || true').startsWith('PING');
    if (ligar ? semRede || !achaEndereco : !semRede || achaEndereco) firmeDesde = 0;
    else if (!firmeDesde) firmeDesde = Date.now();
    else if (Date.now() - firmeDesde >= 10_000) return;
  }
  throw new Error(`A internet do emulador não ${ligar ? 'voltou' : 'desligou'}`);
}

// ---------- roteiro ----------
tentar(() => adb('uninstall', APP));
adb('install', apk);
shell('input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard');
await internet(true); // o emulador acabou de ligar: a rede precisa terminar de subir antes de ser desligada
await internet(false);
await abrir();
conferir('abre sem internet', true, `Android ${shell('getprop ro.build.version.release')}, navegador ${(await js('navigator.userAgent')).match(/Chrome\/(\d+)/)?.[1]}`);
conferir('reconhece que está no Android', await js('Capacitor.isNativePlatform()'));
await espera(1500);
conferir('fonte Rubik sem internet', await js(`document.fonts.ready.then(() => [...document.fonts].some((f) => f.family.includes('Rubik') && f.status === 'loaded'))`));
conferir('nada passa da largura da tela', await js('document.documentElement.scrollWidth <= innerWidth'), await js('`${innerWidth}x${innerHeight}`'));
tela('1-inicio');

// aberto em modo avião, a internet volta depois: os jogos têm de chegar sozinhos, sem abrir o app de novo
await espera(5000);
conferir('sem internet não há jogos', (await ler('jogos')).length === 0, `o navegador acha que está ${(await js('navigator.onLine')) ? 'com' : 'sem'} internet`);
await internet(true);
const temJogos = await ate(`document.querySelector('app-calendario button[aria-label*="Jogos"]')`, 150);
conferir('jogos chegam quando a internet volta', temJogos, `${(await ler('jogos')).length} jogos guardados`);
if (!temJogos) {
  // por que não vieram: o que o app anotou e o que cada fonte responde agora, pelo mesmo caminho
  const fontes = {
    espn: 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/bkn/schedule?seasontype=2',
    thesportsdb: 'https://www.thesportsdb.com/api/v1/json/123/eventslast.php?id=134735',
  };
  console.log('avisos:', avisos.slice(0, 10).join(' | '));
  resultados.push(`      online agora: ${await js('navigator.onLine')}; tentou em: ${await js(`localStorage.getItem('persona-tentou-atualizar-em')`)}; avisos: ${avisos.filter((a) => a.includes('Jogos')).join(' | ').slice(0, 500) || 'nenhum'}`);
  for (const [fonte, url] of Object.entries(fontes)) {
    resultados.push(`      ${fonte}: ${await js(`(async () => { const t = Date.now(); try { const r = await Capacitor.Plugins.CapacitorHttp.get({ url: ${JSON.stringify(url)}, headers: { 'User-Agent': 'persona-app', Accept: 'application/json' }, responseType: 'json', connectTimeout: 60000, readTimeout: 60000 }); return r.status + ', ' + typeof r.data + ', ' + (r.data?.events?.length ?? JSON.stringify(r.data).slice(0, 150)) + ' jogos, ' + (Date.now() - t) + ' ms'; } catch (e) { return 'falhou: ' + (e.message ?? e) + ', ' + (Date.now() - t) + ' ms'; } })()`)}`);
  }
  await js(`localStorage.removeItem('persona-tentou-atualizar-em'); localStorage.removeItem('persona-atualizado-em'); location.reload()`).catch(() => {});
  await espera(3000);
  await ligar();
  const depois = await ate(`document.querySelector('app-calendario button[aria-label*="Jogos"]')`, 60);
  resultados.push(`      abrindo de novo: ${depois ? 'vieram' : 'não vieram'}, ${(await ler('jogos')).length} jogos`);
}
await ir('/mais');
await clicar('Músicas');
await espera(700);
await clicar('Registrar álbum');
await espera(400);
await js(`(() => { const i = document.querySelector('app-busca-album input'); i.value = 'the new abnormal'; i.dispatchEvent(new Event('input')); })()`);
conferir('busca de álbum (Deezer)', await ate(`document.querySelector('app-busca-album .resultados li')`, 30));
await js(`document.querySelector('app-busca-album .resultados button')?.click()`);
conferir('álbum com músicas', await ate(`document.querySelectorAll('.faixas li').length > 5`, 30));
await ir('/');
const registrar = async (botao, titulo) => {
  await js(`[...document.querySelectorAll('.registrar button')].find((b) => b.textContent.includes('${botao}')).click()`);
  await espera(500);
  await js(`(() => { const i = [...document.querySelectorAll('app-registro-form input')].find((x) => /t[ií]tulo/i.test(x.name + x.placeholder + x.getAttribute('aria-label'))); i.value = '${titulo}'; i.dispatchEvent(new Event('input')); })()`);
  await espera(200);
  await js(`document.querySelector('app-registro-form form').requestSubmit()`);
};
await registrar('Livro', 'O Hobbit');
await espera(8000);
conferir('capa do livro (Open Library)', !!(await ler('livros'))[0]?.capa);
await registrar('Filme', 'Bacurau');
await espera(8000);
conferir('pôster do filme (Wikipédia)', !!(await ler('filmes'))[0]?.poster);

// foto do dia
await js(`new Promise((ok) => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#2f6f4f'; g.fillRect(0, 0, 1200, 900); c.toBlob((b) => { const d = new DataTransfer(); d.items.add(new File([b], 'f.jpg', { type: 'image/jpeg' })); const i = document.querySelector('.registrar input[type=file]'); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); ok(); }, 'image/jpeg'); })`);
conferir('foto do dia', await ate(`document.querySelector('.foto-dia img')?.naturalWidth === 1200`));
tela('2-com-registros');

// canetinha, com toques do próprio Android (em pixels do aparelho)
const botao = (rotulo) => js(`document.querySelector('app-canetinha button[aria-label="${rotulo}"]').click()`);
const [larguraTela, alturaTela] = shell('wm size').match(/(\d+)x(\d+)/).slice(1).map(Number);
const arrastar = async (x1, y1, x2, y2) => {
  shell(`input swipe ${[x1 * larguraTela, y1 * alturaTela, x2 * larguraTela, y2 * alturaTela].map(Math.round).join(' ')} 500`);
  await espera(700);
};
await js('scrollTo(0, 0)');
await botao('Riscar esta aba');
await espera(400);
await arrastar(0.3, 0.4, 0.7, 0.4);
const [riscado] = await ler('riscos');
conferir('canetinha: o dedo risca e a página não rola', riscado?.tracos.length === 1 && riscado.tracos[0].pts.length > 5 && (await js('scrollY')) === 0, riscado ? `${riscado.aba}, ${riscado.tracos[0].pts.length} pontos` : 'nada');
await botao('Selecionar e mover');
await arrastar(0.25, 0.36, 0.75, 0.44);
conferir('canetinha: o quadradinho seleciona', await js(`document.querySelectorAll('app-camada-riscos .halo').length === 1`));
await arrastar(0.5, 0.4, 0.5, 0.5);
const desceu = (await ler('riscos'))[0].tracos[0].pts[0][1] - riscado.tracos[0].pts[0][1];
const esperado = (0.1 * alturaTela) / (await js('devicePixelRatio'));
conferir('canetinha: arrastar move', Math.abs(desceu - esperado) < 25, `${Math.round(desceu)} de ${Math.round(esperado)} pontos`);
tela('2b-canetinha');
shell('input keyevent KEYCODE_BACK');
await espera(800);
conferir('Voltar guarda a canetinha', (await js(`!document.querySelector('app-canetinha .barra')`)) && naFrente().includes(APP));

// fechar e abrir; atualizar o app por cima
shell(`am force-stop ${APP}`);
await abrir();
conferir('continua tudo depois de fechar', (await ler('livros')).length === 1 && (await ate(`document.querySelectorAll('app-camada-riscos path').length === 1`)) && (await ate(`document.querySelector('.foto-dia img')?.naturalWidth === 1200`)));
adb('install', '-r', apk);
await abrir();
conferir('continua tudo depois de atualizar o app', (await ler('livros')).length === 1 && (await ler('imagens')).length === 1);

// botão Voltar
await ir('/livros');
shell('input keyevent KEYCODE_BACK');
conferir('Voltar volta de aba', await ate(`location.pathname === '/'`, 5), await js('location.pathname'));
shell('input keyevent KEYCODE_BACK');
await espera(1500);
conferir('Voltar no Calendário minimiza', !naFrente().includes(APP));
await abrir();

// cópia completa: abre a tela de compartilhar com o arquivo pronto
await ir('/mais');
await clicar('Backup');
await espera(700);
tela('3-backup');
await clicar('Salvar cópia completa');
await espera(5000);
conferir('abre a tela de compartilhar', !naFrente().includes(`${APP}/.MainActivity`), naFrente().replace(/.* (\S+\/\S+).*/, '$1'));
tela('4-compartilhar');
const zip = execFileSync('adb', ['exec-out', `run-as ${APP} sh -c 'cat cache/compartilhar/*.zip'`], { maxBuffer: 1 << 28 });
writeFileSync(`${capturas}/copia.zip`, zip);
const lista = tentar(() => execFileSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(len(z.namelist()))', `${capturas}/copia.zip`]).toString().trim());
conferir('o .zip está inteiro', lista === '2', `${lista} arquivos, ${zip.length} bytes`);
shell('input keyevent KEYCODE_BACK');
await espera(1500);
conferir('desistir de compartilhar não conta como salva', (await js(`localStorage.getItem('persona-copia-completa')`)) === null && !(await js(`document.querySelector('app-backup .aviso')`)));

// conta Google: sai do app, o Android copia a pasta, o app é desinstalado e instalado de novo
shell('input keyevent KEYCODE_HOME');
await espera(3000);
const pasta = tentar(() => shell(`run-as ${APP} ls -l files/copias`));
conferir('deixa a cópia para a conta Google', pasta.includes('atual.json.gz'), pasta.split('\n').at(-1));
shell('bmgr enable true');
tentar(() => shell('bmgr transport com.android.localtransport/.LocalTransport'));
const backup = tentar(() => shell(`bmgr backupnow ${APP}`));
conferir('o Android faz o backup', /Success/i.test(backup), backup.split('\n').slice(-2).join(' '));
adb('uninstall', APP);
adb('install', apk);
const token = tentar(() => shell('bmgr list sets').match(/^\s*(\w+)/m)?.[1]);
tentar(() => shell(`bmgr restore ${token} ${APP}`));
await espera(3000);
await abrir();
conferir('app reinstalado começa vazio', (await ler('livros')).length === 0);
conferir('pergunta se quer trazer os dados', await ate(`document.querySelector('.lembrete')?.textContent.includes('conta Google')`, 10));
tela('5-conta-google');
await clicar('Trazer de volta');
await ate(`!document.querySelector('.lembrete')`, 10);
await espera(1000);
conferir('os dados voltam', (await ler('livros'))[0]?.titulo === 'O Hobbit' && (await ler('albuns')).length === 1 && (await ler('riscos')).length === 1);

// esperados: endereço não encontrado (o modo avião do começo), fonte sem resposta, arquivo de cópia que ainda não existe (OS-PLUG-FILE-0008) e a desistência de compartilhar
const estranhos = avisos.filter((a) => !/Jogos:|Sem capa|OS-PLUG-FILE-0008|Share canceled|UnknownHostException/.test(a));
conferir('sem erros na página', !estranhos.length, estranhos.slice(0, 5).join(' | ').slice(0, 800));
encerrar();

// Responde aos mesmos pedidos do backend (backend/app/api.py), só que dentro do app e com os dados do aparelho.
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { from, map } from 'rxjs';
import { Registro, Tabela, apagar, criar, gravar, mudar, todos } from './banco';
import { buscarAlbuns, buscarLivros, completar, completarSemPrender } from './buscas';
import { prepararAndroid } from './android';
import { deixarCopiaParaContaGoogle } from './conta-google';
import { fazerCopiaDoDia } from './copias';
import { carregarFotos, guardarFoto, limparFotosSoltas } from './fotos';
import { atualizarJogos } from './jogos';

class Recusado extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

// Cada coleção diz o que é obrigatório, o que vem preenchido se faltar e, se não for tudo, o que pode ser mudado depois.
// Campos que não estão aqui são ignorados.
interface Colecao {
  tabela: Tabela;
  obrigatorios: string[];
  padrao: Registro;
  mudaveis?: string[];
}
const COLECOES: Record<string, Colecao> = {
  'fotos-do-dia': { tabela: 'fotos', obrigatorios: ['data', 'foto'], padrao: {}, mudaveis: [] },
  livros: { tabela: 'livros', obrigatorios: ['data', 'titulo'], padrao: { autor: '', ano: null, estrelas: 0, comentario: '', capa: '' } },
  filmes: {
    tabela: 'filmes',
    obrigatorios: ['data', 'titulo'],
    padrao: { ano: null, poster: '', tmdb_id: null, estrelas: 0, comentario: '' },
    mudaveis: ['data', 'titulo', 'ano', 'estrelas', 'comentario'],
  },
  albuns: {
    tabela: 'albuns',
    obrigatorios: ['data', 'titulo'],
    padrao: { artista: '', capa: '', deezer_id: null, estrelas: 0, comentario: '', faixas: [] },
    mudaveis: ['data', 'estrelas', 'comentario'],
  },
  sessoes: { tabela: 'sessoes', obrigatorios: ['data', 'materia', 'minutos'], padrao: { nota: '' } },
  tarefas: { tabela: 'tarefas', obrigatorios: ['materia', 'titulo'], padrao: { feito: false }, mudaveis: ['titulo', 'feito'] },
  compromissos: { tabela: 'compromissos', obrigatorios: ['data', 'titulo'], padrao: { hora: '', local: '', anual: false } },
  checklist: { tabela: 'itens', obrigatorios: ['titulo'], padrao: { frequencia: 'diario', ativo: true, feitos: [] }, mudaveis: ['titulo', 'frequencia'] },
  notas: { tabela: 'notas', obrigatorios: ['data', 'titulo'], padrao: { conteudo: '', tags: [], blocos: [] } },
  metas: { tabela: 'metas', obrigatorios: ['titulo', 'alvo'], padrao: { atual: 0 } },
};

function so(dados: Registro, campos: string[]): Registro {
  return Object.fromEntries(campos.filter((c) => dados[c] !== undefined).map((c) => [c, dados[c]]));
}
function conferir(d: Registro) {
  const errado =
    (d['estrelas'] !== undefined && !(d['estrelas'] >= 0 && d['estrelas'] <= 5)) ||
    (d['minutos'] !== undefined && !(d['minutos'] > 0)) ||
    (d['alvo'] !== undefined && !(d['alvo'] > 0));
  if (errado) throw new Recusado(422, 'Valor inválido');
  return d;
}
function achado(r: Registro | undefined): Registro {
  if (!r) throw new Recusado(404, 'Registro não encontrado');
  return r;
}

async function estado() {
  const [academia, fotos, livros, filmes, albuns, materias, sessoes, tarefas, compromissos, itens, notas, metas, riscos] = await Promise.all(
    (['academia', 'fotos', 'livros', 'filmes', 'albuns', 'materias', 'sessoes', 'tarefas', 'compromissos', 'itens', 'notas', 'metas', 'riscos'] as const).map((t) =>
      todos(t),
    ),
  );
  await carregarFotos(); // antes de a tela aparecer, para as fotos já terem endereço
  return {
    academia,
    fotos,
    livros,
    filmes,
    albuns,
    materias: materias.map((m) => m['nome']),
    sessoes,
    tarefas,
    compromissos,
    itens: itens.filter((i) => i['ativo']),
    notas,
    metas,
    riscos,
  };
}

async function criarMateria(dados: Registro) {
  const nome = String(dados['nome'] ?? '').trim();
  if (!nome) throw new Recusado(422, 'Falta o nome');
  if (!(await todos('materias')).some((m) => m['nome'] === nome)) await criar('materias', { nome });
  return nome;
}

async function buscar(oque: string, q: string) {
  // a busca de filmes usa o TMDB, que precisa de uma chave: o título é digitado e o pôster vem da Wikipédia
  if (oque === 'filmes') throw new Recusado(503, 'Busca de filmes desativada');
  try {
    return await (oque === 'livros' ? buscarLivros(q) : buscarAlbuns(q));
  } catch (e) {
    throw new Recusado(502, `A busca não respondeu: ${e}`);
  }
}

export async function atender(metodo: string, caminho: string, corpo: unknown, params: Record<string, string> = {}): Promise<unknown> {
  // cópia: o que a tela mudar depois não pode mexer no que foi gravado
  const dados: Registro = corpo ? JSON.parse(JSON.stringify(corpo)) : {};
  const [recurso, chave, parte, qual] = caminho.split('/').slice(2).map(decodeURIComponent); // tira o "" e o "api"
  const id = Number(chave);

  switch (`${metodo} ${recurso}`) {
    case 'GET estado':
      return estado();
    case 'GET jogos':
      if (params['atualizar']) await atualizarJogos();
      return (await todos('jogos')).sort((a, b) => a['inicio'].localeCompare(b['inicio']));
    case 'GET busca':
      return buscar(chave, params['q'] ?? '');
    case 'POST imagens':
      return guardarFoto(dados['dados']);
    case 'PUT academia':
      return gravar('academia', { titulo: '', descricao: '', foto: '', ...so(dados, ['titulo', 'descricao', 'foto']), data: chave });
    case 'PUT riscos':
      if (!/^[a-z0-9-]{1,60}$/.test(chave) || !(dados['largura'] > 0) || !Array.isArray(dados['tracos'])) throw new Recusado(422, 'Riscos inválidos');
      if (dados['tracos'].length) await gravar('riscos', { aba: chave, ...so(dados, ['largura', 'tracos']) });
      else await apagar('riscos', chave);
      return null;
    case 'DELETE academia':
      return apagar('academia', chave);
    case 'POST materias':
      return criarMateria(dados);
  }

  const colecao = COLECOES[recurso];
  if (!colecao) throw new Recusado(404, `Pedido desconhecido: ${metodo} ${caminho}`);
  const { tabela, obrigatorios, padrao } = colecao;
  const campos = [...obrigatorios, ...Object.keys(padrao)];

  if (recurso === 'checklist' && parte === 'marcacoes') {
    const marcar = metodo === 'PUT';
    achado(
      await mudar('itens', id, (i) => {
        const feitos = new Set<string>(i['feitos']);
        if (marcar) feitos.add(qual);
        else feitos.delete(qual);
        return { ...i, feitos: [...feitos].sort() };
      }),
    );
    return null;
  }
  if (recurso === 'albuns' && parte === 'faixas') {
    if (metodo === 'POST') return completar('albuns', achado(await mudar('albuns', id, (a) => a))); // tenta de novo achar a capa e as músicas
    return achado(
      await mudar('albuns', id, (a) => ({
        ...a,
        faixas: a['faixas'].map((f: Registro, i: number) => (i === Number(qual) ? { ...f, obs: String(dados['obs'] ?? '').trim() } : f)),
      })),
    );
  }

  switch (metodo) {
    case 'POST': {
      if (obrigatorios.some((c) => dados[c] === undefined || dados[c] === null)) throw new Recusado(422, 'Falta um campo obrigatório');
      // salva primeiro e só depois procura a capa: sem internet, o registro não se perde
      return completarSemPrender(tabela, await criar(tabela, { ...structuredClone(padrao), ...conferir(so(dados, campos)) }));
    }
    case 'PATCH': {
      const mudancas = conferir(so(dados, colecao.mudaveis ?? campos));
      let outroTitulo = false;
      const salvo = achado(
        await mudar(tabela, id, (antes) => {
          outroTitulo = mudancas['titulo'] !== undefined && mudancas['titulo'] !== antes['titulo'];
          const depois = { ...antes, ...mudancas };
          // outro livro ou filme: a capa antiga já não serve
          if (outroTitulo && tabela === 'livros' && !mudancas['capa']) depois['capa'] = '';
          if (outroTitulo && tabela === 'filmes') depois['poster'] = '';
          return depois;
        }),
      );
      return outroTitulo ? completarSemPrender(tabela, salvo) : salvo;
    }
    case 'DELETE':
      // o item do checklist só é escondido: o histórico de marcações continua guardado
      if (recurso === 'checklist') achado(await mudar('itens', id, (i) => ({ ...i, ativo: false })));
      else await apagar(tabela, id);
      return null;
  }
  throw new Recusado(405, `Pedido desconhecido: ${metodo} ${caminho}`);
}

// uma vez, ao abrir o app
let preparado = false;
function preparar() {
  if (preparado) return;
  preparado = true;
  navigator.storage?.persist?.().catch(() => {}); // pede para o sistema não apagar os dados quando faltar espaço
  const copiar = () => fazerCopiaDoDia().catch((e) => console.error('A cópia do dia falhou', e));
  copiar().then(() => limparFotosSoltas().catch((e) => console.error('Limpeza das fotos falhou', e)));
  const paraGoogle = () => deixarCopiaParaContaGoogle().catch((e) => console.error('A cópia para a conta Google falhou', e));
  paraGoogle();
  // ao voltar para o app, confere se já tem a cópia de hoje (ele pode ficar dias aberto em segundo plano);
  // ao sair, deixa os dados mais novos para o Android levar
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') copiar();
    else paraGoogle();
  });
  prepararAndroid();
}

export const servidorLocal: HttpInterceptorFn = (pedido, seguir) => {
  if (!pedido.url.startsWith('/api/')) return seguir(pedido);
  const params = Object.fromEntries(pedido.params.keys().map((c) => [c, pedido.params.get(c) ?? '']));
  const resposta = atender(pedido.method, pedido.url, pedido.body, params).catch((e) => {
    console.error(pedido.method, pedido.url, e);
    throw new HttpErrorResponse({ status: e instanceof Recusado ? e.status : 500, error: e, url: pedido.url });
  });
  if (pedido.url === '/api/estado') resposta.then(preparar, () => {});
  return from(resposta).pipe(map((body) => new HttpResponse({ status: 200, body, url: pedido.url })));
};

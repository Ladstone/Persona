// Banco de dados dentro do aparelho (IndexedDB). Uma tabela para cada tipo de registro, com os mesmos campos do backend.
// Diferença: as marcações do checklist ficam dentro do item, em "feitos".

// tabela → campo que identifica o registro ("id" é numerado pelo banco, menos nos jogos e nas cópias)
const CHAVES = {
  academia: 'data',
  fotos: 'id',
  livros: 'id',
  filmes: 'id',
  albuns: 'id',
  materias: 'id',
  sessoes: 'id',
  tarefas: 'id',
  compromissos: 'id',
  itens: 'id',
  notas: 'id',
  metas: 'id',
  riscos: 'aba',
  jogos: 'id',
  imagens: 'nome',
  copias: 'id',
} as const;
export type Tabela = keyof typeof CHAVES;
export type Registro = Record<string, any>;

// o que entra nas cópias: tudo que a pessoa registrou (os jogos vêm da internet de novo; as fotos são arquivos à parte)
export const TABELAS_DA_COPIA = (Object.keys(CHAVES) as Tabela[]).filter((t) => !['jogos', 'imagens', 'copias'].includes(t));
export type Dados = Partial<Record<Tabela, Registro[]>>;

let aberto: Promise<IDBDatabase> | undefined;

function abrir(): Promise<IDBDatabase> {
  return (aberto ??= new Promise<IDBDatabase>((ok, falhou) => {
    const pedido = indexedDB.open('persona', 3);
    // tabela nova no futuro: aumentar a versão acima; as que já existem não são mexidas
    pedido.onupgradeneeded = () => {
      const db = pedido.result;
      for (const [tabela, chave] of Object.entries(CHAVES)) {
        if (!db.objectStoreNames.contains(tabela)) {
          db.createObjectStore(tabela, { keyPath: chave, autoIncrement: chave === 'id' && !['jogos', 'copias'].includes(tabela) });
        }
      }
    };
    pedido.onsuccess = () => {
      const db = pedido.result;
      // se o sistema fechar o banco, o próximo pedido abre de novo
      db.onclose = () => (aberto = undefined);
      db.onversionchange = () => {
        db.close();
        aberto = undefined;
      };
      ok(db);
    };
    pedido.onerror = () => {
      aberto = undefined;
      falhou(pedido.error);
    };
  }));
}

// Faz o trabalho numa transação só: ou tudo é gravado, ou nada. Só termina quando está mesmo no disco.
async function transacaoEm<T>(tabelas: Tabela[], modo: IDBTransactionMode, trabalho: (tx: IDBTransaction, resultado: (r: T) => void) => void): Promise<T> {
  const db = await abrir();
  return new Promise<T>((ok, falhou) => {
    const tx = db.transaction(tabelas, modo, { durability: 'strict' });
    let r: T;
    tx.oncomplete = () => ok(r);
    tx.onabort = () => falhou(tx.error ?? new Error('A gravação foi cancelada'));
    try {
      trabalho(tx, (valor) => (r = valor));
    } catch (e) {
      falhou(e);
      tx.abort(); // sem isto, o que veio antes do erro seria gravado
    }
  });
}
function transacao<T>(tabela: Tabela, modo: IDBTransactionMode, trabalho: (t: IDBObjectStore, resultado: (r: T) => void) => void): Promise<T> {
  return transacaoEm<T>([tabela], modo, (tx, r) => trabalho(tx.objectStore(tabela), r));
}

// retrato de todas as tabelas no mesmo instante
export function lerTudo(): Promise<Dados> {
  return transacaoEm<Dados>(TABELAS_DA_COPIA, 'readonly', (tx, r) => {
    const dados: Dados = {};
    for (const t of TABELAS_DA_COPIA) {
      const p = tx.objectStore(t).getAll();
      p.onsuccess = () => (dados[t] = p.result);
    }
    r(dados);
  });
}

// Troca o conteúdo das tabelas pelo da cópia. Se um registro estiver estragado, nada muda.
// Tabela que a cópia não tem (criada numa versão mais nova do app) fica como está.
export function substituirTudo(dados: Dados): Promise<void> {
  return transacaoEm<void>(TABELAS_DA_COPIA, 'readwrite', (tx) => {
    for (const t of TABELAS_DA_COPIA) {
      const registros = dados[t];
      if (!registros) continue;
      const tabela = tx.objectStore(t);
      tabela.clear();
      for (const r of registros) {
        if (r[CHAVES[t]] === undefined) throw new Error(`Registro sem ${CHAVES[t]} em ${t}`);
        tabela.put(r);
      }
    }
  });
}

export function todos<T = Registro>(tabela: Tabela): Promise<T[]> {
  return transacao<T[]>(tabela, 'readonly', (t, r) => {
    const p = t.getAll();
    p.onsuccess = () => r(p.result);
  });
}

// registro novo; devolve com o id que recebeu
export function criar(tabela: Tabela, registro: Registro): Promise<Registro> {
  return transacao<Registro>(tabela, 'readwrite', (t, r) => {
    const p = t.add(registro);
    p.onsuccess = () => r({ ...registro, [CHAVES[tabela]]: p.result });
  });
}

export function gravar(tabela: Tabela, registro: Registro): Promise<Registro> {
  return transacao<Registro>(tabela, 'readwrite', (t, r) => {
    t.put(registro);
    r(registro);
  });
}

export function gravarVarios(tabela: Tabela, registros: Registro[]): Promise<void> {
  return transacao<void>(tabela, 'readwrite', (t) => registros.forEach((r) => t.put(r)));
}

// Lê, muda e grava na mesma transação: dois toques rápidos não passam um por cima do outro. undefined = não existe.
export function mudar(tabela: Tabela, chave: IDBValidKey, f: (antes: Registro) => Registro): Promise<Registro | undefined> {
  return transacao<Registro | undefined>(tabela, 'readwrite', (t, r) => {
    const p = t.get(chave);
    p.onsuccess = () => {
      if (!p.result) return;
      const depois = f(p.result);
      t.put(depois);
      r(depois);
    };
  });
}

export function apagar(tabela: Tabela, chave: IDBValidKey): Promise<void> {
  return transacao<void>(tabela, 'readwrite', (t) => {
    t.delete(chave);
  });
}

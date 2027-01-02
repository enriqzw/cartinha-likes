// ==UserScript==
// @name         cartinha: likes nas cartas da troca
// @namespace    https://cartinha.net/
// @version      4.67
// @novidade     Carta aberta pela "Quem quer" ou "Quem tem" agora também mostra a mediana do Leilão.
// @description  Mostra em cada carta quantas pessoas querem o personagem, quantas querem a obra e quantas têm, e a mediana de preço no Leilão.
// @match        https://cartinha.net/*
// @updateURL    https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.meta.js
// @downloadURL  https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.user.js
// @run-at       document-start
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      raw.githubusercontent.com
// ==/UserScript==

(() => {
  'use strict';
  // Com @grant o script roda separado da página; unsafeWindow é a janela do jogo.
  const pagina = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  if (pagina.__cartinhaLikes) return;
  pagina.__cartinhaLikes = true;

  // ---------- opções no menu do Tampermonkey (ficam salvas no próprio Tampermonkey) ----------
  // 1) desligar o script numa tela do site (ex. /trocas, /desejos): lá não busca nada nem mostra selo
  // 2) selos na janela de montar a troca ("Propor troca"), onde o jogo passou a mostrar os números
  // 3) estilo do selo: novo (ícones e fonte do jogo) ou antigo (emojis)
  // 4) avisos do jogo no topo da tela; começa desligada (ficam embaixo, como o jogo põe)
  // 5) em "Quem tem", clicar na pessoa já abre a tela de troca; desligada, o clique só abre a linha, como no jogo
  // 6) avisos enxutos: a pilha com cada aviso em duas linhas, que abre no completo com o mouse em cima; começa desligada
  // 7) propostas em aberto ao lado da janela da carta aberta
  // 8) "Quem quer" larga, com 2 pessoas por linha; começa desligada
  // 11) aviso de Troca rápida recusada; começa desligada (o aviso não aparece)
  // 13) (na aba Perfis salvos, não no menu) recados: guardar todos ou só os marcados
  // 12) a fita das Trocas abre a janela de nota ao salvar; desligada, o clique só salva (ou tira) a pessoa
  // 14) a animação de fundir cartas, uma ou por lote; desligada, vai direto para o resultado
  // 17) a mediana das cartas escolhidas, à direita da janela de troca; começa desligada
  // 16) likes, renda e raridades de cada proposta em Trocas; começa desligada
  // 15) desligar o script só nesta aba, em qualquer tela; as outras abas continuam como estão
  // Além delas, "Procurar atualização" consulta o GitHub na hora.
  const temMenu = typeof GM_registerMenuCommand === 'function';
  const gmLer = (nome, padrao) => {
    try { return typeof GM_getValue === 'function' ? GM_getValue(nome, padrao) : padrao; } catch { return padrao; }
  };
  const gmGravar = (nome, valor) => { try { if (typeof GM_setValue === 'function') GM_setValue(nome, valor); } catch {} };

  let estilo = gmLer('estilo', 'novo') === 'antigo' ? 'antigo' : 'novo'; // a 3.15 gravava 'pilulas' no lugar de 'novo'
  const desligadas = new Set(gmLer('telasDesligadas', []));
  // A "tela" é o primeiro pedaço do endereço: /trocas, /desejos, /jogadores...
  const telaAtual = () => '/' + (location.pathname.split('/')[1] || '');
  // Só esta aba: fica no sessionStorage, que é de cada aba. Continua desligada ao recarregar e volta a ligar quando a aba fecha.
  const ABA_DESLIGADA = 'clk-aba-desligada';
  let abaDesligada = false;
  try { abaDesligada = sessionStorage.getItem(ABA_DESLIGADA) === '1'; } catch {}
  const desligadaAqui = () => abaDesligada || desligadas.has(telaAtual());

  // Lê sempre do Tampermonkey: desligar numa aba vale na hora para as outras.
  const seloNaTroca = () => gmLer('seloNaTroca', true) !== false;

  const atalhoTroca = () => gmLer('atalhoTroca', true) !== false;

  const quemQuerLarga = () => gmLer('quemQuerLarga', false) === true;

  const animacaoDeFundir = () => gmLer('animacaoDeFundir', true) !== false;

  const notaAoSalvar = () => gmLer('notaAoSalvar', true) !== false;

  const compararTrocas = () => gmLer('compararTrocas', false) === true;

  const medianaNaTroca = () => gmLer('medianaNaTroca', false) === true;

  const propostasNaCarta = () => gmLer('propostasNaCarta', true) !== false;

  // A marca no <html> liga o CSS que leva os avisos do jogo para o topo.
  const avisosNoTopo = () => gmLer('avisosNoTopo', false) === true;
  const avisosEnxutos = () => gmLer('avisosEnxutos', false) === true;
  const recusasRapidas = () => gmLer('recusasRapidas', false) === true;
  const aplicarAvisosNoTopo = () => {
    document.documentElement.toggleAttribute('data-clk-avisos-topo', avisosNoTopo());
    document.documentElement.toggleAttribute('data-clk-enxuta', avisosEnxutos());
  };

  // ---------- aviso de versão nova ----------
  // Lê o número da versão no GitHub ao abrir o site e depois de hora em hora. Só avisa: quem instala é a
  // pessoa, na tela do Tampermonkey (ou o próprio Tampermonkey, na atualização automática dele).
  const ENDERECO = 'https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.user.js';
  const VERSAO = typeof GM_info !== 'undefined' && GM_info.script ? String(GM_info.script.version) : '';
  const CHECAGEM = 3600 * 1000;
  // "@novidade" do cabeçalho: uma frase sobre o que mudou, mostrada no aviso de versão nova e uma vez depois de atualizar.
  const novidadeDe = (cabecalho) => ((cabecalho || '').match(/^\/\/ @novidade[ \t]+(\S.*?)\s*$/m) || [])[1] || '';
  // O site só deixa a página falar com os endereços dele, então o que vem do GitHub é baixado pelo Tampermonkey (@connect no cabeçalho).
  const lerDoGitHub = (url) => new Promise((ok, erro) => {
    if (typeof GM_xmlhttpRequest !== 'function') { erro(new Error('sem GM_xmlhttpRequest')); return; }
    const falhou = (motivo) => () => erro(new Error('GitHub: ' + motivo));
    GM_xmlhttpRequest({ method: 'GET', url, anonymous: true, timeout: 30000,
      onload: (r) => { if (r.status === 200) ok(r.responseText); else falhou(r.status)(); },
      onerror: falhou('sem resposta'), ontimeout: falhou('demorou demais'), onabort: falhou('cancelado') });
  });
  const maisNova = (a, b) => { // 3.10 é mais nova que 3.9
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };
  let avisoDaVersao = null;
  // Ícone do Tampermonkey: é nele que a pessoa vai confirmar a atualização
  const ICONE_TM = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#1b1b1b"></rect>'
    + '<circle cx="7" cy="16" r="4.4" fill="#fff"></circle><circle cx="17" cy="16" r="4.4" fill="#fff"></circle>'
    + '<circle cx="7" cy="16" r="2.5" fill="#1b1b1b"></circle><circle cx="17" cy="16" r="2.5" fill="#1b1b1b"></circle></svg>';
  const fecharAviso = () => { if (avisoDaVersao) pilha.fechar(avisoDaVersao); avisoDaVersao = null; };
  const mostrarAviso = (texto, botoes = [], detalhe = '') => {
    fecharAviso();
    const el = document.createElement('div');
    el.className = 'clk-aviso';
    el.innerHTML = ICONE_TM;
    const t = document.createElement('span');
    t.textContent = texto;
    if (detalhe) {
      const d = document.createElement('small');
      d.textContent = detalhe;
      t.appendChild(d);
    }
    el.append(t, ...botoes.map(([nome, aoClicar, link]) => {
      const bt = document.createElement(link ? 'a' : 'button');
      if (link) { bt.href = link; bt.target = '_blank'; bt.rel = 'noopener'; bt.className = 'clk-aviso__sim'; } else bt.type = 'button';
      bt.textContent = nome;
      bt.addEventListener('click', aoClicar);
      return bt;
    }));
    // com botões, fica até a pessoa responder, mas atrás do que chegar: não tapa um lance coberto
    avisoDaVersao = pilha.mostrar(el, { titulo: texto, tempo: botoes.length ? null : 5000, peso: botoes.length ? -1 : 0, tipo: 'versao' });
  };
  const avisarVersao = (nova, novidade) => mostrarAviso(`Nova versão da extensão ${nova}`, [
    // o "depois" deixa o navegador abrir o link antes de o aviso mudar
    ['Atualizar', () => setTimeout(() => mostrarAviso('Depois de confirmar no Tampermonkey, recarregue a página.', [
      ['Recarregar', () => location.reload()], ['Fechar', fecharAviso],
    ])), ENDERECO],
    ['Agora não', () => { gmGravar('versaoIgnorada', nova); fecharAviso(); }],
  ], novidade);
  // Primeira vez que esta versão roda: conta o que ela trouxe. Quem vem da 3.49 ou de antes só vê a frase aqui.
  const contarNovidade = () => {
    if (abaDesligada) return;
    const novidade = typeof GM_info !== 'undefined' && novidadeDe(GM_info.scriptMetaStr);
    if (!VERSAO || gmLer('versaoVista', '') === VERSAO) return;
    gmGravar('versaoVista', VERSAO);
    if (novidade) mostrarAviso(`Extensão atualizada para a versão ${VERSAO}`, [['Entendi', fecharAviso]], novidade);
  };
  let checouEm = 0;
  const procurarVersao = async (pelaPessoa) => {
    if (!VERSAO) return;
    checouEm = Date.now();
    try {
      const cabecalho = await lerDoGitHub(ENDERECO.replace('.user.js', '.meta.js')); // só o cabeçalho, com o número da versão
      const m = cabecalho.match(/^\/\/ @version\s+(\d+(?:\.\d+)*)\s*$/m);
      if (!m) throw new Error('sem versão');
      if (maisNova(m[1], VERSAO)) {
        if (pelaPessoa || gmLer('versaoIgnorada', '') !== m[1]) avisarVersao(m[1], novidadeDe(cabecalho));
      } else if (pelaPessoa) mostrarAviso(`Você já tem a versão mais recente (${VERSAO}).`);
    } catch {
      if (pelaPessoa) mostrarAviso('Não consegui consultar o GitHub agora. Tente de novo mais tarde.');
    }
  };
  // Aba escondida não consulta; ao voltar para ela, consulta se já passou 1 h.
  const checarVersao = () => { if (!abaDesligada && !document.hidden && Date.now() - checouEm >= CHECAGEM) procurarVersao(false); };

  let menuIds = [];
  const montarMenu = () => {
    if (!temMenu) return;
    if (typeof GM_unregisterMenuCommand === 'function') for (const id of menuIds) GM_unregisterMenuCommand(id);
    menuIds = [];
    if (abaDesligada) { // as outras opções não fazem nada aqui
      menuIds.push(GM_registerMenuCommand('Ligar nesta aba  — está desligada', () => {
        try { sessionStorage.removeItem(ABA_DESLIGADA); } catch {}
        abaDesligada = false;
        ultimaTela = ''; // refaz o menu e o que depende da tela
        aplicarLigaDesliga();
        examinar();
        contarNovidade();
      }));
      return;
    }
    // O menu do Tampermonkey não tem grupos: o título é um item que não faz nada e nem fecha o menu.
    const grupo = (nome) => menuIds.push(GM_registerMenuCommand(`━━  ${nome}  ━━`, () => {}, { autoClose: false }));
    // Em cada grupo, da mais nova para a mais antiga: opção nova entra sempre no topo do grupo dela.
    grupo('TROCAS');
    menuIds.push(GM_registerMenuCommand(compararTrocas()
      ? 'Propostas: comparar likes, renda, raridades e desejos ✓  (desligar)'
      : 'Propostas: comparar likes, renda, raridades e desejos — desligado  (ligar)', () => {
      gmGravar('compararTrocas', !compararTrocas());
      montarMenu();
      agendar();
    }));
    menuIds.push(GM_registerMenuCommand(medianaNaTroca()
      ? 'Mediana das cartas escolhidas, ao lado da troca ✓  (desligar)'
      : 'Mediana das cartas escolhidas, ao lado da troca — desligado  (ligar)', () => {
      gmGravar('medianaNaTroca', !medianaNaTroca());
      montarMenu();
      agendar();
    }));
    menuIds.push(GM_registerMenuCommand(notaAoSalvar()
      ? 'Fita de salvar: abrir a janela de nota ✓  (só salvar direto)'
      : 'Fita de salvar: abrir a janela de nota — desligado  (ligar)', () => {
      gmGravar('notaAoSalvar', !notaAoSalvar());
      montarMenu();
      agendar();
    }));
    menuIds.push(GM_registerMenuCommand(quemQuerLarga()
      ? 'Quem quer: 2 perfis por linha ✓  (desligar)'
      : 'Quem quer: 2 perfis por linha — desligado  (ligar)', () => {
      gmGravar('quemQuerLarga', !quemQuerLarga());
      montarMenu();
      porCss();
      alargarQuemQuer();
    }));
    menuIds.push(GM_registerMenuCommand(propostasNaCarta()
      ? 'Propostas em aberto ao abrir uma carta ✓  (desligar)'
      : 'Propostas em aberto ao abrir uma carta — desligado  (ligar)', () => {
      gmGravar('propostasNaCarta', !propostasNaCarta());
      montarMenu();
      agendar();
    }));
    menuIds.push(GM_registerMenuCommand(atalhoTroca()
      ? 'Quem tem: clicar na pessoa abre a troca ✓  (desligar)'
      : 'Quem tem: clicar na pessoa abre a troca — desligado  (ligar)', () => {
      gmGravar('atalhoTroca', !atalhoTroca());
      montarMenu();
    }));
    grupo('AVISOS');
    menuIds.push(GM_registerMenuCommand(recusasRapidas()
      ? 'Aviso de Troca rápida recusada ✓  (desligar)'
      : 'Aviso de Troca rápida recusada — desligado  (ligar)', () => {
      gmGravar('recusasRapidas', !recusasRapidas());
      montarMenu();
    }));
    menuIds.push(GM_registerMenuCommand(avisosEnxutos()
      ? 'Avisos enxutos, em duas linhas ✓  (voltar aos completos)'
      : 'Avisos enxutos, em duas linhas — desligado  (ligar)', () => {
      gmGravar('avisosEnxutos', !avisosEnxutos());
      montarMenu();
      aplicarAvisosNoTopo();
      pilha.arrumar();
    }));
    menuIds.push(GM_registerMenuCommand(avisosNoTopo()
      ? 'Avisos do jogo no topo da tela ✓  (voltar para baixo)'
      : 'Avisos do jogo no topo da tela — desligado  (ligar)', () => {
      gmGravar('avisosNoTopo', !avisosNoTopo());
      montarMenu();
      aplicarAvisosNoTopo();
      pilha.arrumar();
    }));
    grupo('SELOS NAS CARTAS');
    menuIds.push(GM_registerMenuCommand(estilo === 'antigo'
      ? 'Estilo do selo: antigo ✓  (mudar para o novo)'
      : 'Estilo do selo: novo ✓  (mudar para o antigo)', () => {
      estilo = estilo === 'antigo' ? 'novo' : 'antigo';
      gmGravar('estilo', estilo);
      montarMenu();
      redesenharTodos();
    }));
    menuIds.push(GM_registerMenuCommand(seloNaTroca()
      ? 'Selo na lista de cartas da troca ✓  (desligar)'
      : 'Selo na lista de cartas da troca — desligado  (ligar)', () => {
      gmGravar('seloNaTroca', !seloNaTroca());
      montarMenu();
      aplicarSeloNaTroca();
    }));
    grupo('GERAL');
    menuIds.push(GM_registerMenuCommand('Desligar só nesta aba  (recarrega a página)', () => {
      try { sessionStorage.setItem(ABA_DESLIGADA, '1'); } catch { return; }
      location.reload(); // recarregada, a aba não fica com nada do script na tela
    }));
    menuIds.push(GM_registerMenuCommand(animacaoDeFundir()
      ? 'Animação de fundir cartas ✓  (desligar)'
      : 'Animação de fundir cartas — desligada  (ligar)', () => {
      gmGravar('animacaoDeFundir', !animacaoDeFundir());
      montarMenu();
    }));
    const tela = telaAtual();
    menuIds.push(GM_registerMenuCommand(desligadaAqui()
      ? `Ligar nesta tela (${tela})  — está desligada`
      : `Desligar nesta tela (${tela})`, () => {
      if (desligadas.has(tela)) desligadas.delete(tela); else desligadas.add(tela);
      gmGravar('telasDesligadas', [...desligadas]);
      montarMenu();
      aplicarLigaDesliga();
    }));
    // só quando há o que ver: serve para entender números que sumiram, e quase nunca é preciso
    if (recusasDoDia().length) menuIds.push(GM_registerMenuCommand('Ver recusas do site', () => mostrarRecusas()));
    if (VERSAO) menuIds.push(GM_registerMenuCommand(`Procurar atualização  (instalada: ${VERSAO})`, () => procurarVersao(true)));
  };

  // Em 30/12/2026 o jogo passou de api.cartinha.net para cartinha.net/v1. Ao ler as buscas dele, valem os dois endereços.
  const API = 'https://cartinha.net/v1';
  const DA_API = /^https:\/\/(?:api\.)?cartinha\.net\/v1(?=\/)/;
  // Telas (Catálogo, Coleção) onde a grade do jogo já mostra esses números; lá só as janelas (modais) ganham selo.
  const IGNORAR = [/^\/catalogo/, /^\/colecao/];
  // Partes de qualquer tela onde as cartas não ganham selo.
  const SEM_SELO = '[class*="chaveiro"], .hall, .obras-novas, .clk-troca, .clk-pilha, .clk-filtro, .clk-abertas, .clk-medianas, .clk-desejadas, .clk-estilos, .clk-sugestoes, .busca-carta__item';
  const TTL = 12 * 3600 * 1000;  // depois de 12 h, mostra o guardado e atualiza por trás
  const INTERVALO = 1500;        // no mínimo 1,5 s entre uma busca e outra do script
  const DEVAGAR = 5 * 60 * 1000;  // depois de uma pausa, fica este tempo com o dobro do intervalo
  const PAUSA = 60 * 1000;       // se o site reclamar de excesso (429) sem dizer o tempo, o script fica 1 min sem buscar

  // chave = pasta da imagem (ex. "/images/games/hollow-knight/pale-king")
  // Na memória ficam só as cartas desta visita; o resto mora no IndexedDB.
  const stats = new Map();   // chave -> {quer, obra, tem, nome, em}
  const refs = new Map();    // chave -> {cid, wid, nome}
  const obrasBuscadas = new Map(); // work_id -> Promise

  // ---------- cache guardado entre visitas (IndexedDB, sem limite) ----------
  // Banco "cartinha-likes", tabela "cartas": um registro por personagem,
  // {k, cid, wid, nome, quer, obra, tem, em}. Só se lê a carta que aparece na tela.
  const abrirBanco = () => new Promise((ok, erro) => {
    const pedido = indexedDB.open('cartinha-likes', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('cartas', { keyPath: 'k' });
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => erro(pedido.error);
  });
  // Nada pode esperar para sempre: passou do prazo, desiste e segue sem aquilo.
  const comPrazo = (p, ms, oQue) => new Promise((ok, erro) => {
    const t = setTimeout(() => erro(new Error('cartinha-likes: sem resposta de ' + oQue)), ms);
    p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); erro(e); });
  });
  const banco = comPrazo(abrirBanco(), 3000, 'IndexedDB').catch((e) => { console.warn('cartinha-likes: sem IndexedDB', e); return null; });

  const guardarNaMemoria = (r) => {
    if (r.wid || r.cid) refs.set(r.k, { cid: r.cid, wid: r.wid, nome: r.nome });
    if (typeof r.tem === 'number' && !(stats.get(r.k)?.em > r.em)) {
      stats.set(r.k, { quer: r.quer, obra: r.obra, tem: r.tem, nome: r.nome, em: r.em });
    }
  };

  // Lê uma carta do banco (uma vez por visita) e põe na memória.
  const lidos = new Map(); // chave -> Promise
  const lerDoBanco = (k) => {
    if (!lidos.has(k)) {
      lidos.set(k, banco.then((db) => db && comPrazo(new Promise((ok) => {
        const pedido = db.transaction('cartas').objectStore('cartas').get(k);
        pedido.onsuccess = () => { if (pedido.result) guardarNaMemoria(pedido.result); ok(); };
        pedido.onerror = () => ok();
      }), 3000, 'IndexedDB')));
    }
    return lidos.get(k);
  };

  // Um registro qualquer do banco, ou null.
  const doBanco = async (chaveDoRegistro) => {
    const db = await banco;
    return db && comPrazo(new Promise((ok) => {
      const pedido = db.transaction('cartas').objectStore('cartas').get(chaveDoRegistro);
      pedido.onsuccess = () => ok(pedido.result || null);
      pedido.onerror = () => ok(null);
    }), 3000, 'IndexedDB').catch(() => null);
  };
  // Listas de vida curta que valem também depois de recarregar e nas outras abas: "#<tipo>:<id>". Algumas dependem de quem está
  // jogando (a lista de desejos, os amigos): só servem para a mesma conta, que é o apelido no menu do jogo.
  const PRAZOS = {
    querem: 3600 * 1000,       // quem quer a carta, na "Quem tem"
    queremobra: 6 * 3600 * 1000, // quem quer a obra inteira: lista longa, que vale para todos os personagens dela
    donos: 10 * 60 * 1000,     // quem tem a carta, no "Buscar carta"
    raras: 30 * 60 * 1000,     // de cada pessoa da "Quem quer": quantas de cada tipo...
    queridas: 30 * 60 * 1000,  // ...as mais desejadas...
    cartas: 5 * 60 * 1000,     // ...e as cartas dela
    jatem: 10 * 60 * 1000,     // na troca: o que a outra pessoa já tem
    meustipos: 10 * 60 * 1000, // nas propostas: em que nível e raridades você tem um personagem fora da sua lista
    recusas: Infinity,         // com quem uma troca já não deu certo, na "Quem tem"
    eu: Infinity,              // o código de quem está jogando
  };
  const contaNaTela = () => { const el = document.querySelector('.casca__eu .pessoa__apelido'); return el ? el.textContent.trim() : ''; };
  const guardarCurto = async (tipo, id, dados) => {
    const conta = contaNaTela(), db = await banco;
    if (!db || !conta) return;
    try { db.transaction('cartas', 'readwrite').objectStore('cartas').put({ ...dados, k: `#${tipo}:${id}`, conta }); } catch (e) { console.warn(e); }
  };
  const pegarCurto = async (tipo, id) => {
    const g = await doBanco(`#${tipo}:${id}`);
    return g && g.conta && g.conta === contaNaTela() && Date.now() - g.em < PRAZOS[tipo] ? g : null;
  };
  // Apaga os registros desses tipos que venceram (ou todos, sem olhar o prazo).
  const limparCurtos = async (tipos, todos = false) => {
    const db = await banco;
    if (!db) return;
    const loja = db.transaction('cartas', 'readwrite').objectStore('cartas');
    for (const tipo of tipos) {
      loja.openCursor(IDBKeyRange.bound(`#${tipo}:`, `#${tipo};`, false, true)).onsuccess = (ev) => {
        const c = ev.target.result;
        if (!c) return;
        if (todos || !(Date.now() - c.value.em < PRAZOS[tipo])) c.delete();
        c.continue();
      };
    }
  };
  setTimeout(() => limparCurtos(Object.keys(PRAZOS)).catch((e) => console.warn(e)), 10000);
  // As listas da "Quem quer" são as cartas da sua lista de desejos: se ela mudou, o que está no banco não serve mais.
  const DESEJOS_VISTOS = 'clk-desejos-vistos';
  const conferirDesejos = (caminho, j) => {
    let marca = '';
    if (caminho === '/me/wishlist' && j && Array.isArray(j.characters) && Array.isArray(j.works)) {
      const ids = [...j.characters.map((c) => c.character_id || c.id), ...j.works.map((o) => o.id)].sort().join();
      let n = 0;
      for (let i = 0; i < ids.length; i++) n = (n * 31 + ids.charCodeAt(i)) | 0;
      marca = ids.length + ':' + n;
    }
    if (marca && localStorage.getItem(DESEJOS_VISTOS) === marca) return;
    try { localStorage.setItem(DESEJOS_VISTOS, marca); } catch {}
    desejosPorRara.clear();
    limparCurtos(['raras', 'queridas', 'cartas'], true).catch((e) => console.warn(e));
  };
  const desejosPorRara = new Map(); // raridade -> os seus desejados que alguém tem nela, para os filtros da Lista de desejos
  // O maior nível que você tem de cada desejado, ou null se só tem versão especial (na tela o jogo troca null por 1).
  const meusNiveis = new Map();
  const guardarMeusNiveis = (j) => {
    for (const c of (j && Array.isArray(j.characters) && j.characters) || []) if ('highest_level_owned' in c) meusNiveis.set(c.character_id || c.id, c.highest_level_owned);
  };
  // Em que tipos você tem cada personagem: { em, nivel (o maior, ou 0), raras }. Vem na lista de desejos e no Catálogo.
  const meusTipos = new Map();
  const guardarMeusTipos = (lista) => {
    for (const c of Array.isArray(lista) ? lista : []) {
      if (!c || !('owned' in c) || !('highest_level_owned' in c)) continue;
      const raras = Object.values(RARAS).filter((x) => c[x[0] === 'holographic' ? 'has_holo' : 'has_' + x[0]]).map((x) => x[1]);
      meusTipos.set(c.character_id || c.id, { em: Date.now(), nivel: (c.owned && c.highest_level_owned) || 0, raras });
    }
  };
  // A sua lista de desejos: o jogo a baixa ao abrir e a recebe inteira de novo a cada coração posto ou tirado. Nenhuma busca a mais.
  let meusDesejos = null;
  const guardarMeusDesejos = (j) => {
    if (!j || !Array.isArray(j.characters) || !Array.isArray(j.works)) return;
    meusDesejos = { personagens: new Set(j.characters.map((c) => c.character_id || c.id)), obras: new Set(j.works.map((o) => o.id)) };
    if (compararTrocas()) agendar();
  };
  // Na vez da carta: ela pode ter chegado por outra busca, ou por outra aba, enquanto esperava.
  const jaChegou = async (k) => {
    if (fresco(k)) return true;
    const r = await doBanco(k);
    if (r) guardarNaMemoria(r);
    return !!fresco(k);
  };

  // Gravação em lotes: junta o que chegou e grava numa transação só, a cada 1 s.
  const pendentes = new Set();
  let salvarTimer = null;
  const salvar = (k) => {
    pendentes.add(k);
    if (salvarTimer) return;
    salvarTimer = setTimeout(async () => {
      salvarTimer = null;
      const lote = [...pendentes];
      pendentes.clear();
      const db = await banco;
      if (!db) return;
      const loja = db.transaction('cartas', 'readwrite').objectStore('cartas');
      for (const k of lote) {
        const novo = { k, ...(refs.get(k) || {}), ...(stats.get(k) || {}) };
        // junta com o que já está gravado, para não apagar números com um registro só de referência
        const pedido = loja.get(k);
        pedido.onsuccess = () => loja.put(Object.assign({}, pedido.result || {}, novo));
      }
    }, 1000);
  };

  // Versão 1.1/1.2 guardava no localStorage: passa para o banco e apaga de lá.
  try {
    const antigo = JSON.parse(localStorage.getItem('clk-cache-v1') || 'null');
    if (antigo) {
      for (const [k, [quer, obra, tem, nome, em]] of Object.entries(antigo.s || {})) {
        stats.set(k, { quer, obra, tem, nome, em });
        salvar(k);
      }
      for (const [k, [cid, wid, nome]] of Object.entries(antigo.r || {})) { refs.set(k, { cid, wid, nome }); salvar(k); }
      localStorage.removeItem('clk-cache-v1');
    }
  } catch {}

  // Obras em que o jogo desliga o "desejar a obra inteira" (whole_wish_disabled na API): Solo e Álbuns.
  // Saem do próprio caminho da imagem (/images/<formato>/<obra>/<personagem>), sem busca nenhuma.
  const OBRAS_SEM_SENTIDO = new Set(['solo', 'albuns']);
  const obraSemSentido = (k) => {
    const obra = (k.split('/')[3] || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
    return OBRAS_SEM_SENTIDO.has(obra);
  };

  const chavesPorSrc = new Map();
  const chave = (url) => {
    if (chavesPorSrc.has(url)) return chavesPorSrc.get(url);
    if (chavesPorSrc.size > 5000) chavesPorSrc.clear();
    const k = chaveDe(url);
    chavesPorSrc.set(url, k);
    return k;
  };
  const chaveDe = (url) => {
    try {
      const u = new URL(url, location.href);
      if (!u.hostname.endsWith('cartinha.net') || !u.pathname.startsWith('/images/')) return null;
      const p = decodeURIComponent(u.pathname).split('/');
      p.pop();
      return p.join('/').toLowerCase();
    } catch { return null; }
  };

  // Guarda o que vier de qualquer objeto da API que tenha personagem + imagem.
  const anotar = (o) => {
    const imgs = [o.image, o.image_thumb, ...(o.photos || []), ...(o.photos_thumb || [])].filter(Boolean);
    const ks = [...new Set(imgs.map(chave).filter(Boolean))];
    if (!ks.length) return;
    const wid = o.work && o.work.id;
    for (const k of ks) {
      const antes = refs.get(k) || {}; // nem toda resposta traz a obra: não apaga a que já se sabia
      refs.set(k, { cid: o.character_id, wid: wid || antes.wid, nome: o.character_name || antes.nome });
      // Só confia em objetos do catálogo (trazem os três números); outras rotas mandam campos parciais.
      if (typeof o.owners === 'number' && typeof o.wanters_work === 'number') {
        stats.set(k, {
          quer: o.wanters_character ?? o.wanters ?? 0,
          obra: o.wanters_work,
          tem: o.owners,
          nome: o.character_name,
          em: Date.now(),
        });
      }
      salvar(k);
    }
  };
  const varrer = (x, n = 0) => {
    if (!x || typeof x !== 'object' || n > 8) return;
    if (Array.isArray(x)) { for (const y of x) varrer(y, n + 1); return; }
    if (x.character_id) anotar(x);
    for (const v of Object.values(x)) if (v && typeof v === 'object') varrer(v, n + 1);
  };

  // As fotos de cada personagem. Só o catálogo traz todas: a carta de alguém traz apenas a foto daquela cópia.
  const fotosPorPersonagem = new Map(); // character_id -> { cid, em, fotos: [{url, mini}], natal, holo, corrompida, pixelada, album }
  // Ficam no banco ("#fotos:<id>"): as fotos quase não mudam. O prazo longo é para o caso de o jogo pôr uma nova; se um
  // endereço vencer (ele vem assinado), a foto não abre e as do personagem são pedidas de novo (ver fotosVencidas).
  const TTL_FOTOS = 30 * 24 * 3600 * 1000;
  const guardarFotos = (d) => {
    const par = (url, mini) => (url ? { url, mini: mini || url } : null);
    const novas = [];
    for (const e of (d && d.entries) || []) {
      if (!e || !e.character_id) continue;
      const varias = (e.photos || []).some(Boolean);
      const fotos = (varias ? e.photos.map((u, i) => par(u, (e.photos_thumb || [])[i])) : [par(e.image, e.image_thumb)]).filter(Boolean);
      if (!fotos.length) continue;
      const registro = {
        cid: e.character_id, em: Date.now(), fotos, album: !!e.work && e.work.slug === 'albuns',
        natal: par(e.special_image_2, e.special_image_2_thumb), holo: par(e.special_image_3, e.special_image_3_thumb),
        corrompida: par(e.special_image_4, e.special_image_4_thumb), pixelada: par(e.special_image_5, e.special_image_5_thumb),
      };
      fotosPorPersonagem.set(e.character_id, registro);
      novas.push(registro);
    }
    if (novas.length) {
      banco.then((db) => {
        if (!db) return;
        const loja = db.transaction('cartas', 'readwrite').objectStore('cartas');
        for (const p of novas) loja.put({ k: '#fotos:' + p.cid, ...p });
      }).catch((e) => console.warn(e));
    }
  };

  // Roda quando o navegador estiver folgado, para não disputar com o jogo.
  const ocioso = typeof requestIdleCallback === 'function'
    ? (f) => requestIdleCallback(f, { timeout: 1500 })
    : (f) => setTimeout(f, 50);

  // Lê as respostas da API que o próprio jogo pede (não muda nada nelas, fora a ordem das cartas na "Quem quer": ver cartasEmOrdem). O jogo guarda o fetch antes de o script
  // rodar, então trocar o fetch não adianta: a leitura é no text()/json() da resposta, por onde todas passam.
  const fetchOriginal = pagina.fetch.bind(pagina);
  const daExtensao = new WeakSet(); // respostas das buscas do script: api() já cuida delas
  let pendentesDoJogo = { em: 0, d: null }; // as propostas em aberto, da última vez que o jogo as baixou
  // Depois da lista inteira, o jogo pede só o que mudou (?since=): sozinha, essa resposta não é a lista. Junta como ele faz.
  const enviadas = new Map(); // id -> { rapida, nomes }: as propostas suas já vistas, para saber depois o que foi recusado
  const guardarPendentes = (j) => {
    for (const t of j.sent || []) {
      const q = t.receiver;
      if (q) enviadas.set(t.id, { rapida: !!t.counter_only, nomes: [q.display_name, q.nickname, '@' + q.nickname].map((n) => String(n || '').replace(/\s+/g, ' ').trim()) });
    }
    if (!j.delta) { pendentesDoJogo = { em: Date.now(), d: j }; return; }
    const antes = pendentesDoJogo.d;
    if (!antes) return; // sem a lista inteira não há em que juntar: o painel pede a dele
    const novas = [...(j.sent || []), ...(j.received || [])];
    const sairam = new Set([...(j.gone || []), ...novas.map((t) => t.id)]);
    const juntar = (lado) => [...(j[lado] || []), ...(antes[lado] || []).filter((t) => !sairam.has(t.id))];
    pendentesDoJogo = { em: Date.now(), d: { sent: juntar('sent'), received: juntar('received') } };
  };
  const historicoVisto = new Map(); // id -> a troca do Histórico como o site mandou, com os recados: o botão de salvar recado usa
  const lerDoJogo = (url, j) => {
    const caminho = new URL(url).pathname.replace(/^\/v1/, '');
    if (caminho === '/me/trades/history') {
      for (const t of j.items || []) { historicoVisto.delete(t.id); historicoVisto.set(t.id, t); }
      while (historicoVisto.size > 1000) historicoVisto.delete(historicoVisto.keys().next().value);
      if (recusas) anotarRecusas(j.items);
    }
    if (caminho === '/works') { guardarNomesDasObras(j); obrasP = Promise.resolve(mapaDasObras(j)); obrasEm = Date.now(); return; }
    if (caminho.startsWith('/me/wishlist')) { conferirDesejos(caminho, j); guardarMeusNiveis(j); guardarMeusTipos(j.characters); guardarMeusDesejos(j); }
    if (caminho === '/me/trades/pending') guardarPendentes(j);
    if (/^\/me\/trades\/(pending|history|[0-9a-f-]{36}\/previous)$/i.test(caminho)) ocioso(() => { try { guardarRecados([...(j.sent || []), ...(j.received || []), ...(j.items || [])]); } catch (e) { console.warn(e); } });
    if (/^\/me\/minigames\/mais-ou-menos(\/|$)/.test(caminho)) lerMaisOuMenos(j);
    // Os leilões entram na hora, antes de a tela ser examinada: assim a lista não é pedida de novo.
    if (caminho === '/auctions') (j.items || []).forEach((a) => { if (a && a.status === 'open') anotarLeilao(a); });
    else if (/^\/auctions\/[0-9a-f-]{36}$/i.test(caminho)) anotarLeilao(j);
    if (caminho === '/catalog') { guardarFotos(j); guardarMeusTipos(j.entries); }
    // Com uma raridade ou o foil ligados no Catálogo, "owners" é só quem tem naquela raridade: não vale como o total do personagem.
    const parcial = caminho === '/catalog' && /[?&](owned_as|foil)=/.test(url);
    if (caminho === '/me/cards') { // "Só os que <pessoa> tem" ligado na troca
      const id = new URL(url).searchParams.get('owned_by_user_id');
      if (id) for (const c of j.slots || []) jaTemDe(id).tem.set(c.character_id, Date.now());
    }
    if (caminho.startsWith('/users/')) lerRarasDoJogo(url, j);
    if (/^\/catalog\/[0-9a-f-]{36}\/wanters$/i.test(caminho)) lerQuemQuer(j);
    ocioso(() => { varrer(parcial ? (j.entries || []).map((e) => ({ ...e, owners: undefined })) : j); agendar(); });
  };
  for (const [nome, ler] of [['text', JSON.parse], ['json', (v) => v]]) {
    const original = pagina.Response.prototype[nome];
    pagina.Response.prototype[nome] = function () {
      const p = original.call(this);
      try {
        const { url, status, ok } = this;
        if (DA_API.test(url) && !daExtensao.has(this)) {
          if (status === 429) pausar(this, 'jogo', url); // o próprio jogo levou bronca: o script também espera
          else if (ok) {
            p.then((v) => lerDoJogo(url, ler(v))).catch(() => {});
            if (url.includes('/cards?') && buscaDaLinha(url)) {
              return p.then(async (v) => {
                try { const j = await cartasEmOrdem(url, ler(v)); return nome === 'text' ? JSON.stringify(j) : j; } catch (e) { console.warn(e); return v; }
              });
            }
          }
        } else if (ok && url === location.origin + '/backend/auth/cartinha-token') { // o jogo renovou: serve para o script
          p.then((v) => { const j = ler(v); if (j && j.token) guardarToken(j); }).catch(() => {});
        }
      } catch {}
      return p;
    };
  }

  // Token igual ao que o jogo usa.
  let token = null, tokenAte = 0, tokenP = null;
  const guardarToken = (j) => {
    token = j.token;
    tokenAte = Date.parse(j.expires_at || '') || Date.now() + 300000;
    return token;
  };
  const pegarToken = async () => {
    if (token && Date.now() < tokenAte - 30000) return token;
    if (!tokenP) {
      tokenP = fetchOriginal('/backend/auth/cartinha-token', { method: 'POST', credentials: 'include' })
        .then((r) => {
          if (r.status === 429) pausar(r, 'extensão', '/backend/auth/cartinha-token');
          if (!r.ok) throw new Error('cartinha-likes: ' + r.status + ' no token');
          return r.json();
        })
        .then(guardarToken)
        .finally(() => { tokenP = null; });
    }
    return tokenP;
  };
  // ---------- ritmo das buscas ----------
  // Uma busca por vez, com INTERVALO entre elas. Se o site responder 429 ("muitas ações"),
  // pausa por PAUSA (ou pelo Retry-After do site). A pausa fica no localStorage: vale para todas as abas.
  const sono = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // Horário absurdo no futuro (relógio do computador mudou) não pode travar as buscas para sempre.
  const horario = (nome, maximo) => {
    const v = Number(localStorage.getItem(nome) || 0);
    return v > Date.now() + maximo ? 0 : v;
  };
  const pausaAte = () => horario('clk-pausa-ate', 15 * 60 * 1000);
  // Quanto falta para a pausa acabar ("2:41"). O relógio abaixo atualiza o texto a cada segundo.
  const faltaDaPausa = () => {
    const seg = Math.ceil((pausaAte() - Date.now()) / 1000);
    return seg > 0 ? `↻ ${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}` : '…';
  };
  const htmlDaPausa = () => `<span class="clk-falta">${faltaDaPausa()}</span>`;
  setInterval(() => {
    if (document.hidden) return;
    const marcas = document.querySelectorAll('.clk-falta');
    if (!marcas.length) return;
    const texto = faltaDaPausa();
    // troca o valor do nó de texto, sem criar nós: assim não dispara o examinar
    for (const m of marcas) if (m.firstChild && m.firstChild.data !== texto) m.firstChild.data = texto;
  }, 1000);
  // Diário das recusas: as últimas 50, só neste navegador. Aparece em "Ver recusas do site", no menu, se houve alguma nas últimas 24 h.
  const RECUSAS = 'clk-recusas';
  const lerRecusas = () => {
    try { const l = JSON.parse(localStorage.getItem(RECUSAS) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
  };
  const recusasDoDia = () => lerRecusas().filter((x) => Date.now() - x.em < 24 * 3600 * 1000);
  const anotarRecusa = (quem, busca, pediu) => {
    const primeira = !recusasDoDia().length;
    const nova = { em: Date.now(), quem, tela: location.pathname, busca: String(busca).replace(DA_API, ''), pediu, versao: VERSAO };
    try { localStorage.setItem(RECUSAS, JSON.stringify([...lerRecusas(), nova].slice(-50))); } catch {}
    if (primeira) montarMenu(); // a opção entra no menu na hora
  };
  function mostrarRecusas() {
    const l = lerRecusas();
    if (!l.length) { mostrarAviso('Nenhuma recusa do site registrada até agora.'); return; }
    const hoje = recusasDoDia().length;
    alert(`Recusas do site: ${hoje} nas últimas 24 h, ${l.length} guardadas. As 10 mais recentes:\n\n`
      + l.slice(-10).reverse().map((x) => `${new Date(x.em).toLocaleString('pt-BR')} · ${x.quem} · na tela ${x.tela}\n${x.busca}\n`
        + (x.pediu ? `o site pediu ${x.pediu} s` : 'o site não disse quanto esperar')).join('\n\n'));
  }
  function pausar(resposta, quem, busca) {
    const segundos = Number(resposta && resposta.headers && resposta.headers.get('Retry-After')) || 0;
    anotarRecusa(quem, busca, segundos);
    const pedida = segundos * 1000 || PAUSA;
    const espera = Math.min(pedida, 14 * 60 * 1000);
    const ate = Math.max(pausaAte(), Date.now() + espera);
    try {
      localStorage.setItem('clk-pausa-ate', String(ate));
      localStorage.setItem('clk-devagar-ate', String(ate + DEVAGAR));
    } catch {}
    console.warn('cartinha-likes: o site pediu calma; buscas pausadas até', new Date(ate).toLocaleTimeString());
    // quem está na fila mostra que é pausa, e não um "…" sem explicação
    for (const selo of document.querySelectorAll('.clk-selo.clk-carregando')) {
      const img = selo.parentElement && selo.parentElement.querySelector(':scope > img');
      if (img && selo.dataset.k) desenhar(img, selo.dataset.k, 'pausa');
    }
  }
  const ultimaBusca = () => horario('clk-ultima-busca', 0);
  const esperarVez = async () => {
    for (;;) {
      const devagar = horario('clk-devagar-ate', 20 * 60 * 1000) > Date.now() ? 2 : 1;
      const espera = Math.max(ultimaBusca() + INTERVALO * devagar, pausaAte()) - Date.now();
      if (espera <= 0 && vagasNoMinuto() > 0) break;
      await sono(espera > 0 ? espera : 1000); // sem vaga no minuto: olha de novo daqui a pouco
    }
    try { localStorage.setItem('clk-ultima-busca', String(Date.now())); } catch {}
  };
  // O site aceita 120 buscas por minuto em cartinha.net/v1 (medido em 30/12/2026: recusou na 121ª; no endereço antigo eram 300).
  // A conta junta tudo, de todas as abas: as do script entram em api(), na hora de sair, e as do jogo quando aparecem no registro do
  // navegador. O script para em TETO_POR_MINUTO: o resto fica para o jogo, que gasta umas 25 só para abrir uma tela.
  const TETO_POR_MINUTO = 85;
  const buscasDoMinuto = () => {
    try { return JSON.parse(localStorage.getItem('clk-pessoas-vistas') || '[]').filter(([em]) => em <= Date.now() && Date.now() - em < 60000); } catch { return []; }
  };
  const anotarBuscas = (novas) => { try { localStorage.setItem('clk-pessoas-vistas', JSON.stringify([...buscasDoMinuto(), ...novas])); } catch {} };
  const vagasNoMinuto = () => TETO_POR_MINUTO - buscasDoMinuto().reduce((t, [, n]) => t + n, 0);
  const minhasBuscas = new Set(); // endereços pedidos por api(), já contados: não contam de novo quando aparecem no registro
  try {
    new PerformanceObserver((l) => {
      const doJogo = l.getEntries().filter(({ name }) => DA_API.test(name) && !minhasBuscas.delete(name));
      if (doJogo.length) anotarBuscas(doJogo.map((e) => [Math.floor(performance.timeOrigin + e.startTime), 1]));
    }).observe({ type: 'resource', buffered: true });
  } catch (e) { console.warn('cartinha-likes: sem o registro de buscas, as do jogo não entram na conta', e); }
  const siteReclamou = () => horario('clk-devagar-ate', 20 * 60 * 1000) > Date.now();

  // "jaVai": sem o intervalo entre buscas (o Mais ou menos dá 10 s por palpite), mas nunca durante uma pausa.
  const api = async (caminho, jaVai = false) => {
    if (!jaVai) await esperarVez();
    else if (pausaAte() > Date.now()) throw new Error('cartinha-likes: buscas em pausa');
    // a pessoa pode ter desligado a tela enquanto a busca esperava a vez
    if (desligadaAqui()) throw new Error('cartinha-likes: tela desligada, busca cancelada');
    anotarBuscas([[Date.now(), 1]]); // antes de qualquer espera: quem sai junto já conta
    minhasBuscas.add(new URL(API + caminho).href);
    const chaveApi = await comPrazo(pegarToken(), 15000, 'token');
    const r = await comPrazo(fetchOriginal(API + caminho, { headers: { Authorization: 'Bearer ' + chaveApi } }), 15000, caminho);
    daExtensao.add(r);
    if (r.status === 429) pausar(r, 'extensão', caminho);
    if (r.status === 401) token = null; // venceu: pega outro na próxima
    if (!r.ok) throw new Error('cartinha-likes: ' + r.status + ' em ' + caminho);
    const d = await comPrazo(r.json(), 15000, caminho);
    if (caminho.startsWith('/catalog?')) guardarFotos(d);
    return d;
  };

  // Selos das cartas: até 5 buscas juntas a cada vez. Aparecem em quase toda tela, então a folga é maior que a das outras
  // leituras em grupo: com 50 buscas no último minuto, ou com o site reclamando, volta a ser uma por vez.
  const SELOS_POR_VEZ = 5, SELOS_POR_MINUTO = 50;
  const quantosSelos = () => siteReclamou() ? 1
    : Math.max(1, Math.min(SELOS_POR_VEZ, SELOS_POR_MINUTO - (TETO_POR_MINUTO - vagasNoMinuto())));
  const selosEsperando = [];
  let soltandoSelos = false;
  const soltarSelos = async () => {
    if (soltandoSelos) return;
    soltandoSelos = true;
    while (selosEsperando.length) {
      await esperarVez();
      const vao = selosEsperando.splice(0, quantosSelos());
      for (const ir of vao) ir();
    }
    soltandoSelos = false;
  };
  const apiDoSelo = async (caminho) => {
    await new Promise((ir) => { selosEsperando.push(ir); soltarSelos(); });
    return api(caminho, true);
  };

  // Fila de uma busca por vez (os selos, até 5). Antes de buscar, confere se alguma carta que precisa disso
  // ainda está na tela; se a pessoa já saiu dali, a busca é descartada.
  const fila = [];
  let rodando = false;
  // Perto da tela = a mesma folga de 200 px do observador "visivel". Quem já passou rolando não gasta busca.
  const perto = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom >= -200 && r.top <= innerHeight + 200;
  };
  // Na tela = tem selo perto da tela, ou o selo está esperando o próximo quadro para ser desenhado.
  const naTela = (ks) => [...ks].some((k) =>
    [...document.querySelectorAll(`.clk-selo[data-k="${CSS.escape(k)}"]`)].some((x) => perto(x.parentElement))
    || [...pedidos.values()].some((p) => p.k === k));
  // Quem não é selo de carta (a média do leilão) diz por conta própria se ainda precisa e que prioridade tem.
  const naFila = (ks, fn, { precisa, nota, obra } = {}) => new Promise((ok, erro) => {
    fila.push({ ks, fn, ok, erro, precisa, nota, obra });
    rodarFila();
  });
  // Quem passa na frente: carta visível agora e sem número nenhum; depois visível só para atualizar;
  // depois o resto. Sem isso, quem rolava a tela esperava a vez de tudo o que já tinha passado.
  const prioridade = (ks) => {
    let melhor = 0;
    for (const k of ks) {
      const visivelAgora = [...document.querySelectorAll(`.clk-selo[data-k="${CSS.escape(k)}"]`)].some((s) => {
        const r = s.getBoundingClientRect();
        return r.height > 0 && r.bottom > 0 && r.top < innerHeight;
      });
      melhor = Math.max(melhor, (visivelAgora ? 2 : 0) + (stats.has(k) ? 0 : 1));
    }
    return melhor;
  };
  // Selos sendo buscados: obra -> Promise. Um por obra: a mesma busca costuma trazer as outras cartas dela.
  const selosIndo = new Map();
  const tirarDaFila = () => { // null: o próximo é um selo que tem de esperar um dos que estão indo
    let i = -1, nota = -1;
    fila.forEach((x, n) => {
      if (x.obra && selosIndo.has(x.obra)) return;
      const p = x.nota ? x.nota() : prioridade(x.ks);
      if (i < 0 || p > nota) { nota = p; i = n; } // a nota pode ser -Infinity: preço que ninguém mais espera
    });
    if (i < 0 || (fila[i].obra && selosIndo.size >= quantosSelos())) return null;
    return fila.splice(i, 1)[0];
  };
  const falhas = new Set(); // cartas cuja busca deu erro ou foi pulada: não é "não existe", tenta de novo
  const falhou = (ks) => (e) => { console.warn(e); for (const k of ks) falhas.add(k); };
  const rodarFila = async () => {
    if (rodando) return;
    rodando = true;
    while (fila.length) {
      // aba escondida não busca: espera a pessoa voltar
      if (document.hidden) {
        await new Promise((ok) => document.addEventListener('visibilitychange', ok, { once: true }));
        continue;
      }
      const proximo = tirarDaFila();
      if (!proximo) { await Promise.race(selosIndo.values()); continue; }
      const { ks, fn, ok, erro, precisa, obra } = proximo;
      if (desligadaAqui() || !(precisa ? precisa() : naTela(ks))) { for (const k of ks) falhas.add(k); ok('pulado'); continue; }
      if (obra) {
        selosIndo.set(obra, (async () => { try { ok(await fn()); } catch (e) { erro(e); } finally { selosIndo.delete(obra); } })());
        continue;
      }
      try { ok(await fn()); } catch (e) { erro(e); }
    }
    rodando = false;
  };

  // Último recurso: a obra, em páginas de 60. Para em 5 páginas, para uma obra enorme não segurar a fila.
  const quemPrecisaDaObra = new Map(); // work_id -> Set de chaves de cartas na tela
  const buscarObra = (wid, k) => {
    if (!quemPrecisaDaObra.has(wid)) quemPrecisaDaObra.set(wid, new Set());
    quemPrecisaDaObra.get(wid).add(k);
    const antiga = obrasBuscadas.get(wid);
    if (antiga && Date.now() - antiga.em < TTL) return antiga.p;
    const p = naFila(quemPrecisaDaObra.get(wid), async () => {
      let pag = 1, total = 1;
      do {
        const d = await api(`/catalog?work_id=${wid}&page=${pag}&per_page=60`); // api() já espera a vez
        varrer(d.entries);
        total = d.total_pages || 1;
        pag++;
      } while (pag <= Math.min(total, 5));
    }).then((res) => {
      if (res === 'pulado') obrasBuscadas.delete(wid); // ninguém mais precisava: tenta de novo outra hora
      else quemPrecisaDaObra.delete(wid);
    }).catch((e) => { falhou(quemPrecisaDaObra.get(wid) || [k])(e); obrasBuscadas.delete(wid); });
    obrasBuscadas.set(wid, { p, em: Date.now() });
    return p;
  };

  // Lista de obras (pasta -> work_id), baixada no máximo uma vez por dia e guardada no banco.
  let obrasP = null;
  const mapaDasObras = (d) => Object.fromEntries((Array.isArray(d) ? d : d.works || d.items || []).map((o) => [o.slug, o.id]));
  let obrasEm = 0; // quando a lista foi baixada
  const baixarObras = async () => {
    const mapa = mapaDasObras(await api('/works')), db = await banco;
    obrasEm = Date.now();
    if (db) db.transaction('cartas', 'readwrite').objectStore('cartas').put({ k: '#obras', em: obrasEm, mapa });
    return mapa;
  };
  const idDaObra = async (pasta) => {
    obrasP = obrasP || (async () => {
      const guardada = await doBanco('#obras');
      if (guardada && Date.now() - guardada.em < 24 * 3600 * 1000) { obrasEm = guardada.em; return guardada.mapa; }
      return baixarObras();
    })().catch((e) => { console.warn(e); obrasEm = Date.now(); return {}; }); // sem a lista, procura só pelo nome
    const mapa = await obrasP;
    if (mapa[pasta] || Date.now() - obrasEm < 3600 * 1000) return mapa[pasta];
    // obra que não está na lista: pode ser nova. Baixa de novo, no máximo uma vez por hora
    obrasEm = Date.now();
    obrasP = baixarObras().catch((e) => { console.warn(e); return mapa; });
    return (await obrasP)[pasta];
  };

  // Sem o código do personagem: procura pelo nome (vem da pasta da imagem) dentro da obra. Só pelo nome,
  // um nome comum ("shino" acha 169) pode cair fora da primeira página; por isso lê até 3.
  const procurados = new Map(); // chave -> Promise (quem chegar depois espera a mesma busca)
  const buscarPorNome = (k) => {
    if (procurados.has(k)) return procurados.get(k);
    const nome = k.split('/').pop().replace(/-/g, ' ');
    const p = naFila([k], async () => {
      if (await jaChegou(k)) return;
      const { cid } = refs.get(k) || {}; // o jogo mandou o código enquanto esperava a vez: 1 busca certeira
      if (cid) { await lerPersonagem(cid, k); return; }
      const wid = await idDaObra(k.split('/')[3]);
      if (wid && await lerDaObra(wid, null, k)) return;
      const filtro = wid ? '&work_id=' + wid : '';
      let pag = 1, total = 1;
      do {
        const d = await apiDoSelo(`/catalog?q=${encodeURIComponent(nome)}${filtro}&page=${pag}&per_page=60`);
        varrer(d.entries);
        total = d.total_pages || 1;
        pag++;
      } while (!stats.has(k) && pag <= Math.min(total, 3));
      if (wid && !refs.has(k)) refs.set(k, { wid });
    }, { obra: k.split('/')[3] }).catch(falhou([k])).finally(() => procurados.delete(k));
    procurados.set(k, p);
    return p;
  };

  // Uma carta só, pelo código do personagem (o jogo já manda esse código nas telas de pacote,
  // troca etc.): 1 busca, em vez de baixar a obra inteira.
  // Uma busca pela obra traz até 60 cartas, em ordem alfabética, pelo preço de uma. Então a carta vem pela obra
  // sempre que ela cabe na 1a página: a obra é pequena, ou o nome vem antes do último dessa página.
  // Obra nunca lida: arrisca uma vez e guarda o tamanho dela no banco ("#obra:<id>").
  const POR_PAGINA = 60;
  const lerDaObra = async (wid, cid, k) => {
    const info = await doBanco('#obra:' + wid);
    const nome = (refs.get(k) || {}).nome || k.split('/').pop().replace(/-/g, ' ');
    if (info && (Date.now() - info.em < TTL // acabou de ser lida e a carta não veio
      || (info.total > POR_PAGINA && nome.localeCompare(info.ate, 'pt') > 0))) return false;
    const d = await apiDoSelo(`/catalog?work_id=${encodeURIComponent(wid)}&page=1&per_page=${POR_PAGINA}`);
    const cartas = d.entries || [], ultima = cartas[cartas.length - 1];
    varrer(cartas);
    const db = await banco;
    if (db && ultima) {
      db.transaction('cartas', 'readwrite').objectStore('cartas')
        .put({ k: '#obra:' + wid, total: d.total || cartas.length, ate: ultima.character_name || '', em: Date.now() });
    }
    return !!fresco(k) || anotarNaChave(cartas, cid, k);
  };
  // O código é certeiro: vale para esta carta mesmo que a imagem dela esteja em outra pasta.
  const anotarNaChave = (cartas, cid, k) => {
    const e = cid && cartas.find((x) => x.character_id === cid);
    if (e && !fresco(k)) anotar({ ...e, photos: [], photos_thumb: [], image_thumb: null, image: 'https://cdn.cartinha.net' + encodeURI(k) + '/x.png' });
    return !!e;
  };
  const lerPersonagem = async (cid, k) => {
    const { wid } = refs.get(k) || {};
    if (wid && await lerDaObra(wid, cid, k)) return;
    const d = await apiDoSelo(`/catalog?character_id=${encodeURIComponent(cid)}&page=1&per_page=60`);
    varrer(d.entries);
    anotarNaChave(d.entries || [], cid, k);
  };
  const porPersonagem = new Map(); // character_id -> Promise
  const buscarPersonagem = (cid, k) => {
    if (porPersonagem.has(cid)) return porPersonagem.get(cid);
    const p = naFila([k], async () => {
      if (await jaChegou(k)) return;
      await lerPersonagem(cid, k);
    }, { obra: k.split('/')[3] }).catch(falhou([k])).finally(() => porPersonagem.delete(cid));
    porPersonagem.set(cid, p);
    return p;
  };

  const fresco = (k) => { const s = stats.get(k); return s && Date.now() - s.em < TTL ? s : null; };
  const resolver = async (k) => {
    if (fresco(k)) return fresco(k);
    falhas.delete(k);
    let ref = refs.get(k);
    // 1) pelo código do personagem, se o jogo já mandou
    if (ref && ref.cid) {
      await buscarPersonagem(ref.cid, k);
      if (fresco(k)) return fresco(k);
      if (falhas.has(k)) return stats.get(k) || null; // deu erro ou foi pulada: não gasta mais buscas agora
    }
    // 2) pelo nome (vem da pasta da imagem); 3) em último caso, a obra inteira
    if (!ref || !ref.wid) {
      await buscarPorNome(k);
      const achou = stats.get(k);
      if (achou && Date.now() - achou.em < TTL) return achou;
      if (falhas.has(k)) return achou || null;
      ref = refs.get(k);
    }
    if (ref && ref.wid) await buscarObra(ref.wid, k);
    return stats.get(k) || null;
  };

  // ---------- minijogo "Mais ou menos": cópias em vez de pessoas ----------
  // O jogo pergunta pelo total de cópias, e o "owners" da API conta pessoas. As cópias vêm da lista de quem tem
  // (100 pessoas por busca), só da carta com o total escondido. Essa soma ficou de 3 a 5% abaixo do número do jogo
  // nas 3 cartas conferidas: CORRECAO compensa ("~"). Se só os donos já passam do total da outra carta, a resposta
  // é "mais" com certeza: para na primeira busca e mostra "300+".
  const CORRECAO = 1.043;
  const DONOS_POR_PAGINA = 100;
  const MAX_PAGINAS_DONOS = 10;        // acima de 1000 donos, calcula o resto pela média
  const TTL_COPIAS = 10 * 60 * 1000;
  const copias = new Map();            // character_id -> {em, n (null enquanto conta), minimo (parou nos donos), erro}
  let disputa = null;                  // {cids: [a, b], reveladas: Map(character_id -> total do jogo)}
  const redesenharDisputa = () => {
    for (const selo of document.querySelectorAll('.mj-mm__lado .clk-selo')) {
      const img = selo.parentElement.querySelector(':scope > img'), k = selo.dataset.k;
      if (img && k) desenhar(img, k, stats.get(k));
    }
  };
  const contarCopias = async (cid, outra = Infinity) => { // outra = total já revelado da outra carta
    const c = copias.get(cid);
    if (c && !c.erro && Date.now() - c.em < TTL_COPIAS && !(c.minimo && c.minimo <= outra)) return;
    const estado = { em: Date.now(), n: null, minimo: 0, erro: false };
    copias.set(cid, estado);
    try {
      const pessoas = new Map(); // user_id -> cópias: quem mudar de página no meio não conta duas vezes
      const ler = async (pag) => {
        const d = await api(`/catalog/${encodeURIComponent(cid)}/owners?offset=${pag * DONOS_POR_PAGINA}`, true);
        for (const o of d.owners || []) pessoas.set(o.user_id, o.copies || 0);
        return d;
      };
      const total = (await ler(0)).total || 0;
      if (total > outra) { estado.minimo = total; redesenharDisputa(); return; }
      const paginas = Math.min(Math.ceil(total / DONOS_POR_PAGINA), MAX_PAGINAS_DONOS);
      for (let pag = 1; pag < paginas; pag += 3) { // de 3 em 3, para não despejar tudo de uma vez no site
        await Promise.all([pag, pag + 1, pag + 2].filter((p) => p < paginas).map(ler));
      }
      const soma = [...pessoas.values()].reduce((t, n) => t + n, 0);
      estado.n = total > MAX_PAGINAS_DONOS * DONOS_POR_PAGINA ? Math.round(soma * total / pessoas.size) : soma;
    } catch (e) { estado.erro = true; console.warn(e); }
    redesenharDisputa();
  };
  function lerMaisOuMenos(j) {
    const lados = j && j.game ? [j.game.first, j.game.second].filter((c) => c && c.character_id) : [];
    if (!lados.length) { disputa = null; return; }
    disputa = {
      cids: lados.map((c) => c.character_id),
      reveladas: new Map(lados.filter((c) => typeof c.cards === 'number').map((c) => [c.character_id, c.cards])),
    };
    if (!desligadaAqui()) {
      for (const cid of disputa.cids) {
        if (!disputa.reveladas.has(cid)) contarCopias(cid, disputa.reveladas.get(disputa.cids.find((x) => x !== cid)));
      }
    }
    redesenharDisputa();
  }
  // O que vai no número azul: {texto, title}
  const copiasDaDisputa = (k) => {
    const { cid } = refs.get(k) || {};
    if (!disputa || !disputa.cids.includes(cid)) return { texto: '…', title: 'Contando as cópias' };
    if (disputa.reveladas.has(cid)) return { texto: String(disputa.reveladas.get(cid)), title: 'cópias no jogo' };
    const c = copias.get(cid);
    if (!c || c.erro) return { texto: '?', title: 'Não consegui contar as cópias' };
    if (c.minimo) return { texto: c.minimo + '+', title: 'cópias no jogo, no mínimo: já passa da outra carta' };
    if (c.n === null) return { texto: '…', title: 'Contando as cópias' };
    return { texto: '~' + Math.round(c.n * CORRECAO), title: 'cópias no jogo, aproximado' };
  };

  // ---------- média de preço no Leilão (só leilões por selinhos) ----------
  // A média sai das vendas encerradas, que o jogo mostra para todos (/auctions?status=closed), e só junta
  // vendas da mesma versão da carta (acabamento, nível e foil). Conta só os últimos DIAS_VENDAS dias.
  const DIAS_VENDAS = 10;
  const JANELA_VENDAS = DIAS_VENDAS * 24 * 3600 * 1000;
  const MAX_PAGINAS = 12;               // teto por personagem, para um muito vendido não segurar a fila
  const BASTAM = 5;                     // na grade, com 5 vendas da versão para de ler páginas; aberto, lê tudo
  const TTL_VENDAS = 2 * 3600 * 1000;   // depois de 2 h, mostra o guardado e atualiza por trás
  const TTL_LEILOAR = 5 * 60 * 1000;    // na janela "Leiloar" a pessoa está escolhendo o preço: relê se tiver mais que isso
  const leiloes = new Map();            // id -> leilão aberto que a extensão já buscou
  const vendas = new Map();             // character_id -> {em, paginas, completo, lista: [{id, preco, versao, em}]}
  const vendasP = new Map();            // character_id -> Promise da busca em andamento
  const vendasLidas = new Map();        // character_id -> Promise da leitura do banco
  const vendasErro = new Map();         // character_id -> {n, ate}: espera antes de tentar de novo

  const NIVEL_1 = 'normal|1|'; // a carta comum nível 1, sem foil: referência embaixo da carta aberta
  const versaoDe = (c) => [c.finish || 'normal', c.level || 0, c.foil ? 'foil' : ''].join('|');
  // Nas telas o jogo chama a carta comum de "standard" e dá nível 1 aos acabamentos especiais; no Leilão são "normal" e 0
  const versaoNaTela = (carta) => {
    const comum = !carta.variant || carta.variant === 'standard';
    return versaoDe({ finish: comum ? 'normal' : carta.variant, level: comum ? carta.level : 0, foil: carta.foil });
  };
  // Carta de Natal tem foto própria; nas outras, a miniatura de sempre
  const fotoDe = (c) => (c.finish === 'christmas' && (c.special_image_2_thumb || c.special_image_2)) || c.image_thumb || c.image || '';
  const anotarLeilao = (a) => {
    if (!a || !a.id || !a.mode || !a.card || !a.card.character_id) return;
    const c = a.card;
    const ks = [c.image, c.image_thumb, c.special_image_2, c.special_image_2_thumb].filter(Boolean).map(chave).filter(Boolean);
    leiloes.set(a.id, {
      id: a.id, ks, cid: c.character_id, nome: c.character_name, wid: c.work && c.work.id, versao: versaoDe(c),
      modo: a.mode, aberto: a.status === 'open', lance: a.top_bid_amount || 0, minimo: a.min_bid || 0,
      vendedor: a.seller ? [a.seller.display_name, a.seller.nickname && '@' + a.seller.nickname].filter(Boolean) : [],
      visto: Date.now(), foto: fotoDe(c),
    });
    if (!guardarTimer) guardarTimer = setTimeout(guardarLeiloes, 1000);
  };
  // Os últimos leilões vistos ficam no navegador: o aviso de fim de leilão tem carta e nome na hora, mesmo
  // depois de recarregar a página ou com as buscas em pausa.
  const LEILOES = 'clk-leiloes';
  let guardarTimer = null;
  const leiloesGuardados = () => { try { return JSON.parse(localStorage.getItem(LEILOES) || '{}') || {}; } catch { return {}; } };
  const guardarLeiloes = () => {
    guardarTimer = null;
    if (leiloes.size > 1500) for (const id of [...leiloes.keys()].slice(0, 500)) leiloes.delete(id);
    const todos = leiloesGuardados(); // junta com o que as outras abas guardaram
    for (const { ks, vendedor, ...l } of leiloes.values()) if (!todos[l.id] || todos[l.id].visto < l.visto) todos[l.id] = l;
    const ultimos = Object.values(todos).sort((a, b) => b.visto - a.visto).slice(0, 400);
    try { localStorage.setItem(LEILOES, JSON.stringify(Object.fromEntries(ultimos.map((l) => [l.id, l])))); } catch {}
  };
  // Os leilões costumam vir das listas que o próprio jogo baixa (lerDoJogo). O que faltar é pedido aqui,
  // na mesma fila e no mesmo ritmo das outras. Cada lista só é pedida de novo depois de ESPERA_LISTA.
  const ESPERA_LISTA = 45 * 1000;
  const ESPERA_NOME = 5 * 60 * 1000; // pelo nome, na grade: se não achou, insistir logo não adianta
  const ESPERA_FALHA = 15 * 1000;    // a procura deu erro: tenta de novo logo
  const listas = new Map(); // caminho -> {em, rodando}
  const listaEsfriando = (caminho, espera = ESPERA_LISTA) => {
    const l = listas.get(caminho);
    return !!l && (l.rodando || Date.now() - l.em < (l.falhou ? ESPERA_FALHA : espera));
  };
  const buscarLista = (caminho, paginas, precisa, nota, espera) => {
    const atual = listas.get(caminho);
    // já está na fila por causa da grade, mas agora a pessoa abriu o leilão: passa na frente
    if (atual && atual.rodando && nota() > atual.nota()) Object.assign(atual, { nota, precisa });
    if (listaEsfriando(caminho, espera)) return;
    const estado = { em: Date.now(), rodando: true, falhou: false, nota, precisa };
    listas.set(caminho, estado);
    naFila([], async () => {
      for (let pag = 1, total = 1; pag <= Math.min(total, paginas); pag++) {
        const d = await api(`/auctions?${caminho}&page=${pag}`);
        (d.items || []).forEach(anotarLeilao);
        total = d.total_pages || 1;
      }
    }, { precisa: () => estado.precisa(), nota: () => estado.nota() })
      .then((r) => { if (r === 'pulado') listas.delete(caminho); }, (e) => { estado.falhou = true; console.warn(e); })
      .finally(() => { estado.rodando = false; estado.em = Date.now(); agendar(); });
  };
  // A lista que está na tela (12 leilões) costuma resolver tudo de uma vez; o que sobrar vai pelo nome.
  const caminhoDoNome = (nome) => `mode=coins&order=ending&q=${encodeURIComponent(nome)}`;
  const MEUS_LANCES = 'scope=bidding'; // a lista da aba "Meus lances"
  const procurarLeilao = (nome, ordem, precisa, nota) => {
    const daVitrine = ordem && (ordem === MEUS_LANCES ? ordem : `order=${ordem}`);
    if (daVitrine && !listaEsfriando(daVitrine)) buscarLista(daVitrine, ordem === MEUS_LANCES ? 3 : 1, precisa, () => 4);
    else if (daVitrine && listas.get(daVitrine).rodando) return;
    else if (nome) buscarLista(caminhoDoNome(nome), 2, precisa, nota, ordem ? ESPERA_NOME : ESPERA_LISTA);
  };

  const lerVendas = (cid) => {
    if (!vendasLidas.has(cid)) {
      vendasLidas.set(cid, banco.then((db) => db && comPrazo(new Promise((ok) => {
        const p = db.transaction('cartas').objectStore('cartas').get('#leilao:' + cid);
        p.onsuccess = () => { if (p.result && p.result.dias === DIAS_VENDAS && !vendas.has(cid)) vendas.set(cid, p.result); ok(); };
        p.onerror = () => ok();
      }), 3000, 'IndexedDB')).catch(() => {}));
    }
    return vendasLidas.get(cid);
  };
  const daVersao = (cid, versao) => ((vendas.get(cid) || {}).lista || [])
    .filter((v) => v.versao === versao && v.em >= Date.now() - JANELA_VENDAS);

  // Uma página traz 12 leilões do personagem, do mais novo para o mais antigo: lê até passar da janela.
  const faltaBuscar = (l) => {
    const v = vendas.get(l.cid);
    return !v || Date.now() - v.em > (l.validade || TTL_VENDAS) || lendo(l);
  };
  // Ainda há páginas de vendas que valem a leitura?
  const lendo = (l) => {
    const v = vendas.get(l.cid);
    return incompleto(v) && !(l.grade && daVersao(l.cid, l.versao).length >= BASTAM);
  };
  const incompleto = (v) => !!v && !v.completo && v.paginas < MAX_PAGINAS;
  // As cartas esperam juntas em "vendasPedidas"; cada tarefa da fila atende até 5 de uma vez, as mais urgentes primeiro.
  const VENDAS_POR_VEZ = 5;
  const vendasPedidas = []; // { l, precisa, nota, ok, erro }
  const pularVendas = (quais) => { for (const x of vendasPedidas.filter(quais)) { vendasPedidas.splice(vendasPedidas.indexOf(x), 1); x.ok('pulado'); } };
  const pedirVendas = (l, precisa, nota) => new Promise((ok, erro) => {
    vendasPedidas.push({ l, precisa, nota, ok, erro });
    const validas = () => vendasPedidas.filter((x) => x.precisa());
    naFila([], async () => {
      await sono(80); // a tela pede uma carta logo depois da outra: espera juntar
      pularVendas((x) => !x.precisa());
      const quantas = siteReclamou() ? 1 : Math.max(1, Math.min(VENDAS_POR_VEZ, vagasNoMinuto()));
      const grupo = vendasPedidas.map((x) => ({ x, n: x.nota() })).sort((a, b) => b.n - a.n).slice(0, quantas).map(({ x }) => x);
      for (const x of grupo) vendasPedidas.splice(vendasPedidas.indexOf(x), 1);
      const falta = [];
      for (const x of grupo) if (await vendasGuardadas(x.l)) x.ok(); else falta.push(x);
      if (!falta.length) return;
      await esperarVez();
      await Promise.all(falta.map((x) => lerPaginaDeVendas(x.l).then(x.ok, x.erro)));
    }, { precisa: () => validas().length > 0, nota: () => Math.max(...validas().map((x) => x.nota())) })
      .then((r) => { if (r === 'pulado') pularVendas(() => true); }, (e) => { for (const x of vendasPedidas.splice(0)) x.erro(e); });
  });
  // Outra aba pode ter lido há pouco: aí não gasta busca.
  const vendasGuardadas = async (l) => {
    const gravada = await doBanco('#leilao:' + l.cid);
    if (!gravada || gravada.dias !== DIAS_VENDAS || !(gravada.em > ((vendas.get(l.cid) || {}).em || 0))) return false;
    vendas.set(l.cid, gravada);
    return !faltaBuscar(l);
  };
  const lerPaginaDeVendas = async (l) => {
    const antes = vendas.get(l.cid);
    const vale = antes && Date.now() - antes.em <= (l.validade || TTL_VENDAS);
    const pag = vale ? antes.paginas + 1 : 1;
    const d = await api(`/auctions?status=closed&mode=coins&q=${encodeURIComponent(l.nome)}`
      + (l.wid ? '&work_id=' + encodeURIComponent(l.wid) : '') + '&page=' + pag, true); // quem chama já esperou a vez
    const porId = new Map(((antes && antes.lista) || []).map((v) => [v.id, v]));
    for (const a of d.items || []) {
      // cancelado também pode ter lance: só "sold" é venda
      if (a.status !== 'sold' || a.mode !== 'coins' || !a.top_bid_amount || !a.card || a.card.character_id !== l.cid) continue;
      porId.set(a.id, { id: a.id, preco: a.top_bid_amount, versao: versaoDe(a.card), em: Date.parse(a.settled_at || a.ends_at) || 0 });
    }
    const limite = Date.now() - JANELA_VENDAS;
    const itens = d.items || [];
    const ultimo = itens[itens.length - 1];
    // Na atualização, se a página 1 já encosta no que estava guardado inteiro, não precisa ler o resto de novo.
    const emendou = pag === 1 && antes && antes.completo && itens.some((a) => antes.lista.some((v) => v.id === a.id));
    const novo = {
      k: '#leilao:' + l.cid, dias: DIAS_VENDAS, em: vale ? antes.em : Date.now(), paginas: pag,
      completo: !!emendou || !ultimo || pag >= (d.total_pages || 1) || Date.parse(ultimo.settled_at || ultimo.ends_at) < limite,
      lista: [...porId.values()].filter((v) => v.em >= limite).sort((a, b) => b.em - a.em),
    };
    vendas.set(l.cid, novo);
    vendasErro.delete(l.cid);
    const db = await banco;
    if (db) db.transaction('cartas', 'readwrite').objectStore('cartas').put(novo);
  };
  const buscarVendas = (l, precisa, nota) => {
    const erro = vendasErro.get(l.cid);
    if (vendasP.has(l.cid) || (erro && (erro.n > 3 || erro.ate > Date.now()))) return;
    const p = pedirVendas(l, precisa, nota).catch((e) => {
      console.warn(e);
      const n = ((vendasErro.get(l.cid) || {}).n || 0) + 1;
      vendasErro.set(l.cid, { n, ate: Date.now() + 10000 * n });
      setTimeout(agendar, 10000 * n + 500);
    }).finally(() => { vendasP.delete(l.cid); agendar(); });
    vendasP.set(l.cid, p);
  };

  const resumoDe = (l) => {
    const lista = daVersao(l.cid, l.versao);
    if (!lista.length) return null;
    const p = lista.map((v) => v.preco).sort((a, b) => a - b), m = p.length >> 1;
    return {
      n: p.length, media: Math.round(p.reduce((a, b) => a + b, 0) / p.length),
      mediana: Math.round(p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2),
      menor: p[0], maior: p[p.length - 1], ultimas: lista.slice(0, 15),
    };
  };
  const num = (n) => Number(n).toLocaleString('pt-BR');
  const selinhos = (n) => `<span class="moedas"><i class="moeda" aria-hidden="true"></i>${num(n)}</span>`;
  // curta: na grade, para caber na mesma linha da mediana (o texto inteiro aparece ao passar o mouse)
  const etiqueta = (l, r, curta) => {
    if (!l.aberto) return '';
    if (!l.lance) return `<span class="clk-comp">${curta ? 'sem lances' : 'sem lances ainda'}</span>`;
    const pct = Math.round((l.lance / r.mediana - 1) * 100);
    const texto = Math.abs(pct) < 5 ? '≈ na mediana' : pct < 0 ? `▼ ${-pct}% abaixo` : `▲ ${num(pct)}% acima`;
    const cor = Math.abs(pct) < 5 ? '' : pct < 0 ? ' clk-bom' : ' clk-caro';
    if (curta) return `<span class="clk-comp${cor}" title="${texto}">${texto.replace(/ (abaixo|acima|na mediana)$/, '')}</span>`;
    return `<span class="clk-comp${cor}">${texto}</span>`;
  };
  const semMedia = (l) => {
    if (vendasP.has(l.cid)) return pausaAte() > Date.now() ? htmlDaPausa() : '…';
    return vendas.has(l.cid) && !faltaBuscar(l) ? '0 vendas' : vendasErro.has(l.cid) ? '?' : '…';
  };
  const htmlDaGrade = (l) => {
    const r = resumoDe(l);
    return `<span class="clk-media__linha"><span>mediana${r ? ` <small>(${r.n}${incompleto(vendas.get(l.cid)) ? '+' : ''})</small>` : ''}</span>`
      + (r ? etiqueta(l, r, true) : '') + `<b>${r ? selinhos(r.mediana) : semMedia(l)}</b></span>`;
  };
  const htmlDaJanela = (l) => {
    const r = resumoDe(l);
    if (!r) return `<small>Mediana nos leilões por selinhos, desta versão, nos últimos ${DIAS_VENDAS} dias: ${semMedia(l)}</small>`;
    const lugar = (v) => r.maior === r.menor ? 50 : Math.max(0, Math.min(100, (v - r.menor) / (r.maior - r.menor) * 100));
    const marca = (v, classe, nome) => `<i class="${classe}" style="left:${lugar(v).toFixed(1)}%" title="${nome}: ${num(v)}"></i>`;
    const caixa = (nome, v) => `<span><small>${nome}</small><b>${selinhos(v)}</b></span>`;
    const vendidas = `${r.n === 1 ? '1 venda' : `${r.n} vendas`} desta versão nos últimos ${DIAS_VENDAS} dias`;
    return `<span class="clk-nums" title="${vendidas}">${caixa('Mediana', r.mediana)}${caixa('Média', r.media)}${caixa('Menor', r.menor)}${caixa('Maior', r.maior)}</span>`
      + (r.n > 1 ? `<span class="clk-regua">${marca(r.mediana, 'clk-r-media', 'Mediana')}${l.lance ? marca(l.lance, 'clk-r-lance', 'Lance atual') : ''}</span>` : '')
      + `<span class="clk-rodape">${etiqueta(l, r)}`
      + (r.n > 1 ? `<small class="clk-legenda"><span class="clk-l-media">mediana</span>${l.lance ? '<span class="clk-l-lance">lance atual</span>' : ''}</small>` : '')
      + '</span>';
  };

  // Quando o leilão terminou, no horário do computador: "hoje 20:44", "ontem 14:11", "21/12 17:04".
  const quandoVendeu = (em) => {
    const d = new Date(em), dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const dias = Math.round((dia(new Date()) - dia(d)) / 864e5);
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return (dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })) + ' ' + hora;
  };
  // Lista das últimas vendas, de cima para baixo em até duas colunas (o CSS usa uma só onde é estreito)
  const htmlDasVendas = (ultimas) => `<span class="clk-ultimas" style="--clk-linhas:${Math.ceil(ultimas.length / 2)}" title="1 é a venda mais recente">`
    + ultimas.map((v, i) => `<span class="clk-venda" title="Vendida em ${new Date(v.em).toLocaleString('pt-BR')}"><i>${i + 1}.</i>${selinhos(v.preco)}`
      + (v.em ? `<small>${quandoVendeu(v.em)}</small>` : '') + '</span>').join('') + '</span>';
  // Média e mediana do personagem no nível 1, seja qual for a versão da carta aberta.
  const resumoDoNivel1 = (l) => {
    const r = resumoDe({ cid: l.cid, versao: NIVEL_1 });
    const linha = (nome, v) => `<span class="clk-linha"><span>${nome}</span><b>${v}</b></span>`;
    return l.versao === NIVEL_1 ? '<span class="clk-nivel1"><b>Esta carta já é nível 1</b></span>' // seria repetir o quadro principal
      : `<span class="clk-nivel1"><b>Nível 1</b><small>últimos ${DIAS_VENDAS} dias</small>${r ? `<small class="clk-nivel1__n" title="${r.n === 1 ? '1 venda' : `${r.n} vendas`}">(${r.n})</small>` : ''}</span>`
        + (r ? linha('Mediana', selinhos(r.mediana)) + linha('Média', selinhos(r.media)) : linha('Mediana', semMedia(l)));
  };
  // Embaixo da carta do leilão: o nível 1 e depois as últimas vendas da versão aberta (as mesmas do quadro principal).
  const htmlDoNivel1 = (l) => {
    const desta = resumoDe(l);
    return resumoDoNivel1(l) + (desta ? '<small class="clk-hist">Últimas vendas desta versão</small>'
      + htmlDasVendas(desta.ultimas) : '');
  };

  // Acha o leilão de um pedaço da tela: a imagem diz o personagem; quem vende ou o preço dizem qual leilão é
  // (a mesma imagem serve para níveis e acabamentos diferentes, então só a imagem não basta).
  const leilaoDe = (img, valor, ehVendedor) => {
    const k = img && chave(img.currentSrc || img.src);
    if (!k) return null;
    let melhor = null, nota = 0;
    for (const l of leiloes.values()) {
      if (l.modo !== 'coins' || !l.ks.includes(k)) continue;
      const n = (valor && (l.lance || l.minimo) === valor ? 1 : 0) + (l.vendedor.some(ehVendedor) ? 2 : 0);
      if (n > nota || (n && n === nota && l.visto >= melhor.visto)) { melhor = l; nota = n; }
    }
    return melhor;
  };
  const numeroDe = (el) => el ? Number(el.textContent.replace(/\D/g, '')) || 0 : 0;
  const porMedia = (pai, classe, html) => {
    let el = pai.querySelector(':scope > .' + classe);
    if (!el) {
      el = document.createElement('div');
      el.className = 'clk-media ' + classe;
      pai.appendChild(el); // no fim, para não atrapalhar o jogo; quem põe no lugar é o "order" do CSS
    }
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  };
  const tirarMedias = () => { for (const el of document.querySelectorAll('.clk-media, .clk-tipos')) { if (el.matches('.clk-tipos')) el.closest('.detalhe__miolo')?.style.removeProperty('padding-bottom'); el.remove(); } };

  const vagasVistas = new WeakSet();
  const vagasNaTela = new Set();
  const olheiroDeVagas = new IntersectionObserver((itens) => {
    let entrou = false;
    for (const it of itens) {
      if (it.isIntersecting) { vagasNaTela.add(it.target); entrou = true; } else vagasNaTela.delete(it.target);
    }
    if (entrou) agendar();
  }, { rootMargin: '100px' });
  const mostrarMedia = (pai, classe, l, html, precisa, nota) => {
    porMedia(pai, classe, html(l));
    lerVendas(l.cid).then(() => {
      if (!pai.isConnected || desligadaAqui() || !precisa()) return;
      if (faltaBuscar(l)) buscarVendas(l, precisa, nota);
      porMedia(pai, classe, html(l));
    });
  };
  // Ordem de leitura: linha de cima primeiro, da esquerda para a direita. Cartas da mesma linha podem ter
  // uns pixels de diferença (e os dois quadros da vitrine também), por isso a folga de 60 px.
  const emOrdem = () => [...vagasNaTela].filter((v) => v.isConnected)
    .map((v) => ({ v, r: (v.closest('.vaga') || v).getBoundingClientRect() }))
    .sort((a, b) => Math.abs(a.r.top - b.r.top) > 60 ? a.r.top - b.r.top : a.r.left - b.r.left)
    .map((x) => x.v);
  // Calculada na hora de escolher a próxima busca: se a pessoa rolou a tela, vale a posição de agora.
  const notaDaVaga = (v, base) => { const i = emOrdem().indexOf(v); return base - (i < 0 ? 99 : i) / 1000; };
  // ---------- aba "Meus lances": ganhando ou coberto, e o seu lance ----------
  // Quem está ganhando o jogo já diz na carta (is-meu), sem busca. O valor do seu lance numa carta coberta vem
  // dos lances do leilão: 1 busca por carta, e outra só se o preço mudar depois de ESPERA_MEU.
  const ESPERA_MEU = 2 * 60 * 1000;
  const meusLances = new Map(); // id do leilão -> {valor, topo, em, rodando}
  const naAbaMeusLances = () => [...document.querySelectorAll('.abas__aba[aria-selected="true"]')]
    .some((b) => b.textContent.trim() === 'Meus lances');
  const buscarMeuLance = (id, topo, precisa, nota) => {
    const antes = meusLances.get(id);
    if (antes && (antes.rodando || antes.topo === topo || Date.now() - antes.em < ESPERA_MEU)) return;
    const novo = { valor: antes ? antes.valor : 0, topo, em: Date.now(), rodando: true };
    meusLances.set(id, novo);
    naFila([], () => api('/auctions/' + id), { precisa, nota }).then(async (a) => {
      if (a === 'pulado') { novo.topo = null; novo.em = 0; return; } // saiu da tela: busca quando voltar
      const eu = await meuApelido(precisa);
      if (!eu) { novo.topo = null; return; }
      const meus = (a.bids || []).filter((b) => !b.cancelled && b.bidder && b.bidder.nickname === eu).map((b) => b.amount);
      if (meus.length) novo.valor = Math.max(...meus);
    }).catch((e) => { console.warn(e); novo.topo = null; novo.em = Date.now() - ESPERA_MEU + ESPERA_FALHA; })
      .finally(() => { novo.rodando = false; agendar(); });
  };
  const examinarMeusLances = () => {
    if (!naAbaMeusLances()) { for (const el of document.querySelectorAll('.clk-meu')) el.remove(); return; }
    for (const v of emOrdem()) {
      const preco = v.querySelector('.disputa .moedas'), vaga = v.closest('.vaga');
      const velho = v.querySelector(':scope > .clk-meu');
      if (!preco || !vaga || !v.querySelector('.contagem .icone') || /começa em/.test(v.querySelector('.disputa').textContent)) {
        if (velho) velho.remove();
        continue;
      }
      const topo = numeroDe(preco), ganhando = v.classList.contains('is-meu');
      const precisa = () => naAbaMeusLances() && vagasNaTela.has(v) && v.isConnected;
      const quem = v.querySelector('.leilao-vaga__quem > span:not(.avatar)');
      const vendedor = quem && quem.textContent.trim();
      const l = leilaoDe(vaga.querySelector('img[src*="/images/"]'), topo, (n) => n === vendedor);
      if (ganhando && l) meusLances.set(l.id, { valor: topo, topo, em: Date.now(), rodando: false }); // se cobrirem, o valor já é sabido
      if (!ganhando && l) buscarMeuLance(l.id, topo, precisa, () => notaDaVaga(v, 3.5));
      if (!l) procurarLeilao('', MEUS_LANCES, precisa);
      const meu = ganhando ? topo : l && (meusLances.get(l.id) || {}).valor;
      porMedia(v, 'clk-meu', `<span class="clk-comp ${ganhando ? 'clk-bom">Ganhando' : 'clk-caro">Cobriram'}</span>`
        + (meu ? `<span class="clk-meu__valor">seu lance <b>${selinhos(meu)}</b></span>` : ''));
    }
  };
  // A mediana só entra (e só gasta busca) nos leilões que acabam em até HORAS_MEDIANA horas, na grade e na janela do
  // leilão. O tempo vem do relógio do jogo ("9 h 29 min", "26 min", "1 min 8 s"); encerrado não tem horas e passa.
  const HORAS_MEDIANA = 8;
  const acabaLogo = (v) => {
    const relogio = v.querySelector('.contagem');
    const m = relogio && /(\d+) h (\d+) min/.exec(relogio.textContent);
    return !m || Number(m[1]) * 60 + Number(m[2]) <= HORAS_MEDIANA * 60;
  };
  const examinarLeilao = () => {
    for (const v of document.querySelectorAll('.leilao-vaga')) {
      if (!vagasVistas.has(v)) { vagasVistas.add(v); olheiroDeVagas.observe(v); }
    }
    for (const v of vagasNaTela) if (!v.isConnected) { vagasNaTela.delete(v); olheiroDeVagas.unobserve(v); }
    examinarMeusLances();
    for (const v of emOrdem()) {
      const preco = v.querySelector('.disputa .moedas'); // leilão por cartas não tem preço em selinhos
      const vaga = v.closest('.vaga');
      if (!preco || !vaga || !v.querySelector('.contagem .icone')) continue; // sem relógio = já encerrado
      const valor = numeroDe(preco);
      const quem = v.querySelector('.leilao-vaga__quem > span:not(.avatar)');
      const vendedor = quem && quem.textContent.trim();
      const precisa = () => vagasNaTela.has(v) && v.isConnected && acabaLogo(v);
      const l = leilaoDe(vaga.querySelector('img[src*="/images/"]'), valor, (n) => n === vendedor);
      if (l) vaga.dataset.clkLeilao = l.id; else delete vaga.dataset.clkLeilao;
      if (!acabaLogo(v)) {
        const velha = v.querySelector(':scope > .clk-media--grade');
        if (velha) velha.remove();
        continue;
      }
      if (!l) {
        const abrir = vaga.querySelector('.vaga__abrir');
        const nome = ((abrir && abrir.getAttribute('aria-label')) || '').replace(/^Leilão de /, '');
        const quadro = v.closest('.leilao-painel');
        const ordem = naAbaMeusLances() ? MEUS_LANCES : !quadro ? 'ending' : ([...quadro.parentElement.children].indexOf(quadro) === 0 ? 'ending' : 'recent');
        procurarLeilao(nome, ordem, precisa, () => notaDaVaga(v, 2.9));
        continue;
      }
      // o lance vem da tela, que o jogo mantém em dia
      const agora = { ...l, grade: true, aberto: true, lance: /começa em/.test(v.querySelector('.disputa').textContent) ? 0 : valor };
      mostrarMedia(v, 'clk-media--grade', agora, htmlDaGrade, precisa, () => notaDaVaga(v, vendas.has(l.cid) ? 0.5 : 2.9));
    }
    const lado = document.querySelector('.leilao-detalhe .leilao-detalhe__lado');
    const pilulas = lado && lado.querySelector('.detalhe__pilulas');
    if (pilulas && !acabaLogo(pilulas)) {
      for (const el of document.querySelectorAll('.leilao-detalhe .clk-media:is(.clk-media--janela,.clk-media--nivel1)')) el.remove();
    } else if (pilulas && /Por selinhos/.test(pilulas.textContent)) {
      const precisa = () => lado.isConnected && acabaLogo(pilulas);
      const img = lado.closest('.leilao-detalhe').querySelector('.leilao-detalhe__carta img[src*="/images/"]');
      const topo = numeroDe(lado.querySelector('.lances__item:not(.is-anulado) .moedas'));
      const clicado = leiloes.get(ultimoAberto);
      const l = clicado && img && clicado.ks.includes(chave(img.currentSrc || img.src)) ? clicado
        : leilaoDe(img, topo, (n) => lado.textContent.includes(n));
      if (l) {
        const agora = { ...l, aberto: /Aberto/.test(pilulas.textContent), lance: topo };
        mostrarMedia(lado, 'clk-media--janela', agora, htmlDaJanela, precisa, () => 5);
        // O nível 1 fica embaixo da carta. No celular a carta é pequena (corte de 640 px do jogo): vai para a largura toda.
        const carta = lado.closest('.leilao-detalhe').querySelector('.leilao-detalhe__carta');
        const lugar = matchMedia('(max-width:640px)').matches ? lado : carta;
        const outro = (lugar === lado ? carta : lado).querySelector(':scope > .clk-media--nivel1');
        if (outro) outro.remove();
        porMedia(lugar, 'clk-media--nivel1', htmlDoNivel1(agora));
      } else {
        const nome = lado.querySelector('.detalhe__nome');
        const texto = nome && nome.textContent.trim();
        procurarLeilao(texto, null, precisa, () => 5);
        // o quadro aparece mesmo sem dados, para não parecer que sumiu
        const busca = texto && listas.get(caminhoDoNome(texto));
        const situacao = pausaAte() > Date.now() ? `o site pediu calma, volta em ${htmlDaPausa()}`
          : !busca || busca.rodando ? 'procurando este leilão…'
          : busca.falhou ? 'a busca falhou, já tento de novo' : 'não achei este leilão, tento de novo em instantes';
        porMedia(lado, 'clk-media--janela', `<small>Vendas por selinhos: ${situacao}</small>`);
      }
    }
  };
  // Clicou numa carta da grade: a janela que abrir é desse leilão.
  let ultimoAberto = null;
  document.addEventListener('click', (ev) => {
    const vaga = ev.target.closest && ev.target.closest('.vaga');
    if (vaga && vaga.querySelector('.leilao-vaga')) ultimoAberto = vaga.dataset.clkLeilao || null;
  }, true);
  // Lance novo só troca o número na tela, o que não dispara o examinar: confere a cada 3 s (sem busca, se já tem os dados).
  setInterval(() => {
    if (!document.hidden && !desligadaAqui() && (vagasNaTela.size || document.querySelector('.leilao-detalhe'))) examinarLeilao();
  }, 3000);

  // ---------- janela "Leiloar": por quanto a carta tem saído, para escolher o primeiro lance ----------
  // A carta aberta só existe inteira nos dados do React: sobe da janela até achar.
  const cartaDaJanela = (el) => {
    const nome = Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
    for (let f = nome && el[nome], n = 0; f && n < 25; f = f.return, n++) {
      const c = typeof f.type === 'function' && f.memoizedProps && f.memoizedProps.carta;
      if (c && c.characterId) return c;
    }
    return null;
  };
  const htmlDoLeiloar = (l) => {
    const r = resumoDe(l);
    const nivel1 = `<span class="clk-leiloar__nivel1">${resumoDoNivel1(l)}</span>`;
    if (!r) return `<small>Vendas desta versão nos últimos ${DIAS_VENDAS} dias: ${semMedia(l)}</small>` + nivel1;
    return `<small>${r.n === 1 ? '1 venda' : `${r.n} vendas`} desta versão nos últimos ${DIAS_VENDAS} dias${vendasP.has(l.cid) ? ' (atualizando…)' : ''}</small>`
      + htmlDaJanela(l)
      + '<small class="clk-hist">Últimas vendas (1 é a mais recente)</small>'
      + htmlDasVendas(r.ultimas)
      + nivel1;
  };
  const examinarLeiloar = () => {
    const modos = document.querySelector('.leiloar__modos');
    const lance = modos && modos.parentElement.querySelector(':scope > .leiloar__lance'); // só existe em "Por selinhos"
    if (!lance) return;
    const carta = cartaDaJanela(modos);
    if (!carta) { const velho = lance.querySelector(':scope > .clk-media--leiloar'); if (velho) velho.remove(); return; }
    const l = {
      cid: carta.characterId, nome: carta.nome, wid: carta.obraId, aberto: false, lance: 0, validade: TTL_LEILOAR,
      versao: versaoNaTela(carta),
    };
    mostrarMedia(lance, 'clk-media--leiloar', l, htmlDoLeiloar, () => lance.isConnected, () => 9);
  };

  // ---------- pilha de avisos ----------
  // Todos os avisos (do jogo e do script) numa pilha só: o da frente inteiro, os de trás numa tira com o título.
  // Mouse em cima (ou toque) abre a lista e segura o tempo; aba escondida também segura.
  // Arrastar um aviso para qualquer um dos lados tira ele da tela.
  // Adaptado do "Toast stack" do Bencho (MIT, bencho.dev/licence).
  const pilha = (() => {
    const MAXIMO = 5, VAO = 8, TIRA = 32, ENCAIXE = 18, SAIDA = 220;
    let arrasto = null; // { t, id, x, y, dx, ativo, pontos } enquanto o botão ou o dedo está num aviso
    const PASSAGEM = 250; // ao abrir, os botões da versão enxuta ainda valem por este tempo: os da completa estão chegando ao lugar
    let raiz = null, aberta = false, abriuEm = 0, serie = 0, itens = [];
    const emOrdem = () => [...itens].sort((a, b) => b.peso - a.peso || b.id - a.id);
    const relogio = (t) => {
      if (t.resta === null) return;
      const corre = !aberta && !document.hidden && !arrasto;
      if (corre && !t.desde) {
        t.desde = Date.now();
        t.timer = setTimeout(() => fechar(t), t.resta);
      } else if (!corre && t.desde) {
        clearTimeout(t.timer);
        t.resta = Math.max(1000, t.resta - (Date.now() - t.desde));
        t.desde = 0;
      }
    };
    const arrumar = () => {
      if (!raiz) return;
      const enxuta = avisosEnxutos(), ATRAS = enxuta ? 2 : 3;
      const sentido = avisosNoTopo() ? 1 : -1; // embaixo da tela a pilha cresce para cima
      const lista = emOrdem(), alturas = lista.map((t) => (enxuta && !aberta && t.mini || t.corpo).offsetHeight);
      raiz.toggleAttribute('data-aberta', aberta);
      let quadro = 0;
      lista.forEach((t, k) => {
        let y = 0, altura = alturas[k], escala = 1, estado = 'frente';
        if (aberta) { y = quadro; quadro += altura + VAO; estado = 'lista'; }
        else if (k === 0) quadro = altura;
        else {
          const d = Math.min(k, ATRAS);
          altura = TIRA + ENCAIXE;
          escala = 1 - d * (enxuta ? 0.05 : 0.03);
          // enxuta: dos de trás só aparece uma beirada de 7px, sem título
          y = enxuta ? alturas[0] + d * 7 - altura * escala : alturas[0] + (d - 1) * TIRA - ENCAIXE;
          estado = k <= ATRAS ? 'atras' : 'oculto';
          quadro = alturas[0] + d * (enxuta ? 7 : TIRA);
        }
        t.y = y * sentido;
        t.escala = escala;
        t.el.style.height = altura + 'px';
        if (arrasto && arrasto.ativo && arrasto.t === t) seguir();
        else {
          t.el.style.transform = `translateY(${t.y}px) scale(${escala})`;
          t.el.style.opacity = estado === 'oculto' ? '0' : '1';
        }
        t.el.style.zIndex = String(50 - k);
        t.el.dataset.estado = estado;
        t.el.inert = estado === 'atras' || estado === 'oculto';
        if (t.mini) { // só a versão à vista recebe clique e foco
          const pequena = enxuta && !aberta, b = pequena ? null : t.mini.contains(document.activeElement) && document.activeElement;
          t.corpo.inert = pequena;
          if (b) { const par = t.corpo.querySelector(b.matches('.aviso__ir') ? '.aviso__ir' : b.matches('a') ? 'a' : 'button:not(.aviso__ir)'); if (par) par.focus(); }
          t.mini.inert = !pequena && Date.now() - abriuEm >= PASSAGEM;
        }
        relogio(t);
      });
      raiz.style.height = (aberta && quadro ? quadro - VAO : quadro) + 'px';
    };
    const abrir = (sim) => { if (aberta !== sim) { aberta = sim; if (sim) { abriuEm = Date.now(); setTimeout(arrumar, PASSAGEM + 10); } arrumar(); } };
    // lado: quanto anda na horizontal ao sair (negativo = esquerda)
    const fechar = (t, aMao, lado = aMao ? 60 : 0) => {
      const i = itens.indexOf(t);
      if (i < 0) return;
      clearTimeout(t.timer);
      itens.splice(i, 1);
      medidor.unobserve(t.corpo);
      if (t.mini) medidor.unobserve(t.mini);
      t.el.inert = true;
      t.el.dataset.saindo = '';
      t.el.style.transform = `translate(${lado}px, ${t.y}px) scale(${t.escala})`;
      t.el.style.opacity = '0';
      setTimeout(() => t.el.remove(), SAIDA);
      if (!itens.length) aberta = false;
      arrumar();
    };
    const seguir = () => {
      const { t, dx } = arrasto;
      t.el.style.transform = `translate(${dx}px, ${t.y}px) scale(${t.escala})`;
      t.el.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / t.el.offsetWidth));
    };
    const ouvirArrasto = () => {
      let engolir = false; // o clique que o navegador manda ao soltar não pode apertar "Ir" nem abrir a pilha
      raiz.addEventListener('pointerdown', (e) => {
        engolir = false;
        if (arrasto || e.button !== 0) return;
        // no vão entre dois avisos, ou com eles ainda abrindo, vale o mais perto do ponteiro
        const longe = (x) => { const c = x.el.getBoundingClientRect(); return Math.max(c.top - e.clientY, e.clientY - c.bottom, 0); };
        const t = itens.find((x) => x.el.contains(e.target)) || itens.filter((x) => !x.el.inert).sort((a, b) => longe(a) - longe(b))[0];
        if (t) arrasto = { t, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, ativo: false, pontos: [] };
        arrumar(); // segura o tempo
      });
      const soltar = (e, cancelado) => {
        if (!arrasto || e.pointerId !== arrasto.id) return;
        const { t, dx, ativo, pontos } = arrasto;
        arrasto = null;
        setTimeout(() => { engolir = false; }, 50); // solto fora do aviso não vem clique, e o próximo (teclado) tem de valer
        delete t.el.dataset.arrasto;
        // sai se passou de 1/4 da largura, ou com um empurrão rápido nos últimos 100 ms
        const p = pontos.find((x) => e.timeStamp - x[0] < 100), ritmo = p ? (e.clientX - p[1]) / Math.max(1, e.timeStamp - p[0]) : 0;
        const largura = t.el.offsetWidth;
        const vai = ativo && !cancelado && (Math.abs(dx) > largura / 4 || (Math.abs(ritmo) > 0.4 && Math.abs(dx) > 16 && ritmo * dx > 0));
        if (vai && itens.includes(t)) {
          if (t.aoDispensar) t.aoDispensar();
          fechar(t, true, Math.sign(dx) * largura);
        } else arrumar(); // volta para o lugar
      };
      // na janela: com o mouse, o ponteiro pode sair do aviso antes de o arrasto valer
      window.addEventListener('pointermove', (e) => {
        if (!arrasto || e.pointerId !== arrasto.id) return;
        if (e.pointerType === 'mouse' && !(e.buttons & 1)) { soltar(e, true); return; }
        const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y;
        if (!arrasto.ativo) {
          if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
          arrasto.ativo = engolir = true;
          arrasto.x += Math.sign(dx) * 6; // começa do lugar, sem pulo
          arrasto.t.el.dataset.arrasto = '';
          try { arrasto.t.el.setPointerCapture(e.pointerId); } catch {}
        }
        arrasto.dx = e.clientX - arrasto.x;
        arrasto.pontos.push([e.timeStamp, e.clientX]);
        if (arrasto.pontos.length > 30) arrasto.pontos.shift();
        seguir();
      });
      window.addEventListener('pointerup', (e) => soltar(e, false));
      window.addEventListener('pointercancel', (e) => soltar(e, true));
      raiz.addEventListener('click', (e) => { if (engolir) { engolir = false; e.preventDefault(); e.stopPropagation(); } }, true);
      raiz.addEventListener('dragstart', (e) => e.preventDefault()); // fotos e links têm arrasto próprio do navegador
    };
    // a altura muda quando o nome, o valor ou a carta chegam depois
    const medidor = new ResizeObserver(() => arrumar());
    const montar = () => {
      porCss();
      aplicarAvisosNoTopo();
      if (raiz && raiz.isConnected) return;
      const nova = !raiz;
      raiz = raiz || document.createElement('div');
      document.body.appendChild(raiz);
      if (!nova) return;
      raiz.className = 'clk-pilha';
      raiz.setAttribute('role', 'status');
      const dentro = (n) => n instanceof Node && raiz.contains(n);
      raiz.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') abrir(true); });
      raiz.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && !dentro(e.relatedTarget)) abrir(false); });
      let toque = false; // no toque não há mouse em cima: tocar na pilha abre e fecha, tocar fora fecha
      document.addEventListener('pointerdown', (e) => {
        toque = e.pointerType !== 'mouse';
        if (toque && !dentro(e.target)) abrir(false);
      }, true);
      raiz.addEventListener('click', (e) => { if (toque && !e.target.closest('button, a')) abrir(!aberta); });
      raiz.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) abrir(true); });
      raiz.addEventListener('focusout', (e) => { if (!dentro(e.relatedTarget) && !raiz.matches(':hover')) abrir(false); });
      document.addEventListener('visibilitychange', arrumar);
      ouvirArrasto();
    };
    // tempo: em ms, ou null para só sair quando fecharem. peso: o maior fica na frente; empate, o mais novo.
    // mini: a versão enxuta do conteúdo, se houver; as duas ficam no aviso e o CSS mostra uma delas.
    const mostrar = (conteudo, { mini = null, titulo, tempo, peso = 0, tipo = 'jogo' }) => {
      montar();
      const t = { id: serie++, peso, tipo, y: 0, escala: 1, timer: null, desde: 0, resta: tempo };
      t.el = document.createElement('div');
      t.el.className = 'clk-pilha__item';
      t.el.dataset.tipo = tipo;
      t.corpo = document.createElement('div');
      t.corpo.className = 'clk-pilha__corpo';
      t.corpo.appendChild(conteudo);
      t.tira = document.createElement('div');
      t.tira.className = 'clk-pilha__tira';
      t.tira.setAttribute('aria-hidden', 'true');
      t.tira.textContent = titulo;
      t.el.append(t.corpo, t.tira);
      if (mini) {
        t.mini = document.createElement('div');
        t.mini.className = 'clk-pilha__mini';
        t.mini.appendChild(mini);
        t.el.classList.add('tem-mini');
        t.el.appendChild(t.mini);
      }
      itens.push(t);
      while (itens.length > MAXIMO) {
        const sobra = itens.filter((x) => x.resta !== null && x !== t).sort((a, b) => a.peso - b.peso || a.id - b.id)[0];
        if (!sobra) break;
        fechar(sobra);
      }
      t.el.style.transform = `translateY(${avisosNoTopo() ? -24 : 24}px)`;
      t.el.style.opacity = '0';
      raiz.appendChild(t.el);
      void t.el.offsetHeight; // desenha no ponto de partida, senão não há movimento
      medidor.observe(t.corpo);
      if (t.mini) medidor.observe(t.mini);
      arrumar();
      return t;
    };
    return { mostrar, fechar, arrumar, temDe: (el) => itens.some((t) => t.origem === el), tirar: (qual) => { for (const t of itens.filter(qual)) fechar(t); } };
  })();
  // Versão enxuta de um aviso (do jogo ou atrasado): carta pequena, "o que houve · personagem" e os números numa linha.
  const enxugar = (aviso) => {
    const el = aviso.cloneNode(false), um = (s) => aviso.querySelector(s);
    el.classList.add('clk-enxuto');
    const novo = (tag, classe, ...filhos) => { const x = document.createElement(tag); x.className = classe; x.append(...filhos); return x; };
    const tarde = aviso.classList.contains('clk-tarde');
    const titulo = tarde ? um('span>small') : um('.aviso__titulo');
    const botoes = [...aviso.querySelectorAll(':scope > button, :scope > a')].map((b) => b.cloneNode(true));
    if (!titulo) { // aviso simples: só uma frase, inteira
      const icone = um(':scope > .icone'), frase = um(':scope > span');
      el.append(...(icone ? [icone.cloneNode(true)] : []), novo('span', 'clk-enxuto__texto', frase ? frase.textContent : ''), ...botoes);
      return el;
    }
    const dados = tarde ? um(':scope > span') : um('.clk-aviso-dados');
    const nome = dados && dados.querySelector(':scope > strong');
    const partes = []; // pedaços da segunda linha
    if (dados) {
      const valor = dados.querySelector(':scope > span'), extras = dados.querySelector(tarde ? ':scope > div' : ':scope > small');
      if (valor && valor.textContent.trim()) partes.push(valor);
      if (extras) partes.push(...(extras.children.length ? extras.children : extras.textContent.trim() ? [extras] : []));
      const nota = tarde && dados.querySelector(':scope > em');
      if (nota && nota.textContent) partes.push(nota);
    }
    const linha = novo('span', 'clk-enxuto__b');
    for (const parte of partes) {
      const p = novo('span', '', ...[...parte.childNodes].map((n) => n.cloneNode(true)));
      const inicio = p.firstChild;
      if (inicio && inicio.nodeType === 3) inicio.data = inicio.data.replace(/^Novo lance:\s*/, '').replace(/^Seu lance:/, 'você').replace(/^Mediana:/, 'mediana');
      for (const c of p.querySelectorAll('.clk-comp')) c.remove(); // a comparação não cabe; o número da mediana fica
      if (/^mediana 0 vendas$/.test(p.textContent.trim())) p.textContent = 'sem vendas';
      if (linha.childNodes.length) linha.append(' · ');
      linha.append(p);
    }
    const lados = [...aviso.querySelectorAll('.clk-troca__lado')];
    for (const lado of lados) {
      const nomes = [...lado.querySelectorAll('img')].map((i) => i.alt), resto = lado.querySelector('b');
      const total = nomes.length + (resto ? Number(resto.textContent.slice(1)) || 0 : 0);
      if (linha.childNodes.length) linha.append(' · ');
      linha.append(lado.querySelector('small').textContent + ' ', novo('b', '', nomes[0] || 'nada'), total > 1 ? ' +' + (total - 1) : '');
    }
    if (!linha.childNodes.length) { // sem números: a frase do jogo, em até duas linhas
      const texto = um('.aviso__texto');
      linha.append(texto ? texto.textContent : '');
      linha.classList.add('clk-enxuto__frase');
    }
    linha.title = lados.length ? lados.map((l) => l.querySelector('small').textContent + ': '
      + [...l.querySelectorAll('img')].map((i) => i.alt).concat((l.querySelector('b') || {}).title || []).join(', ')).join('\n') : linha.textContent;
    const oque = novo('span', '', titulo.textContent.trim().replace(/^Cobriram o seu/, 'Cobriram seu'));
    const tom = (dados && dados.dataset.tom) || aviso.dataset.clkTroca || (/^Cobriram/.test(titulo.textContent) ? 'ruim' : '');
    if (tom) oque.dataset.tom = tom;
    const topo = novo('span', 'clk-enxuto__a', oque, nome && nome.textContent ? ' · ' + nome.textContent : '');
    topo.title = topo.textContent;
    // a carta: a do leilão ou, na troca, a primeira do último lado (o que você recebe)
    const carta = (tarde ? um(':scope > img') : um('.clk-carta-aviso')) || (lados.length ? lados[lados.length - 1].querySelector('img') : null);
    const icone = um('.aviso__icone');
    if (carta) { const img = novo('img', 'clk-enxuto__carta'); img.alt = ''; img.onerror = () => img.remove(); img.src = carta.src; el.append(img); }
    else if (icone) el.append(icone.cloneNode(true));
    el.append(novo('span', 'clk-enxuto__texto', topo, linha), ...botoes);
    return el;
  };
  // O jogo apaga o aviso dele no tempo dele, com o mouse em cima ou não. Por isso o original fica invisível no lugar
  // (os números continuam sendo postos nele) e a pilha mostra uma cópia, refeita a cada mudança.
  // Você recusou ("Proposta recusada.", "3 Trocas rápidas recusadas."): o jogo mostra com o "i" verde; na cópia, X e texto vermelhos.
  const RECUSEI = /^(?:Proposta recusada|\d[\d.]* Trocas? rápidas? recusadas?)\.$/;
  const pintarRecusa = (aviso) => {
    const icone = aviso.querySelector(':scope > .icone'), frase = aviso.querySelector(':scope > span');
    if (!icone || !frase || !RECUSEI.test(frase.textContent.trim())) return aviso;
    aviso.setAttribute('data-clk-recusa', '');
    icone.innerHTML = '<circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path>';
    return aviso;
  };
  const espelhados = new WeakSet();
  const espelharAvisos = () => {
    for (const el of document.querySelectorAll('.avisos > .aviso')) {
      if (espelhados.has(el)) continue;
      espelhados.add(el);
      const erro = el.classList.contains('aviso--erro');
      const ler = (s) => { const x = el.querySelector(s); return x ? x.textContent.trim() : ''; };
      const titulo = ler('.aviso__titulo');
      // a função do "Ir" do jogo continua valendo depois que o aviso original some
      const botaoIr = el.querySelector('.aviso__ir');
      const props = botaoIr && botaoIr[Object.keys(botaoIr).find((x) => x.startsWith('__reactProps$'))];
      const ir = props && props.onClick;
      const fecharOriginal = () => { const b = el.isConnected && el.querySelector(':scope > button:not(.aviso__ir)'); if (b) b.click(); };
      let t = null, copia = null;
      const atualizar = () => {
        if (el.hasAttribute('data-clk-espera')) return; // segurado até ter os números
        const nova = pintarRecusa(el.cloneNode(true));
        if (copia && nova.isEqualNode(copia)) return;
        const nome = ler('.clk-aviso-dados>strong');
        const naTira = titulo ? titulo + (nome ? ' · ' + nome : '') : el.textContent.trim();
        if (!t) {
          t = pilha.mostrar(nova, { mini: enxugar(nova), titulo: naTira, tempo: botaoIr ? 9000 : 5000, peso: erro || /^Cobriram/.test(titulo) ? 1 : 0 });
          t.origem = el;
          t.erro = erro;
          t.aoDispensar = fecharOriginal;
          t.el.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.matches('.aviso__ir')) {
              if (botaoIr.isConnected) botaoIr.click(); else if (ir) ir();
            } else fecharOriginal();
            pilha.fechar(t, true);
          });
        } else {
          copia.replaceWith(nova);
          t.mini.replaceChildren(enxugar(nova));
          t.tira.textContent = naTira;
        }
        copia = nova;
      };
      atualizar();
      new MutationObserver(atualizar).observe(el, { childList: true, subtree: true, attributes: true, characterData: true });
    }
  };

  // ---------- avisos do jogo: qual leilão foi ----------
  // O aviso só diz "Cobriram o seu lance". O endereço do botão "Ir" traz o código do leilão, mas ele só existe
  // nos dados do React: sobe do aviso até a lista de avisos e pega o de mesmo código (key).
  const leilaoDoAviso = (el) => {
    const nome = Object.keys(el).find((x) => x.startsWith('__reactFiber$'));
    const fibra = nome && el[nome];
    if (!fibra) return null;
    for (let f = fibra, n = 0; f && n < 8; f = f.return, n++) {
      if (typeof f.type !== 'function') continue;
      for (const lado of [f, f.alternate]) {
        for (let h = lado && lado.memoizedState; h; h = h.next) {
          const a = Array.isArray(h.memoizedState) && h.memoizedState.find((x) => x && x.texto && String(x.id) === fibra.key);
          const id = a && (/[?&]leilao=([0-9a-f-]{36})$/i.exec(a.ir || '') || [])[1];
          if (a) return id ? { id, ir: a.ir } : null;
        }
      }
    }
    return null;
  };
  // Os de lance ou oferta no seu leilão já vêm do jogo com personagem e valor.
  // Cada um devolve [o que vem antes do valor, frase de baixo]; o nome fica numa linha só dele.
  // vendido indefinido = ainda não se sabe como acabou.
  const TEXTO_DO_AVISO = {
    'Cobriram o seu lance': (valor) => [valor ? 'Novo lance:' : 'Outra pessoa deu um lance maior', 'Os seus selinhos já voltaram para você.'],
    'Você levou a carta!': (valor) => [valor ? 'Por' : '', 'A carta já está no seu álbum.'],
    'Seu leilão terminou com venda': (valor, vendido) => vendido === undefined ? ['', 'O que você ganhou já está na sua conta.'] : [valor ? 'Vendida por' : '', valor ? 'Os selinhos já estão na sua carteira.' : 'A troca do leilão foi concluída.'],
    // sem a resposta do site ainda, mostra o último lance que o script viu, com esse nome
    'O leilão acabou': (valor, vendido) => vendido === undefined ? [valor ? 'Último lance visto:' : '', 'Outra pessoa levou (ou ninguém levou).']
      : [!vendido ? 'Ninguém levou' : valor ? 'Vendida por' : 'Outra pessoa levou', vendido && valor ? 'Outra pessoa levou.' : ''],
    'Seu leilão terminou sem venda': () => ['', 'A carta voltou para você.'],
  };
  // Apelido de quem está jogando: vem do menu do jogo; se o menu não estiver na tela, pergunta uma vez por visita.
  let apelidoP = null;
  const meuApelido = async (precisa) => {
    const el = document.querySelector('.casca__eu .pessoa__apelido');
    if (el) return el.textContent.trim().replace(/^@/, '');
    apelidoP = apelidoP || naFila([], () => api('/me'), { precisa, nota: () => 8 })
      .then((eu) => eu && eu.nickname || Promise.reject(new Error('sem apelido')))
      .catch(() => { apelidoP = null; return ''; });
    return apelidoP;
  };
  // ---------- avisos do jogo: cartas da proposta aceita ou recusada ----------
  // O aviso só traz o nome da pessoa. As cartas vêm do histórico de trocas (1 busca): a proposta sua mais recente
  // com aquela pessoa e aquele fim.
  const AVISO_DE_TROCA = {
    'Troca aceita': { status: 'completed', tom: 'bom', frase: / aceitou a sua proposta/, deu: 'Você deu', recebeu: 'Você recebeu' },
    'Proposta recusada': { status: 'rejected', tom: 'ruim', frase: / recusou a sua proposta/, deu: 'Você ofereceu', recebeu: 'Você pediu' },
  };
  const RECENTE = 15 * 60 * 1000; // folga para o relógio do computador
  const MAX_CARTAS = 4;           // de cada lado; o resto vira "+3"
  const trocasUsadas = new Set(); // duas propostas à mesma pessoa: cada aviso fica com uma
  // O jogo apaga o aviso dele em 9 s, mesmo com a aba escondida; a cópia na pilha espera a pessoa voltar. Enquanto uma das duas
  // existir, as cartas ainda interessam: o que entra no original, mesmo fora da página, passa para a cópia.
  const avisoVale = (el) => el.isConnected || pilha.temDe(el);
  // Desde quando a troca do aviso pode ter acabado: se a aba estava escondida (ou acabou de voltar), desde que foi escondida.
  let escondeuEm = document.hidden ? Date.now() : 0, voltouEm = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) escondeuEm = Date.now(); else voltouEm = Date.now(); });
  const avisoDesde = () => (escondeuEm && (document.hidden || Date.now() - voltouEm < 60000) ? escondeuEm : Date.now()) - RECENTE;
  // Avisos que chegam juntos dividem a mesma busca. Ela não entra na fila: com a janela da troca carregando cartas, a vez demorava
  // mais que o aviso. É 1 só, e cabe na folga entre o teto do script e o limite do site; sem essa folga, espera a vez como as outras.
  const FOLGA_DO_AVISO = 20;
  const buscaDividida = (caminho) => {
    let p = null, esperando = [];
    return (el) => {
      esperando.push(el);
      // Só começa depois de p estar guardado: senão o "p = null" viria antes da atribuição, e a primeira resposta valeria para sempre.
      p = p || (async () => {
        await null;
        while (document.hidden) await new Promise((ok) => document.addEventListener('visibilitychange', ok, { once: true }));
        const alguem = esperando.some(avisoVale);
        p = null; // quem chegar daqui em diante precisa de uma busca nova
        esperando = [];
        return alguem ? api(caminho, vagasNoMinuto() > -FOLGA_DO_AVISO && pausaAte() <= Date.now()) : 'pulado';
      })();
      return p;
    };
  };
  // Separado por fim: cada página tem só 10 trocas, e uma aceita derruba na hora as outras propostas com as mesmas cartas. Com as vencidas
  // junto, a que interessa podia nem vir.
  const pedirHistorico = { completed: buscaDividida('/me/trades/history?status=completed'), rejected: buscaDividida('/me/trades/history?status=rejected') };
  const pedirPendentes = buscaDividida('/me/trades/pending');
  const semEspacos = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const acharTroca = (d, eu, nome, status, desde) => (d && d.items || []).filter((t) => t.status === status && !trocasUsadas.has(t.id)
    && t.initiator && t.initiator.nickname === eu && t.receiver
    && [t.receiver.display_name, t.receiver.nickname, '@' + t.receiver.nickname].some((n) => semEspacos(n) === nome)
    && Date.parse(t.completed_at) > desde && Date.parse(t.completed_at) < Date.now() + RECENTE)
    .sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at))[0];
  const ladoDaTroca = (rotulo, cartas, maximo = MAX_CARTAS) => {
    const lado = document.createElement('span'), nome = document.createElement('small'), fila = document.createElement('span');
    lado.className = 'clk-troca__lado';
    nome.textContent = rotulo;
    fila.className = 'clk-troca__cartas';
    const cabem = cartas.length > maximo ? maximo - 1 : maximo;
    for (const c of cartas.slice(0, cabem)) {
      const img = document.createElement('img');
      img.alt = img.title = c.character_name || '';
      img.src = fotoDe(c);
      fila.appendChild(img);
    }
    if (cartas.length > cabem) {
      const resto = document.createElement('b');
      resto.textContent = '+' + (cartas.length - cabem);
      resto.title = cartas.slice(cabem).map((c) => c.character_name).join(', ');
      fila.appendChild(resto);
    }
    if (!cartas.length) fila.textContent = 'nenhuma carta';
    lado.append(nome, fila);
    if (cartas.length === 1) {
      const qual = document.createElement('strong');
      qual.textContent = cartas[0].character_name || '';
      lado.appendChild(qual);
    }
    return lado;
  };
  // Recusa de Troca rápida não aparece (opção do menu). O aviso do jogo não diz que tipo era: se tudo o que você mandou à pessoa
  // é rápido, já se sabe na hora, sem busca; se é tudo normal, também; na dúvida, ele espera o histórico, que já era pedido.
  const ESPERA_RECUSA = 4000; // sem resposta até aqui, aparece: melhor um aviso a mais do que perder uma recusa de verdade
  const foiRapida = (t) => !(t.initiator_cards || []).length && t.quick !== false;
  const tipoDaRecusa = (nome) => {
    const tipos = new Set([...enviadas.values()].filter((t) => t.nomes.includes(nome)).map((t) => t.rapida));
    return tipos.size !== 1 ? 'duvida' : tipos.has(true) ? 'rapida' : 'normal';
  };
  const mostrarTroca = async (el, titulo, texto) => {
    const tipo = AVISO_DE_TROCA[titulo];
    el.dataset.clkTroca = tipo.tom; // a cor do título não espera a busca
    const nome = semEspacos(texto.split(tipo.frase)[0]);
    const precisa = () => avisoVale(el), desde = avisoDesde();
    const esconder = titulo === 'Proposta recusada' && !recusasRapidas(), qual = esconder && tipoDaRecusa(nome);
    if (qual === 'rapida') { el.setAttribute('data-clk-espera', ''); return; }
    const soltar = () => { if (!('clkRapida' in el.dataset)) el.removeAttribute('data-clk-espera'); };
    if (qual === 'duvida') { el.setAttribute('data-clk-espera', ''); setTimeout(soltar, ESPERA_RECUSA); }
    // o histórico pode atrasar um instante, ou a busca falhar: tenta mais duas vezes, com um respiro antes
    for (let vez = 0; vez < 3 && precisa(); vez++) {
      try {
        if (vez) await sono(vez * 1500);
        const d = await pedirHistorico[tipo.status](el);
        const eu = await meuApelido(precisa);
        const t = acharTroca(d, eu, nome, tipo.status, desde);
        if (!t) continue;
        trocasUsadas.add(t.id);
        if (esconder && foiRapida(t)) { // se já tinha aparecido, sai
          el.setAttribute('data-clk-espera', '');
          el.dataset.clkRapida = '';
          pilha.tirar((x) => x.origem === el);
          return;
        }
        const corpo = el.querySelector('.aviso__corpo');
        if (!corpo || !precisa()) return;
        const bloco = document.createElement('span');
        bloco.className = 'clk-troca';
        bloco.append(ladoDaTroca(tipo.deu, t.initiator_cards || []), ladoDaTroca(tipo.recebeu, t.receiver_cards || []));
        corpo.appendChild(bloco); // no fim, para não atrapalhar o React
        soltar();
        return;
      } catch (e) { console.warn(e); } // sem resposta: fica o texto do jogo
    }
    soltar();
  };
  // Trocas que chegaram: as cartas vêm da lista de pendentes (1 busca). Quem mandou é sempre o "initiator".
  const AVISO_DE_RECEBIDA = {
    'Troca rápida recebida': {
      serve: (t) => t.counter_only,
      frase: (n, t) => (t.wanted_cards || []).map((c) => `${n} pediu ${c.character_name}:`),
      lados: (t) => [['Pediu', t.wanted_cards]],
    },
    'Proposta de troca nova': {
      serve: (t) => !t.counter_only && !t.countered_from_id,
      frase: (n) => [`${n} te propôs uma troca`],
      lados: (t) => [['Você dá', t.wanted_cards], ['Você recebe', t.offered_cards]],
    },
    'Contraproposta recebida': {
      serve: (t) => !t.counter_only && t.countered_from_id,
      frase: (n) => [`${n} respondeu a sua proposta`],
      lados: (t) => [['Você dá', t.wanted_cards], ['Você recebe', t.offered_cards]],
    },
  };
  const mostrarRecebida = async (el, tipo, texto) => {
    try {
      const d = await pedirPendentes(el);
      const t = (d && d.received || []).filter((x) => tipo.serve(x) && !trocasUsadas.has(x.id) && x.initiator
        && [x.initiator.display_name, x.initiator.nickname, '@' + x.initiator.nickname].some((n) => n
          && tipo.frase(n, x).some((f) => texto.startsWith(semEspacos(f)))))
        .sort((a, b) => Date.parse(b.moved_at || b.created_at) - Date.parse(a.moved_at || a.created_at))[0];
      const corpo = el.querySelector('.aviso__corpo');
      if (!t || !corpo || !avisoVale(el)) return;
      trocasUsadas.add(t.id);
      const bloco = document.createElement('span');
      bloco.className = 'clk-troca';
      bloco.append(...tipo.lados(t).map(([rotulo, cartas]) => ladoDaTroca(rotulo, cartas || [])));
      corpo.appendChild(bloco); // no fim, para não atrapalhar o React
    } catch (e) { console.warn(e); } // sem resposta: fica o texto do jogo
  };
  // O aviso do jogo some em 9 s. Se a resposta só chegar depois (ex. buscas em pausa), o resultado sai num aviso do script.
  const mostrarTarde = (oque, nome, foto, antes, valor, nota, { extras = '', ir = '', de = null } = {}) => {
    const el = document.createElement('div');
    el.className = 'clk-tarde';
    if (foto) { const img = document.createElement('img'); img.alt = ''; img.onerror = () => img.remove(); img.src = foto; el.appendChild(img); }
    const dados = document.createElement('span');
    dados.append(...['small', 'strong', 'span', 'div', 'em'].map((x) => document.createElement(x)));
    dados.children[0].textContent = oque;
    dados.children[1].textContent = nome;
    dados.children[2].innerHTML = antes + (valor ? ' ' + selinhos(valor) : '');
    dados.children[3].innerHTML = extras;
    dados.children[4].textContent = nota;
    const fechar = document.createElement('button');
    fechar.type = 'button'; fechar.textContent = '✕'; fechar.setAttribute('aria-label', 'Fechar');
    el.append(dados);
    if (/^\/(?!\/)/.test(ir)) { const a = document.createElement('a'); a.href = ir; a.textContent = 'Ir'; el.appendChild(a); }
    el.append(fechar);
    if (de) pilha.tirar((x) => x.origem === de); // o mesmo aviso, ainda sem o resultado
    const t = pilha.mostrar(el, { mini: enxugar(el), titulo: oque + (nome ? ' · ' + nome : ''), tempo: 15000, peso: /^Cobriram/.test(oque) ? 1 : 0 });
    t.el.addEventListener('click', (e) => { if (e.target.closest('button')) pilha.fechar(t, true); });
  };
  const ESPERA_AVISO = 10 * 60 * 1000; // depois disso, o resultado já não interessa
  const avisosVistos = new WeakSet();
  // cedo: chamado no instante em que o aviso entra na página, antes de ele ser desenhado
  const examinarAvisos = (cedo) => {
    for (const el of document.querySelectorAll('.avisos > .aviso--notificacao')) {
      if (avisosVistos.has(el)) continue;
      const titulo = el.querySelector('.aviso__titulo'), texto = el.querySelector('.aviso__texto');
      if (titulo && texto && AVISO_DE_TROCA[titulo.textContent.trim()]) { avisosVistos.add(el); mostrarTroca(el, titulo.textContent.trim(), texto.textContent); continue; }
      const recebida = titulo && texto && AVISO_DE_RECEBIDA[titulo.textContent.trim()];
      if (recebida) { avisosVistos.add(el); mostrarRecebida(el, recebida, semEspacos(texto.textContent)); continue; }
      const montar = titulo && texto && TEXTO_DO_AVISO[titulo.textContent.trim()];
      const achado = montar && leilaoDoAviso(el);
      if (!achado && cedo) continue; // tenta de novo no examinar
      avisosVistos.add(el);
      if (!achado) continue;
      const { id, ir } = achado;
      const oque = titulo.textContent.trim(), chegou = Date.now();
      // "Cobriram o seu lance" fica escondido até ter todos os números: aparece uma vez só, já completo.
      // Com as buscas em pausa ele sai na hora, simples e dizendo o porquê, para dar tempo de cobrir de volta.
      let solto = false, simples = false;
      const segurar = /^Cobriram/.test(oque);
      el.toggleAttribute('data-clk-espera', segurar);
      const interessa = () => !simples && (el.isConnected || Date.now() - chegou < ESPERA_AVISO);
      const precisa = segurar ? interessa : () => el.isConnected;
      // Linha de baixo: o seu último lance e a mediana da carta (mesma conta do Leilão). Cada um entra quando chega.
      let meuLance = 0, leilao = null, lanceEmDia = false;
      const htmlExtras = () => {
        const partes = [];
        if (meuLance) partes.push(`<span>Seu lance: ${selinhos(meuLance)}</span>`);
        if (leilao && leilao.modo === 'coins') {
          const r = resumoDe(leilao);
          partes.push(`<span>Mediana: ${r ? selinhos(r.mediana) + (lanceEmDia ? etiqueta({ ...leilao, aberto: true }, r, true).replace('>≈<', '>≈ na média<') : '') : semMedia({ ...leilao, grade: true })}</span>`);
        }
        return partes.join('');
      };
      const pintarExtras = () => {
        const linha = el.querySelector('.clk-aviso-dados>small');
        if (linha && !simples) linha.innerHTML = htmlExtras();
      };
      const verMediana = () => {
        if (!precisa()) return;
        // as vendas lidas para a mediana podem já trazer este leilão, com o valor final
        const venda = !lanceEmDia && leilao && ((vendas.get(leilao.cid) || {}).lista || []).find((v) => v.id === id);
        if (venda) escrever(leilao.nome, leilao.foto, venda.preco, true);
        pintarExtras();
        if (!leilao || leilao.modo !== 'coins') return;
        const l = { ...leilao, grade: true }; // como na grade: com 5 vendas da versão já basta
        if (!faltaBuscar(l)) return;
        // aviso segurado: depois de 5 s, as vendas que já chegaram bastam
        if (segurar && Date.now() - chegou > 5000 && !vendasP.has(l.cid) && vendas.has(l.cid) && resumoDe(l)) return;
        buscarVendas(l, precisa, () => 9);
        const busca = vendasP.get(l.cid);
        pintarExtras();
        if (busca) return busca.then(verMediana);
      };
      const pegarDados = () => {
        let dados = el.querySelector('.clk-aviso-dados');
        if (!dados) {
          dados = document.createElement('span');
          dados.className = 'clk-aviso-dados';
          // cor da frase do que aconteceu: vermelho para lance coberto, verde para carta ganha ou vendida, amarelo para o resto
          dados.dataset.tom = segurar ? 'ruim' : /^Você levou|com venda$/.test(oque) ? 'bom' : 'fim';
          dados.append(document.createElement('strong'), document.createElement('span'), document.createElement('small'));
          texto.parentElement.appendChild(dados); // no fim, para não atrapalhar o React; o CSS põe entre o título e a frase
        }
        return dados;
      };
      const escrever = (nome, foto, valor, vendido) => {
        if (!nome || !el.isConnected || !texto.firstChild) return;
        const [antes, frase] = montar(valor, vendido);
        texto.firstChild.data = frase; // troca só o texto, o nó continua do React
        const dados = pegarDados();
        dados.firstChild.textContent = nome;
        // só mostra o valor quando a frase o anuncia (leilão sem venda não teve preço)
        dados.children[1].innerHTML = antes + (valor && antes.match(/(:|[Pp]or)$/) ? ' ' + selinhos(valor) : '');
        pintarExtras();
        const lugar = el.querySelector('.aviso__icone');
        if (!foto || !lugar || lugar.querySelector('.clk-carta-aviso')) return;
        const img = document.createElement('img'); // a carta entra no lugar do martelo, que o CSS esconde
        img.className = 'clk-carta-aviso';
        img.alt = '';
        img.onerror = () => img.remove();
        img.src = foto;
        lugar.appendChild(img);
      };
      // o aviso some em 9 s: esta busca passa na frente das outras
      // Leilão encerrado: se o aviso sumir antes, a busca continua e o resultado sai depois.
      let tevePausa = pausaAte() > chegou;
      const verPausa = () => { tevePausa = tevePausa || pausaAte() > Date.now(); };
      setTimeout(verPausa, 4000); setTimeout(verPausa, 9000); // a pausa pode começar com o aviso já na tela
      const notaDoAtraso = () => {
        const seg = Math.round((Date.now() - chegou) / 1000);
        return seg < 9 ? '' : `Aviso antigo, de ${seg < 60 ? `${seg} s` : `${Math.round(seg / 60)} min`} atrás: `
          + (tevePausa ? 'o site pausou as buscas e elas só voltaram agora.' : 'a resposta do site demorou.');
      };
      // Mostra o aviso segurado: o do jogo, se ainda existe (a pilha dá o tempo inteiro de leitura); senão, um do script com os mesmos dados.
      const soltar = (porUltimo) => {
        if (solto) return;
        solto = true;
        if (el.isConnected) el.removeAttribute('data-clk-espera');
        else porUltimo();
      };
      const pedir = () => naFila([], () => api('/auctions/' + id), { precisa: interessa, nota: () => 10 });
      pedir().catch((e) => { if (!interessa()) throw e; return pedir(); }).then((a) => { // falhou: tenta mais uma vez
        if (simples) return; // já saiu sem os números: não muda mais
        if (!a || !a.card) throw new Error('cartinha-likes: leilão sem dados');
        anotarLeilao(a);
        anotar({ ...a.card, image: fotoDe(a.card) }); // com o código do personagem, a faixa de curtidas sai com 1 busca só
        leilao = leiloes.get(id) || null;
        lanceEmDia = true;
        const valor = a.mode === 'coins' ? a.top_bid_amount || 0 : 0;
        // o aviso pode chegar antes de o site marcar o leilão como encerrado: com lance, foi vendido
        const vendido = a.status === 'open' ? (valor ? true : undefined) : a.status === 'sold';
        if (!segurar && !el.isConnected) {
          // resposta rápida com o aviso já fechado: foi a pessoa que fechou, não volta
          if (Date.now() - chegou > 8000) {
            const [antes, frase] = montar(valor, vendido);
            mostrarTarde(oque, a.card.character_name, fotoDe(a.card), antes || frase, /(:|[Pp]or)$/.test(antes) ? valor : 0, notaDoAtraso(), { ir, de: el });
          }
          return;
        }
        escrever(a.card.character_name, fotoDe(a.card), valor, vendido);
        const mediana = leilao && lerVendas(leilao.cid).then(verMediana);
        let voltei = false; // você já cobriu de volta
        const meu = (a.bids || []).length && meuApelido(precisa).then((eu) => {
          const meus = a.bids.filter((b) => eu && !b.cancelled && b.bidder && b.bidder.nickname === eu)
            .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
          voltei = !!meus.length && meus[0].amount === valor;
          if (!meus.length || voltei) return; // ganhou: o seu lance já é o valor mostrado
          meuLance = meus[0].amount;
          pintarExtras();
        });
        if (!segurar) return;
        // no máximo 20 s pelas vendas, para um personagem muito vendido não atrasar o aviso
        return Promise.race([Promise.all([mediana, meu]), sono(20000)]).then(() => soltar(() => {
          if (voltei) return;
          const nota = [notaDoAtraso(), a.status === 'open' ? '' : 'Este leilão já acabou.'].filter(Boolean).join(' ');
          mostrarTarde(oque, a.card.character_name, fotoDe(a.card), montar(valor)[0], valor, nota, { extras: htmlExtras(), ir, de: el });
        }));
      }).catch((e) => { // sem resposta: fica o texto do jogo
        if (simples) return;
        console.warn(e);
        if (segurar) soltar(() => mostrarTarde(oque, leilao ? leilao.nome : '', leilao ? leilao.foto : '', 'Não deu para buscar os números deste leilão.', 0, '', { ir, de: el }));
      });
      // Leilão já visto (nesta visita ou antes): carta, nome e mediana guardada na hora, mesmo com as buscas em pausa. O valor
      // guardado pode ser velho, então espera a busca.
      const l = leiloes.get(id) || leiloesGuardados()[id];
      if (l) {
        leilao = l;
        escrever(l.nome, l.foto, l.modo === 'coins' && oque === 'O leilão acabou' ? l.lance : 0);
        lerVendas(l.cid).then(pintarExtras);
      } else if (!segurar && pausaAte() > Date.now()) {
        pegarDados().children[1].innerHTML = `Resultado em ${htmlDaPausa()}`;
      }
      const mostrarSimples = () => {
        simples = true;
        const antes = montar(0)[0], nota = 'Aviso simples: o site pausou as buscas, então não deu para trazer o valor e a mediana.';
        const dados = el.isConnected && pegarDados();
        if (dados) { dados.children[1].textContent = antes; dados.children[2].textContent = nota; }
        soltar(() => mostrarTarde(oque, l ? l.nome : '', l ? l.foto : '', antes, 0, nota, { ir, de: el }));
      };
      // a pausa pode já estar valendo ou começar enquanto o aviso espera
      const vigiarPausa = () => {
        if (solto) return;
        if (pausaAte() > Date.now()) mostrarSimples();
        else if (interessa()) setTimeout(vigiarPausa, 500);
      };
      if (segurar) vigiarPausa();
    }
  };

  // ---------- jogo da memória: cartas que a pessoa já virou ----------
  // A frente só existe na página depois que a carta vira. O script guarda a imagem e a posição, e desenha a
  // carta apagada no verso (que gira junto, então some sozinha quando a carta está virada para cima).
  // Não vira cartas nem pergunta nada ao site.
  const MEMORIA = 'clk-memoria';
  // Rodadas às 0h, 8h, 14h e 20h de Brasília (UTC-3): o que foi visto numa não vale na outra.
  const rodadaDaMemoria = () => {
    const d = new Date(Date.now() - 3 * 3600 * 1000), h = d.getUTCHours();
    return d.toISOString().slice(0, 10) + '/' + (h < 8 ? 0 : h < 14 ? 8 : h < 20 ? 14 : 20);
  };
  let memoriaGravada = '';
  let lembradas = null; // posição -> endereço da imagem
  const examinarMemoria = () => {
    const cartas = [...document.querySelectorAll('.memoria__grade > .memoria__carta')];
    if (!cartas.length) { lembradas = null; return; }
    if (!lembradas) {
      lembradas = {};
      try {
        const g = JSON.parse(localStorage.getItem(MEMORIA) || 'null');
        if (g && g.rodada === rodadaDaMemoria() && g.total === cartas.length) lembradas = g.cartas;
      } catch {}
    }
    const frentes = cartas.map((c) => c.querySelector('.memoria__face--frente img'));
    // as 6 jogadas sobrando e nada virado: rodada nova
    if (numeroDe(document.querySelector('.memoria__jogadas')) >= 6 && !frentes.some(Boolean)) lembradas = {};
    frentes.forEach((img, i) => { if (img && (img.currentSrc || img.src)) lembradas[i] = img.currentSrc || img.src; });
    const memoria = JSON.stringify({ rodada: rodadaDaMemoria(), total: cartas.length, cartas: lembradas });
    if (memoria !== memoriaGravada) { memoriaGravada = memoria; try { localStorage.setItem(MEMORIA, memoria); } catch {} }
    const vezes = {};
    for (const src of Object.values(lembradas)) vezes[chave(src) || src] = (vezes[chave(src) || src] || 0) + 1;
    cartas.forEach((carta, i) => {
      const verso = carta.querySelector('.memoria__face--verso');
      if (!verso) return;
      let el = verso.querySelector(':scope > .clk-lembrada');
      const src = lembradas[i];
      if (!src) { if (el) el.remove(); return; }
      if (!el) {
        el = document.createElement('span');
        el.className = 'clk-lembrada';
        el.setAttribute('aria-hidden', 'true');
        el.appendChild(document.createElement('img')).alt = '';
        verso.appendChild(el);
      }
      if (el.firstChild.src !== src) el.firstChild.src = src;
      el.toggleAttribute('data-par', vezes[chave(src) || src] > 1);
    });
  };

  // ---------- minijogo "Quem é?": a foto pixelada contra as fotos das obras ----------
  // Depois do 1º erro o jogo mostra 3 obras, e uma é a do personagem. O script reduz cada foto delas ao tamanho da pixelada e
  // compara as cores. A certa fica muito mais perto que as outras: num caso real, 8,7 contra 44 da segunda (de 0 a 255, na média).
  // Gasta uma busca por 60 personagens das 3 obras; as fotos vêm do servidor de imagens, que não entra no limite de buscas.
  // Não responde pela pessoa. Na 1ª chance não há obra para procurar: fica escrito o que fazer.
  const QUEM_E_CERTEZA = 16;   // mais perto que isso é ele: para de procurar
  const QUEM_E_FOLGA = 1.5;    // sem certeza, vale se a segunda estiver pelo menos tantas vezes mais longe
  const QUEM_E_JUNTAS = 24;    // fotos baixadas ao mesmo tempo
  const QUEM_E_COMO = 'Segure “Não sei” por 2 segundos para errar de propósito. Com as 3 obras na tela, a extensão diz quem é.';
  let obrasPeloNome = null;    // nome -> [ids]: há obras diferentes com o mesmo nome
  function guardarNomesDasObras(j) {
    obrasPeloNome = new Map();
    for (const o of Array.isArray(j) ? j : j.works || j.items || []) {
      const nome = String(o.name || '').trim();
      obrasPeloNome.set(nome, [...(obrasPeloNome.get(nome) || []), o.id]);
    }
  }
  const coresDe = (imagem, w, h) => {
    const tela = document.createElement('canvas');
    tela.width = w; tela.height = h;
    const c = tela.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high';
    c.drawImage(imagem, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  };
  const distanciaDasCores = (a, b) => {
    let t = 0;
    for (let i = 0; i < a.length; i += 4) t += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    return t / (a.length / 4 * 3);
  };
  const personagensDaObra = async (wid, vale) => {
    const ler = async (pag) => {
      while (vale() && vagasNoMinuto() <= 0) await sono(1000);
      if (!vale()) return { entries: [] };
      return api(`/catalog?work_id=${encodeURIComponent(wid)}&page=${pag}&per_page=60`, true);
    };
    const d = await ler(1), lista = [...(d.entries || [])];
    for (let pag = 2; pag <= (d.total_pages || 1); pag += 3) { // de 3 em 3, para não despejar tudo de uma vez no site
      const juntas = [pag, pag + 1, pag + 2].filter((p) => p <= d.total_pages).map(ler);
      for (const x of await Promise.all(juntas)) lista.push(...(x.entries || []));
    }
    return lista;
  };
  let quemE = null; // a procura do personagem da vez: {indice, obras, chances, formato, texto, certo}
  const procurarQuemE = async (q, foto) => {
    const vale = () => quemE === q && !desligadaAqui();
    const dizer = (texto) => { q.texto = texto; if (quemE === q) escreverQuemE(texto, q.certo); };
    try {
      const w = Math.min(foto.naturalWidth, 32), h = Math.max(1, Math.round(w * foto.naturalHeight / foto.naturalWidth));
      const alvo = coresDe(foto, w, h);
      if (!obrasPeloNome) guardarNomesDasObras(await api('/works', true));
      const ids = q.obras.flatMap((nome) => obrasPeloNome.get(nome) || []);
      const cartas = (await Promise.all(ids.map((id) => personagensDaObra(id, vale)))).flat()
        .filter((e) => !q.formato || !e.format || e.format.name === q.formato);
      const fotos = cartas.flatMap((e) => (e.photos_thumb && e.photos_thumb.length ? e.photos_thumb : [e.image_thumb]).filter(Boolean).map((url, n) => ({ e, url, n })))
        .sort((a, b) => a.n - b.n); // primeiro a foto principal de cada um
      const perto = new Map(); // character_id -> {e, d}
      let i = 0, lidas = 0;
      const baixar = async () => {
        while (i < fotos.length && !q.certo && vale()) {
          const { e, url } = fotos[i++];
          try {
            const r = await comPrazo(fetchOriginal(url), 15000, 'foto');
            if (!r.ok) throw new Error(String(r.status));
            const imagem = await createImageBitmap(await r.blob());
            const d = distanciaDasCores(alvo, coresDe(imagem, w, h));
            imagem.close();
            if (!(perto.get(e.character_id)?.d <= d)) perto.set(e.character_id, { e, d });
            if (d <= QUEM_E_CERTEZA) q.certo = true;
          } catch { /* uma foto que não abre não atrapalha as outras */ }
          lidas++;
          if (!q.certo && lidas % 20 === 0) dizer(`Procurando quem é… ${lidas} de ${fotos.length} fotos`);
        }
      };
      await Promise.all(Array.from({ length: QUEM_E_JUNTAS }, baixar));
      if (!vale()) return;
      const [a, b] = [...perto.values()].sort((x, y) => x.d - y.d);
      const nome = (x) => `${x.e.character_name} (${x.e.work ? x.e.work.name : ''})`;
      if (!a) throw new Error('cartinha-likes: nenhuma foto para comparar');
      if (!b || b.d >= a.d * QUEM_E_FOLGA) q.certo = true;
      dizer(q.certo ? `É ${nome(a)}` : `Sem certeza. Os mais parecidos: ${nome(a)} e ${nome(b)}`);
    } catch (e) {
      console.warn(e);
      dizer('Não consegui procurar agora. Se errar de novo, a extensão tenta outra vez.');
    }
  };
  function escreverQuemE(texto, certo) {
    const pistas = document.querySelector('.mj--quem_e .mj-quem__jogo > .mj-pistas');
    if (!pistas) return;
    let el = pistas.parentElement.querySelector(':scope > .clk-quem-e');
    if (!el) {
      el = document.createElement('p');
      el.className = 'clk-quem-e';
      el.setAttribute('role', 'status');
      el.append('');
      pistas.after(el);
    }
    if (el.firstChild.data !== texto) el.firstChild.data = texto; // só o texto muda: não dispara o examinar
    el.classList.toggle('clk-certo', !!certo);
  }
  const examinarQuemE = () => {
    const jogo = document.querySelector('.mj--quem_e .mj-quem__jogo');
    if (!jogo) { quemE = null; return; }
    const [formato, obra] = jogo.querySelectorAll('.mj-pista');
    const escrito = (pista) => pista ? [...pista.querySelectorAll('.mj-pista__texto')].flatMap((t) => [...t.childNodes]).filter((n) => n.nodeType === 3).map((n) => n.data).join('').trim() : '';
    const varias = [...jogo.querySelectorAll('.mj-pista__obras i')].map((x) => x.textContent.trim());
    const obras = !obra || obra.matches('.is-fechada') ? [] : varias.length ? varias : [escrito(obra)].filter(Boolean);
    if (!obras.length) { quemE = null; escreverQuemE(QUEM_E_COMO); return; }
    const indice = [...document.querySelectorAll('.mj--quem_e .mj-ponto')].findIndex((x) => x.matches('.is-atual'));
    const mesma = quemE && quemE.indice === indice && obras.every((o) => quemE.obras.includes(o));
    // já sabe, ou ainda procura com as mesmas obras; sem certeza, cada erro novo (menos obras, foto mais nítida) procura outra vez
    const chances = jogo.querySelectorAll('.mj-obra__palpites > li').length;
    if (mesma && (quemE.certo || quemE.chances === chances)) { escreverQuemE(quemE.texto, quemE.certo); return; }
    const foto = document.querySelector('.mj--quem_e .mj-foto--pixel img');
    if (!foto || !foto.naturalWidth) {
      escreverQuemE('Procurando quem é…');
      if (foto) foto.addEventListener('load', agendar, { once: true });
      return;
    }
    quemE = { indice, obras, chances, formato: escrito(formato), texto: 'Procurando quem é…', certo: false };
    escreverQuemE(quemE.texto);
    procurarQuemE(quemE, foto);
  };

  // ---------- tela ----------
  // --clk-z desfaz a escala da carta (algumas telas desenham a carta grande e reduzem com transform),
  // para o selo ter sempre o mesmo tamanho na tela.
  const css = `
    /* Estilo novo: faixa preta com os ícones e a fonte do jogo.
       --clk-f é o tamanho da letra, o maior em que os números cabem numa linha; o resto acompanha em em. */
    .clk-selo.clk-novo{--clk-z:1;--clk-f:12px;position:absolute;z-index:5;display:flex;flex-wrap:nowrap;justify-content:space-evenly;
      align-items:center;box-sizing:border-box;left:calc(3px*var(--clk-z));right:calc(3px*var(--clk-z));bottom:calc(3px*var(--clk-z));
      padding:calc(3px*var(--clk-z)) calc(2px*var(--clk-z));border-radius:calc(6px*var(--clk-z));background:rgba(0,0,0,.85);color:#fff;
      font:700 calc(var(--clk-f)*var(--clk-z))/1.2 var(--fonte,"Outfit",system-ui,sans-serif);
      font-variant-numeric:tabular-nums;pointer-events:auto}
    .clk-selo.clk-novo span{display:inline-flex;align-items:center;flex:none;gap:.2em;white-space:nowrap}
    .clk-selo.clk-novo .clk-q{color:#ff6b9a}.clk-selo.clk-novo .clk-o{color:#c9a7ff}.clk-selo.clk-novo .clk-t{color:#9fd4ff}
    .clk-selo.clk-novo svg{flex:none;width:1.08em;height:1.08em;fill:currentColor;stroke:none}
    .clk-selo.clk-novo .clk-t svg{fill:none;stroke:currentColor;stroke-width:2px;stroke-linecap:round;stroke-linejoin:round}
    .clk-selo.clk-novo.clk-compacto{left:calc(1px*var(--clk-z));right:calc(1px*var(--clk-z));padding:calc(2px*var(--clk-z)) calc(1px*var(--clk-z))}
    .clk-selo.clk-novo.clk-mini .clk-t{display:none}
    .clk-selo.clk-novo.clk-mini.clk-semobra .clk-t{display:inline-flex}
    .clk-selo.clk-novo.clk-carregando{opacity:.55}
    .clk-selo.clk-carregando.clk-carregando:has(.clk-falta){opacity:.9}
    /* Estilo antigo (opção do menu): barra preta com emojis */
    .clk-selo.clk-antigo{--clk-z:1;position:absolute;z-index:5;display:flex;flex-wrap:wrap;justify-content:center;
      left:calc(3px*var(--clk-z));right:calc(3px*var(--clk-z));bottom:calc(3px*var(--clk-z));
      gap:calc(1px*var(--clk-z)) calc(6px*var(--clk-z));padding:calc(2px*var(--clk-z)) calc(4px*var(--clk-z));
      border-radius:calc(6px*var(--clk-z));background:rgba(0,0,0,.85);color:#fff;
      font:700 calc(12px*var(--clk-z))/1.2 system-ui,sans-serif;pointer-events:auto}
    .clk-selo.clk-antigo span{white-space:nowrap}
    .clk-selo.clk-antigo .clk-q{color:#ff6b9a}.clk-selo.clk-antigo .clk-o{color:#c9a7ff}.clk-selo.clk-antigo .clk-t{color:#9fd4ff}
    .clk-selo.clk-antigo.clk-desejos{font-size:calc(10px*var(--clk-z));letter-spacing:-.2px;
      gap:0 calc(4px*var(--clk-z));padding:calc(2px*var(--clk-z)) calc(2px*var(--clk-z))}
    .clk-selo.clk-antigo.clk-compacto{font-size:calc(9px*var(--clk-z));letter-spacing:-.2px;gap:0 calc(4px*var(--clk-z));
      flex-wrap:nowrap;overflow:hidden;padding:calc(1px*var(--clk-z)) calc(2px*var(--clk-z))}
    .clk-selo.clk-antigo.clk-mini{font-size:calc(9px*var(--clk-z));gap:0 calc(3px*var(--clk-z));
      left:calc(1px*var(--clk-z));right:calc(1px*var(--clk-z))}
    .clk-selo.clk-antigo.clk-mini .clk-t{display:none}
    .clk-selo.clk-antigo.clk-mini.clk-semobra .clk-t{display:inline}
    .clk-selo.clk-antigo.clk-carregando{opacity:.55}
    /* Resumo da troca: só os números, numa linha; a cor diz qual é qual. Entre os estilos só muda a fonte */
    .clk-selo.clk-resumo.clk-resumo{display:flex;flex-wrap:nowrap;justify-content:space-evenly;align-items:center;left:0;right:0;gap:0;
      padding:calc(2px*var(--clk-z)) 0;border-radius:calc(3px*var(--clk-z));background:rgba(0,0,0,.85);letter-spacing:0;
      font:700 calc(var(--clk-f)*var(--clk-z))/1.1 var(--fonte,"Outfit",system-ui,sans-serif);pointer-events:auto}
    .clk-selo.clk-resumo.clk-resumo span{display:block;height:auto;padding:0;border:0;background:none;color:#fff}
    .clk-selo.clk-resumo.clk-resumo .clk-q{color:#ff6b9a}.clk-selo.clk-resumo.clk-resumo .clk-o{color:#c9a7ff}
    .clk-selo.clk-resumo.clk-resumo .clk-t{display:block;color:#9fd4ff}
    .clk-selo.clk-resumo.clk-resumo.clk-antigo{font-family:system-ui,sans-serif}
    :has(>.clk-selo)>.mini__foil[style*="--clk-foil"]{top:auto!important;bottom:var(--clk-foil)!important;z-index:6}
    /* "Só para você ter a referência...": a única frase que o jogo põe nessa nota */
    .resumo-troca__conta>.resumo-troca__nota{display:none}
    /* Coluna do resumo da troca (só no computador, onde ela existe): cartas de 34 para 64 px, 4 por linha,
       e a "Renda por janela" no pé da coluna, no espaço que sobrava */
    @media (min-width:900px){
      .escolha__lateral.resumo-troca{display:flex;flex-direction:column;align-items:stretch}
      .escolha__lateral.resumo-troca>*{flex:none}
      .escolha__lateral.resumo-troca>.resumo-troca__conta{margin-top:auto}
      .escolha__lateral .resumo-troca__carta :is(.mini,.mini-selos){width:64px!important}
      .escolha__lateral .resumo-troca__mais{width:64px;font-size:16px}
    }
    /* "Quem quer" e "Quem tem": pessoa aberta fora da tela não é desenhada nem recalculada. Sem isto, com muitas
       abertas, cada selo ou imagem nova refazia a conta da janela inteira. O "auto" guarda a altura de quem já apareceu. */
    .donos__item.is-aberto{content-visibility:auto;contain-intrinsic-height:auto 460px}
    /* "Quem quer" larga (opção): 2 pessoas por linha. A largura deixa lugar para a carta e para o painel, um de cada lado. */
    @media (min-width:720px){
      .modal__caixa[data-clk-larga]{--largura:clamp(660px,100vw - 560px,820px)!important}
      /* O lugar da barra de rolagem fica sempre guardado. Sem isto, com 1 ou 2 pessoas e a lista quase do tamanho da janela, a tela piscava
         sem parar: a barra aparece, as cartas encolhem, tudo cabe, a barra some, as cartas crescem, e ela volta */
      .modal__caixa[data-clk-larga]>.modal__corpo{scrollbar-gutter:stable}
      .modal__caixa[data-clk-larga] .donos{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
      .modal__caixa[data-clk-larga] .donos>:not(.donos__item){grid-column:1/-1}
      .modal__caixa[data-clk-larga] .donos[data-clk-colunas]{position:relative}
      .modal__caixa[data-clk-larga] .donos[data-clk-colunas]>*{position:absolute;box-sizing:border-box;width:calc(50% - 2px)}
      .modal__caixa[data-clk-larga] .donos[data-clk-colunas]>:not(.donos__item){width:100%}
    }
    /* "Quem quer": tipos de carta rara, no vão à esquerda dos botões do jogo */
    .clk-raras{flex:1 0 100%;min-width:0;display:flex;flex-wrap:wrap;gap:4px}
    .clk-raras[data-clk-ordem="nao"]{flex:1 1 0}
    /* Campo de ordem do jogo (Relevância / Atividade recente), que só alguns têm: na janela larga fica no vão entre os tipos e os
       botões, menor e com o texto em até duas linhas; sem esse vão, os tipos ficam com a linha de cima só para eles.
       Quem diz se o campo existe é o script (data-clk-ordem): com :has(~.donos__ordem) houve quem visse os tipos espremidos */
    @media (min-width:1380px){
      .modal__caixa[data-clk-larga] .clk-raras[data-clk-ordem="sim"]{flex:0 0 auto;flex-wrap:nowrap}
      .modal__caixa[data-clk-larga] .clk-raras~.donos__ordem{flex:1 1 0;min-width:0}
      .modal__caixa[data-clk-larga] .clk-raras~.donos__ordem>.lista-suspensa{height:40px;min-height:0;padding:0 13px 0 6px;font-size:11px;line-height:1.15;
        white-space:normal;background-position:calc(100% - 8px) 50%,calc(100% - 4px) 50%;background-size:4px 4px}
    }
    .clk-raras>.ficha{min-width:0;min-height:0;height:30px;padding:0 8px;gap:5px;font-size:11px;white-space:nowrap}
    /* "Quem quer": o campo do jogo procura jogador; o do script, no mesmo lugar, procura carta */
    .entrada-com:has(>.clk-modos)>.entrada{padding-right:158px}
    .entrada-com:not([data-clk-carta])>.clk-busca-carta,.entrada-com[data-clk-carta]>.entrada:not(.clk-busca-carta){display:none}
    .clk-modos{position:absolute;right:6px;top:50%;transform:translateY(-50%);display:flex;gap:2px;padding:2px;border-radius:9px;background:#ffffff12}
    .clk-modos>button{height:26px;padding:0 10px;border-radius:7px;font-size:13px;color:var(--tinta-2)}
    .clk-modos>button[aria-pressed="true"]{background:var(--marca-fraca);color:var(--tinta)}
    .clk-sugestoes{position:absolute;z-index:20;left:0;right:0;top:calc(100% + 6px);max-height:340px;overflow-y:auto;padding:6px;border-radius:12px;
      background:var(--painel-3,#212121);box-shadow:inset 0 0 0 1px var(--linha-forte),0 10px 30px -6px #000c;font-size:14px;color:var(--tinta-2)}
    .clk-sugestoes[hidden]{display:none}
    .clk-sugestoes>button{display:flex;align-items:center;gap:10px;width:100%;padding:6px;border-radius:8px;text-align:left;color:var(--tinta)}
    .clk-sugestoes>button:is(:hover,:focus-visible){background:var(--marca-fraca)}
    .clk-sugestoes img{flex:none;width:32px;height:45px;object-fit:cover;border-radius:4px}
    .clk-sugestoes small{display:block;font-size:12px;color:var(--tinta-2)}
    .donos__linha[data-clk-tem]::after{content:attr(data-clk-tem);display:block;padding-left:52px;font-size:12px;color:var(--tinta)}
    .clk-raras__texto{margin:0;font-size:13px;color:var(--tinta-2)}
    .clk-raras__texto[hidden],.donos>.donos__item:is([data-clk-fora],[data-clk-so-foil],[data-clk-repetida]){display:none!important}
    .donos[data-clk-tipo~="holo"] .donos__cartas>:has(.tcg-lvl-holo){order:-1}
    .donos[data-clk-tipo~="shard"] .donos__cartas>:has(.tcg-lvl-shard){order:-1}
    .donos[data-clk-tipo~="lent"] .donos__cartas>:has(.tcg-lvl-lent){order:-1}
    .donos[data-clk-tipo~="pix"] .donos__cartas>:has(.tcg-lvl-pix){order:-1}
    .donos[data-clk-tipo~="inv"] .donos__cartas>:has(.tcg-lvl-inv){order:-1}
    .donos[data-clk-tipo~="prism"] .donos__cartas>:has(.tcg-lvl-prism){order:-1}
    .donos[data-clk-tipo~="hal"] .donos__cartas>:has(.tcg-lvl-hal){order:-1}
    .donos[data-clk-tipo~="nat"] .donos__cartas>:has(.tcg-lvl-nat){order:-1}
    /* a linha aberta mostra só 12 cartas: a do tipo escolhido pode ter ficado de fora */
    .donos[data-clk-tipo] .donos__cartas:has(.mini)::before{content:"A carta da raridade escolhida não coube aqui: está no perfil";grid-column:1/-1;order:-2;font-size:12px;color:var(--tinta-2)}
    .donos[data-clk-tipo~="holo"] .donos__cartas:has(.tcg-lvl-holo)::before,
    .donos[data-clk-tipo~="shard"] .donos__cartas:has(.tcg-lvl-shard)::before,
    .donos[data-clk-tipo~="lent"] .donos__cartas:has(.tcg-lvl-lent)::before,
    .donos[data-clk-tipo~="pix"] .donos__cartas:has(.tcg-lvl-pix)::before,
    .donos[data-clk-tipo~="inv"] .donos__cartas:has(.tcg-lvl-inv)::before,
    .donos[data-clk-tipo~="prism"] .donos__cartas:has(.tcg-lvl-prism)::before,
    .donos[data-clk-tipo~="hal"] .donos__cartas:has(.tcg-lvl-hal)::before,
    .donos[data-clk-tipo~="nat"] .donos__cartas:has(.tcg-lvl-nat)::before{content:none}
    /* Selos do jogo no canto da carta, com fundo colorido: ✓ de "Você tem este personagem" e coração da lista de desejos */
    :is(.mini-selos__tenho,.vaga__voce-tem){background:#1b8f5a;border-color:#ffffff59;color:#fff}
    .mini-selos__desejo{background:#ff5c8a;border-color:#ffffff59;color:#a3123f}
    /* "Você pede" e "Quem quer": carta na lista de desejos da outra pessoa. Cheio: ela deseja o personagem; vazado: só a obra */
    .clk-desejo{position:absolute;z-index:3;left:4px;bottom:32px;width:24px;height:24px;box-sizing:border-box;display:grid;place-items:center;
      border-radius:50%;border:1px solid #ffffff59;background:#ff9f1c;color:#4a2500}
    .clk-desejo svg{width:54%;height:54%;fill:currentColor}
    .clk-desejo.clk-na-minha{background:#ff5c8a;color:#a3123f} /* no resumo da troca: a sua lista, com a cor do selo do jogo */
    /* "Você dá": a outra pessoa já tem o personagem. No amarelo dos selos da outra pessoa */
    .clk-desejo.clk-ja-tem svg{width:82%;height:82%;fill:none;stroke:currentColor;stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round}
    .clk-desejo.clk-so-obra{background:#17130dd9;border-color:#ff9f1c8c;color:#ffb44d}
    .donos__direita>.clk-desejo{position:static;flex:none;width:20px;height:20px} /* "Quem tem": a pessoa também quer a carta. "Quem quer": já tem */
    /* "Quem quer": o que a pessoa deseja, nas cores dos números das cartas. Coração rosa: o personagem; livro roxo: a obra inteira */
    .clk-quer-o{order:-1;flex:none;display:flex;gap:3px}
    .clk-quer-o>i{width:20px;height:20px;box-sizing:border-box;display:grid;place-items:center;border-radius:50%;background:#ff6b9a;color:#4a0a20}
    .clk-quer-o>i+i,.clk-quer-o[data-quer="obra"]>i{background:#c9a7ff;color:#2c1259}
    .clk-quer-o svg{width:62%;height:62%;fill:currentColor}
    /* "Quem tem": aviso enquanto a lista de quem quer a carta não chega inteira. Espera um pouco, para não piscar com a lista guardada */
    .modal__caixa[data-clk-lendo-desejos] .modal__sub::after{content:" · carregando desejos…";color:#ffb44d;animation:clk-surgir .2s .4s both}
    @keyframes clk-surgir{from{opacity:0}}
    /* Caixa das figurinhas do recado: a altura escolhida ao puxar os cantos, e as figurinhas na mesma proporção (56px em 128px, como no
       jogo). O pé da janela não sai do lugar, então ela cresce para cima. Até 45% da tela, para a lista de cartas não sumir */
    .recado__figurinha>.recado__grade{--clk-alto:min(var(--clk-figuras,128px),max(128px,45vh));max-height:var(--clk-alto);
      grid-template-columns:repeat(auto-fill,minmax(min(100%,calc(var(--clk-alto) * .4375)),1fr))}
    .clk-puxar{position:relative;z-index:1;order:3;flex:0 0 100%;height:12px;margin:-6px 0;cursor:ns-resize;touch-action:none;user-select:none}
    .clk-puxar+.recado__grade{margin-top:-6px}
    .clk-puxar:not(:has(+.recado__grade)){display:none}
    .clk-puxar::before,.clk-puxar::after{content:"";position:absolute;top:3px;width:16px;height:16px;border:solid var(--marca);border-width:3px 0 0 3px;
      border-radius:13px 0 0;pointer-events:none;opacity:.75;transition:opacity .12s}
    .clk-puxar::before{left:-3px}
    .clk-puxar::after{right:-3px;transform:scaleX(-1)}
    .clk-puxar:is(:hover,[data-clk-puxando])::before,.clk-puxar:is(:hover,[data-clk-puxando])::after{opacity:1}
    /* "Quem tem", com um tipo escolhido: quantas pessoas trocam a carta e quantas não */
    .clk-trocam{display:flex;flex-wrap:wrap;gap:4px 16px;margin:0;font-size:14px;line-height:1.3;color:var(--tinta-2)}
    .clk-trocam>span{display:inline-flex;align-items:center;gap:6px}
    .clk-trocam>span::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:var(--cor)}
    .clk-trocam b{color:var(--tinta)}
    :is(.clk-so-foil,.clk-repetidas){margin:0;font-size:14px;line-height:1.3;color:var(--tinta-2)}
    .donos__sinal--proposta.is-com-a-carta[data-clk-vazado]{background:var(--painel-2);color:var(--marca)} /* o contorno verde do jogo fica */
    /* Carta escolhida para a troca: no lugar do contorno e da marca do jogo, uma camada verde leve por cima da carta */
    /* Ao escolher cartas para a troca: o nome sobe, para não ficar atrás dos selinhos. A faixa de likes, medida pelo nome, sobe junto */
    .opcao:has(>.opcao__renda) .mini__nome{padding-bottom:13px}
    .opcao .mini-selos__fila>*{width:19px;height:19px} /* ✓ e coração, um pouco menores ali; os do script têm a mesma medida */
    .opcao .mini-selos__fila>* svg{width:10px;height:10px}
    .opcao.is-ligada{box-shadow:none}
    .opcao.is-ligada>.opcao__marca{display:none}
    .opcao.is-ligada::after{content:"";position:absolute;inset:0;z-index:2;border-radius:inherit;background:#2fd07a3d;pointer-events:none}
    /* Selos do jogo na carta (✓, coração...): em fila, no canto esquerdo, logo acima da faixa de números. A altura vem do
       script; onde não há faixa, ficam no lugar do jogo */
    .mini-selos__fila[style*="--clk-acima"]{left:var(--clk-esq)!important;bottom:var(--clk-acima)!important}
    /* Pilha de avisos */
    html[data-clk-pilha] .avisos{visibility:hidden;pointer-events:none}
    html[data-clk-pilha] .avisos *{pointer-events:none}
    .clk-pilha{--clk-mola:linear(0,.0361,.1218,.2317,.3488,.4624,.5664,.6577,.7353,.7994,.8513,.8924,.9242,.9483,.9662,.9793,.9885,.9947,.9989,1.0014,1.0029,1.0035,1.0037,1.0036,1.0032,1.0028,1.0024,1.002,1);
      --clk-larg:min(440px,calc(100vw - 32px));position:fixed;z-index:90;left:50%;bottom:calc(24px + var(--seguro-baixo,0px));width:var(--clk-larg);
      margin-left:calc(var(--clk-larg)/-2);font-family:var(--fonte,"Outfit",system-ui,sans-serif);color:var(--tinta,#fff)}
    @media (max-width:720px){.clk-pilha{bottom:calc(var(--barra,0px) + 22px + var(--seguro-baixo,0px))}}
    html[data-clk-avisos-topo] .clk-pilha{top:calc(12px + env(safe-area-inset-top,0px));bottom:auto}
    .clk-pilha__item{position:absolute;left:0;bottom:0;width:100%;box-sizing:border-box;overflow:hidden;border-radius:16px;transform-origin:50% 100%;
      background:var(--painel-3,#212121);box-shadow:inset 0 0 0 1px var(--linha-forte),0 10px 30px -6px #000c;
      transition:transform 420ms var(--clk-mola),height 420ms var(--clk-mola),opacity 220ms ease}
    html[data-clk-avisos-topo] .clk-pilha__item{top:0;bottom:auto;transform-origin:50% 0}
    .clk-pilha,.clk-pilha__item{touch-action:pan-y;user-select:none;-webkit-user-select:none}
    .clk-pilha__item[data-arrasto]{cursor:grabbing;transition:height 420ms var(--clk-mola)}
    .clk-pilha__item[data-saindo]{transition:transform 200ms ease-out,opacity 200ms ease}
    .clk-pilha__item[data-tipo="versao"]{background:var(--gema,#cdb98a);color:var(--sobre-marca,#1d1505)}
    .clk-pilha__corpo{position:absolute;left:0;right:0;bottom:0;transition:opacity 160ms ease}
    html[data-clk-avisos-topo] .clk-pilha__corpo{top:0;bottom:auto}
    .clk-pilha__item[data-estado="atras"] .clk-pilha__corpo{opacity:0}
    .clk-pilha__tira{position:absolute;left:0;right:0;top:0;height:32px;padding:0 16px;box-sizing:border-box;font-size:13px;font-weight:700;line-height:32px;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:0;pointer-events:none;transition:opacity 160ms ease}
    html[data-clk-avisos-topo] .clk-pilha__tira{top:auto;bottom:0}
    .clk-pilha__item[data-estado="atras"] .clk-pilha__tira{opacity:1}
    .clk-pilha .aviso{background:none;border-color:transparent;box-shadow:none;animation:none}
    @media (prefers-reduced-motion:reduce){html .clk-pilha.clk-pilha{transition:none}.clk-pilha__item,.clk-pilha__item[data-saindo]{transition:opacity 200ms ease}}
    .clk-pilha .aviso[data-clk-recusa]>:is(.icone,span){color:var(--erro)}
    /* O nome da obra, que o jogo abre na marca do canto da carta. A carta é desenhada com 250px e encolhida (--e): a letra cresce
       na medida contrária, para ficar com uns 12px na tela em qualquer tamanho de carta. A marca fechada não muda. */
    .tcg-badge--logo.is-open{max-width:216px;max-height:140px}
    .tcg-badge--logo.is-open .tcg-logo__nome{max-width:212px;font-size:clamp(10.5px,calc(12.5px / var(--e,1)),24px);line-height:1.15}
    /* Avisos enxutos (opção do menu) */
    .clk-pilha__mini{display:none}
    html[data-clk-enxuta] .clk-pilha{--clk-cheia:min(440px,calc(100vw - 32px));--clk-mini:min(360px,calc(100vw - 32px));transition:width 420ms var(--clk-mola),margin-left 420ms var(--clk-mola)}
    html[data-clk-enxuta] .clk-pilha:not([data-aberta]){--clk-larg:var(--clk-mini)}
    html[data-clk-enxuta] .clk-pilha__item{border-radius:12px}
    html[data-clk-enxuta] .clk-pilha__mini{display:block;position:absolute;left:calc(50% - var(--clk-mini)/2);bottom:0;width:var(--clk-mini);transition:opacity 160ms ease}
    html[data-clk-enxuta][data-clk-avisos-topo] .clk-pilha__mini{top:0;bottom:auto}
    html[data-clk-enxuta] .tem-mini>.clk-pilha__corpo{right:auto;width:var(--clk-cheia)}
    html[data-clk-enxuta] .clk-pilha:not([data-aberta]) .tem-mini>.clk-pilha__corpo,
    html[data-clk-enxuta] .clk-pilha[data-aberta] .clk-pilha__mini,
    html[data-clk-enxuta] .clk-pilha__item[data-estado="atras"]>.clk-pilha__mini{opacity:0}
    /* ao abrir, "Ir" e fechar ficam debaixo do mouse: na altura em que estavam, e o fechar com área até a borda */
    html[data-clk-enxuta] .tem-mini>.clk-pilha__corpo>*>:is(button,a){align-self:flex-end;box-sizing:border-box;height:32px}
    html[data-clk-enxuta][data-clk-avisos-topo] .tem-mini>.clk-pilha__corpo>*>:is(button,a){align-self:flex-start}
    html[data-clk-enxuta] .tem-mini>.clk-pilha__corpo>*>button:not(.aviso__ir){flex:none;display:grid;place-items:center;width:60px;margin:0 -10px 0 -10px}
    html[data-clk-enxuta] .clk-pilha__item .clk-pilha__tira{opacity:0}
    .clk-pilha .clk-enxuto{display:flex;align-items:center;gap:8px;min-height:54px;box-sizing:border-box;padding:6px 8px;border:0}
    .clk-enxuto .clk-enxuto__carta{flex:none;width:29px;height:40px;border-radius:5px;object-fit:cover}
    .clk-enxuto>.aviso__icone{flex:none;width:28px;height:28px}
    .clk-enxuto>.clk-enxuto__texto{flex:1;display:grid;gap:1px;min-width:0;font-size:13.5px;font-weight:600;line-height:18px;overflow-wrap:anywhere}
    .clk-enxuto__a,.clk-enxuto__b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .clk-enxuto__a{font-weight:700}
    .clk-enxuto__a>[data-tom="ruim"]{color:var(--erro)}
    .clk-enxuto__a>[data-tom="bom"]{color:var(--ok)}
    .clk-enxuto__a>[data-tom="fim"]{color:var(--alerta)}
    .clk-enxuto__b{font-size:12.5px;font-weight:500;line-height:17px;color:var(--tinta-2)}
    .clk-enxuto__b.clk-enxuto__frase{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;white-space:normal}
    .clk-enxuto__b :is(b,.moedas){font-size:12.5px;font-weight:700;color:var(--tinta)}
    .clk-enxuto__b .moedas{gap:3px;vertical-align:baseline}
    .clk-enxuto__b .moeda{width:1em;height:1em}
    .clk-pilha .clk-enxuto>:is(.aviso__ir,a){flex:none;padding:5px 10px;font-size:12.5px}
    .clk-pilha .clk-enxuto>button:not(.aviso__ir){padding:2px}
    .clk-aviso{box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 14px;font-size:14.5px;font-weight:700;line-height:1.35}
    .clk-aviso>svg{flex:none;width:26px;height:26px}
    .clk-aviso>span{flex:1 1 calc(100% - 40px);min-width:0}
    .clk-aviso>span>small{display:block;margin-top:2px;font-size:12.5px;font-weight:500}
    .clk-aviso>:is(a,button){font:inherit;font-size:13.5px;cursor:pointer;text-decoration:none;border-radius:10px;padding:7px 12px;
      border:1px solid currentColor;background:transparent;color:inherit}
    .clk-aviso>.clk-aviso__sim{background:#111;color:#fff;border-color:#111}
    .aviso__icone:has(>.clk-carta-aviso){width:auto;height:auto;border-radius:6px;background:none}
    .aviso__icone:has(>.clk-carta-aviso)>.icone{display:none}
    /* faixa de curtidas embaixo da carta, e não por cima, porque a miniatura é pequena */
    /* Obras novas: a linha é baixa e larga, então os números ficam ao lado dos botões, em colunas, e não em faixa por cima do texto */
    .obra-nova>.clk-selo.clk-selo.clk-selo{position:relative;inset:auto!important;order:1;flex:none;flex-wrap:nowrap;justify-content:flex-start;gap:0;
      height:34px;padding:0 4px;border-radius:8px;box-sizing:border-box;align-items:center}
    .obra-nova>.clk-selo.clk-selo>span{display:inline-flex;align-items:center;justify-content:center;min-width:50px}
    .obra-nova:has(>.clk-selo)>.botao{order:2}
    @media (max-width:640px){.obra-nova>.clk-selo.clk-selo.clk-selo{gap:7px;padding:0 6px}.obra-nova>.clk-selo.clk-selo>span{min-width:0}}
    .aviso__icone>.clk-selo.clk-selo.clk-selo{position:static;width:64px;box-sizing:border-box;margin-top:3px;justify-content:space-evenly}
    .clk-carta-aviso{display:block;width:64px;height:90px;object-fit:cover;border-radius:6px;box-shadow:0 0 0 1px var(--linha-forte)}
    .aviso__corpo:has(>.clk-aviso-dados)>.aviso__titulo{font-size:16px;font-weight:800;line-height:1.25;margin-bottom:3px;color:var(--alerta)}
    .aviso__corpo:has(>.clk-aviso-dados[data-tom="ruim"])>.aviso__titulo{color:var(--erro)}
    .aviso__corpo:has(>.clk-aviso-dados[data-tom="bom"])>.aviso__titulo{color:var(--ok)}
    .aviso__corpo:has(>.clk-aviso-dados)>.aviso__texto{order:2;font-size:12px}
    .clk-aviso-dados{order:1;display:grid;gap:2px;min-width:0}
    .clk-aviso-dados>strong{font-size:17px;font-weight:800;line-height:1.2;color:var(--tinta);overflow-wrap:anywhere}
    .clk-aviso-dados>span{display:flex;flex-wrap:wrap;align-items:center;gap:2px 5px;font-size:13.5px;font-weight:600;color:var(--tinta)}
    .clk-aviso-dados>:empty{display:none}
    .clk-aviso-dados>small{display:grid;justify-items:start;gap:2px;font-size:12.5px;font-weight:600;color:var(--tinta-2)}
    .clk-aviso-dados>small>span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
    .clk-aviso-dados>small .clk-comp{padding:1px 7px;font-size:11px}
    .clk-aviso-dados>span .moedas{font-size:17px;font-weight:800;line-height:1.2;color:var(--marca-forte)}
    .clk-aviso-dados>small .moedas{font-size:13px;font-weight:700;color:var(--tinta)}
    .aviso[data-clk-troca] .aviso__titulo{font-size:16px;font-weight:800;line-height:1.25;margin-bottom:3px;color:var(--ok)}
    .aviso[data-clk-troca="ruim"] .aviso__titulo{color:var(--erro)}
    .clk-troca{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:8px}
    .clk-troca__lado{display:grid;gap:4px;align-content:start;min-width:0}
    .clk-troca__lado>small{font-size:12px;font-weight:600;color:var(--tinta-2)}
    .clk-troca__lado>strong{font-size:12.5px;font-weight:700;line-height:1.2;color:var(--tinta);max-width:110px;overflow-wrap:anywhere}
    .clk-troca__cartas{display:flex;gap:4px;font-size:12px;color:var(--tinta-2)}
    .clk-troca__cartas>:is(img,b){width:46px;height:65px;border-radius:5px;box-shadow:0 0 0 1px var(--linha-forte)}
    .clk-troca__cartas>img{display:block;object-fit:cover}
    .clk-troca__cartas>b{display:grid;place-items:center;background:var(--painel-3);color:var(--tinta);font-size:14px}
    .clk-lembrada{position:absolute;inset:0;border-radius:inherit;overflow:hidden;background:var(--painel,#111);pointer-events:none}
    .clk-lembrada>img{display:block;width:100%;height:100%;object-fit:cover;opacity:.5}
    .clk-lembrada[data-par]>img{opacity:.85}
    .clk-lembrada[data-par]::after{content:'';position:absolute;inset:0;border:4px solid var(--ok,#6fcf5f);border-radius:inherit}
    .avisos>[data-clk-espera]{display:none!important}
    .clk-tarde{display:flex;align-items:center;gap:12px;padding:12px 14px}
    .clk-tarde img{flex:none;width:52px;border-radius:6px}
    .clk-tarde>span{flex:1;display:grid;gap:2px;min-width:0;font-size:13.5px;font-weight:600}
    .clk-tarde strong{font-size:17px;font-weight:800;line-height:1.2;overflow-wrap:anywhere}
    .clk-tarde small{font-size:12.5px;font-weight:700;color:var(--tinta-2,#bbb)}
    .clk-tarde em{margin-top:3px;font-style:normal;font-size:12px;font-weight:500;line-height:1.35;color:var(--tinta-2,#bbb)}
    .clk-tarde :empty:not(img){display:none}
    .clk-tarde>span>div{display:flex;flex-wrap:wrap;gap:2px 12px;font-size:12.5px;color:var(--tinta-2,#bbb)}
    .clk-tarde>span>div>span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
    .clk-tarde a{flex:none;padding:7px 14px;border-radius:99px;background:var(--marca,#6fcf5f);color:var(--sobre-marca,#111);font-size:13.5px;font-weight:800;text-decoration:none}
    .clk-tarde button{flex:none;background:none;border:0;color:var(--tinta-2,#bbb);font-size:15px;padding:8px;cursor:pointer}
    .clk-media{order:1;display:grid;gap:6px;min-width:0;color:var(--tinta-2);font-weight:600}
    /* Lance atual maior, só nas cartas em que a média aparece */
    .leilao-vaga:has(>.clk-media--grade) .disputa{gap:5px}
    .leilao-vaga:has(>.clk-media--grade) .disputa .moedas{font-size:17px;font-weight:800;line-height:1.1;gap:4px}
    .leilao-vaga:has(>.clk-media--grade) .disputa small{font-size:11.5px;white-space:nowrap}
    .clk-meu.clk-meu{order:0;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 6px;font-size:12px}
    .clk-meu__valor{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
    .leilao-vaga:has(>.clk-meu)>.leilao-vaga__meu{display:none}
    .clk-media--grade{border-top:1px solid var(--linha);padding-top:6px;font-size:12px}
    .clk-media__linha{display:flex;justify-content:space-between;align-items:center;gap:6px;white-space:nowrap}
    .clk-media--grade .clk-media__linha{flex-wrap:wrap;gap:4px 6px}
    .clk-media--grade .clk-comp{margin-right:auto;padding:1px 7px;font-size:11px}
    .clk-media--grade b{margin-left:auto}
    .clk-media b{color:var(--tinta)}
    .clk-comp{justify-self:start;white-space:nowrap;max-width:100%;box-sizing:border-box;border-radius:99px;padding:2px 8px;font-size:11.5px;
      font-weight:700;background:var(--painel-3);color:var(--tinta-2)}
    .clk-comp.clk-bom{background:var(--ok-fraco);color:var(--ok)}
    .clk-comp.clk-caro{background:var(--erro-fraco);color:var(--erro)}
    .clk-media:is(.clk-media--janela,.clk-media--nivel1){background:var(--painel-2);border:1px solid var(--linha);border-radius:14px;padding:12px 14px;gap:10px}
    .clk-media:is(.clk-media--janela,.clk-media--nivel1) small{font-size:12px}
    .clk-media--leiloar{border-top:1px solid var(--linha);padding-top:10px;gap:8px;font-size:12px}
    .clk-venda small{font-size:11px;font-weight:500;color:var(--tinta-2);font-variant-numeric:tabular-nums}
    .clk-leiloar__nivel1{display:grid;gap:6px;border-top:1px solid var(--linha);padding-top:10px}
    .clk-nivel1{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
    .clk-nivel1>.clk-nivel1__n{margin-left:auto}
    .clk-nivel1>b{padding:4px 11px;border-radius:99px;background:var(--gema,#cdb98a);color:var(--sobre-marca,#1d1505);font-size:13px;font-weight:800;line-height:1.3}
    .leilao-detalhe__carta>.clk-media--nivel1{margin-top:14px;padding:12px;box-sizing:border-box;width:0;min-width:100%}
    .clk-linha{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px}
    .clk-linha b{white-space:nowrap}
    .clk-rodape{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .clk-rodape:empty{display:none}
    .clk-rodape .clk-comp{flex:none}
    .clk-rodape .clk-legenda{margin-left:auto}
    .clk-nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:8px}
    .clk-nums>span{display:grid;gap:2px}.clk-nums b{font-size:16px}
    .clk-hist{border-top:1px solid var(--linha);padding-top:10px}
    .clk-ultimas{display:grid;grid-auto-flow:column;grid-auto-columns:calc(50% - 3px);grid-template-rows:repeat(var(--clk-linhas),auto);gap:5px 6px;font-size:12px}
    .clk-venda{display:flex;align-items:center;gap:4px;white-space:nowrap}
    .clk-venda>i{font-style:normal;min-width:18px;text-align:right;opacity:.65;font-variant-numeric:tabular-nums}
    .clk-ultimas .moedas{gap:3px;font-size:inherit;white-space:nowrap}
    .clk-ultimas .moeda{width:12px;height:12px;margin:0}
    /* embaixo da carta do leilão é estreito: uma venda por linha, com a hora encostada à direita */
    .leilao-detalhe__carta .clk-ultimas{grid-auto-flow:row;grid-auto-columns:auto;grid-template-rows:none}
    .leilao-detalhe__carta .clk-media.clk-media--nivel1 .clk-venda small{margin-left:auto;font-size:11px}
    .clk-regua{position:relative;display:block;height:6px;border-radius:9px;background:var(--painel-3);margin:4px 0}
    .clk-regua i{position:absolute;top:-4px;width:4px;height:14px;margin-left:-2px;border-radius:2px;background:var(--tinta-2)}
    .clk-regua i.clk-r-lance{background:var(--ok)}
    .clk-legenda{display:flex;gap:14px}
    .clk-legenda span::before{content:'';display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;background:var(--tinta-2)}
    .clk-legenda .clk-l-lance::before{background:var(--ok)}
    .leilao-detalhe__lado>:is(.dar-lance,.secao__titulo,.lances,.leilao__vazio,.leilao__nota,.leilao__cancelar){order:2}
    /* Filtro de corações na janela de troca */
    .busca-carta__item>.busca-carta__texto{flex:1;min-width:0}
    .busca-carta__item>.clk-propostas{flex:none;margin-left:auto;padding:4px 10px;border-radius:999px;background:var(--marca-fraca);color:var(--tinta);font-size:13px;font-weight:600;white-space:nowrap}
    .clk-propostas>b{font-size:15px;font-weight:800}
    .modal[data-clk-escondida]{display:none!important}
    .proposta__rodape>.clk-vsf{flex:none;margin-right:auto}
    .proposta .clk-vsf.clk-vsf--topo{flex:none;height:26px;min-height:0;padding:0 11px;border-radius:99px;font-size:13px;line-height:1}
    .proposta .clk-vsf.clk-vsf{background:#c62828;border-color:#c62828;color:#fff}
    .proposta .clk-vsf.clk-vsf:hover{background:#a81f1f;border-color:#a81f1f}
    .clk-diferencas{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px}
    .clk-diferencas>.pilula{color:var(--tinta)}
    /* o "Você ganha 5 selinhos por janela" do jogo repete o número da comparação */
    .proposta:has(>.clk-diferencas .moeda) .proposta__saldo{display:none}
    .clk-diferencas svg{width:15px;height:15px;fill:#ff6b9a}
    .clk-diferencas .moeda{flex:none;width:15px;height:15px;margin:0}
    .clk-diferencas b{font-size:15px;font-weight:800}
    .clk-desejadas{flex:1 0 100%;display:flex;flex-wrap:wrap;justify-content:center;gap:6px 4px;font-size:12px}
    .clk-ordem-desejadas{display:inline-flex;border:1px solid var(--linha-forte);border-radius:8px;overflow:hidden}
    .clk-ordem-desejadas>button{display:flex;align-items:center;gap:3px;height:24px;padding:0 7px;border:0;background:none;color:var(--tinta-2);font-family:inherit;font-size:11.5px;font-weight:600;line-height:1;white-space:pre;cursor:pointer}
    .clk-ordem-desejadas>button+button{border-left:1px solid var(--linha-forte)}
    .clk-ordem-desejadas>button:hover{color:var(--tinta)}
    .clk-ordem-desejadas>button[aria-pressed=true]{background:var(--marca-fraca);color:var(--ok)}
    .clk-ordem-desejadas svg{flex:none;width:12px;height:12px}
    .clk-desejadas>span{box-sizing:border-box;display:flex;align-items:center;gap:3px;max-width:170px;padding:3px;border:1px solid var(--linha);border-radius:8px;color:var(--tinta-2)}
    .clk-diferencas:not([data-todas]) .clk-desejadas>[data-resto],.clk-diferencas:not([data-todas]) .clk-desejadas__mais>:last-child,.clk-diferencas[data-todas] .clk-desejadas__mais>:first-child{display:none}
    .clk-desejadas__mais{min-height:38px;padding:3px 9px;border:1px solid var(--linha-forte);border-radius:8px;background:none;color:var(--tinta);font:inherit;font-weight:700;cursor:pointer}
    .clk-desejadas__mais:hover{border-color:var(--ok)}
    .clk-desejadas>span[data-falta]{border-color:var(--ok);background:color-mix(in srgb,var(--ok) 16%,transparent);color:var(--tinta);font-weight:700}
    .clk-desejadas img{flex:none;width:21px;height:30px;border-radius:4px;object-fit:cover}
    .clk-desejadas>span:not([data-falta]) :is(img,svg){opacity:.6}
    .clk-desejadas svg{flex:none;width:12px;height:12px}
    .clk-desejadas>span>.clk-desejadas__likes{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px;padding:0;line-height:1}
    .clk-desejadas>span[data-obra] .clk-desejadas__likes>svg{fill:#c9a7ff}
    .clk-desejadas .clk-desejadas__likes b{display:flex;align-items:center;gap:1px;font-size:9.5px;font-weight:700;letter-spacing:-.2px;color:#ff6b9a}
    .clk-desejadas .clk-desejadas__likes b svg{width:8px;height:8px}
    .clk-desejadas>span>span{min-width:0;padding-right:2px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .clk-desejadas .clk-raridade{gap:3px}
    .clk-desejadas .clk-raridade>i{width:8px;height:8px}
    .clk-desejadas .clk-raridade>span{min-width:0;overflow:hidden;text-overflow:ellipsis}
    /* À direita, no mesmo quadrinho, os tipos em que você já tem o personagem. O nome continua com o espaço que tinha */
    .clk-desejadas>span[data-tipos]{max-width:100%}
    .clk-desejadas>span[data-tipos]>span:not(.clk-desejadas__likes,.clk-desejadas__tenho){max-width:118px}
    .clk-desejadas>span>.clk-desejadas__tenho{flex:none;align-self:stretch;display:grid;grid-template-rows:repeat(2,auto);grid-auto-flow:column;align-content:center;gap:2px 6px;margin-left:3px;padding:0 3px 0 8px;border-left:1px solid var(--linha-forte);font-size:10px;font-weight:700;line-height:1.2}
    .clk-desejadas>span>.clk-desejadas__tenho[data-extenso]{flex:0 1 auto;box-sizing:border-box;min-width:84px;display:flex;flex-wrap:wrap;gap:1px 12px;padding:0 6px 0 10px;font-size:12px;font-weight:600}
    .clk-desejadas__tenho>small{flex:none;width:0;min-width:100%}
    .clk-desejadas small{display:block;font-size:10px;font-weight:400;color:var(--tinta-2);overflow:hidden;text-overflow:ellipsis}
    .clk-desejadas .clk-raridade:has(>i)+small{padding-left:11px} /* a obra começa embaixo do nome, não da bolinha */
    .clk-diferencas b[data-tom=bom]{color:var(--ok)}
    .clk-diferencas b[data-tom=ruim]{color:var(--erro)}
    /* mais likes, sem perder renda: contorno por sombra, que não muda o tamanho do cartão */
    .proposta[data-clk-vantagem]{border-color:var(--ok);box-shadow:0 0 0 1px var(--ok),0 0 18px color-mix(in srgb,var(--ok) 45%,transparent)}
    .proposta__lado:has(>.clk-raridades){position:relative}
    .clk-raridades{position:absolute;right:5px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:5px;
      box-sizing:border-box;padding-left:4px;font-size:12.5px;font-weight:600;line-height:1.15;text-align:left}
    .clk-raridade{display:flex;align-items:center;gap:5px}
    .clk-raridade>i{flex:none}
    .clk-raridades:not([data-cabe=nome]) :is(.clk-raridade__nome,i),.clk-raridades[data-cabe=nome] .clk-raridade__sigla{display:none}
    .clk-raridades:not([data-cabe=nome]){gap:2px;padding-left:0;font-size:11px;white-space:nowrap}
    .clk-raridades[data-cabe=nada]{visibility:hidden}
    /* o nome na cor do jogo, clareada para ler no fundo escuro; Natal, Halloween e Prismática como nos ícones de proposta */
    .clk-raridade[class*=tcg-lvl]>span{color:color-mix(in srgb,var(--f2) 65%,var(--f1))}
    .clk-raridade.tcg-lvl-nat>span{color:#ff5a5f}
    .clk-raridade.tcg-lvl-hal>span{color:#b45ce6}
    .clk-raridade.tcg-lvl-prism>span{color:transparent;background:linear-gradient(90deg,#ff5f6d,#ffc371,#f9f871,#47e5bc,#4fa7ff,#a66cff) text}
    .clk-filtro{display:grid;gap:10px;min-width:0;font-size:13px;color:var(--tinta-2)}
    .clk-filtro [hidden]{display:none!important}
    .clk-filtro__linha,.clk-filtro__rodape{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
    .clk-filtro label{display:inline-flex;align-items:center;gap:7px;white-space:nowrap}
    .clk-filtro svg{flex:none;width:1.1em;height:1.1em;fill:#ff6b9a}
    .clk-filtro input.entrada{width:46px;min-width:0;height:26px;min-height:0;padding:0 4px;font-size:13px;border-radius:8px;box-sizing:border-box;text-align:center}
    .clk-filtro__linha>button:not(.clk-fora-da-lista){margin-left:auto}
    .clk-filtro__linha>button:not([hidden],.clk-fora-da-lista)~button{margin-left:0}
    .clk-filtro__linha>.clk-fora-da-lista{min-height:0;height:26px;padding:0 10px;font-size:12px;white-space:nowrap}
    .clk-filtro[data-clk-recolhido]{display:none} /* filtros recolhidos, no celular */
    .clk-filtro__rodape>span:empty{display:none}
    .clk-filtro__rodape>button{margin-left:auto}
    .clk-filtro__grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:10px 8px;max-height:270px;overflow-y:auto;
      padding:10px;border:1px solid var(--linha);border-radius:12px;background:var(--painel-2)}
    .clk-filtro__grade>button{display:grid;gap:3px;align-content:start;min-width:0;padding:0;border:0;background:none;color:var(--tinta);font:inherit;
      font-size:11.5px;text-align:center;cursor:pointer}
    .clk-filtro__grade img{display:block;width:100%;aspect-ratio:5/7;object-fit:cover;border-radius:6px;background:var(--painel-3)}
    .clk-filtro__grade b{display:flex;align-items:center;justify-content:center;gap:4px;font-size:13px;color:#ff6b9a}
    .clk-filtro__grade span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    /* Propostas em aberto das cartas escolhidas, ao lado da janela de troca */
    .clk-abertas{position:fixed;box-sizing:border-box;display:grid;gap:10px;align-content:start;overflow-y:auto;padding:16px;
      border:1px solid var(--linha-forte);border-radius:20px;background:var(--painel);color:var(--tinta);font-size:13px;cursor:default}
    .clk-abertas[hidden]{display:none}
    /* Mediana das cartas escolhidas, ao lado da janela de troca */
    .clk-medianas{position:fixed;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-content:start;overflow:hidden auto;padding:16px;
      border:1px solid var(--linha-forte);border-radius:20px;background:var(--painel);color:var(--tinta);font-size:13px;cursor:default}
    .clk-medianas[hidden]{display:none}
    .clk-medianas h3{margin:0;font-size:15px;font-weight:700}
    .clk-medianas section{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;min-width:0} /* a linha nunca passa da largura: o nome encolhe */
    .clk-medianas h4{display:flex;justify-content:space-between;gap:10px;margin:0;padding-bottom:6px;border-bottom:1px solid var(--linha);font-size:13px;font-weight:700}
    .clk-medianas p{display:flex;align-items:center;gap:8px;margin:0}
    .clk-medianas p>img{flex:none;box-sizing:border-box;width:21px;height:30px;border:1.5px solid var(--f2,var(--linha-forte));border-radius:4px;object-fit:cover}
    .clk-medianas p>img+span{flex:0 1000 auto;min-width:56px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .clk-medianas .clk-raridade{flex:0 1 auto;min-width:0;font-size:11.5px;font-weight:600}
    .clk-medianas .clk-raridade>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .clk-medianas p>span:last-child{flex:none;display:flex;align-items:center;gap:6px;margin-left:auto}
    .clk-medianas small{font-size:11.5px;color:var(--tinta-2)}
    /* outra janela aberta por cima da carta: o painel dela sairia por trás */
    .modal.detalhe:has(~.modal)>:is(.clk-abertas,.clk-lado){display:none}
    .clk-abertas h3{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:0;font-size:15px;font-weight:700}
    .clk-abertas h3>span:last-child{flex:none;font-size:13px;font-weight:500;color:var(--tinta-2)}
    /* verde: proposta minha; azul: proposta que me fizeram */
    .clk-abertas__proposta{--cor:#4aa3ff;padding:10px 12px;border:1px solid color-mix(in srgb,var(--cor) 55%,transparent);border-radius:12px;
      background:color-mix(in srgb,var(--cor) 12%,var(--painel-2))}
    .clk-abertas__proposta.clk-minha{--cor:#7ac143}
    .clk-abertas__proposta>p{display:flex;justify-content:space-between;gap:10px;margin:0;color:var(--tinta-2)}
    .clk-abertas__proposta>p>span:first-child{min-width:0;overflow-wrap:anywhere;color:color-mix(in srgb,var(--cor) 65%,var(--tinta))}
    .clk-abertas__proposta>p>span:last-child{flex:none}
    .clk-abertas__proposta>p b{color:var(--tinta)}
    .clk-abertas__carta{position:relative;display:block;width:46px;height:65px;border-radius:5px;overflow:hidden;box-shadow:0 0 0 1px var(--linha-forte)}
    .clk-abertas__carta>img{display:block;width:100%;height:100%;object-fit:cover}
    .clk-abertas .clk-inteiro{flex:1 0 100%}
    .clk-abertas .clk-inteiro .clk-troca__cartas{flex-wrap:wrap}
    .clk-abertas button{padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
    .clk-abertas__mais>b{display:grid;place-items:center;width:46px;height:65px;border-radius:5px;box-shadow:0 0 0 1px var(--linha-forte);
      background:var(--painel-3);color:var(--tinta);font-size:14px}
    .clk-abertas__mais:hover>b{box-shadow:0 0 0 1px var(--tinta-2)}
    .clk-abertas .clk-abertas__menos{justify-self:start;padding:4px 0;font-size:12px;font-weight:600;color:var(--tinta-2)}
    .clk-abertas__menos:hover{color:var(--tinta)!important}
    /* A carta de "Quem quer" e "Quem tem", grande, à esquerda da janela */
    .clk-lado{--clk-e:.44;position:fixed;display:grid;gap:16px;width:250px;transform-origin:0 0;cursor:default}
    .clk-lado[hidden],.clk-lado>[hidden]{display:none!important}
    /* botão dos previews: no vão em cima da carta aberta, sem empurrar nada */
    .detalhe__carta>.clk-ver-previews{position:absolute;bottom:calc(100% + 14px);left:5px;right:5px;justify-content:center}
    .detalhe__carta>.clk-ver-previews.clk-na-linha{position:static;order:-1;margin:0 5px}
    .clk-ver-previews[hidden]{display:none!important}
    /* todos os estilos, pequenos, 3 por linha: a carta de 250 x 390 encolhida para 78 de largura */
    .clk-estilos{display:grid;grid-template-columns:repeat(3,78px);gap:8px}
    .clk-estilos>button{position:relative;width:78px;height:122px;padding:0;border:0;border-radius:6px;background:none;cursor:pointer}
    .clk-estilos>button>*{position:absolute;top:0;left:0;width:250px;height:390px;transform:scale(.312);transform-origin:0 0;pointer-events:none}
    /* carta aberta: são todos os do jogo, então 4 por linha */
    .detalhe>.clk-lado .clk-estilos{grid-template-columns:repeat(4,56px)}
    .detalhe>.clk-lado .clk-estilos>button{width:56px;height:88px}
    .detalhe>.clk-lado .clk-estilos>button>*{transform:scale(.2245)}
    /* nada escolhido e níveis fechados: não há carta grande em cima, então o painel alarga: a nível I à esquerda, na altura
       de duas fileiras, e as raras em 2 colunas ao lado. --clk-e é a escala das raras: posicionarAbertas a calcula pela altura da janela */
    .clk-estilos>.clk-um{display:none}
    .detalhe>.clk-lado[data-destaque=""]:has(.clk-niveis[aria-expanded="false"]){--clk-g:calc(var(--clk-e)*2 + .0205);width:calc((var(--clk-g) + var(--clk-e)*2)*250px + 16px)}
    .detalhe>.clk-lado[data-destaque=""] .clk-niveis[aria-expanded="false"]~.clk-estilos{grid-template-columns:calc(var(--clk-g)*250px) repeat(2,calc(var(--clk-e)*250px))}
    .detalhe>.clk-lado[data-destaque=""] .clk-niveis[aria-expanded="false"]~.clk-estilos>button{width:calc(var(--clk-e)*250px);height:calc(var(--clk-e)*390px)}
    .detalhe>.clk-lado[data-destaque=""] .clk-niveis[aria-expanded="false"]~.clk-estilos>button>*{transform:scale(var(--clk-e))}
    .detalhe>.clk-lado[data-destaque=""] .clk-niveis[aria-expanded="false"]~.clk-estilos>.clk-um{display:block;grid-column:1;grid-row:1/span 4;width:calc(var(--clk-g)*250px);height:calc(var(--clk-g)*390px)}
    .detalhe>.clk-lado[data-destaque=""] .clk-niveis[aria-expanded="false"]~.clk-estilos>.clk-um>*{transform:scale(var(--clk-g))}
    .clk-paleta:has([aria-pressed="true"]) [aria-pressed="false"]{opacity:.45}
    .clk-paleta{display:grid;gap:8px}
    .clk-paleta>[hidden]{display:none}
    .clk-paleta>.clk-niveis{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border:1px solid var(--linha-forte);border-radius:8px;
      background:#111;color:inherit;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer}
    .clk-paleta>.clk-niveis::after{content:"";width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg)}
    .clk-paleta>.clk-niveis[aria-expanded="true"]::after{transform:translateY(2px) rotate(225deg)}
    .clk-paleta>.clk-niveis:is(:hover,:focus-visible){border-color:var(--marca)}
    .clk-foto-muda{margin:0;font-size:12px;line-height:1.35;color:#d6d6d6}
    .clk-estilos>button:is(:hover,:focus-visible){opacity:1!important}
    .clk-estilos>button:is([aria-pressed="true"],:focus-visible){outline:2px solid var(--marca);outline-offset:1px}
    .clk-lado__foto{position:relative;overflow:hidden;border-radius:12px;box-shadow:0 0 0 1px var(--linha-forte)}
    .clk-lado__foto>img{display:block;width:100%;aspect-ratio:5/7;object-fit:cover}
    /* Coleção em ordem de corações do personagem: ligada, a ordem do jogo fica apagada na barra */
    .lista-acoes__modo:has(>.clk-ordem[aria-pressed="true"])>button[aria-pressed="true"]:not(.clk-ordem,.lista-acoes__inverter){background:none;color:var(--tinta-3)}
    .lista-acoes__modo>.clk-ordem.clk-ordem{color:var(--marca)}
    .lista-acoes__modo[data-clk-inversa]>.lista-acoes__inverter{background:var(--marca-fraca);color:var(--marca)}
    /* cor do tema parecida demais com a barra: fundo claro no modo escuro, escuro no modo claro */
    .lista-acoes__modo>.clk-ordem.clk-ordem.com-fundo{background:var(--tinta)}
    .lista-acoes__modo>.clk-ordem.com-fundo[aria-pressed="true"]{box-shadow:inset 0 0 0 2px var(--marca)}
    /* O mesmo botão, ao lado do nome de cada coleção aberta */
    .obra__topo>.clk-ordens{display:flex;flex:none;gap:2px;margin-right:auto}
    .obra__topo:has(>.clk-ordens)>.obra__nome{flex:0 1 auto}
    .clk-ordens>span{display:grid;place-items:center;width:32px;height:30px;border-radius:8px;cursor:pointer;color:var(--marca)}
    .clk-ordens>span:is(:hover,[aria-pressed="true"]){background:var(--marca-fraca)}
    .clk-ordens>span.com-fundo{background:var(--tinta)}
    .clk-ordens>span.com-fundo[aria-pressed="true"]{box-shadow:inset 0 0 0 2px var(--marca)}
    .clk-ordens>span[hidden]{display:none}
    .clk-ordens .icone{width:18px;height:18px}
    /* contida, a coleção prenderia nela a marca de fim de lista, que precisa ficar na tela */
    .obra:has(.sentinela.clk-chamar){content-visibility:visible!important;contain:none!important}
    .catalogo-filtros>.clk-ordem{color:var(--marca)}
    .catalogo-filtros>.clk-ordem[hidden]{display:none}
    /* Lista de desejos com o olho ligado: os que você já tem */
    .vaga[data-clk-tenho]>:not(.clk-meus-tipos){opacity:.3!important}
    :is(.clk-olho,.clk-so-faltam){margin-right:8px}
    /* ... e com "Só os que me faltam" ligado eles saem da lista */
    .grade-cartas[data-clk-so-faltam]>.vaga[data-clk-e-minha]{display:none}
    /* saldo na linha das setas: o traço de cada lado encolhe para dar lugar, e a altura da linha não muda */
    .resumo-troca__divisoria:has(>.clk-saldo)::before{order:-2}
    .clk-saldo,.clk-likes-do-lado{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;line-height:1}
    .clk-saldo{height:0;color:var(--tinta);font-size:15px}
    .clk-saldo--likes{order:-1}
    .clk-saldo b{font-weight:800}
    .clk-saldo b[data-tom=bom]{color:var(--ok)}
    .clk-saldo b[data-tom=ruim]{color:var(--erro)}
    .clk-likes-do-lado b{color:var(--tinta);font-weight:700}
    :is(.clk-saldo,.clk-likes-do-lado) svg{flex:none;width:15px;height:15px;fill:#ff6b9a;stroke:none;transform:none}
    .clk-saldo .moeda{flex:none;width:15px;height:15px;margin:0}
    .clk-quem-e{margin:0;padding:8px 12px;border-radius:var(--raio-p,10px);background:var(--cor-fraca,#2a2340);color:var(--tinta,#fff);font-size:14px;font-weight:600;line-height:1.35}
    .clk-quem-e.clk-certo{font-size:17px;font-weight:800;color:var(--ok,#4cd295)}
    .clk-raras-desejos{margin:0 0 14px}
    .vaga__canto--donos[data-clk-donos]{font-size:0}
    .vaga__canto--donos[data-clk-donos]::after{content:attr(data-clk-donos);font-size:12px}
    .clk-meus-tipos{position:absolute;z-index:4;cursor:pointer;top:32px;right:-6px;display:grid;gap:4px}
    .clk-meus-tipos>.ficha__ponto{display:grid;place-items:center;width:22px;height:22px;margin:0;border:2px solid #111;box-sizing:border-box;
      color:#fff;font-size:9px;font-style:normal;font-weight:900;line-height:1;text-shadow:0 1px 2px #000,0 0 2px #000}
    /* Catálogo: uma bolinha por tipo que você tem da carta; a partir da 6ª, outra coluna à esquerda */
    .clk-minhas{position:absolute;z-index:4;cursor:pointer;top:32px;right:-6px;display:grid;grid-template-rows:repeat(5,auto);grid-auto-flow:column;direction:rtl;gap:4px}
    .clk-minhas>span{direction:ltr;justify-self:start;display:flex;align-items:center;height:22px;border-radius:11px;background:#111;color:#fff;font-size:12px;line-height:1}
    .clk-minhas b{padding:0 3px 0 7px;font-weight:800}
    .clk-minhas .ficha__ponto{flex:none;display:grid;place-items:center;width:22px;height:22px;margin:0;border:2px solid #111;box-sizing:border-box;
      color:#fff;font-size:9px;font-style:normal;font-weight:900;line-height:1;text-shadow:0 1px 2px #000,0 0 2px #000}
    /* Catálogo: o botão no canto direito das fichas que tira o cinza das cartas que você não tem */
    .clk-acesas{order:99;margin-left:auto}
    .grade-cartas[data-clk-acesas]>.vaga.is-faltando :is(.tcg-card,.mini){filter:none;opacity:1}
    /* Catálogo: "Já tenho" e "Faltam" na raridade escolhida */
    .grade-cartas[data-clk-so-raras]>.vaga:not([data-clk-fica]){display:none}
    /* com as cartas escondidas, o fim da lista ficaria sempre à vista e o jogo pediria uma página atrás da outra: fica longe até a vez dela (escondido não serve: mede 0, e o jogo acha que está na tela) */
    .grade-cartas[data-clk-so-raras]~.sentinela:not(.clk-chamar){position:fixed;top:400vh;left:0;width:1px}
    .ficha.clk-da-rara{border-color:var(--marca-forte);color:var(--marca-forte)}
    .ficha.clk-da-rara[aria-pressed="true"]{border-color:transparent;background:var(--gema,var(--marca)) border-box;color:var(--sobre-marca,#111)}
    /* o jogo esvazia e repõe a carta dele conforme a rolagem, e ela pode voltar depois da cópia: some dos dois lados */
    .vaga__abrir:has(>.clk-na-rara)>.carta:not(.clk-na-rara){display:none}
    .vaga[data-clk-ninguem]::after{content:"ninguém tem";position:absolute;z-index:3;right:-4px;bottom:26px;padding:3px 8px;border:1px solid var(--linha-forte);border-radius:99px;background:rgba(0,0,0,.85);color:#fff;font-size:11px;font-weight:700;line-height:1.3;pointer-events:none}
    .clk-da-rara>b{font-weight:700;font-variant-numeric:tabular-nums}
    .clk-da-rara>b:empty{display:none}
    /* ordem por mediana: "850 (12 vendas)" é a mediana e o número de vendas */
    /* embaixo da carta: as fileiras se afastam para caber, só enquanto a ordem está ligada */
    .grade-cartas[data-clk-mediana]{row-gap:80px;padding-bottom:68px}
    .vaga>.clk-etiqueta{display:grid;gap:3px;position:absolute;z-index:6;top:calc(100% + 12px);left:0;right:0}
    .clk-etiqueta>button{display:flex;align-items:center;justify-content:center;gap:4px;box-sizing:border-box;width:100%;min-width:0;height:24px;margin:0;padding:0 6px;
      border:1px solid var(--linha-forte);border-radius:99px;background:rgba(0,0,0,.85);color:#ffd76a;cursor:pointer;overflow:hidden;
      font:700 12px/1.3 var(--fonte,"Outfit",system-ui,sans-serif);font-variant-numeric:tabular-nums;white-space:nowrap}
    .clk-etiqueta>button:hover{border-color:currentColor}
    /* a do nível 1, embaixo da mediana da própria carta */
    .clk-etiqueta>.clk-do-nivel1{color:#fff;font-size:11px}
    .clk-etiqueta small{font-size:10px;font-weight:600;color:#c9c9c9}
    .clk-etiqueta>.clk-sem-vendas{color:#c9c9c9;font-size:10px;font-weight:600}
    .clk-historico{box-sizing:border-box;width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 48px);margin:auto;padding:18px;overflow-y:auto;
      border:1px solid var(--linha-forte);border-radius:20px;background:var(--painel);color:var(--tinta);font-size:13px}
    .chat-msg[data-clk-longe]{content-visibility:auto;contain-intrinsic-height:var(--clk-altura)}
    .clk-historico::backdrop{background:rgba(0,0,0,.7)}
    .clk-historico>header{display:flex;justify-content:space-between;align-items:start;gap:10px;margin-bottom:12px}
    .clk-historico h3{margin:0;font-size:19px;font-weight:800;line-height:1.2}
    .clk-historico h3>small{display:block;margin-top:2px;font-size:13px;font-weight:600;color:var(--tinta-2)}
    .clk-historico>header>button{flex:none;width:32px;height:32px;border:0;border-radius:8px;background:none;color:var(--tinta-2);font-size:22px;line-height:1;cursor:pointer}
    .clk-historico>header>button:hover{color:var(--tinta);background:var(--painel-2)}
    .clk-tipos{display:grid;gap:5px;min-width:0;font-size:12.5px}
    .clk-tipos.clk-solta{position:absolute;top:calc(100% + 12px);left:0;right:0}
    .clk-tipos small{font-size:11px;font-weight:600;color:var(--tinta-2)}
    .clk-tipos button>:is(b,small),.clk-tipos .moedas{display:inline-flex;align-items:center;line-height:1}
    /* largura fixa: o martelinho, o número e o preço ficam em coluna de uma linha para a outra */
    .clk-tipos button>.clk-n-vendas{flex:none;justify-content:space-between;gap:4px;width:34px;font-size:inherit;font-variant-numeric:tabular-nums}
    .clk-tipos button .icone{flex:none;width:12px;height:12px}
    .clk-tipos>div{display:grid;gap:3px;max-height:130px;overflow-y:auto;scrollbar-width:thin}
    .clk-tipos button{display:flex;align-items:center;gap:6px;box-sizing:border-box;width:100%;height:26px;margin:0;padding:0 9px;border:1px solid var(--linha);border-radius:8px;
      background:var(--painel-2);color:var(--tinta);font:600 12.5px/1 var(--fonte,"Outfit",system-ui,sans-serif);cursor:pointer;white-space:nowrap}
    /* só o nome dos que não são de nível tem cor, a mesma dos ícones de proposta (.clk-tipo-…) */
    .clk-tipos .clk-tipo-prism>span:first-child{color:transparent;background:linear-gradient(90deg,#ff5f6d,#ffc371,#f9f871,#47e5bc,#4fa7ff,#a66cff) text}
    .clk-tipos button>b{color:var(--tinta)}
    .clk-tipos button:hover{border-color:var(--tinta-2)}
    .clk-tipos button.clk-desta{border-color:var(--marca)}
    .clk-tipos button>span:first-child{margin-right:auto;overflow:hidden;text-overflow:ellipsis}
    .clk-tipos .moedas{gap:4px;font-size:inherit}
    .clk-tipos .moeda{flex:none;width:13px;height:13px;margin:0}
    .clk-media--historico{gap:10px;font-size:12px}
    .clk-etiqueta .moeda{flex:none;width:13px;height:13px;margin:0}
    /* carta numa proposta em aberto: sempre em cima à esquerda, ao lado do cadeado quando houver (embaixo cobriria o desenho da moldura) */
    .vaga>.clk-em-troca{position:absolute;z-index:4;top:-6px;left:-6px;--clk-tira:-6px;display:flex;flex-wrap:wrap;gap:3px;width:max-content;max-width:calc(100% - var(--clk-tira));cursor:pointer}
    .vaga:has(>.vaga__conta)>.clk-em-troca{--clk-tira:21px} /* o ×2 no outro canto */
    .clk-em-troca>span{display:flex;align-items:center;gap:3px;box-sizing:border-box;height:28px;padding:0 8px 0 6px;border:1.5px solid;border-radius:99px;
      font-size:12px;line-height:1;font-variant-numeric:tabular-nums;background:rgba(0,0,0,.85);color:#e8930c}
    .clk-em-troca>.clk-sinal-troca{order:-1;position:relative}
    .clk-em-troca>.clk-sinal-troca.clk-tipo-normal{order:-2}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-shard{color:#7cc8ee}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-holo{color:#b9c1ea}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-lent{color:#ec4899}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-pix{color:#c8ff3d}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-inv{color:#00f5d4}
    .clk-em-troca>.clk-sinal-troca.clk-tipo-prism{color:#fff;border-color:transparent;background:linear-gradient(#111,#111) padding-box,conic-gradient(from 200deg,#ff5f6d,#ffc371,#f9f871,#47e5bc,#4fa7ff,#a66cff,#ff5f6d) border-box}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-hal{color:#b45ce6}
    :is(.clk-sinal-troca,.clk-tipos button).clk-tipo-nat{color:#ff5a5f}
    .clk-sinal-troca>.clk-gorro{position:absolute;left:-6px;top:-12px;width:24px;height:18px;transform:rotate(-14deg);pointer-events:none}
    .clk-em-troca>.clk-sinal-rapida{color:#a3c969}
    .clk-em-troca>.clk-sinal-pedida{order:1}
    .vaga:has(>.vaga__cadeado)>.clk-em-troca{left:25px;--clk-tira:25px}
    .vaga:has(>.vaga__cadeado):has(>.vaga__conta)>.clk-em-troca{--clk-tira:52px}
    .clk-em-troca .icone{width:15px;height:15px}
    /* três ou mais: menores, para caberem lado a lado */
    .clk-em-troca[data-muitos]{gap:2px}
    .clk-em-troca[data-muitos]>span{height:24px;gap:2px;padding:0 5px 0 4px;font-size:11px}
    .clk-em-troca[data-muitos] .icone{width:12px;height:12px}
    .clk-ordem.is-lendo svg{animation:clk-lendo 1s ease-in-out infinite alternate}
    @keyframes clk-lendo{to{opacity:.3}}
    /* notas dos amigos */
    /* solto, no meio da altura do cartão; o texto guarda o lugar dele, para um nome comprido não passar por baixo */
    .cartao-pessoa__acoes:has(>.clk-nota-botao){position:relative}
    .cartao-pessoa__acoes>.clk-nota-botao{position:absolute;right:calc(100% + 4px);top:50%;width:34px;min-height:34px;height:34px;margin-top:-17px;border-radius:10px}
    .cartao-pessoa:has(.clk-nota-botao) .pessoa__texto{padding-right:30px}
    .clk-nota-botao svg{width:20px;height:20px}
    .cartao-pessoa__acoes>.clk-nota-botao.clk-com-nota{color:var(--marca-forte)}
    .clk-nota-previa{color:var(--tinta)}
    /* a nota inteira fica no vão à esquerda do cartão, da altura dele */
    .cartao-pessoa:has(>.clk-nota-lado){position:relative}
    .clk-nota-lado{position:absolute;top:-1px;bottom:-1px;right:calc(100% + 8px);box-sizing:border-box;width:max-content;max-width:var(--clk-vao);display:flex;align-items:center;margin:0;padding:6px 11px;
      border:1px solid var(--linha);border-radius:14px;background:var(--painel);color:var(--tinta);font:500 12.5px/17px var(--fonte,"Outfit",system-ui,sans-serif);text-align:left;cursor:pointer}
    .clk-nota-lado:hover{border-color:var(--marca)}
    .clk-nota-lado>span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;overflow-wrap:anywhere;white-space:pre-line}
    :is(.clk-nota__campo,.clk-salvo__campo){display:block;margin-top:12px;font-size:13px;font-weight:600;color:var(--tinta-2)}
    .clk-nota textarea{display:block;box-sizing:border-box;width:100%;min-height:104px;margin-top:6px;padding:12px 14px;resize:vertical;border:1px solid var(--linha-forte);border-radius:12px;
      background:var(--painel-2);color:var(--tinta);font:500 14.5px/1.45 var(--fonte,"Outfit",system-ui,sans-serif)}
    .clk-nota textarea:focus{outline:none;border-color:var(--marca)}
    .clk-nota__rodape{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}
    .clk-nota__rodape>:first-child{margin-right:auto}
    /* perfis salvos */
    html[data-clk-salvos] .casca__conteudo>:not(.clk-salvos),html[data-clk-salvos] .casca__titulo:not(.clk-titulo),html[data-clk-salvos] .papel-de-parede{display:none!important}
    .clk-salvos__topo{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
    .clk-salvos__topo input{box-sizing:border-box;width:320px;max-width:100%;height:42px;padding:0 14px;border:1px solid var(--linha-forte);border-radius:12px;background:var(--painel);color:var(--tinta);font:500 15px var(--fonte,"Outfit",system-ui,sans-serif)}
    .clk-salvos__topo input:focus{outline:none;border-color:var(--marca)}
    .clk-salvos__grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:14px;align-items:start}
    .clk-salvos__vazio{grid-column:1/-1;padding:70px 20px;text-align:center;color:var(--tinta-2)}
    .clk-salvos__vazio b{display:block;margin-bottom:6px;font-size:17px;color:var(--tinta)}
    .clk-salvo{min-width:0;padding:14px;border:1px solid var(--linha);border-radius:16px;background:var(--painel)}
    .clk-salvo__linha{display:flex;align-items:center;gap:8px}
    .clk-salvo__pessoa{display:flex;flex:1;align-items:center;gap:12px;min-width:0;min-height:46px;color:inherit;text-decoration:none}
    .clk-salvo__pessoa img{flex:none;width:46px;height:46px;border-radius:50%;object-fit:cover}
    .clk-salvo__pessoa>span{min-width:0}
    .clk-salvo__pessoa>.clk-salvo__inicial{--t:46px;flex:none;width:46px;height:46px}
    .clk-salvo__pessoa :is(b,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .clk-salvo__pessoa b{font-size:15px;font-weight:700;line-height:20px}
    .clk-salvo__pessoa small{font-size:13px;line-height:18px;color:var(--tinta-2)}
    .clk-salvo .botao{flex:none}
    .clk-salvo__marca{color:var(--marca-forte)}
    .clk-salvo__marca svg,.clk-salvar svg{width:18px;height:18px}
    .clk-salvo textarea{display:block;box-sizing:border-box;width:100%;min-height:44px;max-height:220px;margin-top:5px;padding:10px 12px;resize:none;field-sizing:content;border:1px solid transparent;border-radius:12px;
      background:var(--painel-2);color:var(--tinta);font:500 14.5px/1.45 var(--fonte,"Outfit",system-ui,sans-serif)}
    .clk-salvo textarea:focus{outline:none;border-color:var(--marca)}
    .clk-salvo textarea::placeholder{color:var(--tinta-3)}
    .clk-salvo__saiu{flex:1;min-width:0;overflow-wrap:anywhere;color:var(--tinta-2)}
    /* nas abas de Trocas, só o ícone, ao lado do nome; a margem negativa não deixa a linha crescer */
    .clk-salvar-troca.clk-salvar-troca{flex:none;width:28px;height:28px;min-height:0;margin:-5px 0;padding:0;border:0;background:none;color:var(--tinta-2)}
    .clk-salvar-troca.clk-salvar-troca:hover{color:var(--tinta)}
    .clk-salvar-troca svg{width:22px;height:22px}
    .clk-salvar-troca.clk-salvar-troca[aria-pressed=true]{color:var(--marca-forte)}
    .pessoa__texto:has(>.clk-salvar-troca){display:grid;grid-template-columns:minmax(0,max-content) minmax(28px,1fr);column-gap:4px}
    /* o que vem depois da fita. Não usar ":has(…)>:not(…)" aqui: vale para qualquer elemento, e o navegador reconferia a página toda a cada rolagem */
    .pessoa__texto>.clk-salvar-troca~*{grid-column:1/-1}
    /* "Quem tem" e propostas das Trocas: a nota da pessoa ocupa só a sobra da linha, depois da fita. Não conta na largura, para não encurtar o nome */
    .clk-nota-dono{flex:1 1 0;min-width:0;contain:inline-size;margin-left:-6px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;font-weight:500;line-height:20px;color:var(--tinta)}
    .pessoa__texto:has(>.clk-nota-dono)>.pessoa__nome{grid-area:1/1}
    .pessoa__texto:has(>.clk-nota-dono)>.clk-salvar-troca{grid-area:1/2}
    .pessoa__texto>.clk-nota-dono.clk-nota-dono{grid-area:1/2;align-self:center;margin-left:28px}
    /* as flechas vermelhas de quem já teve uma troca recusada com você: entre a fita e a nota */
    .clk-deu-errado{flex:none;display:grid;place-items:center;width:20px;height:20px;margin-left:-2px;color:var(--erro)}
    .clk-deu-errado svg{width:19px;height:19px}
    .pessoa__texto:has(>.clk-deu-errado){grid-template-columns:minmax(0,max-content) minmax(50px,1fr)}
    .pessoa__texto:has(>.clk-deu-errado)>.pessoa__nome{grid-area:1/1}
    .pessoa__texto:has(>.clk-deu-errado)>.clk-salvar-troca{grid-area:1/2}
    .pessoa__texto>.clk-deu-errado.clk-deu-errado{grid-area:1/2;align-self:center;margin-left:30px}
    .clk-deu-errado+.clk-nota-dono{margin-left:0}
    .pessoa__texto>.clk-deu-errado+.clk-nota-dono.clk-nota-dono{margin-left:56px}
    /* no Histórico não sobra largura: fica solta no vão do meio, encostada na pessoa, sem encurtar o nome */
    .troca-feita-item a.pessoa:has(>.clk-salvar-troca){position:relative}
    .troca-feita-item a.pessoa>.clk-salvar-troca{position:absolute;top:50%;left:calc(100% + 2px);margin:-14px 0 0}
    .troca-feita-item :is(.troca-feita__ponta:last-child,.ida-ao-monte) a.pessoa>.clk-salvar-troca{left:auto;right:calc(100% + 2px)}
    /* os dois textos ocupam o mesmo lugar: o botão não muda de largura e não empurra os vizinhos */
    .clk-salvar{display:inline-grid}
    .clk-salvar>span{grid-area:1/1;display:flex;align-items:center;justify-content:center;gap:8px}
    .clk-salvar[aria-pressed=true]>:first-child,.clk-salvar[aria-pressed=false]>:last-child{visibility:hidden}
    /* a nota do perfil: numa linha só dela, começando embaixo do botão; em tela estreita usa a largura que houver */
    /* a caixa não pede largura nenhuma, e a margem desconta o vão a mais entre os botões: senão a coluna deles cresce e espreme o nome da pessoa */
    .clk-nota-linha{position:relative;flex:0 0 auto;width:0;min-width:100%}
    .clk-nota-linha>*{--clk-recuo:min(var(--clk-x,0px),max(0px,100% - 300px));--clk-larg:min(440px,100% - var(--clk-recuo))}
    @media (min-width:721px){.perfil__acoes:has(>.clk-nota-linha){margin-left:-8px}}
    .clk-nota-perfil{display:block;box-sizing:border-box;width:var(--clk-larg);margin:0 0 0 var(--clk-recuo);min-height:42px;max-height:180px;padding:9px 13px;resize:none;field-sizing:content;
      border:1px solid var(--linha-forte);border-radius:12px;background:var(--painel-2);color:var(--tinta);font:500 14.5px/1.45 var(--fonte,"Outfit",system-ui,sans-serif)}
    .clk-nota-perfil:focus{outline:none;border-color:var(--marca)}
    .clk-nota-perfil::placeholder{color:var(--tinta-3)}
    /* ✓ e ✕ dentro da caixa, no canto de baixo à direita: só o texto abre lugar para eles */
    .clk-nota-perfil[data-clk-mudou]{padding-right:80px}
    .clk-nota-acoes{position:absolute;bottom:6px;left:calc(var(--clk-recuo) + var(--clk-larg) - 74px);width:66px;display:flex;justify-content:flex-end;gap:6px}
    .clk-nota-acoes>button{display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:8px;background:#ffffff14;color:var(--tinta-2);cursor:pointer}
    .clk-nota-acoes>button[hidden]{display:none}
    .clk-nota-acoes>button:first-child{color:var(--marca-forte)}
    .clk-nota-acoes>button:is(:hover,:focus-visible){background:#ffffff2b;color:var(--tinta)}
    .clk-nota-acoes svg{width:18px;height:18px}
    .clk-salvos__modo{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-left:auto;font-size:13px;font-weight:600;color:var(--tinta-2)}
    /* solto, à esquerda dos botões do jogo no pé da troca: não empurra nada */
    .troca-feita__acoes:has(>.clk-balao){position:relative}
    :is(.clk-balao,.clk-recados__marca){display:grid;place-items:center;width:28px;height:28px;padding:0;border:0;background:none;color:var(--tinta-2);cursor:pointer}
    .clk-balao{position:absolute;right:calc(100% + 4px);top:50%;margin-top:-14px}
    :is(.clk-balao,.clk-recados__marca) svg{width:20px;height:20px}
    :is(.clk-balao,.clk-recados__marca):hover{color:var(--tinta)}
    :is(.clk-balao,.clk-recados__marca)[aria-pressed=true]{color:var(--marca-forte)}
    .clk-balao:disabled{opacity:.4}
    .clk-recados__marca{float:right;margin:-4px -4px 0 8px}
    .clk-recados__troca.clk-marcado{padding:12px;border:1px solid var(--marca);border-radius:12px}
    .clk-recados__estado{margin:0 0 12px;font-size:13px;color:var(--tinta-2)}
    .clk-recados__troca+.clk-recados__troca{margin-top:14px;padding-top:14px;border-top:1px solid var(--linha)}
    .clk-recados__troca>small{display:block;font-size:12.5px;line-height:17px;color:var(--tinta-2);overflow-wrap:anywhere}
    .clk-recados__troca>p{margin:8px 0 0;padding:8px 12px;border-left:2px solid var(--linha-forte);border-radius:10px;background:var(--painel-2);font-size:14.5px;line-height:1.45;white-space:pre-line;overflow-wrap:anywhere}
    .clk-recados__troca>p.clk-recado-meu{border-left-color:var(--marca-forte)}
    .clk-recados__troca img{display:block;width:72px;height:72px;margin-top:4px;object-fit:contain}
    .sentinela.clk-chamar{position:fixed;top:0;left:0;width:1px}
  `;
  const porCss = () => {
    if (document.getElementById('clk-css')) return;
    const st = document.createElement('style');
    st.id = 'clk-css';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  };

  // ---------- regras do jogo que travam a página ----------
  // Uma regra ".tela:has(...) > *" pode valer para qualquer elemento: enquanto ela existe, cada elemento novo ou
  // mudança de style faz o navegador reconferir a página inteira (~30 ms com muitos perfis abertos em "Quem quer").
  // São 3, das telas de Configurações, Perfil e Memória. Ficam dormindo e só acordam com a tela delas na página.
  // Por isso o CSS deste script também não pode ter :has(...) terminando em "> *" ou "> :not(...)".
  // Nem :has(...) com "qualquer elemento" dentro (":nth-child(3)", "*"): aí cada letra digitada percorre a página inteira.
  const REGRA_PESADA = /^\.([\w-]+):has\([^,]*\) > (?:\*|:not\([^,()]*\))$/;
  const folhasVistas = new WeakSet();
  const pesadas = []; // {regra, seletor, telas (lista viva), ligada}
  const acertarPesadas = () => {
    for (const p of pesadas) {
      const ligar = p.telas.length > 0;
      if (ligar === p.ligada) continue;
      p.ligada = ligar;
      p.regra.selectorText = ligar ? p.seletor : '.clk-dormindo';
    }
  };
  const procurarPesadas = () => {
    const olhar = (regras) => {
      for (const r of regras) {
        const m = r.selectorText && REGRA_PESADA.exec(r.selectorText);
        if (m) pesadas.push({ regra: r, seletor: r.selectorText, telas: document.getElementsByClassName(m[1]), ligada: true });
        if (r.cssRules && r.cssRules.length) olhar(r.cssRules);
      }
    };
    for (const folha of document.styleSheets) { // as telas trazem folhas novas quando abrem
      if (folhasVistas.has(folha)) continue;
      folhasVistas.add(folha);
      try { olhar(folha.cssRules); } catch { /* folha de outro site (fontes): não dá para ler */ }
    }
    acertarPesadas();
  };

  const ignorar = () => IGNORAR.some((r) => r.test(location.pathname));

  // Topo (na tela) da marca mais alta que o jogo põe na metade de baixo da imagem, ou null.
  // Pequenas marcas (coração, nível, pílula do nome) contam pela caixa; .mini__nome tem um
  // degradê alto, então conta pelo texto.
  const topoDasMarcas = (img, pai) => {
    const raiz = img.closest('.opcao') || img.closest('.mini, article');
    if (!raiz) return null;
    const ri = img.getBoundingClientRect();
    if (!ri.height) return null;
    let topo = null;
    const considerar = (t) => { if (topo === null || t < topo) topo = t; };
    for (const el of raiz.querySelectorAll('*')) {
      // a etiqueta FOIL e a fila de selos não empurram a faixa: elas é que sobem para cima dela (ver etiquetaFoil)
      if (el === img || el.closest('.clk-selo, .clk-desejo, .mini__foil, .mini-selos__fila') || el.contains(img) || el.contains(pai)) continue;
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
      let r;
      if (el.classList.contains('mini__nome')) {
        if (!el.textContent.trim()) continue;
        const faixa = document.createRange();
        faixa.selectNodeContents(el);
        // nome comprido, cortado com "…": o texto mede mais que a carta, então a largura vem da caixa
        const texto = faixa.getBoundingClientRect(), caixa = el.getBoundingClientRect();
        r = { top: texto.top, height: texto.height, left: caixa.left, right: caixa.right, width: caixa.width };
      } else {
        r = el.getBoundingClientRect();
      }
      if (!r.height || !r.width) continue;
      const naFaixaDeBaixo = r.top >= ri.top + ri.height * 0.55 && r.top < ri.bottom;
      const pequena = r.height < ri.height * 0.35 && r.width < ri.width * 1.2;
      const encostaNaImagem = r.right > ri.left && r.left < ri.right;
      if (naFaixaDeBaixo && pequena && encostaNaImagem) considerar(r.top);
    }
    return topo;
  };

  // Desenho em lotes, uma vez por quadro: primeiro mede todas as cartas (só leitura), depois
  // escreve todos os selos (só escrita). Misturar as duas coisas obriga o navegador a recalcular
  // a página a cada carta, e era isso que travava telas com muitas cartas.
  // A medida (tamanho, escala, altura do selo) fica guardada por imagem: só mede de novo se a
  // imagem mudar.
  const medidas = new WeakMap(); // img -> {largura, base, escala, bottom, src}
  const pedidos = new Map();     // img -> {k, s}
  let desenhoMarcado = false;
  const desenhar = (img, k, s) => {
    if (desligadaAqui()) return;
    // "manter" só reposiciona: não pode tomar o lugar de números que ainda esperam para ser desenhados
    const p = pedidos.get(img);
    if (!(s === 'manter' && p && p.k === k)) pedidos.set(img, { k, s });
    if (!desenhoMarcado) { desenhoMarcado = true; requestAnimationFrame(aplicarDesenhos); }
  };

  // Carta escondida ou ainda sem lugar na tela mede 0, e a faixa sairia embaixo, por cima do nome. O desenho
  // dela espera aqui até ter tamanho. Se o tamanho mudar depois, mede de novo.
  const semTamanho = new WeakMap(); // img -> {k, s}
  const tamanhos = new ResizeObserver((itens) => {
    for (const { target: img } of itens) {
      if (!img.isConnected || !img.offsetWidth) continue;
      const espera = semTamanho.get(img), m = medidas.get(img);
      if (!espera && (!m || m.base === img.offsetWidth)) continue;
      semTamanho.delete(img);
      medidas.delete(img);
      const selo = img.parentElement.querySelector(':scope > .clk-selo');
      const k = espera ? espera.k : selo && selo.dataset.k;
      if (k) desenhar(img, k, espera ? espera.s : 'manter');
    }
  });

  const medir = (img, pai) => {
    const largura = img.getBoundingClientRect().width; // largura na tela
    const escala = (pai.offsetWidth && pai.getBoundingClientRect().width / pai.offsetWidth) || 1;
    let bottom = '';
    // Logo acima do que o jogo desenha na faixa de baixo da carta (nome, coração, nível...).
    const topo = topoDasMarcas(img, pai);
    if (topo !== null) {
      const rp = pai.getBoundingClientRect();
      const dist = rp.bottom - topo;
      // distância medida na tela; o selo mora dentro da escala da carta, então divide por ela
      if (dist > 0 && dist < rp.height / 2) bottom = ((dist + 4) / escala).toFixed(1) + 'px';
    }
    // FOIL na metade de baixo da carta (nas cartas largas o jogo a põe no alto, e ali ela não atrapalha)
    const foil = pai.querySelector(':scope > .mini__foil');
    const ri = img.getBoundingClientRect(), rf = foil && foil.getBoundingClientRect();
    const foilEmbaixo = !!foil && (!!foil.style.getPropertyValue('--clk-foil') || rf.top + rf.height / 2 > ri.top + ri.height / 2);
    // Fila de selos do jogo (✓, coração): fica presa à caixa em volta da carta, então mede a diferença entre as duas
    const caixa = pai.closest('.mini-selos'), fila = caixa && caixa.querySelector(':scope > .mini-selos__fila');
    let selos = null;
    if (fila) {
      const rp = pai.getBoundingClientRect(), rc = caixa.getBoundingClientRect();
      selos = { fila, n: fila.children.length, baixo: (rc.bottom - rp.bottom) / escala, esq: (rp.left - rc.left) / escala };
    }
    // Selos de lista de desejos do script: entram na mesma fila, depois dos selos do jogo e do tamanho deles
    const desejos = [...pai.querySelectorAll(':scope > .clk-desejo')];
    const lado = desejos.length && (fila && fila.lastElementChild ? fila.lastElementChild.getBoundingClientRect().width : Math.min(pai.closest('.opcao') ? 19 : 24, Math.max(16, largura / 3))) / escala;
    return { largura, base: img.offsetWidth, escala, bottom, foilEmbaixo, selos, desejos, lado, src: img.src };
  };

  // Ícones do próprio jogo: coracao, livro-coracao e amigos. Escritos como o navegador os devolve no
  // innerHTML, para a comparação "só mexe se mudou" continuar valendo.
  const icone = (lado, ...ds) => `<svg viewBox="0 0 ${lado} ${lado}" aria-hidden="true">${ds.map((d) => `<path d="${d}"></path>`).join('')}</svg>`;
  const ICONE_QUER = icone(24, 'M12 20.5S3.5 15.4 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.2-8.5 11.3-8.5 11.3z');
  const ICONE_OBRA = icone(256,
    'M208,24H72A32,32,0,0,0,40,56V224a8,8,0,0,0,8,8H192a8,8,0,0,0,0-16H56a16,16,0,0,1,16-16H208a8,8,0,0,0,8-8V32A8,8,0,0,0,208,24Zm-8,160H72a31.82,31.82,0,0,0-16,4.29V56A16,16,0,0,1,72,40H200Z',
    'M128,156s-42-23-42-52a21,21,0,0,1,42-6,21,21,0,0,1,42,6C170,133,128,156,128,156Z');
  const ICONE_JA_TEM = icone(24, 'M5 12.5l4.6 4.6L19 7.5');
  const ICONE_TEM = icone(24, 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16.5 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8');

  // Tamanho da letra (px na tela) para os números caberem numa linha só na largura da carta.
  // Em cada número, ícone e respiros somam ~1,7em (1,5em na compacta) e cada algarismo ~0,62em. Só o estilo novo usa,
  // menos no resumo da troca, que vale para os dois.
  // No resumo da troca, de mil para cima abrevia (1,3 mil vira 1k); o número inteiro fica no título.
  const curto = (n) => n >= 1000 ? Math.floor(n / 1000) + 'k' : String(n);
  const letraDoSelo = (s, semObra, largura, { compacto, mini, resumo, naTroca }) => {
    const maior = naTroca ? 10 : compacto ? 12 : 13;
    if (!s || typeof s !== 'object' || !largura) return resumo ? 8 : 12;
    if (resumo) {
      const nums = semObra ? [s.quer, s.tem] : [s.quer, s.obra];
      return Math.max(5, Math.min(13, largura / (nums.map(curto).join('').length * 0.6 + nums.length * 0.28)));
    }
    const nums = [s.quer];
    if (!semObra) nums.push(s.obra);
    if (!mini || semObra) nums.push(s.tem);
    const ems = nums.reduce((t, n) => t + String(n).length * 0.62 + (compacto ? 1.5 : 1.7), 0);
    return Math.max(6, Math.min(maior, (largura - (compacto ? 4 : 10)) / ems));
  };

  // Põe a etiqueta FOIL (e a fila de selos do jogo) logo acima da faixa, para a faixa ficar na mesma altura com ou sem ela.
  const etiquetaFoil = (pai, m, bottom, letra, { compacto, resumo, desejos }) => {
    const foil = m.foilEmbaixo && pai.querySelector(':scope > .mini__foil');
    if (!foil && !m.selos && !m.desejos.length) return;
    const antigo = estilo === 'antigo';
    const f = antigo && !resumo ? (compacto ? 9 : desejos ? 10 : 12) : letra;
    const faixa = f * 1.2 + (resumo ? 4 : antigo ? (compacto ? 2 : 4) : compacto ? 4 : 6); // letra + respiros do CSS
    const acima = (bottom ? parseFloat(bottom) : 3 / m.escala) + (faixa + 2) / m.escala;
    if (m.selos) {
      m.selos.fila.style.setProperty('--clk-acima', (acima + 1 + m.selos.baixo).toFixed(1) + 'px');
      m.selos.fila.style.setProperty('--clk-esq', (m.selos.esq + 4).toFixed(1) + 'px');
    }
    const doJogo = m.selos ? m.selos.n : 0;
    const px = (v) => v.toFixed(1) + 'px';
    m.desejos.forEach((e, i) => Object.assign(e.style, { left: px(4 + (doJogo + i) * (m.lado + 2)), bottom: px(acima + 1), width: px(m.lado), height: px(m.lado) }));
    if (!foil) return;
    // carta pequena com dois selos (ou três, numa maior): não sobra largura para a FOIL ao lado, então ela sobe mais uma linha
    const n = doJogo + m.desejos.length, aperta = n > 1 && m.largura < (n > 2 ? 130 : 85);
    const v = (acima + (aperta ? (Math.min(24, Math.max(16, m.largura / 3)) + 3) / m.escala : 0)).toFixed(1) + 'px';
    if (foil.style.getPropertyValue('--clk-foil') !== v) foil.style.setProperty('--clk-foil', v);
  };

  const textoDoSelo = (k, s, resumo, abrevia = resumo, disputada = null) => {
    // Mais ou menos: as cópias não esperam os outros números
    if (disputada && (!s || typeof s !== 'object')) {
      return { html: `<span class="clk-t">${estilo === 'antigo' ? '👥 ' : ICONE_TEM}${disputada.texto}</span>`, title: disputada.title, carregando: false };
    }
    if (s === undefined) return { html: '<span>…</span>', title: '', carregando: true };
    if (s === 'pausa') return { html: htmlDaPausa(), title: 'O site pediu calma; as buscas voltam sozinhas quando este tempo acabar', carregando: true };
    if (!s) return { html: '<span>?</span>', title: 'Não achei os números desta carta', carregando: false };
    // Solo e Álbuns não são obras de verdade (o jogo nem deixa desejar a "obra inteira"):
    // nelas o 📚 sai, e sobra espaço para o 👥 até nas cartas bem pequenas.
    const semObra = obraSemSentido(k);
    const [quer, obra, tem] = resumo ? ['', '', ''] : estilo === 'antigo' ? ['♥ ', '📚 ', '👥 '] : [ICONE_QUER, ICONE_OBRA, ICONE_TEM];
    const n = abrevia ? curto : String;
    return {
      semObra,
      carregando: false,
      html: `<span class="clk-q">${quer}${n(s.quer)}</span>`
        + (semObra ? '' : `<span class="clk-o">${obra}${n(s.obra)}</span>`)
        // no resumo da troca, quem tem só aparece quando não há número da obra: assim os dois ficam maiores
        + (resumo && !semObra ? '' : `<span class="clk-t">${tem}${disputada ? disputada.texto : n(s.tem)}</span>`),
      title: `${s.nome || ''}\n♥ ${s.quer} querem este personagem`
        + (semObra ? '' : `\n📚 ${s.obra} querem a obra inteira`)
        + `\n👥 ${s.tem} têm` + (disputada ? `\n${disputada.texto} ${disputada.title}` : ''),
    };
  };

  // Muitas telas fazem a carta entrar com animação (pacote revelado, janelas) e nem toda animação
  // avisa quando acaba. Então, na primeira vez que uma carta é medida, ela é medida de novo em
  // 0,4 s, 1,2 s e 3 s, quando já parou. São só 3 medidas a mais por carta, espalhadas no tempo.
  const conferidas = new WeakSet();
  const conferirDepois = (img) => {
    if (conferidas.has(img)) return;
    conferidas.add(img);
    for (const ms of [400, 1200, 3000]) {
      setTimeout(() => {
        const selo = img.isConnected && img.parentElement && img.parentElement.querySelector(':scope > .clk-selo');
        if (!selo || !selo.dataset.k) return;
        medidas.delete(img);
        desenhar(img, selo.dataset.k, 'manter');
      }, ms);
    }
  };

  function aplicarDesenhos() {
    desenhoMarcado = false;
    const lote = [...pedidos];
    pedidos.clear();
    if (desligadaAqui()) return;
    // 1) só leituras
    const prontos = [];
    for (const [img, p] of lote) {
      const pai = img.parentElement;
      if (!pai || !img.isConnected) continue;
      let m = medidas.get(img);
      if (!m || m.src !== img.src) {
        m = medir(img, pai);
        conferirDepois(img);
        tamanhos.observe(img);
        if (!m.base) {
          const antes = semTamanho.get(img);
          if (!(p.s === 'manter' && antes && antes.k === p.k)) semTamanho.set(img, p);
          continue;
        }
        if (m.largura) medidas.set(img, m); // virando (largura 0 na tela): mede de novo na próxima
      }
      semTamanho.delete(img);
      const selo = pai.querySelector(':scope > .clk-selo');
      const estatico = !selo && getComputedStyle(pai).position === 'static';
      prontos.push({ pai, selo, m, estatico, k: p.k, s: p.s });
    }
    // 2) só escritas
    for (let { pai, selo, m, estatico, k, s } of prontos) {
      if (!selo) {
        if (estatico) pai.style.position = 'relative';
        selo = document.createElement('div');
        selo.className = 'clk-selo';
        pai.appendChild(selo);
      }
      if (selo.dataset.k !== k) selo.dataset.k = k;
      const z = (1 / m.escala).toFixed(3);
      if (selo.style.getPropertyValue('--clk-z') !== z) selo.style.setProperty('--clk-z', z);
      const compacto = m.largura < 130;
      const mini = m.largura < 70;
      selo.classList.toggle('clk-antigo', estilo === 'antigo');
      selo.classList.toggle('clk-novo', estilo !== 'antigo');
      // Só o estilo antigo usa: na Lista de desejos, letra menor para caber numa linha
      const desejos = telaAtual() === '/desejos' && !pai.closest('.modal__caixa');
      selo.classList.toggle('clk-desejos', desejos);
      selo.classList.toggle('clk-compacto', compacto); // faixa mais justa
      selo.classList.toggle('clk-mini', mini);         // sem o número de quem tem
      // Resumo da troca: cartas minúsculas, então só os números
      // (no celular; no computador elas têm 64 px e cabem os ícones, com dois números)
      const naTroca = m.largura < 80 && !!pai.closest('.resumo-troca');
      const resumo = naTroca && m.largura < 50;
      const mudouTexto = selo.classList.contains('clk-resumo') !== resumo; // ali o texto é outro
      selo.classList.toggle('clk-resumo', resumo);
      const bottom = naTroca ? '0px' : m.bottom;
      if (selo.style.bottom !== bottom) selo.style.bottom = bottom;
      const dados = s === 'manter' ? stats.get(k) : s;
      const disputada = pai.closest('.mj-mm__lado') ? copiasDaDisputa(k) : null;
      const letra = letraDoSelo(disputada && dados ? { ...dados, tem: disputada.texto } : dados, obraSemSentido(k), m.largura, { compacto, mini, resumo, naTroca }).toFixed(1) + 'px';
      if (selo.style.getPropertyValue('--clk-f') !== letra) selo.style.setProperty('--clk-f', letra);
      etiquetaFoil(pai, m, bottom, parseFloat(letra), { compacto, resumo, desejos });
      if (s === 'manter' && selo.innerHTML && !mudouTexto) continue;
      const t = textoDoSelo(k, dados, resumo, naTroca && (resumo || estilo === 'antigo'), disputada); // no antigo a letra não encolhe
      selo.classList.toggle('clk-carregando', t.carregando);
      selo.classList.toggle('clk-semobra', !!t.semObra);
      // só mexe no texto se mudou (cada mudança faz o navegador trabalhar)
      if (selo.innerHTML !== t.html) selo.innerHTML = t.html;
      if (selo.title !== t.title) selo.title = t.title;
    }
  }

  // Cartas que se mexem (pacote revelado vira cada carta; modais abrem com animação): quando uma
  // animação ou transição acaba, mede de novo as cartas dali e reposiciona o selo.
  const remedir = (ev) => remedirEm(ev.target);
  const remedirEm = (alvo) => {
    if (!alvo || alvo.nodeType !== 1 || alvo.closest('.clk-selo')) return;
    const selos = alvo.matches('.clk-selo') ? [] : alvo.querySelectorAll('.clk-selo');
    const perto = alvo.closest('article, .mini, .opcao');
    const todos = new Set(selos);
    if (perto) for (const s of perto.querySelectorAll('.clk-selo')) todos.add(s);
    for (const selo of todos) {
      const img = selo.parentElement && selo.parentElement.querySelector(':scope > img');
      const k = selo.dataset.k;
      if (!img || !k) continue;
      medidas.delete(img);
      desenhar(img, k, 'manter'); // só reposiciona; o texto fica como está
    }
  };
  document.addEventListener('transitionend', remedir, true);
  document.addEventListener('animationend', remedir, true);

  // Depois de trocar a opção do menu, redesenha os selos que já estão na tela.
  const redesenharTodos = () => {
    for (const selo of document.querySelectorAll('.clk-selo')) {
      const img = selo.parentElement && selo.parentElement.querySelector(':scope > img');
      const k = selo.dataset.k;
      if (img && k) desenhar(img, k, stats.has(k) ? stats.get(k) : undefined);
    }
  };

  // Liga/desliga pelo menu: desligada, a tela perde os selos e a fila descarta o que era dela.
  const aplicarLigaDesliga = () => {
    if (desligadaAqui()) {
      for (const selo of document.querySelectorAll('.clk-selo')) selo.remove();
      tirarMedias();
      tirarFiltros(); tirarDesejos();
      tirarNotas();
      tirarSalvos();
    } else {
      vistos = new WeakMap(); // reexamina as cartas que já estão na tela
      agendar();
    }
  };

  // Janela de montar a troca, aberta em qualquer tela. Desligada no menu, a lista de cartas não tem selo
  // nem busca. O resumo ("Você dá" / "Você pede") fica sempre com selo: lá o jogo não mostra os números.
  const janelaDeTroca = (el) => {
    if (el.closest('.resumo-troca')) return false;
    const j = el.closest('.modal__caixa');
    return !!j && /^\s*Propor troca|Cartas na troca/.test(j.textContent);
  };
  const semSeloNaTroca = (el) => !seloNaTroca() && janelaDeTroca(el);
  const aplicarSeloNaTroca = () => {
    vistos = new WeakMap(); // descarta respostas a caminho e reexamina o que está na tela
    if (!seloNaTroca()) {
      for (const img of [...pedidos.keys()]) if (janelaDeTroca(img)) pedidos.delete(img);
      for (const selo of document.querySelectorAll('.modal__caixa .clk-selo')) if (janelaDeTroca(selo)) selo.remove();
    }
    agendar();
  };

  // ---------- filtro de corações na janela de troca ----------
  // O jogo mostra a lista em páginas de 12 cartas. O filtro repete o mesmo pedido (mesma aba, ordem e filtros),
  // só que de 60 em 60: 1 busca vale por 5 páginas. Cada carta já vem com o número de quem quer o personagem.
  // Só busca quando a pessoa clica; fechar a janela ou mudar os filtros do jogo para tudo.
  const PAGINAS_FILTRO = 10;     // o que já vem escrito no campo "Páginas"
  const PAGINAS_POR_BUSCA = 5;   // 60 cartas, o máximo que o site aceita por busca
  const INTERVALO_FILTRO = 3000; // tempo mínimo desde a última busca do script, se o site andou reclamando
  const LOTES_POR_VEZ = 5;       // blocos de 60 cartas lidos juntos
  const filtros = new Map();     // .escolha__lado -> estado do filtro daquela lista
  const lotesDaOrdem = new Map(); // pedido que a ordem por corações faz -> o pedido do jogo que ele substitui
  const pedidosDaLista = {};     // 'me' (Você dá) ou 'outra' (Você pede) -> último pedido que o jogo fez

  // O que define a lista: o pedido do jogo, sem a página nem o tamanho dela.
  const listaDoJogo = (url) => {
    // /me/cards, /users/<id>/cards ou, em "Pedir outra carta", /trades/<id>/counter-options
    const u = new URL(url), caminho = u.pathname.replace(/^\/v1/, '');
    if (!u.searchParams.has('untradeable_last')) return null; // sem isto é outra tela (Coleção, perfil)
    const nossa = u.searchParams.get('per_page') === '60' && lotesDaOrdem.get(nomeDaLista(u.search)); // lote da ordem por corações:
    if (nossa) u.search = nossa;                                                                     // vale a ordem que está no jogo
    u.searchParams.sort();
    for (const nome of ['page', 'per_page', 'include_summary']) u.searchParams.delete(nome);
    const q = u.searchParams.get('q') || '';
    u.searchParams.delete('q');
    return { lado: caminho.startsWith('/me/') ? 'me' : 'outra', caminho, resto: u.searchParams.toString(), q };
  };
  const mesmaLista = (a, b) => !!a && !!b && a.caminho === b.caminho && a.resto === b.resto && a.q === b.q;
  const zerarFiltro = (f, base) => {
    Object.assign(f, { base, vez: f.vez + 1, rodando: false, cartas: new Map(), lidas: 0, buscas: 0, total: 0, erro: '', clicada: null });
  };
  const listaMudou = (f) => {
    const nova = pedidosDaLista[f.lado];
    if (!nova || mesmaLista(nova, f.base)) return;
    // foi o clique numa carta achada que escreveu o nome na busca do jogo: o resultado continua valendo
    if (f.base && f.clicada && nova.q === f.clicada && mesmaLista({ ...nova, q: f.base.q }, f.base)) return;
    const tinha = f.buscas || f.rodando;
    zerarFiltro(f, nova);
    if (tinha) f.erro = 'A lista mudou. Clique em Buscar de novo.';
    mostrarFiltro(f);
  };
  // As buscas do jogo não passam pelo script; o endereço delas aparece no registro de desempenho do navegador.
  try {
    new PerformanceObserver((l) => {
      for (const { name } of l.getEntries()) {
        if (!DA_API.test(name)) continue;
        const d = listaDoJogo(name);
        if (d) pedidosDaLista[d.lado] = d;
      }
      for (const f of filtros.values()) listaMudou(f);
    }).observe({ type: 'resource', buffered: true });
  } catch (e) { console.warn('cartinha-likes: sem o registro de buscas, o filtro da troca não funciona', e); }

  const inteiro = (campo) => /^\d+$/.test(campo.value.trim()) ? Number(campo.value) : null;
  const plural = (n, um, varios) => `${num(n)} ${n === 1 ? um : varios}`;

  function mostrarFiltro(f) {
    const minimo = inteiro(f.coracoes);
    const achadas = minimo === null ? [] : [...f.cartas.values()].filter((c) => c.quer >= minimo).sort((a, b) => b.quer - a.quer);
    const totalPaginas = Math.ceil(f.total / 12);
    const paginas = Math.min(f.buscas * PAGINAS_POR_BUSCA, totalPaginas);
    const falta = f.buscas > 0 && f.lidas < f.total;
    f.buscar.textContent = f.rodando ? 'Parar' : 'Buscar';
    f.mais.hidden = f.rodando || !falta;
    f.mais.textContent = `Buscar mais ${inteiro(f.paginas) || PAGINAS_FILTRO}`;
    const partes = [];
    if (f.erro) partes.push(f.erro);
    if (f.buscas) {
      partes.push(f.total ? `Li ${num(paginas)} de ${plural(totalPaginas, 'página', 'páginas')}` : 'Nenhuma carta nesta lista');
      if (minimo !== null && f.total) partes.push(achadas.length ? `achei ${plural(achadas.length, 'carta', 'cartas')}` : 'nenhuma carta com esse número');
    }
    f.texto.textContent = partes.join(' · ');
    f.espera.innerHTML = !f.rodando ? '' : pausaAte() > Date.now() ? `O site pediu calma, volto em ${htmlDaPausa()}` : 'buscando…';
    f.rodape.hidden = !f.texto.textContent && !f.rodando;
    // aproveita os botões que já existem, para as fotos não piscarem a cada busca
    f.grade.replaceChildren(...achadas.map((c) => {
      if (c.el) return c.el;
      const b = c.el = document.createElement('button');
      b.type = 'button';
      b.title = `${c.nome}${c.obra ? ' · ' + c.obra : ''}\n${c.quer} querem este personagem\nClique para achar na lista do jogo`;
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = '';
      img.src = c.foto;
      const quer = document.createElement('b');
      quer.innerHTML = ICONE_QUER + num(c.quer);
      const nome = document.createElement('span');
      nome.textContent = c.nome;
      b.append(img, quer, nome);
      b.addEventListener('click', () => acharNoJogo(f, c.nome));
      return b;
    }));
    f.grade.hidden = !achadas.length;
  }
  // ---------- ordem por corações do personagem nas páginas da própria troca ----------
  // O site ordena por personagem + 5% da obra, com as da lista de desejos na frente. Com o botão ligado, o script lê essa ordem de
  // 60 em 60 e acerta a posição pelo personagem. Como quem ainda não foi lido não passa da nota da última carta lida, dá para saber
  // quais posições já são definitivas: a leitura para quando a página aberta e a seguinte estão certas. O script entrega
  // ao jogo cada página de 12 já arrumada: as cartas, a escolha e os números de página são os dele. As três listas da troca
  // (Você dá, Você pede e contraproposta) passam por paginaDaEscolha(), do jogo; o script só responde no lugar dela com a ordem ligada.
  const POR_PAGINA_TROCA = 12;
  const MAXIMO_ORDEM_TROCA = 60; // buscas por lista: 3.600 cartas
  const ROTULO_ORDEM_TROCA = 'Os personagens que mais gente quer primeiro';
  const envolvidos = new WeakSet();
  let forcada = null; // { f, pagina, original }: a página que o script está pedindo agora, por dentro do jogo
  let servida = null; // a ordem usada na resposta que acabou de sair
  const fibraDe = (el) => el && el[Object.keys(el).find((x) => x.startsWith('__reactFiber$'))];
  const compDaLista = (f) => {
    let x = fibraDe(f.dono.querySelector('.escolha__grade')) || fibraDe(f.dono.querySelector('.escolha__busca'));
    while (x && !(typeof x.type === 'function' && x.memoizedProps && typeof x.memoizedProps.buscar === 'function')) x = x.return;
    return x;
  };
  const clienteDoJogo = (x) => {
    for (let n = 0; x && n < 80; x = x.return, n++) {
      if (typeof x.type !== 'function') continue;
      for (let h = x.memoizedState, k = 0; h && typeof h === 'object' && k < 80; h = h.next, k++) {
        const d = h.memoizedState && h.memoizedState.deps;
        const c = Array.isArray(d) && d.find((y) => y && typeof y === 'object' && typeof y.paginaDaEscolha === 'function');
        if (c) return c;
      }
    }
    return null;
  };
  // O que define a lista: o pedido sem a página, com os campos sempre na mesma ordem.
  const nomeDaLista = (query) => {
    const u = new URLSearchParams(query);
    for (const nome of ['page', 'per_page', 'include_summary']) u.delete(nome);
    u.sort();
    return u.toString();
  };
  const listaDe = (f, original, buscar) => {
    const inverso = !!(f.ordem && f.ordem.inverso), u = new URLSearchParams(original);
    u.set('sort', 'wanted');
    if (inverso) u.set('reverse', 'true'); else u.delete('reverse');
    const nome = nomeDaLista(u);
    lotesDaOrdem.set(nome, original);
    let l = f.listas.get(nome);
    if (!l) {
      f.listas.set(nome, l = { nome, inverso, slots: [], vistos: new Set(), buscas: 0, paginas: 1, total: 0, teto: Infinity, resumo: undefined, lendo: false, primeira: null });
      if (f.listas.size > 6) f.listas.delete(f.listas.keys().next().value);
    }
    l.original = original;
    if (buscar) l.buscar = buscar;
    return l;
  };
  const PESO_OBRA = 0.05, FOLGA_NOTA = 2; // a nota do site: personagem + 5% da obra; os números dele variam um pouco
  const querPersonagem = (c) => c.wanters_character || 0;
  const notaDoSite = (c) => querPersonagem(c) + PESO_OBRA * (c.wanters_work || 0);
  // O máximo de corações que uma carta ainda não lida pode ter. Infinity: não dá para saber.
  const tetoDoLote = (l, slots) => {
    const ultima = slots[slots.length - 1];
    // vêm antes as da lista de desejos, e no fim fica um segundo grupo, com as travadas: só esse último trecho serve. Em "Só os destravados"
    // o segundo grupo também existe (medido em 30/12/2026), mas nada na carta diz que ele começou: só dá para saber lendo tudo
    if (!ultima || ultima.wanted || !ultima.locked) return Infinity;
    const trecho = slots.filter((c) => !c.wanted && !!c.locked === !!ultima.locked);
    // se um dia o site mudar a conta, a ordem não bate mais: aí lê a lista inteira
    if (trecho.some((c, i) => i && notaDoSite(c) > notaDoSite(trecho[i - 1]) + FOLGA_NOTA)) return Infinity;
    return notaDoSite(ultima) + FOLGA_NOTA;
  };
  const leuTudo = (l) => l.buscas > 0 && l.buscas >= Math.min(l.paginas, MAXIMO_ORDEM_TROCA);
  // Quantas cartas do começo da ordem já são definitivas.
  const certas = (l) => leuTudo(l) ? l.slots.length : l.slots.filter((c) => (l.inverso ? querPersonagem(c) === 0 : querPersonagem(c) >= l.teto)).length;
  const prontas = (l, n) => leuTudo(l) || certas(l) >= n;
  const ordenadas = (l) => {
    const sinal = l.inverso ? -1 : 1;
    return [...l.slots].sort((a, b) => sinal * (querPersonagem(b) - querPersonagem(a)));
  };
  const fatia = (todas, pagina) => todas.slice((pagina - 1) * POR_PAGINA_TROCA, pagina * POR_PAGINA_TROCA);
  const idDaVaga = (c) => c.id || [c.character_id, versaoDe(c)].join('|');
  // Pede os próximos blocos juntos e junta na ordem da lista. Se um falhar, os de antes dele já valeram.
  const pedirLotes = async (l, quantos = 1) => {
    const res = await Promise.allSettled(Array.from({ length: quantos }, (_, i) => {
      const u = new URLSearchParams(l.nome);
      u.set('page', String(l.buscas + 1 + i));
      u.set('per_page', '60');
      if (!l.buscas && !i) u.set('include_summary', 'true');
      return comPrazo(l.buscar(u.toString()), 15000, 'lista da troca');
    }));
    for (const r of res) {
      if (r.status === 'rejected') throw r.reason;
      const d = r.value;
      for (const c of d.slots || []) {
        const k = idDaVaga(c);
        if (!l.vistos.has(k)) { l.vistos.add(k); l.slots.push(c); }
      }
      if (!l.buscas) l.resumo = d.summary;
      l.buscas++;
      l.paginas = d.total_pages || 1;
      l.total = d.total || 0;
      l.teto = tetoDoLote(l, d.slots || []);
    }
  };
  // Quantos blocos pedir juntos: na abertura, 2 e depois 5, porque muitas vezes 1 ou 2 já bastam. Página longe: já vai de 5 em 5.
  const lotesAgora = (l, pagina, vagas) => {
    if (siteReclamou()) return 1;
    const tudo = new URLSearchParams(l.nome).get('unlocked_only') === 'true'; // ver tetoDoLote
    const certos = (tudo ? l.paginas : Math.ceil(pagina * POR_PAGINA_TROCA / 60)) - l.buscas; // estes serão lidos de qualquer jeito
    return Math.min(Math.max(l.buscas < 2 ? 2 : LOTES_POR_VEZ, certos), LOTES_POR_VEZ, vagas, Math.min(l.paginas, MAXIMO_ORDEM_TROCA) - l.buscas);
  };
  // Troca as cartas na tela só se a página aberta mudou de verdade: as fotos não piscam a cada lote.
  const acertarTela = async (f, l) => {
    const o = f.ordem;
    if (!o || o.lista !== l || paginaAtual(f) !== o.pagina) return;
    if (fatia(ordenadas(l), o.pagina).map(idDaVaga).join() !== o.mostrada) await aplicarOrdem(f);
  };
  // A primeira busca sai na hora, no lugar da que o jogo faria; as outras esperam a vez, com folga entre elas.
  const lerLista = async (f, l) => {
    const o = f.ordem, vale = () => f.ordem === o && o.lista === l && f.dono.isConnected && !desligadaAqui();
    // a página aberta e a seguinte
    const falta = () => !leuTudo(l) && !prontas(l, (o.pagina + 1) * POR_PAGINA_TROCA);
    if (l.lendo || !falta()) return;
    l.lendo = true;
    let erros = 0;
    botaoNaTroca(f);
    try {
      while (vale() && falta()) {
        try {
          if (vagasNoMinuto() < 1) { await sono(1000); continue; } // já foram as buscas deste minuto
          const feito = await naFila([], async () => {
            if (siteReclamou()) await sono(Math.max(0, ultimaBusca() + INTERVALO_FILTRO - Date.now()));
            await esperarVez();
            return vale() ? pedirLotes(l, Math.max(1, lotesAgora(l, o.pagina, vagasNoMinuto()))) : 'pulado';
          }, { precisa: vale, nota: () => 6 });
          if (feito === 'pulado' || !vale()) break;
          erros = 0;
          if (prontas(l, o.pagina * POR_PAGINA_TROCA)) await acertarTela(f, l);
        } catch (e) {
          console.warn(e);
          if (++erros > 2) break;
        }
        botaoNaTroca(f);
      }
    } finally {
      l.lendo = false;
      botaoNaTroca(f);
    }
    if (f.ordem === o && o.lista === l && !erros && falta() && vale()) lerLista(f, l); // saiu e voltou no meio
  };
  const paginaOrdenada = async (f, l, pagina) => {
    const o = f.ordem;
    o.lista = l;
    o.pagina = pagina;
    if (!l.buscas) {
      try { localStorage.setItem('clk-ultima-busca', String(Date.now())); } catch {}
      await (l.primeira = l.primeira || pedirLotes(l).finally(() => { l.primeira = null; }));
    }
    if (f.ordem === o && o.lista === l) lerLista(f, l);
    // página que a leitura ainda não alcançou: o jogo mostra que está carregando, em vez de cartas que mudariam de lugar.
    // Na página 1 (o clique tem de responder na hora) e quando não dá para saber o que é definitivo (travadas junto, invertida), mostra o que já leu e acerta uma vez, no fim.
    const daParaSaber = () => !l.inverso && l.teto < Infinity;
    // Lista toda lida: não há mais o que esperar, mesmo que a última página não encha.
    const chegou = () => leuTudo(l) || (pagina > 1 && daParaSaber() ? prontas(l, pagina * POR_PAGINA_TROCA) : l.slots.length >= pagina * POR_PAGINA_TROCA);
    while (l.lendo && f.ordem === o && o.lista === l && o.pagina === pagina && !chegou() && pausaAte() <= Date.now()) await sono(100);
    const todas = ordenadas(l);
    const lidas = Math.max(1, Math.ceil(todas.length / POR_PAGINA_TROCA)), qual = Math.min(pagina, lidas);
    // os números de página são os da lista inteira, como no jogo. Clicar numa página longe lê a lista só até ela, com folga entre as buscas
    const paginas = leuTudo(l) ? lidas : Math.max(qual, Math.ceil(Math.min(l.total, MAXIMO_ORDEM_TROCA * 60) / POR_PAGINA_TROCA));
    const slots = fatia(todas, qual);
    if (f.ordem === o && o.lista === l && o.pagina === pagina) o.mostrada = slots.map(idDaVaga).join();
    return { slots, page: qual, total_pages: paginas, total: l.total, summary: l.resumo };
  };
  const envolverCliente = (c) => {
    if (envolvidos.has(c)) return;
    envolvidos.add(c);
    const original = c.paginaDaEscolha;
    c.paginaDaEscolha = function (chaveDaLista, query, buscar) {
      const pedido = forcada;
      if (pedido) {
        const { f, pagina } = pedido;
        f.chaveDaLista = chaveDaLista;
        if (pedido.original) {
          const u = new URLSearchParams(pedido.original);
          u.set('include_summary', 'true');
          u.set('page', String(pagina));
          return original.call(this, chaveDaLista, u, buscar);
        }
        servida = f.ordem;
        return paginaOrdenada(f, listaDe(f, pedido.nome, buscar), pagina);
      }
      const f = [...filtros.values()].find((x) => x.ordem && x.dono.isConnected && x.chaveDaLista === chaveDaLista);
      if (!f) return original.call(this, chaveDaLista, query, buscar);
      const u = new URLSearchParams(query), o = f.ordem;
      servida = o;
      return paginaOrdenada(f, listaDe(f, nomeDaLista(query), buscar), Number(u.get('page')) || 1).catch((e) => {
        console.warn(e); // sem resposta: volta a ser a lista do jogo
        if (f.ordem === o) { f.ordem = null; botaoNaTroca(f); }
        return original.call(this, chaveDaLista, query, buscar);
      });
    };
    // Dentro da página o jogo ainda põe na frente as da lista de desejos: refaz a ordem no fim.
    for (const nome of ['opcoesDeTroca', 'opcoesDela', 'opcoesDeContraproposta']) {
      const metodo = c[nome];
      if (typeof metodo !== 'function') continue;
      c[nome] = function (...a) {
        servida = null;
        const p = metodo.apply(this, a), o = servida;
        servida = null;
        if (!o) return p;
        return p.then((d) => {
          const sinal = o.inverso ? -1 : 1, quer = (x) => (x.card && x.card.queremPersonagem) || 0;
          return { ...d, opcoes: [...(d.opcoes || [])].sort((x, y) => sinal * (quer(y) - quer(x))) };
        });
      };
    }
  };
  const paginaAtual = (f) => {
    const b = f.dono.querySelector('.paginacao .is-atual');
    return b ? Number(b.textContent.replace(/\D/g, '')) || 1 : 1;
  };
  // Pede a página pelo caminho do jogo, que monta as cartas do jeito dele, e põe o resultado na lista. Não gasta busca.
  const porNaLista = async (f, pedido) => {
    const x = compDaLista(f), o = f.ordem;
    let h = x && x.memoizedState;
    while (h && !(h.queue && h.memoizedState && Array.isArray(h.memoizedState.opcoes) && 'totalPages' in h.memoizedState)) h = h.next;
    if (!h) throw new Error('cartinha-likes: não achei a lista da troca');
    let p;
    forcada = { f, ...pedido };
    try { p = x.memoizedProps.buscar({ pagina: pedido.pagina }); } finally { forcada = null; }
    const d = await p;
    if (f.ordem !== o || !f.dono.isConnected || paginaAtual(f) !== pedido.pagina) return; // já mudou
    h.queue.dispatch({ carregando: false, opcoes: d.opcoes || [], totalPages: d.totalPages || 1, resumo: d.resumo || null });
  };
  const aplicarOrdem = (f) => (f.ordem && f.ordem.lista ? porNaLista(f, { pagina: paginaAtual(f), nome: f.ordem.lista.original }) : null);
  const daPrimeiraPagina = (f) => {
    const primeira = paginaAtual(f) > 1 && [...f.dono.querySelectorAll('.paginacao button')].find((b) => b.textContent.trim() === '1');
    if (primeira) { primeira.click(); return null; } // o jogo pede a página 1, e a resposta já vem em ordem
    return aplicarOrdem(f);
  };
  const ligarOrdemDaTroca = async (f) => {
    const cliente = f.base && clienteDoJogo(compDaLista(f));
    if (!cliente) { console.warn('cartinha-likes: não achei a lista da troca para ordenar'); return; }
    envolverCliente(cliente);
    const u = new URLSearchParams(f.base.resto);
    if (f.base.q) u.set('q', f.base.q);
    const o = f.ordem = { inverso: false, lista: null, pagina: 1, mostrada: '' };
    f.nomeOriginal = nomeDaLista(u);
    botaoNaTroca(f);
    try {
      // a primeira vez vai sempre por aqui: é quando se descobre de que lista o jogo está falando
      o.lista = listaDe(f, f.nomeOriginal);
      if (paginaAtual(f) > 1 && f.chaveDaLista) daPrimeiraPagina(f);
      else {
        await porNaLista(f, { pagina: paginaAtual(f), nome: f.nomeOriginal });
        if (f.ordem === o && paginaAtual(f) > 1) daPrimeiraPagina(f);
      }
    } catch (e) {
      console.warn(e);
      if (f.ordem === o) { f.ordem = null; botaoNaTroca(f); }
    }
  };
  // recarregar: o jogo não vai pedir a lista por conta própria, então pede a página dele de volta (1 busca)
  const desligarOrdemDaTroca = (f, recarregar) => {
    const nome = f.ordem && f.ordem.lista && f.ordem.lista.original;
    f.ordem = null;
    botaoNaTroca(f);
    if (!recarregar || !nome) return;
    const primeira = paginaAtual(f) > 1 && [...f.dono.querySelectorAll('.paginacao button')].find((b) => b.textContent.trim() === '1');
    if (primeira) primeira.click();
    else porNaLista(f, { pagina: 1, original: nome }).catch((e) => console.warn(e));
  };
  function botaoNaTroca(f) {
    const barra = f.dono.querySelector('.lista-acoes__modo');
    if (!barra) return;
    let b = barra.querySelector('.clk-ordem');
    if (!b) {
      const coracao = [...barra.children].find((x) => DO_CORACAO.test(x.title));
      if (!coracao) return;
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'clk-ordem';
      b.setAttribute('aria-label', ROTULO_ORDEM_TROCA);
      b.innerHTML = ICONE_ORDEM;
      coracao.after(b);
      corDoIcone();
    }
    const o = f.ordem, l = o && o.lista, ligada = String(!!o), lendo = !!l && l.lendo;
    const titulo = ROTULO_ORDEM_TROCA + (lendo && l.total ? `\nLendo a lista: ${num(Math.min(l.slots.length, l.total))} de ${num(l.total)} cartas` : '');
    if (b.getAttribute('aria-pressed') !== ligada) b.setAttribute('aria-pressed', ligada);
    if (b.title !== titulo) b.title = titulo;
    b.classList.toggle('is-lendo', lendo);
    barra.toggleAttribute('data-clk-inversa', !!o && o.inverso);
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('.escolha__lado .lista-acoes__modo > button');
    const f = b && filtros.get(b.closest('.escolha__lado'));
    if (!f) return;
    if (b.matches('.clk-ordem')) {
      ev.stopPropagation();
      if (f.ordem) desligarOrdemDaTroca(f, true); else ligarOrdemDaTroca(f);
    } else if (f.ordem && b.matches('.lista-acoes__inverter')) {
      ev.stopPropagation(); // só a nossa ordem inverte
      f.ordem.inverso = !f.ordem.inverso;
      botaoNaTroca(f);
      Promise.resolve(daPrimeiraPagina(f)).catch((e) => console.warn(e));
    } else if (f.ordem) desligarOrdemDaTroca(f, b.getAttribute('aria-pressed') === 'true'); // a que o jogo já tinha: ele não pede de novo
  }, true);

  // ---------- sugestões da busca de cartas nas propostas ----------
  // O jogo escreve "Obra · 4 propostas" embaixo do nome; a quantidade vai para a direita, em destaque.
  const linhasDaBusca = new WeakSet();
  const examinarBusca = () => {
    for (const linha of document.querySelectorAll('.busca-carta__item')) {
      if (linhasDaBusca.has(linha)) continue;
      const nota = linha.querySelector('.busca-carta__texto > small');
      if (!nota) continue;
      linhasDaBusca.add(linha);
      const arrumar = () => {
        const texto = nota.firstChild, m = texto && texto.nodeType === 3 && /^(?:(.*) · )?(\d[\d.]*) (propostas?)$/.exec(texto.data.trim());
        if (!m) return;
        let q = linha.querySelector(':scope > .clk-propostas');
        if (!q) { q = document.createElement('span'); q.className = 'clk-propostas'; linha.append(q); }
        q.innerHTML = `<b>${m[2]}</b> ${m[3]}`;
        texto.data = m[1] || ''; // o mesmo nó do React: quando o jogo mudar o texto, volta para cá
      };
      arrumar();
      new MutationObserver(arrumar).observe(nota, { childList: true, characterData: true, subtree: true });
    }
  };

  // Escreve o nome na busca do próprio jogo; quem escolhe a carta é a pessoa.
  const acharNoJogo = (f, nome) => {
    const campo = f.dono.querySelector('.escolha__busca input.entrada');
    if (!campo) return;
    f.clicada = nome;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(campo, nome); // assim o React percebe
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    const grade = f.dono.querySelector('.escolha__grade');
    if (grade) grade.scrollIntoView({ block: 'nearest' });
  };

  const rodarFiltro = async (f, continuar) => {
    const aviso = (texto, campo) => { f.erro = texto; mostrarFiltro(f); if (campo) campo.focus(); };
    if (inteiro(f.coracoes) === null) return aviso('Escreva o mínimo de corações.', f.coracoes);
    const paginas = inteiro(f.paginas);
    if (!paginas) return aviso('Escreva quantas páginas ler.', f.paginas);
    if (!f.base) return aviso('A lista do jogo ainda não carregou. Tente de novo.');
    if (!continuar) zerarFiltro(f, f.base);
    const vez = ++f.vez;
    const vale = () => f.vez === vez && f.el.isConnected;
    f.erro = '';
    f.rodando = true;
    mostrarFiltro(f);
    const ate = f.buscas + Math.ceil(paginas / PAGINAS_POR_BUSCA);
    let erros = 0;
    while (vale() && f.buscas < ate && (!f.buscas || f.lidas < f.total)) {
      try {
        const { caminho, resto, q } = f.base;
        const devagar = siteReclamou(), vagas = vagasNoMinuto();
        if (vagas < 1) { await sono(1000); continue; } // já foram as buscas deste minuto
        // o primeiro bloco vai sozinho: é ele que diz o tamanho da lista
        const quantos = !f.buscas ? 1 : Math.min(devagar ? 1 : LOTES_POR_VEZ, vagas, ate - f.buscas, Math.ceil(f.total / 60) - f.buscas);
        const res = await naFila([], async () => {
          if (devagar) await sono(Math.max(0, ultimaBusca() + INTERVALO_FILTRO - Date.now()));
          await esperarVez();
          if (!vale()) return 'pulado';
          return Promise.allSettled(Array.from({ length: quantos }, (_, i) =>
            api(`${caminho}?${resto}${q ? '&q=' + encodeURIComponent(q) : ''}&page=${f.buscas + 1 + i}&per_page=60`, true)));
        }, { precisa: vale, nota: () => 4 });
        if (res === 'pulado' || !vale()) break;
        for (const r of res) {
          if (r.status === 'rejected') throw r.reason; // os blocos antes deste já valeram; daqui em diante, lê de novo
          const d = r.value, cartas = d.slots || [];
          varrer(cartas); // os selos destas cartas não precisam mais de busca própria
          for (const c of cartas) {
            const k = [c.character_id, versaoDe(c)].join('|');
            if (!f.cartas.has(k)) f.cartas.set(k, { quer: c.wanters_character || 0, nome: c.character_name || '', obra: c.work && c.work.name, foto: fotoDe(c) });
          }
          f.buscas++;
          f.lidas = f.buscas >= (d.total_pages || 1) ? d.total || 0 : f.buscas * 60;
          f.total = d.total || 0;
        }
        erros = 0;
      } catch (e) {
        console.warn(e);
        if (!vale()) break;
        if (++erros > 2) { f.erro = 'O site não respondeu. Tente de novo daqui a pouco.'; break; }
      }
      mostrarFiltro(f);
    }
    if (f.vez !== vez) return; // parada, ou outra busca já começou
    f.rodando = false;
    mostrarFiltro(f);
  };

  const criarFiltro = (dono, lado) => {
    const el = document.createElement('div');
    el.className = 'clk-filtro';
    el.innerHTML = `<div class="clk-filtro__linha">
        <label title="Mínimo de pessoas que querem o personagem">${ICONE_QUER}<span>a partir de</span><input class="entrada" inputmode="numeric" maxlength="5" aria-label="Mínimo de corações"></label>
        <label title="Páginas do jogo, de 12 cartas. O script lê de 5 em 5"><span>Páginas</span><input class="entrada" inputmode="numeric" maxlength="4" value="${PAGINAS_FILTRO}" aria-label="Quantas páginas ler"></label>
        <button type="button" class="ficha"></button>
      </div>
      <div class="clk-filtro__rodape" role="status"><span></span><span></span><button type="button" class="ficha"></button></div>
      <div class="clk-filtro__grade"></div>`;
    const [coracoes, paginas] = el.querySelectorAll('input');
    const [buscar, mais] = el.querySelectorAll('button');
    const rodape = el.children[1];
    const f = { el, dono, lado, coracoes, paginas, buscar, mais, rodape, texto: rodape.children[0], espera: rodape.children[1], grade: el.children[2], vez: 0, ordem: null, listas: new Map() };
    zerarFiltro(f, pedidosDaLista[lado] || null);
    buscar.addEventListener('click', () => {
      if (!f.rodando) { rodarFiltro(f, false); return; }
      f.vez++;
      f.rodando = false;
      mostrarFiltro(f);
    });
    mais.addEventListener('click', () => rodarFiltro(f, true));
    for (const campo of [coracoes, paginas]) {
      campo.addEventListener('input', () => { f.erro = ''; mostrarFiltro(f); }); // o que já foi lido é filtrado na hora
      campo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); if (!f.rodando) rodarFiltro(f, false); } });
    }
    mostrarFiltro(f);
    return f;
  };
  const tirarFiltros = () => { for (const f of filtros.values()) { f.vez++; f.ordem = null; f.el.remove(); f.dono.querySelector('.clk-ordem')?.remove(); f.dono.querySelector('[data-clk-inversa]')?.removeAttribute('data-clk-inversa'); } filtros.clear(); };
  const examinarFiltro = () => {
    for (const [dono, f] of filtros) if (!dono.isConnected) { f.vez++; f.ordem = null; filtros.delete(dono); }
    for (const dono of document.querySelectorAll('.modal__caixa .escolha__lado')) {
      const barra = dono.querySelector(':scope > .escolha__busca');
      if (!barra || !dono.offsetParent) continue; // a outra aba fica na página, escondida
      let f = filtros.get(dono);
      if (!f) {
        if (!dono.querySelector('.opcao')) continue; // a lista ainda não chegou
        const aba = [...dono.closest('.modal__caixa').querySelectorAll('.abas__aba[aria-selected="true"]')].map((b) => b.textContent.trim());
        // com carta escolhida, a aba traz a quantidade junto ("Você pede2")
        const lado = aba.some((t) => t.startsWith('Você dá')) ? 'me' : aba.some((t) => t.startsWith('Você pede')) ? 'outra' : null;
        if (!lado) continue;
        filtros.set(dono, f = criarFiltro(dono, lado));
      }
      if (f.el.previousElementSibling !== barra) barra.after(f.el);
      botaoNaTroca(f);
    }
  };

  // ---------- "Você pede": o que está na lista de desejos da outra pessoa ----------
  // O jogo já baixa essa lista ao abrir a janela da troca (usa na aba "Você dá"): o script só lê a que está na tela, sem busca.
  // Com o perfil fechado ela não vem, e nenhuma carta ganha o selo.
  const desejosDaOutra = (dono) => {
    let nome = '';
    for (let x = fibraDe(dono), n = 0; x && n < 60; x = x.return, n++) {
      for (const y of [x, x.alternate]) { // o React guarda duas versões, e a lista pode ter chegado só numa
        const p = y && y.memoizedProps;
        if (!p || typeof p !== 'object' || !('desejosDela' in p)) continue;
        nome = nome || (p.listaDela && p.listaDela.nome) || '';
        if (p.desejosDela) return { nome, personagens: new Set(p.desejosDela.personagens), obras: new Set(p.desejosDela.obras) };
      }
    }
    return null;
  };
  const cartaDaOpcao = (el) => {
    const p = el[Object.keys(el).find((x) => x.startsWith('__reactProps$'))];
    const filho = p && [].concat(p.children).find((c) => c && c.props && c.props.carta);
    return filho ? filho.props.carta : null;
  };
  const esperasDosDesejos = new WeakMap(); // a lista pode chegar depois das cartas: olha de novo por alguns segundos
  const esperarDesejos = (onde) => {
    const vezes = esperasDosDesejos.get(onde) || 0;
    if (vezes < 15) { esperasDosDesejos.set(onde, vezes + 1); setTimeout(agendar, 1000); }
  };
  const tirarDesejos = () => {
    for (const e of document.querySelectorAll('.clk-desejo')) e.remove();
    for (const e of document.querySelectorAll('[data-clk-lendo-desejos]')) e.removeAttribute('data-clk-lendo-desejos');
  };
  // O selo da outra pessoa nesta carta, ou null.
  const desejoDaOutra = (d, c) => {
    const tipo = !d || !c ? '' : d.personagens.has(c.characterId) ? 'personagem' : d.obras.has(c.obraId) ? 'obra' : '';
    return tipo && { tipo, titulo: (tipo === 'obra' ? 'A obra está na lista de desejos ' : 'Na lista de desejos ') + (d.nome ? 'de ' + d.nome : 'da outra pessoa') };
  };
  const porDesejos = (el, quais) => {
    let selos = [...el.querySelectorAll('.clk-desejo')];
    if (selos.map((e) => e.dataset.tipo).join() !== quais.map((q) => q.tipo).join()) {
      const img = [...el.querySelectorAll('img')].find((i) => chave(i.currentSrc || i.src));
      for (const e of selos) e.remove();
      selos = !img ? [] : quais.map(({ tipo }) => {
        const e = document.createElement('span');
        e.className = 'clk-desejo' + (tipo === 'obra' ? ' clk-so-obra' : tipo === 'meu' ? ' clk-na-minha' : tipo === 'tem' ? ' clk-ja-tem' : '');
        e.dataset.tipo = tipo;
        e.setAttribute('role', 'img');
        e.innerHTML = tipo === 'obra' ? ICONE_OBRA : tipo === 'tem' ? ICONE_JA_TEM : ICONE_QUER;
        return e;
      });
      if (img) img.parentElement.append(...selos);
      remedirEm(el);
    }
    selos.forEach((e, i) => { if (e.title !== quais[i].titulo) { e.title = quais[i].titulo; e.setAttribute('aria-label', e.title); } });
  };
  // ---------- "Você dá": o que a outra pessoa já tem ----------
  // O site não diz isso nas suas cartas. O script repete o pedido da lista com o filtro "Só os que <pessoa> tem", do jogo, de 60 em 60:
  // quase sempre 1 busca por lista. Mudar de página ou de ordem não busca de novo, nem apertar um filtro a mais numa lista já lida.
  const TTL_JA_TEM = PRAZOS.jatem, MAX_PAGINAS_JA_TEM = 5; // 300 personagens
  const jaTem = new Map(); // id da pessoa -> { tem: personagem -> quando foi visto, banco: leitura do que estava guardado, listas: [{ em, campos, lendo, falhou, cortada }] }
  const jaTemDe = (id) => { if (!jaTem.has(id)) jaTem.set(id, { tem: new Map(), banco: null, listas: [] }); return jaTem.get(id); };
  const lerJaTem = async (dono, base) => {
    const u = new URLSearchParams(base.resto), id = u.get('for_user_id') || u.get('wanted_user_id');
    // com um destes ligados, o próprio jogo já separou quem tem de quem não tem (as que tem chegam por lerDoJogo)
    if (!id || u.has('owned_by_user_id') || u.has('not_owned_by_user_id')) return;
    for (const nome of ['sort', 'reverse']) u.delete(nome);
    if (base.q) u.set('q', base.q);
    const campos = [...u].map(([k, v]) => k + '=' + v), p = jaTemDe(id);
    await (p.banco = p.banco || pegarCurto('jatem', id).then((g) => {
      if (!g) return;
      for (const [cid, em] of g.tem) if (!p.tem.has(cid)) p.tem.set(cid, em);
      p.listas.push(...g.listas);
      agendar();
    }).catch((e) => console.warn(e)));
    p.listas = p.listas.filter((l) => l.lendo || Date.now() - l.em < (l.falhou ? ESPERA_FALHA : TTL_JA_TEM));
    if (p.listas.some((l) => l.campos.join() === campos.join() || (!l.falhou && !l.cortada && l.campos.every((c) => campos.includes(c))))) return;
    const lista = { em: Date.now(), campos, lendo: true, falhou: false, cortada: false };
    p.listas.push(lista);
    const f = filtros.get(dono), precisa = () => dono.isConnected && !!dono.offsetParent && !!f && f.base === base && seloNaTroca();
    u.set('owned_by_user_id', id);
    u.set('per_page', '60');
    try {
      for (let pag = 1, total = 1; pag <= total; pag++) {
        if (pag > MAX_PAGINAS_JA_TEM) { lista.cortada = true; break; }
        u.set('page', String(pag));
        const d = await naFila([], async () => {
          await esperarVez();
          return api(base.caminho + '?' + u, true);
        }, { precisa, nota: () => 8 });
        if (d === 'pulado') { p.listas = p.listas.filter((l) => l !== lista); return; } // fechou ou mudou a lista: lê na próxima
        for (const c of d.slots || []) p.tem.set(c.character_id, Date.now());
        total = d.total_pages || 1;
        agendar();
      }
      lista.em = Date.now();
      lista.lendo = false;
      guardarCurto('jatem', id, { em: Date.now(), tem: p.tem, listas: p.listas.filter((l) => !l.lendo && !l.falhou) });
    } catch (e) {
      console.warn(e);
      lista.falhou = true;
      setTimeout(agendar, ESPERA_FALHA + 500);
    } finally { lista.em = Date.now(); lista.lendo = false; agendar(); }
  };
  const examinarJaTem = (dono, f) => {
    const cartas = dono.querySelectorAll('.escolha__grade .opcao');
    if (!seloNaTroca() || !f.base) { for (const el of cartas) porDesejos(el, []); return; }
    lerJaTem(dono, f.base);
    const u = new URLSearchParams(f.base.resto), p = jaTem.get(u.get('for_user_id') || u.get('wanted_user_id'));
    if (!p) return;
    const nome = (desejosDaOutra(dono) || {}).nome || 'A outra pessoa';
    for (const el of cartas) {
      const c = cartaDaOpcao(el);
      porDesejos(el, c && Date.now() - p.tem.get(c.characterId) < TTL_JA_TEM ? [{ tipo: 'tem', titulo: nome + ' já tem este personagem' }] : []);
    }
  };
  let clienteVisto = null; // o jogo guarda nele a sua lista de desejos, que relê ao abrir a janela
  const examinarDesejos = () => {
    for (const [dono, f] of filtros) {
      if (!dono.offsetParent) continue;
      if (f.lado === 'me') { examinarJaTem(dono, f); continue; }
      const d = desejosDaOutra(dono);
      if (!d) { esperarDesejos(dono); continue; }
      for (const el of dono.querySelectorAll('.escolha__grade .opcao')) porDesejos(el, [desejoDaOutra(d, cartaDaOpcao(el))].filter(Boolean));
    }
    // "Você pede" no resumo: ali o jogo não mostra selo nenhum, então vai também o da sua lista
    for (const lado of document.querySelectorAll('.modal__caixa .resumo-troca__lado')) {
      const cartas = lado.querySelectorAll('.resumo-troca__carta');
      if (!cartas.length || !/^\s*Você pede/.test(lado.textContent)) continue;
      const d = desejosDaOutra(lado);
      if (!d) esperarDesejos(lado);
      clienteVisto = clienteDoJogo(fibraDe(lado)) || clienteDoJogo(fibraDe(lado.closest('.modal__caixa').querySelector('.escolha__grade'))) || clienteVisto;
      const meus = clienteVisto && clienteVisto.state && clienteVisto.state.desejos;
      for (const el of cartas) {
        const c = cartaDaOpcao(el);
        const meu = !!(c && meus) && ((meus.personagens || []).some((x) => x.characterId === c.characterId) || (meus.obras || []).some((x) => x.id === c.obraId));
        porDesejos(el, [meu && { tipo: 'meu', titulo: 'Na sua lista de desejos' }, desejoDaOutra(d, c)].filter(Boolean));
      }
    }
    // "Quem quer": nas cartas de cada pessoa aberta, só o selo dela (as cartas dali já são as da sua lista)
    for (const linha of document.querySelectorAll('.modal__caixa .donos__item.is-aberto')) {
      if (!/^\s*Quem quer/.test(linha.closest('.modal__caixa').textContent)) continue;
      const d = desejosDaPessoa.get(pessoaDaLinha(linha));
      for (const el of linha.querySelectorAll('.donos__carta')) porDesejos(el, [desejoDaOutra(d, cartaDaOpcao(el))].filter(Boolean));
    }
  };

  // ---------- Coleção, perfil e Catálogo em ordem de corações do personagem ----------
  // O coração do jogo conta também quem quer a obra. Este botão, ao lado dele, só muda a posição das cartas do próprio
  // jogo (CSS "order"), pelo número de corações que cada uma já mostra. Para a ordem valer para a lista inteira, faz o
  // jogo carregar o resto dela: leva para a tela, de tempos em tempos, a marca de fim de lista que o jogo observa.
  // "Inverter a ordem", do jogo, vale aqui também. Cada coleção aberta tem o seu botão, ao lado do nome, e o seu inverter.
  // No Catálogo o botão fica junto dos filtros do jogo, e para nas primeiras MAXIMO_CATALOGO cartas: um formato inteiro tem milhares.
  // O perfil de cada pessoa (/jogadores/<nome>) tem a mesma barra e as mesmas coleções, dentro de .perfil-lado__principal.
  const NO_PERFIL = /^\/jogadores\/[^/]/;
  const NA_COLECAO = /^\/(colecao|jogadores\/[^/])/, NO_CATALOGO = /^\/catalogo/;
  const COM_BARRA = /^\/(colecao|jogadores\/[^/]|troca-3|desmontar)/; // e "Girar cartas (3 por 1)" e Desmontar: a mesma barra de ordem
  const NOS_DESEJOS = /^\/desejos/; // a mesma barra, mas os likes não vêm nas cartas: ver lerLikesDosDesejos
  const telaDaOrdem = () => NO_PERFIL.test(location.pathname) ? location.pathname : telaAtual(); // ir a outro perfil desliga a ordem
  const MAXIMO_CATALOGO = 1000;
  const INTERVALO_ORDEM = 1500;  // entre um pedido de mais cartas e outro
  const ROTULO_ORDEM = 'Todas juntas, os personagens que mais gente quer primeiro';
  const ICONE_ORDEM = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    + '<path d="M9.5 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2z"></path><path d="M2.5 20a7 7 0 0 1 8-6.4"></path>'
    + '<path d="M17 21s-4.8-2.8-4.8-6.2a2.6 2.6 0 0 1 4.8-1.4 2.6 2.6 0 0 1 4.8 1.4C21.8 18.2 17 21 17 21z"></path></svg>';
  const DO_CORACAO = /mais gente quer|mais procuradas/; // o botão do coração do jogo, na Coleção, no Girar e no Desmontar
  const ROTULO_PASTA = 'Os personagens que mais gente quer primeiro';
  const ICONE_INVERTER = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    + '<path d="M7 20V4M3.5 7.5L7 4l3.5 3.5M17 4v16M13.5 16.5L17 20l3.5-3.5"></path></svg>';
  // Listas em ordem de corações: 'tela' (a lista principal) ou a <section> de uma coleção -> { dono, inverso, quantas, paradas }
  const ordens = new Map();
  let relogioDaOrdem = null, vigiaDaOrdem = null;

  const barraDaOrdem = () => NOS_DESEJOS.test(location.pathname) ? document.querySelector('.tela .lista-acoes .lista-acoes__modo')
    : COM_BARRA.test(location.pathname) ? document.querySelector('.tela .filtros .lista-acoes__modo')
    : NO_CATALOGO.test(location.pathname) && document.querySelector('.tela > .filtros .catalogo-filtros');
  const partesDaLista = (dono) => {
    const corpo = dono === 'tela' ? (NOS_DESEJOS.test(location.pathname) && document.querySelector('.tela .secao:has(>.grade-cartas)'))
      || document.querySelector('.tela .perfil-lado__principal') || document.querySelector('.tela') : dono.querySelector(':scope > .obra__corpo');
    return { grade: corpo && corpo.querySelector(':scope > .grade-cartas'), fim: corpo && corpo.querySelector(':scope > .sentinela') };
  };
  const gradeDaOrdem = () => partesDaLista('tela').grade;
  // Na Lista de desejos o jogo não diz os likes: o Catálogo, só com os desejados, responde de 60 em 60 (4 buscas para uns 220). Lê ao
  // ligar a ordem e guarda por PRAZO_LIKES_DESEJOS. Quem faltar (posto na lista depois) vale pelo selo da carta, quando ele aparecer.
  const PRAZO_LIKES_DESEJOS = 10 * 60 * 1000;
  const likesDosDesejos = { mapa: new Map(), em: 0, lendo: false };
  const ordemNosDesejos = () => NOS_DESEJOS.test(location.pathname) && ordens.has('tela');
  const lerLikesDosDesejos = async () => {
    const l = likesDosDesejos;
    if (l.lendo || Date.now() - l.em < PRAZO_LIKES_DESEJOS) return;
    l.lendo = true;
    try {
      for (let pag = 1, paginas = 1; pag <= paginas; pag++) {
        const busca = new URLSearchParams({ wished: 'true', page: pag, per_page: 60 });
        const d = await naFila([], () => api('/catalog?' + busca), { precisa: ordemNosDesejos, nota: () => 9 });
        if (d === 'pulado') return; // desligou no meio: a próxima vez lê de novo
        for (const e of d.entries || []) l.mapa.set(e.character_id, e.wanters_character || 0);
        paginas = d.total_pages || 1;
        ordenarCartas();
      }
      l.em = Date.now();
    } catch (e) {
      console.warn(e);
      setTimeout(() => { if (ordemNosDesejos()) lerLikesDosDesejos(); }, 10000);
    } finally { l.lendo = false; }
  };
  const coracoesDaCarta = (vaga) => {
    if (NOS_DESEJOS.test(location.pathname)) {
      const carta = cartaDaVaga(vaga), n = carta && likesDosDesejos.mapa.get(carta.characterId), selo = vaga.querySelector('.clk-selo .clk-q');
      return n ?? (selo ? Number(selo.textContent.replace(/\D/g, '')) || 0 : null); // ainda sem número: vai para o fim
    }
    const selo = vaga.querySelector('.vaga__canto--querem:not(.vaga__canto--querem-obra)');
    return selo ? Number((selo.title || selo.textContent).replace(/\D/g, '')) || 0 : 0; // sem selo, ninguém quer
  };
  // Ordem por mediana, sem nenhuma busca no site do jogo. As medianas vêm de um arquivo no GitHub, com as vendas de todos os
  // personagens, que uma tarefa no computador do autor publica uma vez por dia: {em, dias, m: {personagem: {versão: [mediana, vendas]}}}.
  // Personagem que o script leu no Leilão depois disso vale pela leitura mais nova.
  const ARQUIVO_MEDIANAS = 'https://raw.githubusercontent.com/enriqzw/cartinha-likes/medianas/medianas.json';
  const MEDIANAS_VELHAS = 24 * 3600 * 1000;    // com o arquivo mais velho que isso, procura um novo...
  const ESPERA_MEDIANAS = 3600 * 1000;         // ...no máximo de hora em hora
  const ROTULO_MEDIANA = 'Todas juntas, as de maior mediana no Leilão primeiro';
  const ROTULO_PASTA_MEDIANA = 'As cartas de maior mediana no Leilão primeiro';
  const ICONE_MEDIANA = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    + '<path d="M4 20V13M10 20V9M16 20V4"></path><path d="M2.5 20h19"></path></svg>';
  const ICONE_MARTELO = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' // o do Leilão, no menu do jogo
    + '<path d="M13.5 3.5l7 7M9.5 7.5l7 7M11.5 5.5l-4 4 7 7 4-4zM9.5 11.5 3 18l3 3 6.5-6.5M3 21.5h8"></path></svg>';
  const RELER_MEDIANAS = 5 * 60 * 1000;
  let medianas = new Map(), medianasEm = 0; // 'personagem|versão' -> {mediana, n}
  const lerMedianas = async () => {
    medianasEm = Date.now();
    const arquivo = await doBanco('#medianas'), novas = new Map();
    const vale = arquivo && arquivo.m && Date.now() - arquivo.em < JANELA_VENDAS; // parado há dias demais: não conta mais
    if (vale) for (const [cid, versoes] of Object.entries(arquivo.m)) {
      for (const [versao, [mediana, n]] of Object.entries(versoes)) novas.set(cid + '|' + versao, { mediana, n });
    }
    const db = await banco;
    const guardadas = db ? await comPrazo(new Promise((ok, erro) => {
      const p = db.transaction('cartas').objectStore('cartas').getAll(IDBKeyRange.bound('#leilao:', '#leilao;', false, true));
      p.onsuccess = () => ok(p.result);
      p.onerror = () => erro(p.error);
    }), 3000, 'IndexedDB').catch(() => []) : [];
    for (const r of guardadas) {
      const cid = r.k.slice(8), noArquivo = vale && arquivo.m[cid];
      if (noArquivo && (incompleto(r) || r.em < arquivo.em)) continue; // lida pela metade ou mais velha: fica a do arquivo
      const precos = new Map();
      for (const v of r.lista || []) {
        if (v.em < Date.now() - JANELA_VENDAS) continue;
        if (precos.has(v.versao)) precos.get(v.versao).push(v.preco); else precos.set(v.versao, [v.preco]);
      }
      for (const versao of Object.keys(noArquivo || {})) novas.delete(cid + '|' + versao);
      for (const [versao, p] of precos) {
        p.sort((a, b) => a - b);
        const m = p.length >> 1;
        novas.set(cid + '|' + versao, { mediana: Math.round(p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2), n: p.length });
      }
    }
    medianas = novas;
  };
  // Procura o arquivo do dia ao abrir o site e avisa uma vez quando chega um novo. Aba escondida não procura.
  let procurandoMedianas = false;
  const procurarMedianas = async () => {
    if (abaDesligada || document.hidden || procurandoMedianas) return;
    procurandoMedianas = true;
    try {
      const antes = await doBanco('#medianas');
      if (antes && (Date.now() - antes.em < MEDIANAS_VELHAS || Date.now() - antes.procurou < ESPERA_MEDIANAS)) return;
      const db = await banco;
      if (!db) return;
      const gravar = (r) => new Promise((ok) => {
        const t = db.transaction('cartas', 'readwrite');
        t.objectStore('cartas').put({ em: 0, ...r, k: '#medianas', procurou: Date.now() });
        t.oncomplete = t.onerror = t.onabort = ok;
      });
      await gravar(antes); // as outras abas não procuram junto
      const d = JSON.parse(await lerDoGitHub(ARQUIVO_MEDIANAS));
      if (!d || !d.m || !(d.em > ((antes && antes.em) || 0))) return;
      await gravar({ em: d.em, m: d.m });
      medianasEm = 0; // relê na próxima vez que ordenar
      if (Date.now() - d.em > 2 * MEDIANAS_VELHAS) return; // chegou, mas é velha: não anuncia
      const dia = new Date(d.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      const el = document.createElement('div'), texto = document.createElement('span');
      const titulo = `Medianas do leilão atualizadas, dia ${dia}`;
      el.className = 'clk-aviso';
      el.innerHTML = ICONE_MEDIANA;
      texto.textContent = titulo;
      el.append(texto);
      pilha.mostrar(el, { titulo, tempo: 6000, tipo: 'versao' });
    } catch (e) { console.warn(e); } finally { procurandoMedianas = false; }
  };
  const cartaDaVaga = (vaga) => {
    const nome = Object.keys(vaga).find((n) => n.startsWith('__reactFiber$'));
    for (let f = nome && vaga[nome], n = 0; f && n < 4; f = f.return, n++) {
      const p = f.memoizedProps;
      const carta = p && typeof p === 'object' && Object.values(p).find((v) => v && typeof v === 'object' && v.characterId);
      if (carta) return carta;
    }
    return null;
  };
  // Histórico de vendas de uma versão, ao clicar na etiqueta. O arquivo do dia só traz a mediana, então as vendas vêm do que o
  // script já guardou (até 2 h) ou de uma busca no Leilão, a mesma da janela "Leiloar", só enquanto o histórico está aberto.
  let historico = null; // { el, corpo, l }
  const nomeDaVersao = (versao) => {
    const [acabamento, nivel, foil] = versao.split('|');
    const rara = Object.keys(RARAS).find((n) => RARAS[n][0] === acabamento);
    return (acabamento === 'normal' ? 'Nível ' + nivel : rara || acabamento) + (foil ? ' foil' : '');
  };
  const htmlDoHistorico = (l) => {
    const r = resumoDe(l), lendoMais = vendasP.has(l.cid);
    if (!r) return `<small>Vendas nos últimos ${DIAS_VENDAS} dias: ${semMedia(l)}</small>`;
    return `<small>${r.n === 1 ? '1 venda' : `${r.n} vendas`} nos últimos ${DIAS_VENDAS} dias${lendoMais ? ' (atualizando…)' : ''}</small>` + htmlDaJanela(l)
      + '<small class="clk-hist">Vendas (1 é a mais recente)</small>' + htmlDasVendas(daVersao(l.cid, l.versao));
  };
  const examinarHistorico = () => {
    const h = historico;
    if (!h) return;
    mostrarMedia(h.corpo, 'clk-media--historico', h.l, htmlDoHistorico, () => historico === h, () => 10);
    igualarMedianas(h.l);
  };
  // As vendas do histórico são mais novas que o arquivo do dia: lidas até o fim, os números da grade e da carta aberta passam a ser
  // os delas na hora, em todos os tipos do personagem. Sem busca.
  const igualarMedianas = (l) => {
    const v = vendas.get(l.cid);
    if (!v || !medianas.size || vendasP.has(l.cid) || faltaBuscar(l)) return;
    const novas = new Map([...new Set(v.lista.map((x) => x.versao))].map((versao) => [l.cid + '|' + versao, resumoDe({ cid: l.cid, versao })]).filter(([, r]) => r));
    const antigas = [...medianas.keys()].filter((k) => k.startsWith(l.cid + '|'));
    const igual = antigas.length === novas.size && antigas.every((k) => novas.has(k) && novas.get(k).mediana === medianas.get(k).mediana && novas.get(k).n === medianas.get(k).n);
    if (igual) return;
    for (const k of antigas) medianas.delete(k);
    for (const [k, r] of novas) medianas.set(k, { mediana: r.mediana, n: r.n });
    ordenarCartas();
    examinarLeilaoDaCarta();
  };
  const abrirHistorico = (carta, versao) => {
    if (historico) historico.el.close();
    const el = document.createElement('dialog'), topo = document.createElement('header'), titulo = document.createElement('h3');
    const qual = document.createElement('small'), fechar = document.createElement('button'), corpo = document.createElement('div');
    el.className = 'clk-historico';
    el.setAttribute('aria-label', 'Histórico de vendas de ' + carta.nome);
    titulo.textContent = carta.nome;
    qual.textContent = nomeDaVersao(versao);
    titulo.append(qual);
    fechar.type = 'button';
    fechar.textContent = '×';
    fechar.setAttribute('aria-label', 'Fechar');
    fechar.addEventListener('click', () => el.close());
    topo.append(titulo, fechar);
    el.append(topo, corpo);
    el.addEventListener('click', (ev) => { if (ev.target === el) el.close(); }); // fora do quadro
    const h = { el, corpo, l: { cid: carta.characterId || carta.id, nome: carta.nome, wid: carta.obraId, aberto: false, lance: 0, versao } };
    // Esc fecha só o histórico: sem isto o jogo fecharia junto a carta aberta atrás
    const segurarEsc = (ev) => { if (ev.key === 'Escape') ev.stopImmediatePropagation(); };
    window.addEventListener('keydown', segurarEsc, true);
    el.addEventListener('close', () => { window.removeEventListener('keydown', segurarEsc, true); el.remove(); if (historico === h) historico = null; medianasEm = 0; }); // a etiqueta relê as vendas novas
    historico = h;
    document.body.append(el);
    el.showModal();
    examinarHistorico();
  };
  // Embaixo da carta aberta, a mediana de cada tipo dela vendido no Leilão (o da própria carta primeiro, em destaque; foil só se for o dela). Os números saem
  // do arquivo do dia, sem busca; as vendas só são pedidas ao clicar. Aqui vale qualquer número de vendas, que vai escrito ao lado.
  const examinarLeilaoDaCarta = () => {
    // pode haver mais de uma: a carta de alguém da "Quem quer" abre por cima da carta de onde a lista saiu
    const colunas = document.querySelectorAll('.modal.detalhe .detalhe__miolo > .detalhe__carta');
    if (!colunas.length) return;
    if (Date.now() - medianasEm > RELER_MEDIANAS) lerMedianas().then(examinarLeilaoDaCarta, (e) => console.warn(e));
    for (const coluna of colunas) porMedianasNaCarta(coluna);
  };
  const porMedianasNaCarta = (coluna) => {
    const miolo = coluna.parentElement, daJanela = () => cartaNoReact(coluna.closest('.modal__caixa') || coluna);
    const carta = daJanela(), cid = carta && (carta.characterId || carta.id);
    let lista = coluna.querySelector(':scope > .clk-tipos');
    if (!cid || !medianas.size) { if (lista) lista.remove(); miolo.style.paddingBottom = ''; return; }
    if (!lista) {
      lista = document.createElement('div');
      lista.className = 'clk-tipos';
      lista.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'), aberta = b && daJanela();
        if (aberta) abrirHistorico(aberta, b.dataset.versao);
      });
      coluna.append(lista); // no fim, para não atrapalhar o jogo
    }
    const daTela = versaoNaTela(carta);
    const desta = /^normal\|(0|undefined)\|/.test(daTela) ? NIVEL_1 : daTela; // no Catálogo a carta pode vir sem nível
    const comVendas = [...medianas.keys()].filter((k) => k.startsWith(cid + '|') && !k.endsWith('|foil')).map((k) => k.slice(cid.length + 1));
    const lugar = (v) => { const [a, n, f] = v.split('|'); return (v === desta ? -1e3 : 0) + (a === 'normal' ? Number(n) * 2 : 100) + (f ? 1 : 0); };
    const versoes = [...new Set([desta, NIVEL_1, ...comVendas])].sort((a, b) => lugar(a) - lugar(b) || a.localeCompare(b));
    const html = `<small title="Últimos ${DIAS_VENDAS} dias, só leilões por selinhos">Mediana no Leilão</small><div>` + versoes.map((v) => {
      const r = medianas.get(cid + '|' + v);
      return `<button type="button" data-versao="${v}" class="clk-tipo-${tipoDaVersao(v)}${v === desta ? ' clk-desta' : ''}" title="Ver o histórico de vendas"><span>${nomeDaVersao(v)}</span>`
        + (r ? `<b>${selinhos(r.mediana)}</b><small title="${r.n === 1 ? '1 venda' : r.n + ' vendas'}" class="clk-n-vendas">${ICONE_MARTELO}<span>${r.n}</span></small>` : '<small>sem vendas</small>') + '</button>';
    }).join('') + '</div>';
    if (lista.dataset.html !== html) { lista.dataset.html = html; lista.innerHTML = html; }
    // Solta embaixo dos botões, para a carta e a janela ficarem como estão: a lista encolhe e rola. Só
    // quando nem duas linhas cabem é que o fim da janela desce. Os 18 px são da margem de baixo da janela.
    const lado = miolo.querySelector(':scope > .detalhe__lado'), empilhada = !!lado && lado.offsetTop >= coluna.offsetTop + coluna.offsetHeight;
    lista.classList.toggle('clk-solta', !empilhada);
    const folga = parseFloat(miolo.style.paddingBottom) || 0;
    const sobra = miolo.offsetTop + miolo.offsetHeight - folga - coluna.offsetTop - coluna.offsetHeight + 18;
    const linhas = lista.lastElementChild, altura = empilhada ? '' : Math.max(55, Math.min(130, sobra - 12 - (lista.offsetHeight - linhas.offsetHeight))) + 'px';
    if (linhas.style.maxHeight !== altura) linhas.style.maxHeight = altura;
    const falta = empilhada ? 0 : Math.max(0, Math.ceil(lista.offsetHeight + 12 - sobra));
    if (falta !== folga) miolo.style.paddingBottom = falta ? falta + 'px' : '';
  };
  window.addEventListener('resize', () => { if (document.querySelector('.clk-tipos')) agendar(); });
  const MINIMO_VENDAS = 5; // com menos vendas que isso, a mediana não aparece nem conta na ordem
  const etiquetar = (vaga, html) => {
    let el = vaga.querySelector(':scope > .clk-etiqueta');
    if ((el ? el.dataset.html : '') === html) return;
    if (!html) { el.remove(); return; }
    if (!el) {
      el = document.createElement('span');
      el.className = 'clk-etiqueta';
      // o clique abre o histórico, e não a carta
      for (const tipo of ['pointerdown', 'mousedown', 'keydown', 'click']) el.addEventListener(tipo, (ev) => ev.stopPropagation());
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'), carta = b && cartaDaVaga(vaga);
        if (carta) abrirHistorico(carta, b.dataset.versao);
      });
      vaga.append(el);
    }
    el.dataset.html = html;
    el.innerHTML = html;
  };
  // Põe na carta a mediana e o número de vendas da versão dela e, na linha de baixo, os do nível 1, para comparar. A ordem é pela
  // versão da carta: sem vendas que bastem, devolve null.
  const medianaDaVaga = (vaga) => {
    const carta = medianas.size ? cartaDaVaga(vaga) : null; // as medianas ainda não chegaram: não diz nada
    if (!carta) { etiquetar(vaga, ''); return null; }
    const daVez = (versao) => { const r = medianas.get(carta.characterId + '|' + versao); return r && r.n >= MINIMO_VENDAS ? r : null; };
    const valor = (r) => `<i class="moeda" aria-hidden="true"></i>${num(r.mediana)} <small>(${r.n} vendas)</small>`;
    const versao = versaoNaTela(carta), r = daVez(versao), r1 = daVez(NIVEL_1);
    const etiqueta1 = (qual, classe, dentro) => `<button type="button" class="${classe}" data-versao="${qual}" title="Ver o histórico de vendas">${dentro}</button>`;
    etiquetar(vaga, etiqueta1(versao, r ? '' : 'clk-sem-vendas', r ? valor(r) : 'sem vendas suficientes')
      + (versao === NIVEL_1 ? '' : etiqueta1(NIVEL_1, r1 ? 'clk-do-nivel1' : 'clk-sem-vendas', r1 ? 'nv. 1 ' + valor(r1) : 'nv. 1 insuficiente')));
    return r ? r.mediana : null;
  };
  const ordenarLista = (o) => {
    const { grade } = partesDaLista(o.dono);
    if (!grade) return;
    grade.toggleAttribute('data-clk-mediana', o.mediana);
    const inverter = o.dono === 'tela' && (barraDaOrdem() || grade).querySelector('.lista-acoes__inverter');
    const sinal = (inverter ? inverter.getAttribute('aria-pressed') === 'true' : o.inverso) ? 1 : -1;
    for (const el of grade.children) {
      let valor = '9999999'; // carta ainda carregando vai para o fim
      if (el.matches('.vaga')) {
        const n = o.mediana ? medianaDaVaga(el) : coracoesDaCarta(el);
        valor = String(n === null ? 9999998 : sinal * n); // sem venda: depois das outras, mesmo com a ordem invertida
      }
      if (el.style.order !== valor) el.style.order = valor;
    }
  };
  const ordenarCartas = () => ordens.forEach(ordenarLista);
  const botaoDaOrdem = (dono) => (dono === 'tela' ? barraDaOrdem() || null : dono.querySelector(':scope > .obra__topo'))
    ?.querySelector((ordens.get(dono) || {}).mediana ? '.clk-por-mediana' : '.clk-ordem:not(.clk-por-mediana)');
  const chamarMais = (fim, grade) => {
    if (vigiaDaOrdem) vigiaDaOrdem.disconnect();
    for (const f of document.querySelectorAll('.clk-chamar')) if (f !== fim) f.classList.remove('clk-chamar');
    if (!fim) return;
    fim.classList.add('clk-chamar');
    // Entrou algo na lista (começou a carregar): tira a marca na hora, para o próximo pedido só sair na batida seguinte.
    const vigia = vigiaDaOrdem = new MutationObserver(() => { fim.classList.remove('clk-chamar'); vigia.disconnect(); });
    vigia.observe(grade, { childList: true });
  };
  // Em "Girar cartas", escolher a primeira carta faz o jogo trocar a lista pela do nível dela, e girar (ou limpar) traz a outra de volta.
  // A cada troca ele recomeça da página 1, e a lista toda se refazia aos poucos. Aqui, se só o nível mudou, o script pede de uma vez
  // todas as páginas: as que o jogo já tem guardadas aparecem na hora, enquanto ele as confere. Conta no limite das leituras
  // em grupo (TETO_POR_MINUTO); sem vaga nele, não pede: aí vale o passo de INTERVALO_ORDEM.
  const NO_GIRAR = /^\/troca-3/;
  let vigiaDoGirar = null;
  const paginasDoGirar = () => { // o estado da lista no React do jogo: { chave, n } e, logo depois, as páginas
    let x = fibraDe(gradeDaOrdem());
    for (let n = 0; x && n < 15; x = x.return, n++) {
      if (typeof x.type !== 'function') continue;
      for (let h = x.memoizedState, i = 0; h && typeof h === 'object' && 'next' in h && i < 80; h = h.next, i++) {
        const m = h.queue && h.queue.lastRenderedState; // a fila é comum às duas versões que o React guarda; h pode ser da antiga
        if (!m || typeof m !== 'object' || typeof m.chave !== 'string' || !Number.isInteger(m.n)) continue;
        for (let p = h.next, k = 0; p && k < 4; p = p.next, k++) {
          const v = p.memoizedState && p.memoizedState.current && p.memoizedState.current.valor;
          if (Array.isArray(v)) return { chave: m.chave, n: m.n, primeira: v[0] || {}, pedir: (quantas) => h.queue.dispatch({ chave: m.chave, n: quantas }) };
        }
      }
    }
    return null;
  };
  const reporGirar = () => {
    const o = ordens.get('tela'), l = o && NO_GIRAR.test(location.pathname) && !desligadaAqui() && paginasDoGirar();
    if (!l) return;
    // a chave é "filtros|níveis|ordem|avesso"; tirando os níveis, o resto igual quer dizer que é a mesma lista
    const partes = l.chave.split('|'), niveis = partes.splice(-3, 1)[0], resto = partes.join('|');
    if (o.resto === resto && o.niveis !== niveis) o.repor = true;
    else if (o.resto !== resto) o.repor = false;
    o.resto = resto;
    o.niveis = niveis;
    if (!o.repor) return;
    const total = l.primeira.totalPages || 1;
    if (total <= 1 && l.primeira.carregando) return; // ainda não se sabe quantas são
    o.repor = false;
    if (l.n >= total) return;
    if (pausaAte() > Date.now() || siteReclamou() || total > vagasNoMinuto()) return;
    l.pedir(total);
  };
  const vigiarGirar = () => {
    const tela = ordens.has('tela') && NO_GIRAR.test(location.pathname) && document.querySelector('.tela');
    if (vigiaDoGirar) vigiaDoGirar.disconnect();
    vigiaDoGirar = null;
    if (!tela) return;
    vigiaDoGirar = new MutationObserver(() => {
      try { reporGirar(); } catch (e) { console.warn(e); }
      // as que acabaram de entrar já aparecem no lugar delas
      const o = ordens.get('tela'), { grade } = partesDaLista('tela');
      if (o && grade && [...grade.children].some((el) => !el.style.order)) ordenarLista(o);
    });
    vigiaDoGirar.observe(tela, { childList: true, subtree: true });
    reporGirar();
  };
  const baterOrdem = () => {
    if (desligadaAqui() || [...ordens.values()].some((o) => o.tela !== telaDaOrdem())) { desligarTudo(); return; }
    if (document.hidden) return;
    if (Date.now() - medianasEm > RELER_MEDIANAS && [...ordens.values()].some((o) => o.mediana)) lerMedianas().then(ordenarCartas);
    let vez = null; // uma lista carrega por vez
    for (const o of [...ordens.values()]) {
      if (o.dono !== 'tela' && !o.dono.isConnected) { ordens.delete(o.dono); continue; }
      ordenarLista(o);
      const { grade, fim } = partesDaLista(o.dono), quantas = grade ? grade.querySelectorAll(':scope > .vaga').length : 0;
      const total = o.dono === 'tela' ? 0 : Number((o.dono.querySelector('.obra__conta') || {}).textContent?.replace(/\D/g, '')) || 0;
      if (quantas !== o.quantas) { o.quantas = quantas; o.paradas = 0; } else if (o.chamada) o.paradas++;
      // acabou: já estão todas, ou passou 9 s com o fim da lista à vista e nenhuma carta nova
      const lendo = !!grade && !!fim && o.paradas < 6 && !(total && quantas >= total)
        && !(o.tela === '/catalogo' && quantas >= MAXIMO_CATALOGO);
      o.chamada = lendo && !vez;
      if (o.chamada) vez = { fim, grade };
      const b = botaoDaOrdem(o.dono);
      if (b) b.classList.toggle('is-lendo', lendo || (o.tela === '/desejos' && likesDosDesejos.lendo));
    }
    chamarMais(vez && vez.fim, vez && vez.grade);
    if (!ordens.size) { clearInterval(relogioDaOrdem); relogioDaOrdem = null; }
  };
  const ligarLista = (dono, mediana = false) => {
    ordens.set(dono, { dono, mediana, tela: telaDaOrdem(), inverso: false, quantas: -1, paradas: 0, chamada: false });
    if (NOS_DESEJOS.test(location.pathname)) lerLikesDosDesejos();
    if (!relogioDaOrdem) relogioDaOrdem = setInterval(baterOrdem, INTERVALO_ORDEM);
    baterOrdem();
    examinarOrdem();
    if (dono === 'tela') vigiarGirar();
  };
  const desligarLista = (dono) => {
    const { grade } = partesDaLista(dono), b = botaoDaOrdem(dono);
    ordens.delete(dono);
    if (dono === 'tela') vigiarGirar();
    if (grade) grade.removeAttribute('data-clk-mediana');
    if (grade) for (const el of grade.children) { el.style.order = ''; etiquetar(el, ''); }
    if (b) b.classList.remove('is-lendo');
    if (relogioDaOrdem) baterOrdem(); // passa a vez, ou para o relógio
    examinarOrdem();
  };
  function desligarTudo() {
    clearInterval(relogioDaOrdem);
    relogioDaOrdem = null;
    for (const dono of [...ordens.keys()]) desligarLista(dono);
    chamarMais(null);
  }
  // Contraste entre a cor do tema e o fundo da barra (conta da WCAG; abaixo de 3 um ícone fica difícil de ver).
  let tela1px = null;
  const luzDaCor = (cor, porCima) => { // porCima: a capa da coleção, que o jogo mistura a 20% com o fundo
    tela1px = tela1px || Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    for (const [c, alfa] of [['#000', 1], [cor, 1], [porCima, 0.2]]) {
      if (!c) continue;
      tela1px.globalAlpha = alfa;
      tela1px.fillStyle = c;
      tela1px.fillRect(0, 0, 1, 1);
    }
    const [r, g, b] = [...tela1px.getImageData(0, 0, 1, 1).data].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const corDoIcone = () => {
    for (const b of document.querySelectorAll('.lista-acoes__modo > .clk-ordem, .clk-ordens > span')) {
      const cs = getComputedStyle(b), cor = (n) => cs.getPropertyValue(n).trim();
      const capa = b.closest('.obra--capa') ? cor('--capa') : '';
      const [clara, escura] = [luzDaCor(cor('--marca')), luzDaCor(cor('--painel'), capa)].sort((x, y) => y - x);
      b.classList.toggle('com-fundo', (clara + 0.05) / (escura + 0.05) < 3);
    }
  };
  // trocar de tema ou de cor mexe no <html>
  new MutationObserver(() => setTimeout(corDoIcone, 100)).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-tema', 'data-natal', 'style'],
  });
  const ligarOrdem = (barra, mediana) => {
    if (NO_CATALOGO.test(location.pathname)) { ligarLista('tela'); return; }
    // separadas por obra não há uma lista só para ordenar: passa antes para a ordem do coração do jogo
    if (!gradeDaOrdem() || barra.querySelector('button[aria-pressed="true"][title*="por obra" i], .lista-acoes__duplo')) {
      const coracao = [...barra.children].find((x) => DO_CORACAO.test(x.title));
      if (coracao) coracao.click();
    }
    ligarLista('tela', mediana);
  };
  const tirarOrdem = () => { desligarTudo(); if (historico) historico.el.close(); for (const b of document.querySelectorAll('.clk-ordem, .clk-ordens')) b.remove(); };
  // O botão da coleção fica dentro do cabeçalho dela, que já é um botão: o clique não pode chegar nele, senão ela fecha.
  const botaoDaPasta = (rotulo, icone, aoClicar) => {
    const b = document.createElement('span');
    b.setAttribute('role', 'button');
    b.tabIndex = 0;
    b.title = rotulo;
    b.setAttribute('aria-label', rotulo);
    b.innerHTML = icone;
    b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); aoClicar(); });
    for (const tipo of ['keydown', 'keyup']) b.addEventListener(tipo, (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      ev.stopPropagation();
      if (tipo === 'keydown' && !ev.repeat) aoClicar();
    });
    return b;
  };
  const examinarPastas = () => {
    if (!NA_COLECAO.test(location.pathname)) return;
    for (const dono of document.querySelectorAll('.colecoes .obra')) {
      const topo = dono.querySelector(':scope > .obra__topo'), nome = topo && topo.querySelector(':scope > .obra__nome');
      if (!nome) continue;
      let caixa = topo.querySelector(':scope > .clk-ordens');
      if (!dono.classList.contains('is-aberta')) { // fechada: some o botão, e a ordem volta quando ela abrir
        if (caixa) caixa.remove();
        continue;
      }
      if (!caixa) {
        caixa = document.createElement('span');
        caixa.className = 'clk-ordens';
        const alternar = (mediana) => { // no ligado, desliga; no outro, troca de ordem
          const o = ordens.get(dono);
          if (o) desligarLista(dono);
          if (!o || o.mediana !== mediana) ligarLista(dono, mediana);
        };
        const b = botaoDaPasta(ROTULO_PASTA, ICONE_ORDEM, () => alternar(false));
        const m = botaoDaPasta(ROTULO_PASTA_MEDIANA, ICONE_MEDIANA, () => alternar(true));
        b.classList.add('clk-ordem');
        m.classList.add('clk-ordem', 'clk-por-mediana');
        caixa.append(b, m, botaoDaPasta('Inverter a ordem', ICONE_INVERTER, () => {
          const o = ordens.get(dono);
          if (!o) return;
          o.inverso = !o.inverso;
          ordenarLista(o);
          examinarOrdem();
        }));
        nome.after(caixa);
      }
      const o = ordens.get(dono), [b, m, inverter] = caixa.children;
      b.setAttribute('aria-pressed', String(!!o && !o.mediana));
      m.setAttribute('aria-pressed', String(!!o && o.mediana));
      inverter.hidden = !o;
      inverter.setAttribute('aria-pressed', String(!!o && o.inverso));
    }
  };
  // ---------- Catálogo: quantas cartas eu tenho de cada personagem, por tipo ----------
  // Com uma obra escolhida, cada carta ganha uma bolinha por tipo que você tem dela, como na Lista de desejos, e a quantidade quando
  // são duas ou mais. O Catálogo só diz o maior nível; o resto sai de "Minhas cartas" daquela obra: 1 busca a cada 48 tipos.
  const PRAZO_DA_OBRA = 5 * 60 * 1000;
  const minhasDaObra = new Map(); // código da obra -> { em, lendo, tem: Map personagem -> Map classe -> { n, foil } }
  const codigoDaObra = new Map(); // nome da obra -> código, que vem nas cartas
  const obraDoCatalogo = () => {
    const escolhida = NO_CATALOGO.test(location.pathname) && document.querySelector('.tela > .filtros .filtros__linha > .seletor.is-escolhida:nth-child(2)');
    if (!escolhida) return '';
    const nome = escolhida.textContent.trim(), vaga = document.querySelector('.tela .grade-cartas > .vaga'), carta = vaga && cartaDaVaga(vaga);
    if (carta && carta.obraId && carta.serieNome === nome) codigoDaObra.set(nome, carta.obraId); // ao trocar de obra, as cartas da anterior ainda ficam um instante
    return codigoDaObra.get(nome) || '';
  };
  const lerMinhasDaObra = async (wid, m) => {
    m.lendo = true;
    const tem = new Map();
    try {
      for (let pag = 1, paginas = 1; pag <= paginas; pag++) {
        const d = await naFila([], () => api(`/me/cards?group_by=character&page=${pag}&per_page=48&work_id=${encodeURIComponent(wid)}`), { precisa: () => obraDoCatalogo() === wid, nota: () => 9 });
        if (!d || !Array.isArray(d.slots)) throw new Error('cartinha-likes: suas cartas da obra não vieram'); // mudou de obra na espera
        for (const s of d.slots) {
          const rara = Object.values(RARAS).find((x) => x[0] === s.finish), classe = rara ? rara[1] : s.level;
          if (!classe) continue;
          if (!tem.has(s.character_id)) tem.set(s.character_id, new Map());
          const tipos = tem.get(s.character_id), t = tipos.get(classe) || { n: 0, foil: 0 };
          t.n += s.count || 1;
          if (s.foil) t.foil += s.count || 1;
          tipos.set(classe, t);
        }
        paginas = d.total_pages || 1;
      }
      m.tem = tem;
      m.em = Date.now();
    } catch (e) {
      console.warn(e);
      m.em = Date.now() - PRAZO_DA_OBRA + 15000; // tenta de novo em 15 s
    }
    m.lendo = false;
    agendar();
  };
  const tirarMinhas = () => { for (const x of document.querySelectorAll('.clk-minhas')) x.remove(); };
  const examinarMinhasDaObra = () => {
    const wid = obraDoCatalogo();
    if (!wid) { tirarMinhas(); return; }
    if (!minhasDaObra.has(wid)) minhasDaObra.set(wid, { em: 0, lendo: false, tem: null });
    const m = minhasDaObra.get(wid);
    if (!m.lendo && !document.hidden && Date.now() - m.em > PRAZO_DA_OBRA) lerMinhasDaObra(wid, m);
    const ordem = [...ROMANOS.keys()].map((i) => i + 1).reverse().concat(Object.values(RARAS).map((x) => x[1])); // do maior nível ao menor, depois as raridades
    for (const vaga of document.querySelectorAll('.tela .grade-cartas > .vaga')) {
      let el = vaga.querySelector(':scope > .clk-minhas');
      const carta = cartaDaVaga(vaga), tipos = m.tem && carta && m.tem.get(carta.characterId);
      if (!tipos) { if (el) el.remove(); continue; }
      const lista = ordem.filter((c) => tipos.has(c)).map((c) => [c, tipos.get(c)]);
      const sinal = lista.map(([c, t]) => `${c}:${t.n}:${t.foil}`).join();
      if (el && el.dataset.tipos === sinal) continue;
      if (!el) {
        el = document.createElement('span');
        el.className = 'clk-minhas';
        el.addEventListener('click', () => vaga.querySelector('.vaga__abrir')?.click()); // é como clicar na carta
        vaga.append(el);
      }
      el.dataset.tipos = sinal;
      el.innerHTML = lista.map(([c, t]) => {
        const nome = typeof c === 'number' ? 'Nível ' + ROMANOS[c - 1] : Object.keys(RARAS).find((x) => RARAS[x][1] === c);
        return `<span title="Você tem ${plural(t.n, 'carta', 'cartas')}: ${nome}${t.foil ? ` (${num(t.foil)} foil)` : ''}">${t.n > 1 ? `<b>${num(t.n)}×</b>` : ''}<i class="ficha__ponto tcg-lvl-${c}">${typeof c === 'number' ? ROMANOS[c - 1] : ''}</i></span>`;
      }).join('');
    }
  };
  // ---------- Catálogo: quais eu já tenho e quais faltam numa raridade ----------
  // Com uma obra e uma raridade especial escolhidas (Natal, Holográfica...), "Só os que me faltam" do jogo mostra apenas quem você não
  // tem em versão nenhuma. Estes dois botões olham só a raridade: cada carta do Catálogo já vem dizendo se você tem o personagem
  // nela (hasNat, hasHolo...), então nada é buscado para isso. Ligados, fazem o jogo carregar o resto da obra, como a ordem por corações.
  let filtroRaras = ''; // '', 'tenho' ou 'faltam'
  let relogioDasRaras = null;
  const raraDoCatalogo = () => { // a ficha ligada, se há uma obra escolhida: { caixa, nome, campo }
    const caixa = NO_CATALOGO.test(location.pathname) && document.querySelector('.tela > .filtros__fichas');
    const obra = caixa && document.querySelector('.tela > .filtros .filtros__linha > .seletor.is-escolhida:nth-child(2)');
    const ficha = obra && caixa.querySelector('.ficha[aria-pressed="true"]:not(.clk-da-rara, .clk-acesas)');
    const nome = ficha ? ficha.textContent.replace(/[\d.]+\s*$/, '').trim() : '';
    if (!RARAS[nome]) return null;
    const chaveDela = RARAS[nome][1];
    return { caixa: ficha.parentElement, nome, campo: 'has' + chaveDela[0].toUpperCase() + chaveDela.slice(1) };
  };
  const tipoDoCatalogo = () => { // o tipo escolhido (nível ou raridade; Foil não tem moldura própria), com ou sem obra: { nome }
    const ficha = NO_CATALOGO.test(location.pathname) && document.querySelector('.tela > .filtros__fichas .ficha[aria-pressed="true"]:not(.clk-da-rara, .clk-acesas)');
    const nome = ficha ? ficha.textContent.replace(/[\d.]+\s*$/, '').trim() : '';
    return RARAS[nome] || ROMANOS.some((x) => nome === 'Nível ' + x) ? { nome } : null;
  };
  // Com um tipo escolhido, cada carta aparece na moldura dele: uma cópia entra no lugar dela, só quando chega perto da tela.
  // A foto daquela raridade já veio com o Catálogo.
  const naRara = new IntersectionObserver((itens) => {
    const r = raraDosDesejos() || tipoDoCatalogo();
    for (const { target: vaga, isIntersecting } of itens) {
      if (!isIntersecting) continue;
      naRara.unobserve(vaga);
      const original = vaga.querySelector(':scope > .vaga__abrir > .carta:not(.clk-na-rara)'), carta = cartaDaVaga(vaga);
      if (!r || !original || !carta || (vaga.parentElement.hasAttribute('data-clk-so-raras') && !vaga.hasAttribute('data-clk-fica'))) continue;
      const copia = noEstilo(original, r.nome, true, false, fotosPorPersonagem.get(carta.characterId));
      tirarDaRara(vaga);
      if (!copia) continue;
      copia.classList.add('clk-na-rara');
      copia.dataset.rara = r.nome;
      original.parentElement.append(copia);
    }
  }, { rootMargin: '600px' });
  const tirarDaRara = (vaga) => { for (const x of vaga.querySelectorAll('.clk-na-rara')) x.remove(); };
  const tirarRaras = () => {
    filtroRaras = '';
    comResto = null;
    naRara.disconnect();
    for (const x of document.querySelectorAll('.clk-na-rara')) x.remove();
    if (relogioDasRaras) { clearInterval(relogioDasRaras); relogioDasRaras = null; if (!ordens.has('tela')) chamarMais(null); }
    for (const b of document.querySelectorAll('.clk-da-rara')) b.remove();
    for (const g of document.querySelectorAll('[data-clk-so-raras]')) g.removeAttribute('data-clk-so-raras');
  };
  const totalDoCatalogo = () => { // "Você tem 33 de 44 personagens" ou "Faltam 11 personagens"
    const topo = (document.querySelector('.tela > .tela__topo') || {}).textContent || '';
    const m = topo.match(/ de ([\d.]+) personage/) || topo.match(/Faltam? ([\d.]+) personage/);
    return m ? Number(m[1].replace(/\D/g, '')) : 0;
  };
  // As que ninguém tem ainda: com a raridade ligada, o jogo só lista quem alguém já tem nela. Em "Faltam", o resto da obra entra no fim da
  // última página, na memória em que o jogo guarda as páginas do Catálogo (api._catalogo, um Map de pedido -> página). A obra que cabe
  // numa página já está lá desde que foi aberta; a maior, o script lê de 60 em 60.
  let consultaRara = null; // o último pedido do jogo com raridade: { base (a obra, sem a raridade), pag }
  let inteira = { base: '', cartas: [], lidas: 0, quantas: 0, total: 0, lendo: false, falhouEm: 0 }; // a obra toda
  let apiDoCatalogo = null, comResto = null; // comResto: a última página entregue com o resto, para não refazer à toa
  const lerConsulta = (pedido) => {
    const u = new URLSearchParams(String(pedido).split('|')[0]), pag = Number(u.get('page')) || 1;
    if (!u.get('work_id') || !u.get('obtained') || !Object.values(RARAS).some((x) => x[0] === u.get('owned_as'))) return null;
    if (u.get('unlocked') || u.get('friends_have') || u.get('foil')) return null; // nesses filtros, só entra quem alguém tem
    const rara = u.get('owned_as');
    for (const nome of ['obtained', 'owned_as', 'page', 'per_page']) u.delete(nome);
    return { base: u.toString(), pag, rara };
  };
  const vigiarCatalogo = (mapa) => {
    const ler = (pedido) => {
      const p = Map.prototype.get.call(mapa, pedido); // pode ser uma já com o resto, que o jogo regravou
      return p && p.items && p.items.some((c) => c.clkNinguem) ? { ...p, items: p.items.filter((c) => !c.clkNinguem) } : p;
    };
    mapa.get = (pedido) => {
      const p = ler(pedido);
      try {
        const q = lerConsulta(pedido);
        if (!q) return p;
        consultaRara = q;
        if (comResto && (comResto.rara !== q.rara || comResto.base !== q.base)) comResto = null; // era de outra raridade ou obra
        if (filtroRaras !== 'faltam' || inteira.base !== q.base || !inteira.cartas.length) return p;
        if (!p || !p.items || p.carregando || q.pag !== (p.totalPages || 1)) return p;
        const sinal = [pedido, p.em, !!p.renovando, inteira.base, inteira.lidas].join(' ');
        if (comResto && comResto.sinal === sinal) return comResto.p;
        const temDono = new Set(p.items.map((c) => c.characterId));
        for (let i = 1; i < q.pag; i++) for (const c of (ler(String(pedido).replace(/([?&]|^)page=\d+/, '$1page=' + i)) || {}).items || []) temDono.add(c.characterId);
        const resto = inteira.cartas.filter((c) => !temDono.has(c.characterId)).map((c) => ({ ...c, donos: 0, clkNinguem: true }));
        comResto = { sinal, rara: q.rara, base: q.base, ids: new Set(resto.map((c) => c.characterId)), p: { ...p, items: [...p.items, ...resto] } };
        return comResto.p;
      } catch (e) { console.warn(e); return p; }
    };
  };
  // O objeto do jogo com a memória do Catálogo: alguma peça da tela o guarda. Procurado uma vez só.
  const acharApi = () => {
    if (apiDoCatalogo) return apiDoCatalogo;
    let f = fibraDe(document.querySelector('.tela > .filtros__fichas'));
    while (f && f.return) f = f.return;
    const serve = (v) => !!v && typeof v === 'object' && typeof v.toCatalogItem === 'function' && v._catalogo instanceof pagina.Map;
    const pilhaDeFibras = f ? [f] : [];
    for (let n = 0; pilhaDeFibras.length && n < 20000; n++) {
      const x = pilhaDeFibras.pop();
      if (x.sibling) pilhaDeFibras.push(x.sibling);
      if (x.child) pilhaDeFibras.push(x.child);
      if (typeof x.type !== 'function') continue;
      if (x.memoizedProps && serve(x.memoizedProps.api)) return apiDoCatalogo = x.memoizedProps.api;
      for (let h = x.memoizedState, i = 0; h && typeof h === 'object' && 'next' in h && i < 100; h = h.next, i++) {
        const m = h.memoizedState;
        if (!m || typeof m !== 'object') continue;
        const achada = [m, m.current, m.current && m.current.valor, ...(Array.isArray(m.deps) ? m.deps : [])].find(serve);
        if (achada) return apiDoCatalogo = achada;
      }
    }
    return null;
  };
  const refazerCatalogo = () => { // a tela pede as páginas de novo à memória, sem busca
    let x = fibraDe(document.querySelector('.tela > .filtros__fichas'));
    for (let n = 0; x && n < 25; x = x.return, n++) {
      if (typeof x.type !== 'function') continue;
      for (let h = x.memoizedState, i = 0; h && typeof h === 'object' && 'next' in h && i < 80; h = h.next, i++) {
        const m = h.queue && h.queue.lastRenderedState;
        if (m && typeof m === 'object' && typeof m.chave === 'string' && Number.isInteger(m.n)) { h.queue.dispatch({ ...m }); return; }
      }
    }
  };
  // Um passo da leitura da obra toda: uma página por vez. Sem "todas", só a primeira, que já diz o total.
  const lerInteira = (todas) => {
    const doJogo = acharApi();
    if (!doJogo || !doJogo._catalogo) return;
    if (!Object.prototype.hasOwnProperty.call(doJogo._catalogo, 'get')) { vigiarCatalogo(doJogo._catalogo); refazerCatalogo(); }
    if (!consultaRara) return;
    const { base } = consultaRara;
    if (inteira.base !== base) inteira = { base, cartas: [], lidas: 0, quantas: 0, total: 0, lendo: false, falhouEm: 0 };
    const o = inteira;
    if (o.lendo || (o.quantas && o.lidas >= o.quantas) || (!todas && o.total) || Date.now() - o.falhouEm < 10000) return;
    const chegou = () => { if (inteira !== o) return; if (filtroRaras === 'faltam') refazerCatalogo(); agendar(); };
    if (!o.lidas) {
      const aberta = doJogo._catalogo.get(base + '&page=1&per_page=48');
      if (aberta && aberta.items && !aberta.carregando && aberta.total) {
        o.total = aberta.total;
        if ((aberta.totalPages || 1) === 1) Object.assign(o, { cartas: aberta.items, lidas: 1, quantas: 1 });
        chegou();
        return;
      }
    }
    o.lendo = true;
    naFila([], () => api(`/catalog?${base}&page=${o.lidas + 1}&per_page=60`), { precisa: () => inteira === o && !!raraDoCatalogo(), nota: () => 9 }).then((d) => {
      if (d === 'pulado') return;
      o.cartas = [...o.cartas, ...(d.entries || []).map((e) => doJogo.toCatalogItem(e))];
      o.total = d.total || 0;
      o.quantas = d.total_pages || 1;
      o.lidas++;
    }).catch((e) => { console.warn(e); o.falhouEm = Date.now(); }).finally(() => { o.lendo = false; chegou(); });
  };
  const totalDaInteira = () => consultaRara && inteira.base === consultaRara.base ? inteira.total : 0;
  // Traz o resto da obra, uma página a cada INTERVALO_ORDEM. Com a ordem por corações ligada, é ela que faz isso.
  const baterRaras = () => {
    if (desligadaAqui() || !raraDoCatalogo()) { tirarRaras(); return; }
    if (document.hidden) return;
    const { grade, fim } = partesDaLista('tela'), total = totalDoCatalogo();
    const chegaram = !!total && !!grade && grade.querySelectorAll(':scope > .vaga').length >= total;
    if (chegaram && filtroRaras === 'faltam') lerInteira(true);
    if (ordens.has('tela')) return;
    const lendo = grade && fim && !chegaram
      && pausaAte() <= Date.now() && vagasNoMinuto() > 0; // minuto cheio: tenta na batida seguinte
    chamarMais(lendo ? fim : null, grade);
  };
  const examinarRaras = () => {
    const r = raraDoCatalogo();
    if (!r) { if (filtroRaras || document.querySelector('.clk-da-rara')) tirarRaras(); return; }
    let botoes = [...r.caixa.querySelectorAll(':scope > .clk-da-rara')];
    if (!botoes.length) {
      botoes = ['tenho', 'faltam'].map((qual) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ficha clk-da-rara';
        b.append(document.createElement('span'), document.createElement('b'));
        b.addEventListener('click', () => {
          filtroRaras = filtroRaras === qual ? '' : qual;
          clearInterval(relogioDasRaras);
          relogioDasRaras = filtroRaras ? setInterval(baterRaras, INTERVALO_ORDEM) : null;
          if (filtroRaras) baterRaras(); else if (!ordens.has('tela')) chamarMais(null);
          refazerCatalogo(); // as que ninguém tem entram ou saem
          examinarRaras();
          examinarMolduras();
        });
        return b;
      });
    }
    if (r.caixa.lastElementChild !== botoes[1]) r.caixa.append(...botoes); // as fichas do jogo mudam; as nossas ficam no fim
    const { grade } = partesDaLista('tela'), vagas = grade ? [...grade.querySelectorAll(':scope > .vaga')] : [];
    const conta = { tenho: 0, faltam: 0 };
    for (const vaga of vagas) {
      const carta = cartaDaVaga(vaga);
      if (!carta) continue;
      const qual = carta[r.campo] ? 'tenho' : 'faltam';
      conta[qual]++;
      vaga.toggleAttribute('data-clk-fica', qual === filtroRaras);
      vaga.toggleAttribute('data-clk-ninguem', filtroRaras === 'faltam' && !!comResto && comResto.ids.has(carta.characterId));
    }
    if (grade) grade.toggleAttribute('data-clk-so-raras', !!filtroRaras);
    lerInteira(false);
    // O número só aparece com a lista do jogo inteira na tela: antes disso seria menor que o certo.
    const total = totalDoCatalogo();
    const completa = total > 0 && conta.tenho + conta.faltam >= total;
    if (totalDaInteira()) conta.faltam = totalDaInteira() - conta.tenho; // com as que ninguém tem, mesmo antes de elas entrarem
    botoes.forEach((b, i) => {
      const qual = i ? 'faltam' : 'tenho', texto = `${i ? 'Faltam' : 'Já tenho'} em ${r.nome}`, n = completa ? num(conta[qual]) : '';
      const [rotulo, numero] = b.children;
      if (rotulo.textContent !== texto) rotulo.textContent = texto;
      if (numero.textContent !== n) numero.textContent = n;
      b.title = i ? `Só os personagens que você ainda não tem em ${r.nome}, mesmo que tenha em outra versão. No fim, os que ninguém tem ainda` : `Só os personagens que você já tem em ${r.nome}`;
      b.setAttribute('aria-pressed', String(filtroRaras === qual));
    });
  };
  // A moldura do tipo escolhido em cada carta do Catálogo; as escondidas por "Já tenho" e "Faltam" ficam sem.
  const examinarMolduras = () => {
    if (!NO_CATALOGO.test(location.pathname)) return;
    const tipo = tipoDoCatalogo();
    if (!tipo && !document.querySelector('.clk-na-rara')) return;
    const { grade } = partesDaLista('tela');
    for (const vaga of grade ? grade.querySelectorAll(':scope > .vaga') : []) {
      const copia = vaga.querySelector('.clk-na-rara');
      if (!tipo || (filtroRaras && !vaga.hasAttribute('data-clk-fica'))) { naRara.unobserve(vaga); if (copia) copia.remove(); }
      else if (!copia || copia.dataset.rara !== tipo.nome) naRara.observe(vaga);
    }
  };
  // O jogo deixa cinza as cartas que você não tem. O botão no canto das fichas mostra todas com cor; a escolha fica guardada.
  const cartasAcesas = () => gmLer('cartasAcesas', false) === true;
  const tirarAcesas = () => {
    for (const x of document.querySelectorAll('.clk-acesas')) x.remove();
    for (const x of document.querySelectorAll('[data-clk-acesas]')) x.removeAttribute('data-clk-acesas');
  };
  const examinarAcesas = () => {
    const caixa = NO_CATALOGO.test(location.pathname) && document.querySelector('.tela > .filtros__fichas');
    const grades = caixa ? document.querySelectorAll('.tela > .grade-cartas') : [];
    if (!grades.length) { tirarAcesas(); return; }
    let b = caixa.querySelector(':scope > .clk-acesas');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'ficha clk-acesas';
      b.innerHTML = ICONE_OLHO + 'Sem apagar';
      b.title = 'Mostrar com cor também as cartas que você não tem';
      b.addEventListener('click', () => { gmGravar('cartasAcesas', !cartasAcesas()); examinarAcesas(); });
      caixa.prepend(b); // vai para o canto pelo CSS: no fim da fila, disputaria o lugar com "Já tenho" e "Faltam"
    }
    const ligado = cartasAcesas();
    if (b.getAttribute('aria-pressed') !== String(ligado)) b.setAttribute('aria-pressed', String(ligado));
    for (const g of grades) if (g.hasAttribute('data-clk-acesas') !== ligado) g.toggleAttribute('data-clk-acesas', ligado);
  };
  // Trocar de ficha pode não pôr carta nova na tela: confere depois do clique também.
  document.addEventListener('click', (ev) => { if (ev.target.closest && ev.target.closest('.filtros__fichas')) agendar(); }, true);
  // ---------- Lista de desejos: o que você já tem ----------
  // Em cada carta que você tem, uma bolinha por tipo (o maior nível e as raridades), as mesmas dos filtros do jogo. E um botão de olho que
  // apaga um pouco essas cartas; a escolha fica guardada. O jogo já manda tudo isso na lista: nenhuma busca.
  const CAMPOS_RARAS = { shard: 'hasShard', holo: 'hasHolo', lent: 'hasLent', pix: 'hasPix', inv: 'hasInv', prism: 'hasPrism', hal: 'hasHal', nat: 'hasNat' };
  const meuNivel = (carta) => { // 0: você não tem carta de nível dela
    if (!carta || !carta.owned) return 0;
    if (meusNiveis.has(carta.characterId)) return meusNiveis.get(carta.characterId) || 0;
    return carta.level > 1 || !Object.values(CAMPOS_RARAS).some((x) => carta[x]) ? carta.level : 0;
  };
  const porMeusTipos = (vaga, carta) => {
    let el = vaga.querySelector(':scope > .clk-meus-tipos');
    const raras = carta && carta.owned ? Object.entries(RARAS).filter(([, x]) => carta[CAMPOS_RARAS[x[1]]]).map(([nome, x]) => [x[1], nome, '']) : [];
    const nivel = meuNivel(carta);
    const tipos = [...(nivel ? [[nivel, 'Nível ' + ROMANOS[nivel - 1], ROMANOS[nivel - 1]]] : []), ...raras];
    if (!tipos.length) { if (el) el.remove(); return; }
    const sinal = tipos.map((x) => x[0]).join();
    if (el && el.dataset.tipos === sinal) return;
    if (!el) {
      el = document.createElement('span');
      el.className = 'clk-meus-tipos';
      el.addEventListener('click', () => vaga.querySelector('.vaga__abrir')?.click()); // é como clicar na carta
      vaga.append(el);
    }
    el.dataset.tipos = sinal;
    el.innerHTML = tipos.map(([classe, nome, texto]) => `<i class="ficha__ponto tcg-lvl-${classe}" title="Você tem: ${nome}">${texto}</i>`).join('');
  };
  const ICONE_OLHO = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
    + '<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  // Os filtros de raridade do Catálogo, só para os seus desejados: ficam os que alguém tem naquela raridade, com a moldura dela e com
  // quantas pessoas a têm. O site responde de 60 em 60 (3 a 5 buscas para uns 260 desejados), guardado por PRAZO_DESEJOS_RARA.
  const PRAZO_DESEJOS_RARA = 5 * 60 * 1000;
  const fichasDosDesejos = () => [...ROMANOS.map((r, i) => ['Nível ' + r, 'n' + (i + 1), i + 1]),
    ...['Holográfica', 'Lenticular', 'Estilhaçada', 'Pixelada', 'Finalização corrompida', 'Prismática', 'Halloween', 'Natal'].map((nome) => [nome, RARAS[nome][0], RARAS[nome][1]])];
  let raraEscolhida = null; // { nome, recorte, classe, donos: Map personagem -> quantas pessoas, paginas, lidas, em }
  const raraDosDesejos = () => telaAtual() === '/desejos' ? raraEscolhida : null;
  const lerDesejosDaRara = async (o) => {
    if (o.lendo) return;
    o.lendo = true;
    try {
      while (raraDosDesejos() === o && (!o.paginas || o.lidas < o.paginas)) {
        const busca = new URLSearchParams({ wished: 'true', obtained: 'true', owned_as: o.recorte, page: o.lidas + 1, per_page: 60 });
        const d = await naFila([], () => api('/catalog?' + busca), { precisa: () => raraDosDesejos() === o, nota: () => 9 });
        if (d === 'pulado') break;
        guardarFotos(d);
        for (const e of d.entries || []) o.donos.set(e.character_id, e.owners || 0);
        o.paginas = d.total_pages || 1;
        o.lidas++;
        o.em = Date.now();
        examinarOlho();
      }
    } catch (e) {
      console.warn(e);
      setTimeout(() => { if (raraDosDesejos() === o) lerDesejosDaRara(o); }, 10000);
    } finally { o.lendo = false; }
  };
  const escolherRara = (nome, recorte, classe) => {
    if (raraEscolhida && raraEscolhida.nome === nome) raraEscolhida = null;
    else {
      let o = desejosPorRara.get(recorte);
      if (!o || (o.lidas && Date.now() - o.em > PRAZO_DESEJOS_RARA)) desejosPorRara.set(recorte, o = { nome, recorte, classe, donos: new Map(), paginas: 0, lidas: 0, em: 0, lendo: false });
      raraEscolhida = o;
      lerDesejosDaRara(o);
    }
    examinarOlho();
  };
  const porFichasDeRara = (lugar) => {
    const acoes = lugar.closest('.lista-acoes');
    let caixa = acoes.parentElement.querySelector(':scope > .clk-raras-desejos');
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.className = 'filtros__fichas clk-raras-desejos';
      for (const [nome, recorte, classe] of fichasDosDesejos()) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ficha';
        b.dataset.nome = nome;
        b.title = `Só os desejados que alguém tem em ${nome}`;
        b.innerHTML = `<i class="ficha__ponto tcg-lvl-${classe}"></i><span>${nome}</span><span class="ficha__conta"></span>`;
        b.addEventListener('click', () => escolherRara(nome, recorte, classe));
        caixa.append(b);
      }
      acoes.after(caixa);
    }
    const o = raraEscolhida;
    for (const b of caixa.children) {
      const ligada = !!o && b.dataset.nome === o.nome;
      b.setAttribute('aria-pressed', String(ligada));
      const conta = !ligada ? '' : o.paginas && o.lidas >= o.paginas ? num([...document.querySelectorAll('.tela .grade-cartas > .vaga[data-clk-fica]:not([data-clk-e-minha])')].length) : '…';
      if (b.lastElementChild.textContent !== conta) b.lastElementChild.textContent = conta;
    }
  };
  // Uma carta da lista com a raridade escolhida: fica ou some, ganha a moldura e o número de quem a tem.
  const porNaRara = (vaga, carta) => {
    const o = raraEscolhida && raraEscolhida.lidas ? raraEscolhida : null, fica = !!o && !!carta && o.donos.has(carta.characterId);
    vaga.toggleAttribute('data-clk-fica', fica);
    const donos = vaga.querySelector(':scope > .vaga__canto--donos'), copia = vaga.querySelector('.clk-na-rara');
    if (donos) { if (fica) donos.dataset.clkDonos = num(o.donos.get(carta.characterId)); else delete donos.dataset.clkDonos; }
    if (!fica) { naRara.unobserve(vaga); if (copia) copia.remove(); } else if (!copia || copia.dataset.rara !== o.nome) naRara.observe(vaga);
  };
  const jaTenho = (carta) => { // com uma raridade escolhida, vale ter naquela raridade
    if (!carta || !carta.owned) return false;
    if (!raraEscolhida) return true;
    const { classe } = raraEscolhida;
    return typeof classe === 'number' ? meuNivel(carta) === classe : !!carta[CAMPOS_RARAS[classe]];
  };
  let soOsQueFaltam = false; // como as fichas de raridade: vale enquanto a Lista de desejos está aberta
  const ICONE_FALTAM = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" stroke-dasharray="3.200 3.200"></circle></svg>';
  const apagarOsQueTenho = () => gmLer('apagarOsQueTenho', false) === true;
  const tirarOlho = () => {
    for (const e of document.querySelectorAll('.clk-olho, .clk-so-faltam, .clk-meus-tipos, .clk-raras-desejos')) e.remove();
    soOsQueFaltam = false;
    for (const nome of ['data-clk-so-faltam', 'data-clk-e-minha']) for (const e of document.querySelectorAll(`[${nome}]`)) e.removeAttribute(nome);
    if (raraEscolhida) {
      raraEscolhida = null;
      for (const e of document.querySelectorAll('.clk-na-rara')) e.remove();
      for (const e of document.querySelectorAll('[data-clk-donos]')) delete e.dataset.clkDonos;
      for (const e of document.querySelectorAll('[data-clk-so-raras]')) e.removeAttribute('data-clk-so-raras');
    }
    for (const e of document.querySelectorAll('[data-clk-tenho]')) e.removeAttribute('data-clk-tenho');
  };
  const examinarOlho = () => {
    const lugar = telaAtual() === '/desejos' && document.querySelector('.tela .lista-acoes .lista-acoes__meio');
    if (!lugar) { if (raraEscolhida || soOsQueFaltam || document.querySelector('.clk-olho, .clk-meus-tipos, [data-clk-tenho]')) tirarOlho(); return; }
    let b = lugar.querySelector(':scope > .clk-olho');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'ficha ficha--icone clk-olho';
      b.innerHTML = ICONE_OLHO;
      b.addEventListener('click', () => { gmGravar('apagarOsQueTenho', !apagarOsQueTenho()); examinarOlho(); });
      lugar.prepend(b);
    }
    let f = lugar.querySelector(':scope > .clk-so-faltam');
    if (!f) {
      f = document.createElement('button');
      f.type = 'button';
      f.className = 'ficha clk-so-faltam';
      f.innerHTML = ICONE_FALTAM + '<span class="so-largo">Só os que me faltam</span><span class="so-estreito">Me faltam</span>';
      f.addEventListener('click', () => { soOsQueFaltam = !soOsQueFaltam; examinarOlho(); });
      b.after(f);
    }
    f.setAttribute('aria-pressed', String(soOsQueFaltam));
    f.title = raraEscolhida ? `Só os que você ainda não tem em ${raraEscolhida.nome}, mesmo que tenha em outra versão` : 'Só os personagens que você ainda não tem';
    const ligado = apagarOsQueTenho();
    b.setAttribute('aria-pressed', String(ligado));
    b.title = ligado ? 'Mostrar normalmente os que você já tem' : 'Apagar um pouco os que você já tem';
    b.setAttribute('aria-label', 'Apagar um pouco os que você já tem');
    for (const vaga of document.querySelectorAll('.tela .grade-cartas > .vaga')) {
      const carta = cartaDaVaga(vaga);
      porMeusTipos(vaga, carta);
      porNaRara(vaga, carta);
      vaga.toggleAttribute('data-clk-tenho', ligado && jaTenho(carta));
      vaga.toggleAttribute('data-clk-e-minha', soOsQueFaltam && jaTenho(carta));
    }
    for (const g of document.querySelectorAll('.tela .grade-cartas')) g.toggleAttribute('data-clk-so-faltam', soOsQueFaltam);
    for (const g of document.querySelectorAll('.tela .grade-cartas')) g.toggleAttribute('data-clk-so-raras', !!raraEscolhida && raraEscolhida.lidas > 0);
    porFichasDeRara(lugar);
  };
  // Clicar no botão ligado desliga; clicar no outro troca de ordem.
  const alternarOrdem = (mediana) => {
    const o = ordens.get('tela');
    if (o) desligarLista('tela');
    if (!o || o.mediana !== mediana) ligarOrdem(barraDaOrdem(), mediana);
  };
  const examinarOrdem = () => {
    examinarPastas();
    corDoIcone();
    const barra = barraDaOrdem();
    if (!barra) { ordenarCartas(); return; }
    const noCatalogo = NO_CATALOGO.test(location.pathname);
    let b = barra.querySelector('.clk-ordem:not(.clk-por-mediana)');
    if (!b && noCatalogo) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'ficha ficha--icone clk-ordem';
      b.title = `${ROTULO_PASTA} (vale para as primeiras ${num(MAXIMO_CATALOGO)} cartas da lista)`;
      b.setAttribute('aria-label', ROTULO_PASTA);
      b.innerHTML = ICONE_ORDEM; // só o ícone, como na Coleção: com texto, empurra o "Limpar" para outra linha
      b.addEventListener('click', () => { if (ordens.has('tela')) desligarLista('tela'); else ligarOrdem(); });
    }
    if (noCatalogo) {
      if (b !== barra.lastElementChild) barra.append(b); // os do jogo aparecem e somem; o nosso fica no fim
      b.hidden = !gradeDaOrdem() && !ordens.has('tela'); // sem busca nem obra escolhida não há o que ordenar
    } else if (!b) {
      const coracao = [...barra.children].find((x) => DO_CORACAO.test(x.title));
      if (!coracao) return;
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'clk-ordem';
      b.title = ROTULO_ORDEM;
      b.setAttribute('aria-label', ROTULO_ORDEM);
      b.innerHTML = ICONE_ORDEM;
      b.addEventListener('click', () => alternarOrdem(false));
      coracao.after(b);
    }
    const daTela = ordens.get('tela');
    b.setAttribute('aria-pressed', String(!!daTela && !daTela.mediana));
    if (NA_COLECAO.test(location.pathname)) {
      let m = barra.querySelector('.clk-por-mediana');
      if (!m) {
        m = document.createElement('button');
        m.type = 'button';
        m.className = 'clk-ordem clk-por-mediana';
        m.title = ROTULO_MEDIANA;
        m.setAttribute('aria-label', ROTULO_MEDIANA);
        m.innerHTML = ICONE_MEDIANA;
        m.addEventListener('click', () => alternarOrdem(true));
        b.after(m);
      }
      m.setAttribute('aria-pressed', String(!!daTela && daTela.mediana));
    }
    corDoIcone();
    ordenarCartas();
  };
  // Escolher outra ordem do jogo desliga a nossa; inverter reordena na hora.
  document.addEventListener('click', (ev) => {
    const b = ordens.has('tela') && ev.target.closest && ev.target.closest('.lista-acoes__modo > button');
    if (!b || b.matches('.clk-ordem') || b.closest('.modal')) return;
    if (b.matches('.lista-acoes__inverter')) setTimeout(ordenarCartas, 50); else desligarLista('tela');
  }, true);

  // ---------- propostas em aberto das cartas escolhidas ----------
  // Painel à direita da janela de troca, da "Quem quer" e da carta aberta. As trocas rápidas (counter_only) ficam de fora: são só um
  // pedido, ninguém ofereceu carta. 1 busca por janela aberta, na primeira carta escolhida.
  const LARGURA_ABERTAS = 360, MINIMO_ABERTAS = 240, FOLGA_ABERTAS = 16;
  const MINIMO_MEDIANAS = 200, ALTURA_MEDIANAS = .44; // da altura da janela
  const MINIMO_LADO = 110; // a carta de "Quem quer"
  const abertas = new WeakMap(); // .modal__caixa -> { trocas, buscando, falhouEm, el, desenho, caixas }

  // O código da cópia é a "key" que o React do jogo dá ao botão. Se não der para ler, vale a foto.
  const codigoDaCopia = (el) => {
    const nome = Object.keys(el).find((n) => n.startsWith('__reactFiber$'));
    const codigo = nome && el[nome] && el[nome].key;
    return /^[0-9a-f-]{36}$/i.test(codigo || '') ? codigo : null;
  };
  const arquivoDe = (url) => { try { return new URL(url, location.href).pathname; } catch { return null; } };
  // Com muitas cartas o jogo mostra só 7 e um "+6". A lista inteira daquele lado está guardada no React da janela:
  // é a que tem todas as cartas à vista e o tamanho certo. Se não der para achar, valem só as que estão à vista.
  const ladoInteiro = (lado, ids, total) => {
    const nome = Object.keys(lado).find((n) => n.startsWith('__reactFiber$'));
    for (let f = nome && lado[nome], n = 0; f && n < 15; f = f.return, n++) {
      if (typeof f.type === 'string') continue;
      for (const versao of [f, f.alternate]) { // o React guarda duas versões, e a do elemento pode ser a antiga
        for (let h = versao && versao.memoizedState, i = 0; h && typeof h === 'object' && 'next' in h && i < 80; h = h.next, i++) {
          const m = h.memoizedState;
          if (Object.prototype.toString.call(m) === '[object Map]' && m.size === total && ids.every((id) => m.has(id))) return m;
        }
      }
    }
    return null;
  };
  const cartasEscolhidas = (caixa) => [...caixa.querySelectorAll('.resumo-troca__lado')].slice(0, 2).flatMap((lado, i) => {
    const vistas = [...lado.querySelectorAll('.resumo-troca__carta')].map((b) => {
      const img = b.querySelector('img');
      return { id: codigoDaCopia(b), foto: img && arquivoDe(img.src), minha: i === 0 };
    });
    const mais = lado.querySelector('.resumo-troca__mais');
    const escondidas = mais ? Number((/^\s*\+\s*(\d+)/.exec(mais.textContent) || [])[1]) : 0;
    const ids = vistas.map((v) => v.id);
    const todas = escondidas && ids.every(Boolean) && ladoInteiro(lado, ids, ids.length + escondidas);
    return todas ? [...todas.keys()].map((id) => ({ id, foto: null, minha: i === 0 })) : vistas;
  });
  // ---------- mediana das cartas escolhidas ----------
  // Ao lado da janela de troca, na metade de baixo: a mediana do Leilão da versão de cada carta, e a soma de cada lado. Os números
  // são os do arquivo do dia, sem busca. Vale qualquer número de vendas, que vai escrito ao lado.
  // A foto: a que já está na tela, no resumo da troca; a das cartas escondidas no "+6" sai dos dados da carta.
  const FOTO_DA_RARA = { christmas: ['fotoNatal'], holographic: ['fotoHoloThumb', 'fotoHolo'], inverted: ['fotoCorrompidaThumb', 'fotoCorrompida'], pixel: ['fotoPixeladaThumb', 'fotoPixelada'] };
  const fotoDaCarta = (c) => (FOTO_DA_RARA[c.variant] || []).map((x) => c[x]).find(Boolean) || (c.thumbs || [])[0] || (c.images || [])[0] || '';
  const cartasDoLado = (lado) => {
    const botoes = [...lado.querySelectorAll('.resumo-troca__carta')], vistas = botoes.map(cartaDaOpcao).filter(Boolean);
    const fotos = new Map(botoes.map((x) => [cartaDaOpcao(x), x.querySelector('img')]).filter(([c, img]) => c && img).map(([c, img]) => [c.characterId + '|' + versaoNaTela(c), img.src]));
    const mais = lado.querySelector('.resumo-troca__mais');
    const escondidas = mais ? Number((/^\s*\+\s*(\d+)/.exec(mais.textContent) || [])[1]) || 0 : 0;
    if (!escondidas) return { cartas: vistas, fora: 0, fotos };
    const ids = botoes.map(codigoDaCopia), todas = ids.every(Boolean) && ladoInteiro(lado, ids, ids.length + escondidas);
    const cartas = todas ? [...todas.values()].filter((c) => c && c.characterId) : [];
    return cartas.length === ids.length + escondidas ? { cartas, fora: 0, fotos } : { cartas: vistas, fora: escondidas, fotos };
  };
  const ladoDasMedianas = (rotulo, { cartas, fora, fotos }) => {
    const el = document.createElement('section'), topo = document.createElement('h4');
    const rs = cartas.map((c) => medianas.get(c.characterId + '|' + versaoNaTela(c)));
    const semNumero = rs.filter((r) => !r).length + fora;
    topo.append(...spans(rotulo, ''));
    topo.lastChild.innerHTML = semNumero === cartas.length + fora ? '' : selinhos(rs.reduce((n, r) => n + (r ? r.mediana : 0), 0));
    el.append(topo, ...cartas.map((c, i) => {
      const linha = document.createElement('p'), r = rs[i];
      const versao = versaoNaTela(c), nivel = Number(versao.split('|')[1]), tipo = tipoDaVersao(versao), deNivel = versao.startsWith('normal|'), classe = 'tcg-lvl-' + (deNivel ? nivel : tipo);
      const foto = document.createElement('img'), raridade = document.createElement('span'), ponto = document.createElement('i');
      foto.src = fotos.get(c.characterId + '|' + versao) || fotoDaCarta(c);
      foto.alt = '';
      foto.className = classe;
      raridade.className = 'clk-raridade ' + classe;
      ponto.className = 'ficha__ponto ' + classe;
      raridade.append(ponto, ...spans(deNivel ? `Nível ${ROMANOS[nivel - 1] || nivel}${c.foil ? ' foil' : ''}` : nomeDaVersao(versao)));
      linha.append(foto, ...spans(c.nome, ''));
      linha.lastChild.before(raridade);
      linha.title = c.nome + (c.serieNome ? ' · ' + c.serieNome : '');
      linha.lastChild.innerHTML = r ? `${selinhos(r.mediana)}<small>${plural(r.n, 'venda', 'vendas')}</small>` : '<small>sem vendas</small>';
      return linha;
    }));
    if (semNumero) {
      const nota = document.createElement('small');
      nota.textContent = fora ? `A soma não conta ${plural(semNumero, 'carta', 'cartas')}` : `Sem vendas, fora da soma: ${plural(semNumero, 'carta', 'cartas')}`;
      el.append(nota);
    }
    return el;
  };
  const examinarMedianaNaTroca = () => {
    const ligada = medianaNaTroca();
    if (!ligada) { for (const el of document.querySelectorAll('.clk-medianas')) el.remove(); return; }
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      if (!caixa.querySelector('.resumo-troca')) continue;
      if (Date.now() - medianasEm > RELER_MEDIANAS) lerMedianas().then(agendar, (e) => console.warn(e));
      let el = caixa.parentElement.querySelector(':scope > .clk-medianas');
      const lados = [...caixa.querySelectorAll('.resumo-troca__lado')].slice(0, 2)
        .map((lado, i) => [i ? 'Você pede' : 'Você dá', cartasDoLado(lado)]).filter(([, l]) => l.cartas.length);
      if (!lados.length || !medianas.size) { if (el) { el.remove(); posicionarAbertas(); } continue; }
      const titulo = document.createElement('h3');
      titulo.textContent = 'Mediana no Leilão';
      titulo.title = `Últimos ${DIAS_VENDAS} dias, só leilões por selinhos`;
      const novos = [titulo, ...lados.map(([rotulo, l]) => ladoDasMedianas(rotulo, l))];
      const desenho = novos.map((x) => x.outerHTML).join('');
      if (el && el.dataset.desenho === desenho) continue;
      if (!el) {
        el = document.createElement('aside');
        el.className = 'clk-medianas';
        el.setAttribute('aria-label', 'Mediana das cartas escolhidas');
        // o fundo da janela fecha a troca ao ser clicado: o clique no painel não pode chegar nele
        for (const tipo of ['pointerdown', 'mousedown', 'click']) el.addEventListener(tipo, (ev) => ev.stopPropagation());
        caixa.parentElement.appendChild(el); // no fim, para não atrapalhar o React
        tamanhoDaJanela.observe(caixa);
      }
      const rolagem = el.scrollTop;
      el.dataset.desenho = desenho;
      el.replaceChildren(...novos);
      el.scrollTop = rolagem;
      posicionarAbertas();
    }
  };
  // ---------- saldo de likes e de selinhos ao montar a troca ----------
  // Nas linhas que o jogo já tem, sem mover nada: os likes de cada lado junto do "por janela", e o saldo (o que você pede menos o
  // que você dá) em volta das setas entre os dois lados. Tudo vem das cartas escolhidas, sem busca. Aqui cada carta é uma cópia: o
  // cardIds dela diz quantas a pessoa tem, não quantas entraram na troca.
  const tirarSaldo = () => { for (const el of document.querySelectorAll('.clk-saldo, .clk-likes-do-lado')) el.remove(); };
  // Os likes de uma carta escolhida: os mesmos da faixa dela. Às vezes o jogo abre a troca com uma carta sem número nenhum (tudo 0):
  // ali, sem a faixa ainda, não dá para saber (NaN), e a soma espera.
  const likesDaEscolhida = (c, foto) => {
    const s = stats.get(chave(foto || fotoDaCarta(c)));
    if (s && Number.isFinite(s.quer)) return s.quer;
    return c.queremPersonagem || c.querem || c.donos ? c.queremPersonagem || 0 : NaN;
  };
  let relogioDoSaldo = null;
  const examinarSaldo = () => {
    let falta = false;
    for (const resumo of document.querySelectorAll('.modal__caixa .resumo-troca')) {
      const meio = resumo.querySelector('.resumo-troca__divisoria'), lados = [...resumo.querySelectorAll('.resumo-troca__lado')].slice(0, 2);
      if (!meio || lados.length !== 2) continue;
      const por = (pai, classe, html, title) => {
        let el = pai.querySelector(`:scope > .${classe.replace(/ /g, '.')}`);
        if (!html) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement('span'); el.className = classe; pai.append(el); } // no fim, para não atrapalhar o React
        if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
        if (el.title !== title) el.title = title;
      };
      const [da, pede] = lados.map((lado) => {
        const { cartas, fora, fotos } = cartasDoLado(lado), renda = lado.querySelector('.resumo-troca__renda');
        const soma = cartas.reduce((t, c) => t + likesDaEscolhida(c, fotos.get(c.characterId + '|' + versaoNaTela(c))), 0);
        const likes = fora ? NaN : soma; // falta carta: melhor nenhum número que um errado
        if (Number.isNaN(soma)) falta = true;
        if (renda) por(renda, 'clk-likes-do-lado', Number.isFinite(likes) ? `${ICONE_QUER}<b>${num(likes)}</b>` : '', 'Likes dessas cartas, somados');
        return { n: cartas.length, likes, renda: renda ? numeroDe(renda.querySelector('.moedas')) : 0 };
      });
      const saldo = (classe, icone, nome, antes, depois) => {
        const dif = depois - antes, vale = (da.n || pede.n) && Number.isFinite(dif);
        por(meio, 'clk-saldo ' + classe, vale ? `${icone}<b${dif ? ` data-tom="${dif > 0 ? 'bom' : 'ruim'}"` : ''}>${dif > 0 ? '+' : ''}${num(dif)}</b>` : '',
          vale ? `${nome}: você dá ${num(antes)} e recebe ${num(depois)}` : '');
      };
      saldo('clk-saldo--likes', ICONE_QUER, 'Likes', da.likes, pede.likes);
      saldo('clk-saldo--renda', '<i class="moeda" aria-hidden="true"></i>', 'Selinhos por janela', da.renda, pede.renda);
    }
    clearTimeout(relogioDoSaldo);
    if (falta) relogioDoSaldo = setTimeout(agendar, 1000); // o número da faixa ainda está vindo
  };
  // Carta que vai direto para trás do "+6" só muda o número do botão, e o observador da página não vê texto mudando.
  for (const tipo of ['click', 'keyup']) {
    document.addEventListener(tipo, (ev) => {
      const caixa = ev.target.closest && ev.target.closest('.modal__caixa');
      if (caixa && caixa.querySelector('.resumo-troca, .donos__filtros')) agendar();
    }, true);
  }
  // "Quem quer" é de um personagem, não de uma cópia. O código dele está na carta que o React do jogo passou à janela;
  // na "Quem quer" de uma obra inteira não há personagem, e o painel não aparece.
  const cartaNoReact = (caixa) => {
    const nome = Object.keys(caixa).find((n) => n.startsWith('__reactFiber$'));
    for (let f = nome && caixa[nome], n = 0; f && n < 15; f = f.return, n++) {
      const p = f.memoizedProps;
      const carta = p && typeof p === 'object' && Object.values(p).find((v) => v && typeof v === 'object' && v.nome && (v.characterId || v.id));
      if (carta) return carta.obraInteira ? null : carta;
    }
    return null;
  };
  const cartaDoLado = (caixa) => /^\s*Quem (quer|tem)/.test(caixa.textContent) ? cartaNoReact(caixa) : null;
  const cartaDeQuemQuer = (caixa) => /^\s*Quem quer/.test(caixa.textContent) ? cartaNoReact(caixa) : null;
  // Com 2 perfis por linha, cada coluna anda sozinha: abrir um perfil só empurra os de baixo dele. Numa grade, a outra coluna
  // ganharia um buraco do mesmo tamanho; por isso os perfis são postos à mão, sempre na mesma coluna (1o à esquerda, 2o à direita...).
  const listasDeQuemQuer = new Set(), seguidosDaLista = new WeakSet();
  const porEstilo = (el, nome, valor) => { if (el.style.getPropertyValue(nome) !== valor) el.style.setProperty(nome, valor); };
  const arrumarColunas = (lista) => {
    const caixa = lista.closest('.modal__caixa[data-clk-larga]');
    const duas = !!caixa && getComputedStyle(lista).gridTemplateColumns.split(' ').length === 2; // janela estreita: uma coluna só
    if (!duas) {
      if (!lista.hasAttribute('data-clk-colunas')) return;
      lista.removeAttribute('data-clk-colunas');
      lista.style.removeProperty('height');
      for (const el of lista.children) { el.style.removeProperty('top'); el.style.removeProperty('left'); }
      return;
    }
    if (!lista.hasAttribute('data-clk-colunas')) lista.setAttribute('data-clk-colunas', '');
    const itens = [...lista.children], alturas = itens.map((el) => el.getBoundingClientRect().height / (lista.getBoundingClientRect().width / lista.offsetWidth || 1));
    const y = [0, 0];
    let col = 0;
    itens.forEach((el, i) => {
      if (!seguidosDaLista.has(el)) { seguidosDaLista.add(el); tamanhoDosPerfis.observe(el); }
      if (!alturas[i]) return;
      const inteiro = !el.matches('.donos__item'); // "ver mais gente": a largura toda, embaixo das duas
      if (inteiro) { y[0] = y[1] = Math.max(y[0], y[1]); col = 0; }
      porEstilo(el, 'top', y[col].toFixed(2) + 'px');
      porEstilo(el, 'left', col ? 'calc(50% + 2px)' : '0px');
      y[col] += alturas[i] + 4;
      if (inteiro) y[1] = y[0]; else col = 1 - col;
    });
    porEstilo(lista, 'height', Math.max(0, Math.max(y[0], y[1]) - 4).toFixed(2) + 'px');
  };
  const arrumarListas = () => { for (const l of listasDeQuemQuer) if (l.isConnected) arrumarColunas(l); else listasDeQuemQuer.delete(l); };
  const tamanhoDosPerfis = new ResizeObserver(arrumarListas);
  const perfisNovos = new MutationObserver(arrumarListas); // perfis que entram, saem ou mudam de ordem
  const colunasDeQuemQuer = (caixa, larga) => {
    for (const lista of caixa.querySelectorAll('.donos')) {
      if (larga && !listasDeQuemQuer.has(lista)) {
        listasDeQuemQuer.add(lista);
        tamanhoDosPerfis.observe(lista);
        perfisNovos.observe(lista, { childList: true });
      }
      if (listasDeQuemQuer.has(lista)) arrumarColunas(lista);
    }
  };
  function alargarQuemQuer() {
    const ligada = quemQuerLarga() && !desligadaAqui();
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const larga = ligada && /^\s*Quem quer/.test(caixa.textContent);
      if (caixa.hasAttribute('data-clk-larga') !== larga) caixa.toggleAttribute('data-clk-larga', larga);
      colunasDeQuemQuer(caixa, larga);
    }
  }
  const personagemDaJanela = (caixa) => {
    // Carta aberta: só as propostas em que você dá o personagem; as em que você pede ficam de fora.
    if (caixa.parentElement.matches('.detalhe')) {
      const carta = propostasNaCarta() && cartaNoReact(caixa);
      return carta && carta.characterId ? [{ cid: carta.characterId, minha: true }] : [];
    }
    const carta = cartaDeQuemQuer(caixa);
    return carta ? [{ cid: carta.characterId || carta.id, minha: true }] : [];
  };
  const ehACarta = (e, c) => (e.cid ? c.character_id === e.cid : e.id ? c.id === e.id
    : !!e.foto && [c.image, c.image_thumb, c.special_image_2, c.special_image_2_thumb].some((u) => u && arquivoDe(u) === e.foto));
  const haQuanto = (data) => {
    const min = Math.max(0, Math.floor((Date.now() - Date.parse(data)) / 60000));
    return !(min >= 1) ? 'agora' : min < 60 ? `há ${min} min` : min < 1440 ? `há ${Math.floor(min / 60)} h` : `há ${Math.floor(min / 1440)} d`;
  };
  const spans = (...textos) => textos.map((t) => { const s = document.createElement('span'); s.textContent = t; return s; });

  // Faixa de números igual à das cartas pequenas do resumo. Os números já vêm na lista de propostas: nenhuma busca a mais.
  const porFaixa = (img, c) => {
    if (typeof c.wanters_character !== 'number' || typeof c.wanters_work !== 'number') return;
    const k = chave(img.src) || '';
    const dados = { quer: c.wanters_character, obra: c.wanters_work, tem: c.owners || 0, nome: c.character_name };
    const carta = document.createElement('span'), faixa = document.createElement('span');
    const t = textoDoSelo(k, dados, true);
    carta.className = 'clk-abertas__carta';
    faixa.className = `clk-selo clk-resumo clk-${estilo}`;
    faixa.style.bottom = '0px';
    faixa.style.setProperty('--clk-f', Math.min(9.8, letraDoSelo(dados, t.semObra, 46, { resumo: true }) * 0.88).toFixed(1) + 'px');
    faixa.innerHTML = t.html;
    faixa.title = t.title;
    img.replaceWith(carta);
    carta.append(img, faixa);
  };

  // No painel, o "+8" abre todas as cartas daquele lado; "Mostrar menos" volta.
  const ladosInteiros = new Set(); // 'id da troca|rótulo' que a pessoa abriu
  const ladoAberto = (t, rotulo, cartas) => {
    const qual = t.id + '|' + rotulo, inteiro = ladosInteiros.has(qual);
    const lado = ladoDaTroca(rotulo, cartas, inteiro ? Infinity : MAX_CARTAS);
    lado.querySelectorAll('.clk-troca__cartas>img').forEach((img, i) => porFaixa(img, cartas[i]));
    lado.querySelector(':scope > strong')?.remove(); // sem o nome embaixo: ele aparece ao passar o mouse
    if (cartas.length <= MAX_CARTAS) return lado;
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.setAttribute('aria-expanded', String(inteiro));
    botao.addEventListener('click', () => {
      if (inteiro) ladosInteiros.delete(qual); else ladosInteiros.add(qual);
      const novo = ladoAberto(t, rotulo, cartas);
      lado.replaceWith(novo);
      novo.querySelector('button').focus({ preventScroll: true });
    });
    if (inteiro) {
      lado.classList.add('clk-inteiro');
      botao.className = 'clk-abertas__menos';
      botao.textContent = 'Mostrar menos';
      lado.appendChild(botao);
    } else {
      const resto = lado.querySelector('.clk-troca__cartas>b');
      botao.className = 'clk-abertas__mais';
      botao.title = 'Ver todas as cartas';
      botao.setAttribute('aria-label', `Ver todas as ${cartas.length} cartas`);
      resto.replaceWith(botao);
      botao.appendChild(resto);
    }
    return lado;
  };

  const propostaAberta = (t, escolhidas) => {
    const caixa = document.createElement('div'), topo = document.createElement('p'), lados = document.createElement('div');
    caixa.className = 'clk-abertas__proposta' + (t.minha ? ' clk-minha' : '');
    const pessoa = (t.minha ? t.receiver : t.initiator) || {};
    const [quem, quando] = spans('', haQuanto(t.moved_at || t.created_at));
    const nome = document.createElement('b');
    nome.textContent = pessoa.display_name || pessoa.nickname || 'alguém';
    if (t.minha) quem.append('Você propôs a ', nome); else quem.append(nome, ' te propôs');
    topo.append(quem, quando);
    // as cartas escolhidas vêm primeiro, para não caírem no "+3"
    const escolhida = (c, minha) => escolhidas.some((e) => e.minha === minha && ehACarta(e, c));
    const naFrente = (cs, minha) => [...cs].sort((a, b) => escolhida(b, minha) - escolhida(a, minha));
    lados.className = 'clk-troca';
    lados.append(ladoAberto(t, 'Você dá', naFrente(t.dou, true)), ladoAberto(t, 'Você recebe', naFrente(t.recebo, false)));
    caixa.append(topo, lados);
    return caixa;
  };

  // Onde a janela fica parada: ela entra subindo e crescendo, e os painéis, que abrem junto, já vão para o lugar final.
  const lugarDaJanela = (caixa) => {
    const pai = caixa.offsetParent;
    if (!pai || pai !== caixa.parentElement) return caixa.getBoundingClientRect();
    const r = pai.getBoundingClientRect(), left = r.left + pai.clientLeft + caixa.offsetLeft - pai.scrollLeft, top = r.top + pai.clientTop + caixa.offsetTop - pai.scrollTop;
    return { left, top, right: left + caixa.offsetWidth, width: caixa.offsetWidth, height: caixa.offsetHeight };
  };
  const posicionarAbertas = () => {
    for (const el of document.querySelectorAll('.clk-medianas')) {
      const caixa = el.parentElement.querySelector(':scope > .modal__caixa');
      if (!caixa) continue;
      const r = lugarDaJanela(caixa), cabe = document.documentElement.clientWidth - r.right - FOLGA_ABERTAS * 2;
      el.hidden = cabe < MINIMO_MEDIANAS;
      el.style.cssText = `left:${r.right + FOLGA_ABERTAS}px;top:${r.top}px;width:${Math.min(cabe, LARGURA_ABERTAS)}px;max-height:${r.height * ALTURA_MEDIANAS}px`;
      el.style.top = r.top + r.height - el.offsetHeight + 'px'; // encostada no pé da janela: o resto da altura é das propostas
    }
    for (const el of document.querySelectorAll('.clk-abertas')) {
      const caixa = el.parentElement.querySelector(':scope > .modal__caixa');
      if (!caixa) continue;
      const r = lugarDaJanela(caixa);
      const cabe = document.documentElement.clientWidth - r.right - FOLGA_ABERTAS * 2;
      el.hidden = cabe < MINIMO_ABERTAS; // janela estreita: sem lugar ao lado
      const comMedianas = el.parentElement.querySelector(':scope > .clk-medianas:not([hidden])'); // as propostas ficam só em cima
      el.style.cssText = `left:${r.right + FOLGA_ABERTAS}px;top:${r.top}px;width:${Math.min(cabe, LARGURA_ABERTAS)}px;max-height:${r.height - (comMedianas ? comMedianas.offsetHeight + FOLGA_ABERTAS : 0)}px`;
    }
    for (const b of document.querySelectorAll('.clk-ver-previews')) { // sem lugar à esquerda, o botão não teria o que mostrar
      const caixa = b.closest('.modal__caixa');
      if (!caixa || !caixa.offsetWidth) continue;
      b.hidden = lugarDaJanela(caixa).left - FOLGA_ABERTAS * 2 < MINIMO_LADO;
      // janela baixa (Catálogo): sem vão em cima da carta, o botão ganha uma linha só dele
      b.classList.remove('clk-na-linha');
      let vao = 0;
      for (let el = b.parentElement; el && el !== caixa; el = el.offsetParent) vao += el.offsetTop;
      b.classList.toggle('clk-na-linha', !b.hidden && vao < 60);
    }
    // A carta de "Quem quer" e "Quem tem" fica à esquerda da janela. Com pouco lugar ela encolhe; sem lugar, some.
    for (const el of document.querySelectorAll('.clk-lado')) {
      const caixa = el.parentElement.querySelector(':scope > .modal__caixa');
      if (!caixa) continue;
      const r = lugarDaJanela(caixa);
      const cabe = r.left - FOLGA_ABERTAS * 2;
      el.hidden = false; // escondida mede 0
      if (!el.offsetWidth) continue; // outra janela por cima: a conta sairia errada; ao voltar, tamanhoDaJanela chama de novo
      // nível I e raras lado a lado: o painel fica da altura da janela. Só as cartas encolhem; o texto e o botão, não.
      const grade = el.dataset.destaque === '' && el.querySelector('.clk-niveis[aria-expanded="false"]~.clk-estilos:has(>.clk-um)');
      let medida = '';
      if (grade) {
        const fileiras = Math.ceil((grade.children.length - 1) / 2);
        const sobra = Math.min(r.height, innerHeight - FOLGA_ABERTAS * 2) - (el.offsetHeight - grade.offsetHeight) - (fileiras - 1) * 8;
        const e = Math.max(.2, Math.min(.44, sobra / fileiras / 390)).toFixed(4);
        medida = `;--clk-e:${e}`;
        el.style.setProperty('--clk-e', e);
      }
      const largura = el.offsetWidth, altura = el.offsetHeight, alto = innerHeight - FOLGA_ABERTAS * 2; // duas cartas têm de caber na altura da tela
      const escala = Math.min(1, cabe / largura, alto / (altura || 1));
      const topo = Math.max(FOLGA_ABERTAS, Math.min(r.top, innerHeight - FOLGA_ABERTAS - altura * escala));
      el.hidden = cabe < MINIMO_LADO;
      el.style.cssText = `left:${r.left - FOLGA_ABERTAS - largura * escala}px;top:${topo}px;transform:scale(${escala.toFixed(3)})${medida}`;
    }
  };
  addEventListener('resize', posicionarAbertas);
  const tamanhoDaJanela = new ResizeObserver(posicionarAbertas);

  const tirarAbertas = () => { for (const el of document.querySelectorAll('.clk-abertas, .clk-medianas, .clk-lado, .clk-ver-previews')) el.remove(); };
  const trocasDaLista = (d) => [
    ...(d.sent || []).map((t) => ({ ...t, minha: true, dou: t.offered_cards || [], recebo: t.wanted_cards || [] })),
    ...(d.received || []).map((t) => ({ ...t, minha: false, dou: t.wanted_cards || [], recebo: t.offered_cards || [] })),
  ].filter((t) => !t.counter_only)
    .sort((x, y) => Date.parse(y.moved_at || y.created_at) - Date.parse(x.moved_at || x.created_at));
  // ---------- marca de troca nas cartas ----------
  // O ícone amarelo que a tela de Trocas usa, nas cartas das outras telas que estão numa proposta em aberto. As Trocas rápidas não contam nele:
  // as que você enviou têm o raio verde, com o número de pessoas que ainda não responderam, em qualquer versão do personagem;
  // as que você recebeu têm o raio amarelo, na carta que pedem a você.
  // Nas suas cartas, só a versão que você dá; no Catálogo, nos desejos e na coleção dos outros, o personagem, dos dois lados.
  // Sai da lista que o próprio jogo baixa e atualiza: nenhuma busca.
  const ICONE_TROCA = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"></path></svg>';
  const ICONE_RAPIDA = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13 3 5 13.500h6L10 21l8-10.500h-6z"></path></svg>';
  const GORRO = '<svg class="clk-gorro" viewBox="0 0 24 18" aria-hidden="true" focusable="false"><path d="M4 13C5 6 9 1.500 14 2c4 .4 6.500 3 7.500 7l-2.500.5C17.500 7.500 17 7 16 7c1.500 2 2 4 2.200 6z" fill="#e02b35"></path>'
    + '<circle cx="20.500" cy="10" r="2.300" fill="#fff"></circle><rect x="2" y="12" width="18" height="4.500" rx="2.200" fill="#fff"></rect></svg>';
  const AS_MINHAS = /^\/(colecao|troca-3|desmontar)/;
  let emTroca = { d: null, dou: new Map(), recebo: new Map(), minhas: new Map(), todas: new Map(), rapidas: new Map(), pedidas: new Map(), versoes: new Map() }; // personagem (ou personagem|versão) -> quantas propostas
  const versaoSolta = (acabamento, nivel, foil) => {
    const comum = !acabamento || acabamento === 'standard' || acabamento === 'normal';
    return [comum ? 'normal' : acabamento, comum ? nivel || 1 : 0, foil ? 'foil' : ''].join('|');
  };
  // 'nat', 'lent'... ou 'normal' (Nível I, II...): cada tipo tem o seu ícone na carta
  const tipoDaVersao = (versao) => (Object.values(RARAS).find((x) => x[0] === versao.split('|')[0]) || [])[1] || 'normal';
  const lerEmTroca = () => {
    const d = pendentesDoJogo.d;
    if (emTroca.d === d) return;
    emTroca = { d, dou: new Map(), recebo: new Map(), minhas: new Map(), todas: new Map(), rapidas: new Map(), pedidas: new Map(), versoes: new Map() };
    const somar = (mapa, chaves) => { for (const k of new Set(chaves)) mapa.set(k, (mapa.get(k) || 0) + 1); };
    // 'lista|personagem' -> versão -> quantas propostas: é o que a frase do ícone diz entre parênteses
    const anotarVersoes = (lista, cartas) => {
      for (const k of new Set(cartas.map((c) => c.character_id + ' ' + versaoSolta(c.finish, c.level, c.foil)))) {
        const [cid, versao] = k.split(' '), onde = lista + '|' + cid;
        if (!emTroca.versoes.has(onde)) emTroca.versoes.set(onde, new Map());
        somar(emTroca.versoes.get(onde), [versao]);
      }
    };
    const contar = (dou, recebo) => {
      anotarVersoes('dou', dou);
      anotarVersoes('recebo', recebo);
      const comTipo = (c) => c.character_id + '#' + tipoDaVersao(versaoSolta(c.finish, c.level, c.foil));
      somar(emTroca.dou, dou.map(comTipo));
      somar(emTroca.recebo, recebo.map(comTipo));
      somar(emTroca.todas, [...dou, ...recebo].map(comTipo)); // a mesma carta dos dois lados é uma proposta só
      somar(emTroca.minhas, dou.map((c) => c.character_id + '|' + versaoSolta(c.finish, c.level, c.foil)));
    };
    for (const t of d.sent || []) {
      if (t.counter_only) {
        somar(emTroca.rapidas, (t.wanted_cards || []).map((c) => c.character_id)); // uma por pessoa
        anotarVersoes('rapidas', t.wanted_cards || []);
      } else contar(t.offered_cards || [], t.wanted_cards || []);
    }
    for (const t of d.received || []) {
      // guarda pelo personagem e pela versão: as suas cartas usam a versão; as outras telas, o personagem
      if (t.counter_only) {
        somar(emTroca.pedidas, (t.wanted_cards || []).flatMap((c) => [c.character_id, c.character_id + '|' + versaoSolta(c.finish, c.level, c.foil)]));
        anotarVersoes('pedidas', t.wanted_cards || []);
      } else contar(t.wanted_cards || [], t.offered_cards || []);
    }
  };
  // " (Natal)" ou, com mais de uma, " (3 Nível 1, 1 Natal)"
  const quaisVersoes = (lista, cid, tipo) => {
    const v = [...(emTroca.versoes.get(lista + '|' + cid) || [])].filter(([versao]) => !tipo || tipoDaVersao(versao) === tipo).sort((x, y) => y[1] - x[1]);
    return v.length ? ` (${v.map(([versao, n]) => (v.length > 1 ? num(n) + ' ' : '') + nomeDaVersao(versao)).join(', ')})` : '';
  };
  const tirarEmTroca = () => { for (const el of document.querySelectorAll('.clk-em-troca')) el.remove(); };
  const porSinal = (el, classe, icone, quantas, titulo) => {
    let sinal = el.querySelector('.' + classe.replace(/ /g, '.'));
    if (!quantas) { if (sinal) sinal.remove(); return; }
    if (!sinal) {
      sinal = document.createElement('span');
      sinal.className = classe;
      sinal.innerHTML = icone + '<b></b>';
      el.append(sinal); // a ordem na tela é a do CSS
    }
    const numero = sinal.querySelector('b'), texto = num(quantas);
    if (numero.textContent !== texto) numero.textContent = texto;
    if (sinal.title !== titulo) sinal.title = titulo;
    return sinal;
  };
  const examinarEmTroca = () => {
    if (!pendentesDoJogo.d) return;
    lerEmTroca();
    const minhas = AS_MINHAS.test(location.pathname);
    for (const vaga of document.querySelectorAll('.vaga:not(:has(>.leilao-vaga))')) {
      const carta = cartaDaVaga(vaga), cid = carta && carta.characterId;
      const versao = cid && cid + '|' + versaoSolta(carta.variant, carta.level, carta.foil);
      const pedidas = (cid && emTroca.pedidas.get(minhas ? versao : cid)) || 0;
      // um ícone por tipo de carta: { tipo, quantas, frase }
      const trocas = !cid || vaga.querySelector('.vaga__em-troca') ? [] : ['normal', ...Object.values(RARAS).map((x) => x[1])].map((tipo) => { // o jogo já marcou: nada
        const so = cid + '#' + tipo;
        const dou = (minhas ? tipoDaVersao(versaoSolta(carta.variant, carta.level, carta.foil)) === tipo && emTroca.minhas.get(versao) : emTroca.dou.get(so)) || 0;
        const recebo = (!minhas && emTroca.recebo.get(so)) || 0;
        const frase = [dou && 'você dá em ' + plural(dou, 'proposta', 'propostas') + (minhas ? '' : quaisVersoes('dou', cid, tipo)),
          recebo && 'você recebe em ' + plural(recebo, 'proposta', 'propostas') + quaisVersoes('recebo', cid, tipo)].filter(Boolean).join(' e ');
        return { tipo, quantas: minhas ? dou : emTroca.todas.get(so) || 0, frase };
      });
      const rapidas = (cid && emTroca.rapidas.get(cid)) || 0;
      let el = vaga.querySelector(':scope > .clk-em-troca');
      if (!trocas.some((t) => t.quantas) && !rapidas && !pedidas) { if (el) el.remove(); continue; }
      if (!el) {
        el = document.createElement('span');
        el.className = 'clk-em-troca';
        el.addEventListener('click', () => vaga.querySelector('.vaga__abrir')?.click()); // é como clicar na carta
        vaga.append(el);
      }
      for (const { tipo, quantas, frase } of trocas) porSinal(el, 'clk-sinal-troca clk-tipo-' + tipo, ICONE_TROCA + (tipo === 'nat' ? GORRO : ''), quantas, 'Em troca: ' + frase);
      if (!trocas.length) for (const x of el.querySelectorAll('.clk-sinal-troca')) x.remove();
      porSinal(el, 'clk-sinal-rapida', ICONE_RAPIDA, rapidas, `Troca rápida enviada: ${plural(rapidas, 'pessoa ainda não respondeu', 'pessoas ainda não responderam')}${quaisVersoes('rapidas', cid)}`);
      porSinal(el, 'clk-sinal-pedida', ICONE_RAPIDA, pedidas, `Troca rápida recebida: ${plural(pedidas, 'pessoa pede', 'pessoas pedem')} esta carta a você${minhas ? '' : quaisVersoes('pedidas', cid)}`);
      el.toggleAttribute('data-muitos', el.children.length > 2); // 3 ícones ou mais: menores
    }
  };
  const examinarAbertas = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const escolhidas = caixa.querySelector('.resumo-troca') ? cartasEscolhidas(caixa) : personagemDaJanela(caixa);
      if (!escolhidas.length && !abertas.has(caixa)) continue;
      let a = abertas.get(caixa);
      if (!a) {
        abertas.set(caixa, a = { trocas: null, velha: false, buscando: false, falhouEm: 0, el: null, desenho: '', caixas: new Map() });
        tamanhoDaJanela.observe(caixa);
      }
      // A última lista conhecida aparece na hora; com mais de 2 min, a nova é pedida por trás, uma vez por janela.
      if (!a.trocas && pendentesDoJogo.d) {
        a.trocas = trocasDaLista(pendentesDoJogo.d);
        a.velha = Date.now() - pendentesDoJogo.em > 2 * 60 * 1000;
      }
      if ((!a.trocas || a.velha) && escolhidas.length && !a.buscando && Date.now() - a.falhouEm >= 10000) {
        a.buscando = true;
        pedirPendentes(caixa).then((d) => {
          if (d === 'pulado' || !d) return;
          guardarPendentes(d); // abrir várias cartas seguidas não pede a lista de novo
          a.trocas = trocasDaLista(d);
          a.velha = false;
        }).catch((e) => { console.warn(e); a.falhouEm = Date.now(); setTimeout(agendar, 10500); })
          .finally(() => { a.buscando = false; if (a.trocas) agendar(); });
      }
      if (!a.trocas) continue;
      // Cada proposta aparece uma vez só, mesmo com várias das cartas dela escolhidas.
      const trocas = a.trocas.filter((t) => escolhidas.some((e) => (e.minha ? t.dou : t.recebo).some((c) => ehACarta(e, c))));
      const desenho = trocas.map((t) => t.id).join('|');
      if (desenho === a.desenho && (!trocas.length || (a.el && a.el.isConnected))) continue; // as mesmas: não mexe no painel
      a.desenho = desenho;
      if (!trocas.length) { if (a.el) a.el.remove(); a.el = null; a.caixas.clear(); continue; }
      if (!a.el || !a.el.isConnected) {
        a.el = document.createElement('aside');
        a.el.className = 'clk-abertas';
        a.el.setAttribute('aria-label', 'Propostas em aberto');
        // o fundo da janela fecha a troca ao ser clicado: o clique no painel não pode chegar nele
        for (const tipo of ['pointerdown', 'mousedown', 'click']) a.el.addEventListener(tipo, (ev) => ev.stopPropagation());
        caixa.parentElement.appendChild(a.el); // no fim, para não atrapalhar o React
      }
      const titulo = document.createElement('h3');
      titulo.append(...spans('Propostas em aberto', plural(trocas.length, 'proposta', 'propostas')));
      // quem já estava no painel fica como está; só entra ou sai o que mudou
      const antes = a.caixas, rolagem = a.el.scrollTop;
      a.caixas = new Map(trocas.map((t) => [t.id, antes.get(t.id) || propostaAberta(t, escolhidas)]));
      a.el.replaceChildren(titulo, ...a.caixas.values());
      a.el.scrollTop = rolagem;
      posicionarAbertas();
    }
  };

  // ---------- a carta de "Quem quer" e "Quem tem", grande, do lado esquerdo ----------
  // Cópia da carta que está na janela de trás, com moldura e nível; sem ela, só a foto. A faixa de números entra
  // sozinha, como nas outras cartas (ver o seletor em examinar).
  const cartaGrande = (carta) => {
    const foto = (carta.images || [])[0] || (carta.thumbs || [])[0];
    const k = foto && chave(foto);
    if (!k) return null;
    for (const original of document.querySelectorAll('.detalhe .carta--destaque')) {
      const img = original.querySelector('img[src*="/images/"]');
      if (!img || chave(img.src) !== k) continue;
      const copia = original.cloneNode(true);
      for (const selo of copia.querySelectorAll('.clk-selo')) selo.remove();
      return copia;
    }
    const caixa = document.createElement('div'), img = document.createElement('img');
    caixa.className = 'clk-lado__foto';
    img.alt = carta.nome;
    img.src = foto;
    caixa.append(img);
    return caixa;
  };
  // Estilos do filtro da "Quem tem". O jogo desenha todos com as mesmas peças: mudam as classes, a marca do nível e,
  // em dois deles, uma peça a mais. A foto é a da carta escolhida: a do dono pode ser outra foto do personagem.
  const RACHADURAS = 'M16.59 13.74L17.9 0M0 0L16.59 13.74M0 21.78L16.59 13.74M47.06 14.66L57.01 0M17.9 0L47.06 14.66M16.59 13.74L47.06 14.66M47.06 14.66L66.94 0M66.94 0L72.28 14.5M47.06 14.66L72.28 14.5M72.28 14.5L100 0M72.28 14.5L100 22.39M16.59 13.74L33.57 35.11M0 21.78L33.57 35.11M0 34.85L33.57 35.11M47.06 14.66L51.02 29.26M16.59 13.74L51.02 29.26M33.57 35.11L51.02 29.26M67.64 32.19L72.28 14.5M47.06 14.66L67.64 32.19M51.02 29.26L67.64 32.19M72.28 14.5L100 32.68M67.64 32.19L100 32.68M0 49.84L33.57 35.11M32.88 52.39L33.57 35.11M0 49.84L32.88 52.39M32.88 52.39L51.02 29.26M46.18 51.62L51.02 29.26M32.88 52.39L46.18 51.62M67.64 32.19L68.59 45.02M51.02 29.26L68.59 45.02M46.18 51.62L68.59 45.02M67.64 32.19L100 52.85M68.59 45.02L100 52.85M32.29 71.33L32.88 52.39M0 49.84L32.29 71.33M0 71.27L32.29 71.33M32.29 71.33L46.18 51.62M46.18 51.62L53.87 70.39M32.29 71.33L53.87 70.39M53.87 70.39L68.59 45.02M68.59 45.02L77.52 66.71M53.87 70.39L77.52 66.71M68.59 45.02L100 61.29M77.52 66.71L100 61.29M24.04 84.67L32.29 71.33M0 71.27L24.04 84.67M0 80.3L24.04 84.67M24.04 84.67L53.87 70.39M53.87 70.39L58.46 86.11M24.04 84.67L58.46 86.11M71.81 88.78L77.52 66.71M53.87 70.39L71.81 88.78M58.46 86.11L71.81 88.78M77.52 66.71L100 81.12M71.81 88.78L100 81.12M19.58 100L24.04 84.67M0 80.3L19.58 100M43.58 100L58.46 86.11M24.04 84.67L43.58 100M43.58 100L71.81 88.78M71.81 88.78L76.35 100M76.35 100L100 81.12';
  // nome no filtro: [classe, chave, sigla]
  const RARAS = {
    'Estilhaçada': ['shattered', 'shard', 'SHARD'],
    'Holográfica': ['holographic', 'holo', 'HOLO'],
    'Lenticular': ['lenticular', 'lent', 'LENT'],
    'Pixelada': ['pixel', 'pix', 'PIXEL'],
    'Finalização corrompida': ['inverted', 'inv', 'COR'],
    'Prismática': ['prismatic', 'prism', 'PRISM'],
    'Halloween': ['halloween', 'hal', 'HAL'],
    'Natal': ['christmas', 'nat', 'NAT'],
  };
  const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  // Os botões de nível e raridade do filtro: o jogo só põe os que existem entre os donos.
  const fichasDeEstilo = (caixa) => [...caixa.querySelectorAll('.donos__filtros .ficha')].map((b) => ({ b, nome: b.textContent.trim() }))
    .filter(({ nome }) => RARAS[nome] || (nome.startsWith('Nível ') && ROMANOS.includes(nome.slice(6))));
  const ligada = ({ b }) => b.getAttribute('aria-pressed') === 'true';
  // Partículas e brilhos: as mesmas peças que o jogo põe na carta grande. Quem desenha e anima é o CSS do jogo, e as
  // fotos repetidas são a que já está na tela: nada é pedido ao site.
  const camadas = (...nomes) => nomes.map((n) => `<i class="${n.split(' ').map((x) => 'tcg-card__' + x).join(' ')}"></i>`).join('');
  const caixaDe = (nome, ...dentro) => `<div class="tcg-card__${nome}">${camadas(...dentro)}</div>`;
  // Os cacos da Estilhaçada são os triângulos entre as rachaduras.
  const cacos = () => {
    const TINTAS = ['255,255,255', '170,225,255', '255,190,235', '205,190,255', '180,255,235'];
    const vizinhos = new Map();
    const ligar = (a, b) => { if (!vizinhos.has(a)) vizinhos.set(a, new Set()); vizinhos.get(a).add(b); };
    const lado = (a, b) => { ligar(a, b); ligar(b, a); };
    for (const [, a, b] of RACHADURAS.matchAll(/M([\d.]+ [\d.]+)L([\d.]+ [\d.]+)/g)) lado(a, b);
    // as beiradas da carta não são rachaduras, mas fecham os triângulos de fora
    const ponto = (t) => t.split(' ').map(Number), pontos = [...new Set([...vizinhos.keys(), '0 0', '100 0', '0 100', '100 100'])];
    for (const eixo of [0, 1]) {
      for (const beira of [0, 100]) {
        const nela = pontos.filter((t) => ponto(t)[eixo] === beira).sort((a, b) => ponto(a)[1 - eixo] - ponto(b)[1 - eixo]);
        nela.slice(1).forEach((t, i) => lado(nela[i], t));
      }
    }
    const lista = [];
    for (const [a, as] of vizinhos) for (const b of as) for (const c of vizinhos.get(b)) if (a < b && b < c && as.has(c)) lista.push([a, b, c]);
    // o brilho de cada caco acende com o mouse perto de um ponto sorteado, não em cima dele, como no jogo
    return lista.map((t) => `<span class="tcg-card__shard" style="clip-path:polygon(${t.map((x) => x.replace(' ', '% ') + '%').join(',')});--tx:${Math.random().toFixed(3)};--ty:${Math.random().toFixed(3)};`
      + `--ang:${Math.round(Math.random() * 180)}deg;--tint:${TINTAS[Math.floor(Math.random() * TINTAS.length)]}"></span>`).join('');
  };
  const porEfeitos = (c, estiloDela, nivel, usadas = []) => {
    const arte = c.querySelector('.tcg-card__art'), anel = c.querySelector('.tcg-card__ring'), img = c.querySelector('.tcg-card__img--a');
    if (!arte || !anel) return;
    const foto = (classe, src) => { const f = img.cloneNode(); f.className = classe; if (src) { f.removeAttribute('srcset'); f.src = src; } return f; };
    const naArte = (html) => arte.insertAdjacentHTML('beforeend', html);
    const antesDaSombra = (...els) => { const s = arte.querySelector('.tcg-card__shade'); if (s) s.before(...els); else arte.append(...els); };
    c.insertAdjacentHTML('afterbegin', caixaDe('sheen') + (estiloDela === 'Lenticular' ? caixaDe('faixa') : ''));
    if (estiloDela === 'Estilhaçada') arte.querySelector('.tcg-card__shards')?.insertAdjacentHTML('afterbegin', cacos());
    if (estiloDela === 'Holográfica') naArte(caixaDe('holo') + caixaDe('glitter'));
    if (estiloDela === 'Lenticular') {
      const outra = usadas[1] && usadas[1].arquivo !== usadas[0].arquivo && usadas[1].src;
      antesDaSombra(foto('tcg-card__img--b' + (outra ? '' : ' tcg-card__img--flip'), outra)); // quem só tem uma foto: ela espelhada, como no jogo
      naArte(caixaDe('lens'));
    }
    if (estiloDela === 'Pixelada') antesDaSombra(foto('tcg-card__pixel-lente'));
    if (estiloDela === 'Finalização corrompida') {
      antesDaSombra(...['--neg', '', '--b'].map((x) => foto('tcg-card__ghost' + (x && ' tcg-card__ghost' + x))));
      naArte(caixaDe('onda') + caixaDe('queima'));
    }
    if (estiloDela === 'Prismática') {
      const fotos = document.createElement('div'), lista = usadas.length > 1 ? usadas.slice(1).map((f) => f.src) : [null];
      fotos.className = 'tcg-card__prisma-fotos tcg-card__prisma-fotos--' + lista.length;
      lista.forEach((src, i) => {
        const uma = document.createElement('div');
        uma.className = 'tcg-card__prisma-foto';
        uma.style.setProperty('--i', i);
        uma.append(foto('', src), foto('tcg-card__prisma tcg-card__prisma--quente', src), foto('tcg-card__prisma tcg-card__prisma--fria', src));
        fotos.append(uma);
      });
      antesDaSombra(fotos);
      naArte(caixaDe('espectro'));
    }
    if (estiloDela === 'Halloween') naArte(caixaDe('halloween', 'vela', 'nevoa nevoa--tras', 'nevoa nevoa--frente', 'morcegos') + camadas('trovao'));
    if (estiloDela === 'Natal') naArte(caixaDe('natal', 'neve neve--longe', 'neve neve--perto', 'treno'));
    (c.querySelector('.tcg-card__pisca') || anel).insertAdjacentHTML('afterend',
      (nivel >= 6 ? caixaDe('mitico', 'mitico-brilho', 'mitico-fx', 'mitico-aura') : '')
      + caixaDe('glare') + caixaDe('motes') + (estiloDela === 'Prismática' ? caixaDe('estrelas') : ''));
  };
  // A carta inclina e a luz segue o mouse, com as mesmas contas do jogo.
  const seguirMouse = (carta) => {
    const palco = carta.querySelector('.tcg-stage'), c = carta.querySelector('.tcg-card');
    if (!palco || !c || c.classList.contains('tcg-card--leve')) return;
    const por = (x, y) => {
      const v = { '--rx': ((0.5 - y) * 22).toFixed(2) + 'deg', '--ry': ((x - 0.5) * 26).toFixed(2) + 'deg', '--mx': (x * 100).toFixed(1) + '%',
        '--my': (y * 100).toFixed(1) + '%', '--ly': (y * 100).toFixed(1) + '%', '--px': x.toFixed(3), '--py': y.toFixed(3),
        '--duty': Math.max(0, Math.min(1, (x - 0.56) / 0.12)).toFixed(3) };
      for (const el of [palco, c]) for (const nome in v) el.style.setProperty(nome, v[nome]);
    };
    let ultimo = null, marcado = 0;
    palco.addEventListener('pointermove', (ev) => {
      if (ev.pointerType === 'touch') return;
      ultimo = ev;
      marcado = marcado || requestAnimationFrame(() => {
        marcado = 0;
        const r = palco.getBoundingClientRect(), entre = (n) => Math.max(0, Math.min(1, n));
        c.classList.add('is-tilting');
        por(entre((ultimo.clientX - r.left) / r.width), entre((ultimo.clientY - r.top) / r.height));
      });
    });
    const parar = () => { cancelAnimationFrame(marcado); marcado = 0; c.classList.remove('is-tilting'); por(0.5, 0.5); };
    palco.addEventListener('pointerleave', parar);
    palco.addEventListener('pointercancel', parar);
    parar();
  };
  // Que foto o jogo usa em cada estilo, igual ao "Ver como fica" do Catálogo: os níveis usam a 1a; as raras, a 2a ou
  // a 3a (com menos fotos, a que houver), a não ser que o personagem tenha uma própria para aquele estilo.
  // No álbum é sempre a mesma capa: não troca nada.
  const fotosDoEstilo = (p, estiloDela) => {
    if (!p || p.album) return null;
    const { fotos } = p, n = fotos.length, segunda = fotos[1 % n], terceira = fotos[2 % n], ultima = fotos[n - 1];
    if (estiloDela === 'Natal') return [p.natal || terceira];
    if (estiloDela === 'Halloween') return [segunda];
    if (estiloDela === 'Holográfica') return [p.holo || segunda];
    if (estiloDela === 'Lenticular') return [segunda, terceira];
    if (estiloDela === 'Estilhaçada') return [ultima];
    if (estiloDela === 'Pixelada') return [p.pixelada || ultima];
    if (estiloDela === 'Finalização corrompida') return [p.corrompida || ultima];
    if (estiloDela === 'Prismática') return [ultima, ...(n > 1 ? [p.natal || fotos[0], ...fotos.slice(1)] : [])];
    return [fotos[0]];
  };
  // As fotos do personagem: da memória, do banco ou, na primeira vez, do site. Quando chegam, a tela é examinada de novo.
  // Devolve as fotos, 'buscando' ou 'falhou'.
  const pedidosDeFotos = new Map(); // character_id -> { falhouEm }
  const fotosSemBanco = new Set(); // endereço vencido: o que está no banco não serve
  const fotosEmDia = (p) => !!p && Date.now() - p.em < TTL_FOTOS;
  const fotosDoPersonagem = (cid, precisa) => {
    if (!cid) return 'falhou';
    const p = fotosPorPersonagem.get(cid);
    if (fotosEmDia(p)) return p;
    const pedido = pedidosDeFotos.get(cid);
    if (pedido && (!pedido.falhouEm || Date.now() - pedido.falhouEm < 30000)) return pedido.falhouEm ? 'falhou' : 'buscando';
    pedidosDeFotos.set(cid, {});
    (async () => {
      const gravada = fotosSemBanco.has(cid) ? null : await doBanco('#fotos:' + cid);
      if (fotosEmDia(gravada) && !fotosEmDia(fotosPorPersonagem.get(cid))) fotosPorPersonagem.set(cid, gravada);
      if (!fotosEmDia(fotosPorPersonagem.get(cid))) {
        const d = await naFila([], () => api(`/catalog?character_id=${encodeURIComponent(cid)}&page=1&per_page=60`), { precisa, nota: () => 9 });
        if (d === 'pulado') { pedidosDeFotos.delete(cid); return; }
        varrer(d.entries);
      }
      if (fotosEmDia(fotosPorPersonagem.get(cid))) { pedidosDeFotos.delete(cid); fotosSemBanco.delete(cid); }
      else pedidosDeFotos.set(cid, { falhouEm: Date.now() });
    })().catch((e) => { console.warn(e); pedidosDeFotos.set(cid, { falhouEm: Date.now() }); }).finally(() => { examinarLado(); agendar(); });
    return 'buscando';
  };
  // Ao apertar o botão do mouse numa carta, as fotos já guardadas vêm do banco: quando a janela abre, estão na mão. Sem busca.
  document.addEventListener('pointerdown', (ev) => {
    const vaga = !desligadaAqui() && ev.target.closest && ev.target.closest('.vaga');
    const cid = vaga && (cartaDaVaga(vaga) || {}).characterId;
    if (!cid || fotosEmDia(fotosPorPersonagem.get(cid)) || fotosSemBanco.has(cid)) return;
    doBanco('#fotos:' + cid).then((p) => { if (fotosEmDia(p) && !fotosEmDia(fotosPorPersonagem.get(cid))) fotosPorPersonagem.set(cid, p); });
  }, true);
  // A foto guardada não abriu: pede de novo ao site. Se acabou de vir de lá, o problema é outro e não adianta insistir.
  const fotosVencidas = (p) => {
    if (fotosPorPersonagem.get(p.cid) !== p || Date.now() - p.em < 3600 * 1000) return;
    fotosPorPersonagem.delete(p.cid);
    fotosSemBanco.add(p.cid);
    agendar();
  };
  // A linha embaixo das miniaturas: a foto muda naquele estilo ou é a mesma da carta normal? Sem estilo raro escolhido, fala da de Natal.
  const avisoDaFoto = (p, nome) => {
    if (p === 'buscando') return 'Vendo as fotos de cada estilo…';
    if (!p || p === 'falhou') return 'Não deu para ver as fotos de cada estilo: aqui todos estão com a mesma';
    const qual = RARAS[nome] ? nome : 'Natal';
    const usadas = fotosDoEstilo(p, qual), normal = arquivoDe(p.fotos[0].url);
    const diferentes = new Set((usadas || []).map((f) => arquivoDe(f.url)));
    if ((qual === 'Lenticular' || qual === 'Prismática') && diferentes.size > 1) return `${qual}: mistura ${diferentes.size} fotos`;
    return usadas && !diferentes.has(normal) ? `${qual}: a foto muda` : `${qual}: mesma foto da normal`;
  };
  // viva: com partículas e brilhos, só na grande (nas miniaturas pesaria à toa)
  const noEstilo = (grande, estiloDela, repetir = false, viva = false, personagem = null) => {
    const rara = RARAS[estiloDela], nivel = ROMANOS.indexOf(estiloDela.replace(/^Nível /, '')) + 1;
    const modelo = grande.querySelector('.tcg-card');
    viva = viva && !!modelo && !modelo.classList.contains('tcg-card--leve'); // o jogo está sem efeitos: aqui também
    if (!modelo || (!repetir && modelo.classList.contains('tcg-lvl-' + (rara ? rara[1] : nivel)))) return null; // já é a carta escolhida
    const copia = grande.cloneNode(true), c = copia.querySelector('.tcg-card');
    // fica só o que toda carta tem; o resto é enfeite do estilo dela
    for (const x of copia.querySelectorAll('.clk-selo')) x.remove();
    for (const x of [...c.children]) if (!x.matches('.tcg-card__art, .tcg-card__corners, .tcg-card__crest, .tcg-card__ring, .tcg-badge--logo, .tcg-badge--name, .tcg-badge--level')) x.remove();
    for (const x of c.querySelectorAll('.tcg-card__art > *')) if (!x.matches('.tcg-card__img--a, .tcg-card__shade')) x.remove();
    c.removeAttribute('style'); // a inclinação do mouse
    const img = c.querySelector('.tcg-card__img--a');
    if (!img) return null; // imagens escondidas
    img.classList.add('is-carregada');
    // a foto que já está na tela fica com o endereço dela, para não baixar de novo; a miniatura usa a pequena
    const usadas = (fotosDoEstilo(personagem, estiloDela) || []).map((f) => ({ arquivo: arquivoDe(f.url), src: viva ? f.url : f.mini }));
    const trocou = usadas.length > 0 && usadas[0].arquivo !== arquivoDe(img.src);
    if (trocou) {
      img.addEventListener('error', () => fotosVencidas(personagem), { once: true });
      img.removeAttribute('srcset');
      img.src = usadas[0].src;
    }
    const fx = [];
    for (let i = 2; i <= (rara ? 5 : nivel); i++) fx.push('tcg-fx-' + i);
    if (rara) fx.push('tcg-fx-' + rara[1]);
    c.className = ['tcg-card', 'tcg-card--' + (rara ? rara[0] : 'standard'), 'tcg-lvl-' + (rara ? rara[1] : nivel), ...fx, ...(viva ? [] : ['tcg-card--leve'])].join(' ');
    const marca = c.querySelector('.tcg-badge--level');
    if (marca) {
      marca.className = 'tcg-badge tcg-badge--level' + (rara ? ' tcg-badge--rara' : '');
      marca.title = estiloDela;
      marca.innerHTML = rara ? `<span class="tcg-badge__sigla">${rara[2]}</span>`
        : `<small>LVL</small><b data-len="${ROMANOS[nivel - 1].length}">${ROMANOS[nivel - 1]}</b>`;
    }
    const arte = c.querySelector('.tcg-card__art'), anel = c.querySelector('.tcg-card__ring');
    if (estiloDela === 'Estilhaçada' && arte) {
      arte.insertAdjacentHTML('beforeend', '<div class="tcg-card__shards"><span class="tcg-card__cracks"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'
        + `<path d="${RACHADURAS}"></path><path d="${RACHADURAS}"></path></svg></span></div>`);
    }
    if (estiloDela === 'Natal' && anel) {
      anel.insertAdjacentHTML('afterend', '<div class="tcg-card__pisca"><i class="tcg-card__luzes tcg-card__luzes--a"></i><i class="tcg-card__luzes tcg-card__luzes--b"></i></div>');
    }
    if (estiloDela === 'Pixelada' && arte) {
      // a mesma foto, já na tela, desenhada em poucos pontos; a de 19 x 29 é a falha que pisca por cima
      const de = trocou ? img : grande.querySelector('.tcg-card__img--a');
      const telas = [['base', 56, 87], ...(viva ? [['mosaico', 19, 29]] : [])].map(([nome, largura, altura]) => {
        const tela = Object.assign(document.createElement('canvas'), { width: largura, height: altura, className: 'tcg-card__pixel tcg-card__pixel--' + nome });
        const pintar = () => {
          const w = de.naturalWidth, h = de.naturalHeight, k = Math.max(largura / w, altura / h);
          if (w) tela.getContext('2d').drawImage(de, (largura - w * k) / 2, (altura - h * k) / 2, w * k, h * k);
        };
        if (de.complete) pintar(); else de.addEventListener('load', pintar, { once: true });
        return tela;
      });
      img.after(...telas);
      arte.insertAdjacentHTML('beforeend', '<div class="tcg-card__tela"></div>');
    }
    if (viva) { porEfeitos(c, estiloDela, rara ? 0 : nivel, usadas); seguirMouse(copia); }
    return copia;
  };
  const miniaturas = (nomes, grande, aoClicar, personagem) => {
    // os níveis ficam fechados atrás de um botão; as raras, à mostra
    const paleta = document.createElement('div'), abrir = document.createElement('button');
    const [niveis, raras] = [0, 1].map(() => { const g = document.createElement('div'); g.className = 'clk-estilos'; return g; });
    paleta.className = 'clk-paleta';
    abrir.type = 'button';
    abrir.className = 'clk-niveis';
    abrir.textContent = 'Níveis';
    abrir.setAttribute('aria-expanded', 'false');
    niveis.hidden = true;
    abrir.addEventListener('click', () => {
      niveis.hidden = !niveis.hidden;
      abrir.setAttribute('aria-expanded', String(!niveis.hidden));
      posicionarAbertas();
    });
    const por = (nome, grupo, um = false) => {
      const copia = noEstilo(grande, nome, true, um, personagem);
      if (!copia) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.title = nome;
      b.setAttribute('aria-label', nome);
      b.setAttribute('aria-pressed', 'false');
      copia.hidden = false; // a carta escolhida pode estar escondida pelo destaque
      b.append(copia);
      b.addEventListener('click', () => aoClicar(nome));
      if (um) b.className = 'clk-um';
      grupo.append(b);
    };
    // na carta aberta, a nível I aparece também ao lado das raras, maior (o CSS a esconde quando já há uma grande em cima)
    if (nomes === TODOS_OS_NOMES) por('Nível I', raras, true);
    for (const nome of nomes) por(nome, RARAS[nome] ? raras : niveis);
    if (niveis.children.length) paleta.append(abrir, niveis);
    if (raras.children.length) paleta.append(raras);
    if (!paleta.children.length) return null;
    const aviso = document.createElement('p');
    aviso.className = 'clk-foto-muda';
    paleta.prepend(aviso);
    return paleta;
  };
  const criarLado = (caixa, id, nome) => {
    const lado = document.createElement('aside');
    lado.className = 'clk-lado';
    lado.dataset.carta = id;
    lado.dataset.destaque = '';
    lado.setAttribute('aria-label', nome);
    for (const tipo of ['pointerdown', 'mousedown', 'click']) lado.addEventListener(tipo, (ev) => ev.stopPropagation());
    caixa.parentElement.appendChild(lado);
    tamanhoDaJanela.observe(caixa);
    tamanhoDaJanela.observe(lado); // reaparece quando a janela de cima fecha (ex. a de leiloar)
    caixa.addEventListener('animationend', posicionarAbertas); // a janela entra com animação
    return lado;
  };
  const marcarEstilo = (lado, nome, personagem) => {
    const aviso = lado.querySelector('.clk-foto-muda'), texto = avisoDaFoto(personagem, nome);
    if (aviso && aviso.textContent !== texto) aviso.textContent = texto;
    const abrir = lado.querySelector('.clk-niveis'), rotulo = /^Nível /.test(nome) ? 'Níveis · ' + nome.slice(6) : 'Níveis';
    if (abrir && abrir.textContent !== rotulo) abrir.textContent = rotulo; // com o menu fechado, diz qual está escolhido
    for (const m of lado.querySelectorAll('.clk-estilos > button')) {
      const valor = String(m.title === nome);
      if (m.getAttribute('aria-pressed') !== valor) m.setAttribute('aria-pressed', valor);
    }
  };
  // Carta aberta: a escolhida já está grande na janela, então aqui vão os estilos do jogo, pequenos, e o clicado em cima.
  const TODOS_OS_NOMES = [...ROMANOS.map((r) => 'Nível ' + r), ...Object.keys(RARAS)];
  // Os previews começam escondidos em cada carta aberta; o botão em cima da carta mostra e esconde. Escondidos, nem as fotos são pedidas.
  const comPreviews = new WeakSet(); // janelas em que a pessoa clicou para ver
  const ICONE_PREVIEWS = '<svg class="icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 4h7v16H4zM15 4h5v7h-5zM15 15h5v5h-5z"></path></svg>';
  const botaoDosPreviews = (caixa, grande) => {
    let b = caixa.querySelector('.clk-ver-previews');
    if (!grande) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'botao botao--fantasma botao--p clk-ver-previews';
      b.addEventListener('click', () => {
        if (!comPreviews.delete(caixa)) comPreviews.add(caixa);
        examinarLado();
      });
      grande.parentElement.append(b);
      tamanhoDaJanela.observe(caixa);
      posicionarAbertas();
    }
    const aberto = String(comPreviews.has(caixa));
    if (b.getAttribute('aria-expanded') !== aberto) {
      b.setAttribute('aria-expanded', aberto);
      b.innerHTML = ICONE_PREVIEWS + (aberto === 'true' ? 'Esconder previews' : 'Ver previews');
    }
  };
  const examinarEstilos = (caixa) => {
    let lado = caixa.parentElement.querySelector(':scope > .clk-lado');
    const carta = cartaNoReact(caixa);
    const grande = carta && caixa.querySelector('.carta--destaque');
    const foto = grande && grande.querySelector('.tcg-card__img--a');
    const id = foto && String(carta.id || carta.characterId) + '|' + chave(foto.src);
    botaoDosPreviews(caixa, id && grande);
    if (lado && (lado.dataset.carta !== id || !comPreviews.has(caixa))) { lado.remove(); lado = null; }
    if (!id || !comPreviews.has(caixa)) return;
    const personagem = fotosDoPersonagem(carta.characterId, () => caixa.isConnected);
    const temFotos = typeof personagem === 'object', situacao = temFotos ? 'fotos' : personagem;
    if (lado && lado.dataset.fotos === situacao) return;
    // as fotos chegaram depois: refaz, mantendo o estilo escolhido e o menu de níveis como estavam
    const escolhido = lado ? lado.dataset.destaque : '';
    const aberto = !!lado && lado.querySelector('.clk-niveis')?.getAttribute('aria-expanded') === 'true';
    if (lado) lado.remove();
    const aoClicar = (nome) => {
      const novo = lado.dataset.destaque === nome ? '' : nome;
      lado.dataset.destaque = novo;
      lado.querySelector(':scope > .clk-destaque')?.remove();
      const outra = novo && noEstilo(grande, novo, true, true, temFotos ? personagem : null);
      if (outra) { outra.classList.add('clk-destaque'); lado.prepend(outra); }
      marcarEstilo(lado, novo, personagem);
      posicionarAbertas();
      agendar(); // a faixa de números
    };
    const minis = miniaturas(TODOS_OS_NOMES, grande, aoClicar, temFotos ? personagem : null);
    if (!minis) return;
    lado = criarLado(caixa, id, 'Estilos de ' + carta.nome);
    lado.dataset.fotos = situacao;
    lado.append(minis);
    marcarEstilo(lado, '', personagem);
    if (aberto) lado.querySelector('.clk-niveis')?.click();
    if (escolhido) aoClicar(escolhido);
  };
  function examinarLado() {
    if (desligadaAqui()) return;
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      if (caixa.parentElement.matches('.detalhe')) { examinarEstilos(caixa); continue; }
      let lado = caixa.parentElement.querySelector(':scope > .clk-lado');
      const carta = cartaDoLado(caixa);
      const id = carta && String(carta.id || carta.characterId);
      if (lado && lado.dataset.carta !== id) { lado.remove(); lado = null; }
      if (!carta) continue;
      if (!lado) {
        const grande = cartaGrande(carta);
        if (!grande) continue;
        lado = criarLado(caixa, id, carta.nome);
        lado.append(grande);
        seguirMouse(grande);
      }
      // Todos os estilos, pequenos, embaixo; o do filtro ligado toma o lugar da carta escolhida, no espaço maior.
      const fichas = fichasDeEstilo(caixa), escolhida = lado.firstElementChild;
      const doFiltro = fichas.find(ligada);
      const personagem = fichas.length ? fotosDoPersonagem(carta.characterId || carta.id, () => caixa.isConnected) : null;
      const comFotos = personagem && typeof personagem === 'object' ? personagem : null;
      const lista = fichas.map((x) => x.nome).join('|') + (comFotos ? '|fotos' : '');
      if ((lado.dataset.estilos || '') !== lista) {
        lado.dataset.estilos = lista;
        lado.querySelector(':scope > .clk-paleta')?.remove();
        const minis = miniaturas(fichas.map((x) => x.nome), escolhida, (nome) => {
          const x = fichasDeEstilo(caixa).find((y) => y.nome === nome); // clicar aqui é clicar no botão do filtro do jogo
          if (x) x.b.click();
        }, comFotos);
        if (minis) lado.append(minis);
      }
      const destaque = doFiltro ? doFiltro.nome + (comFotos ? '|fotos' : '') : '';
      if (lado.dataset.destaque !== destaque) {
        lado.dataset.destaque = destaque;
        lado.querySelector(':scope > .clk-destaque')?.remove();
        const outra = doFiltro && noEstilo(escolhida, doFiltro.nome, true, true, comFotos);
        if (outra) { outra.classList.add('clk-destaque'); outra.hidden = false; escolhida.after(outra); }
        escolhida.hidden = !!outra;
      }
      marcarEstilo(lado, doFiltro ? doFiltro.nome : '', personagem);
    }
    if (document.querySelector('.clk-lado')) posicionarAbertas();
  }

  let vistos = new WeakMap(); // img -> chave já tratada
  const visivel = new IntersectionObserver((itens) => {
    for (const it of itens) if (it.isIntersecting) { visivel.unobserve(it.target); tratar(it.target); }
  }, { rootMargin: '200px' });

  const tentativas = new WeakMap(); // img -> quantas vezes já tentou de novo
  const tratar = (img) => {
    if (desligadaAqui() || semSeloNaTroca(img)) return;
    const k = chave(img.currentSrc || img.src);
    if (!k) return;
    vistos.set(img, k);
    const seguir = () => {
      if (vistos.get(img) !== k) return;
      const s = stats.get(k);
      desenhar(img, k, s || (pausaAte() > Date.now() ? 'pausa' : undefined)); // guardado aparece na hora, mesmo se antigo
      if (s && Date.now() - s.em < TTL) return;
      resolver(k).then((r) => {
        if (vistos.get(img) !== k) return;
        // Sem número por causa da pausa do site: mostra quanto falta e tenta de novo quando a pausa acabar.
        if (!r && !s && pausaAte() > Date.now()) {
          desenhar(img, k, 'pausa');
          setTimeout(() => { if (img.isConnected && vistos.get(img) === k) tratar(img); }, pausaAte() - Date.now() + 1000);
          return;
        }
        // Pulada porque saiu da tela: busca quando a carta voltar a aparecer.
        if (!r && !s && falhas.has(k) && !perto(img)) { visivel.observe(img); return; }
        // Erro de rede ou busca pulada: tenta de novo, até 3 vezes, em vez de desistir com "?".
        const n = tentativas.get(img) || 0;
        if (!r && !s && falhas.has(k) && n < 3) {
          tentativas.set(img, n + 1);
          setTimeout(() => { if (img.isConnected && vistos.get(img) === k) tratar(img); }, 10000 * (n + 1));
          return;
        }
        desenhar(img, k, r || s || null);
      });
    };
    if (stats.has(k)) seguir();
    else { desenhar(img, k, undefined); lerDoBanco(k).then(seguir, seguir); }
  };

  let ultimaTela = null;
  const examinar = () => {
    // O site troca de tela sem recarregar: ao mudar, refaz o menu (o "Desligar nesta tela" muda de tela).
    if (telaAtual() !== ultimaTela) {
      ultimaTela = telaAtual();
      document.documentElement.toggleAttribute('data-clk-pilha', !desligadaAqui()); // desligado, os avisos ficam como o jogo põe
      // nos minijogos o jogo só mostra erros
      if (/^\/(minijogos|memoria)$/.test(ultimaTela)) pilha.tirar((t) => t.origem && !t.erro);
      montarMenu();
      if (desligadaAqui()) { for (const selo of document.querySelectorAll('.clk-selo')) selo.remove(); tirarMedias(); tirarFiltros(); tirarDesejos(); tirarQuerO(); tirarSinais(); tirarTrocam(); tirarSemFoil(); tirarRepetidas(); tirarPuxadores(); tirarFixadas(); tirarAbertas(); tirarEmTroca(); tirarVsf(); tirarDiferencas(); tirarSaldo(); tirarNotas(); tirarSalvos(); tirarChat(); tirarOrdem(); tirarRaras(); tirarAcesas(); tirarMinhas(); tirarOlho(); tirarTipos(); alargarQuemQuer(); }
    }
    procurarPesadas(); // vale até com o script desligado na tela
    if (desligadaAqui()) return;
    // No Catálogo/Coleção a grade já tem os números: lá só as janelas (ex. "Propor troca") ganham selo.
    const seletor = ignorar() ? ':is(.modal__caixa,.avisos,.clk-lado) img[src*="/images/"]' : 'img[src*="/images/"]';
    porCss();
    aplicarAvisosNoTopo(); // relê a opção: ligada numa aba, vale nas outras
    examinarAvisos();
    espelharAvisos();
    examinarLeilao();
    examinarLeiloar();
    examinarHistorico();
    examinarLeilaoDaCarta();
    examinarMemoria();
    examinarQuemE();
    examinarFiltro();
    examinarDesejos();
    examinarBusca();
    examinarQuemTemEQuer();
    examinarQuemJaTem();
    examinarQuerO();
    examinarFiguras();
    arrumarFixadas();
    examinarSemFoil();
    examinarRepetidas();
    examinarTrocam();
    examinarSinais();
    examinarTipos();
    alargarQuemQuer();
    examinarAbertas();
    examinarMedianaNaTroca();
    examinarSaldo();
    examinarLado();
    examinarEmTroca();
    examinarVsf();
    examinarDiferencas();
    examinarNotas();
    examinarSalvos();
    examinarChat();
    examinarOrdem();
    examinarRaras();
    examinarAcesas();
    examinarMinhasDaObra();
    examinarMolduras();
    examinarOlho();
    for (const img of document.querySelectorAll(seletor)) {
      const k = chave(img.currentSrc || img.src);
      if (!k || vistos.get(img) === k) continue; // já tratada: a conferência mais barata vem primeiro
      // Sem selo: Chaveiro do perfil, Hall da fama e "Obras e grupos novos"
      if (img.closest(SEM_SELO) || semSeloNaTroca(img)) continue;
      if (img.matches('.clk-lado .tcg-card img:not(.tcg-card__img--a)')) continue; // foto repetida dos efeitos: a faixa já está na principal
      vistos.set(img, k);
      visivel.observe(img);
    }
  };

  let marcado = false;
  function agendar() {
    if (marcado) return;
    marcado = true;
    setTimeout(() => { marcado = false; examinar(); }, 300);
  }

  const iniciar = () => {
    // Só interessa quando entra elemento novo (fora dos selos) ou uma <img> troca de imagem.
    // Texto mudando (ex. "há 1 minuto") e os próprios selos não disparam nada.
    // Além disso, se algo aparece ou muda de classe dentro de uma carta que já tem selo (ex. o nome
    // surgindo depois que a carta do pacote vira), essa carta é medida de novo (no máximo 1x por quadro).
    const cartasParaMedir = new Set();
    let medirMarcado = false;
    const marcarCarta = (el) => {
      const carta = el.closest && el.closest('article, .mini, .opcao');
      if (!carta || !carta.querySelector('.clk-selo')) return;
      cartasParaMedir.add(carta);
      if (medirMarcado) return;
      medirMarcado = true;
      requestAnimationFrame(() => {
        medirMarcado = false;
        const lista = [...cartasParaMedir];
        cartasParaMedir.clear();
        for (const c of lista) remedirEm(c);
      });
    };
    const ehAviso = (n) => n.nodeType === 1 && (n.matches('.aviso--notificacao') || n.querySelector('.aviso--notificacao'));
    const ehDoJogo = (n) => n.nodeType === 1 && (n.matches('.avisos, .avisos > .aviso'));
    const relevante = (ms) => {
      acertarPesadas(); // aqui, antes de a tela ser desenhada: a tela que usa a regra já aparece certa
      // já aqui, antes de a tela ser desenhada: um aviso segurado não chega a piscar
      if (!desligadaAqui() && ms.some((m) => [...m.addedNodes].some(ehAviso))) { porCss(); examinarAvisos(true); }
      if (!desligadaAqui() && ms.some((m) => [...m.addedNodes].some(ehDoJogo))) espelharAvisos();
      if (!desligadaAqui() && document.querySelector('.busca-carta__item')) { porCss(); examinarBusca(); }
      // idem: a "Quem quer" já abre larga, em vez de crescer depois
      if (ms.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches('.modal') || n.querySelector('.modal'))))) {
        if (!desligadaAqui()) porCss();
        if (!desligadaAqui()) try { examinarTipos(); } catch (e) { console.warn(e); }
        alargarQuemQuer();
        // os painéis dos lados entram junto com a janela, na mesma imagem da tela
        if (!desligadaAqui()) try { examinarAbertas(); examinarLado(); } catch (e) { console.warn(e); }
      }
      let novo = false;
      for (const m of ms) {
        const alvo = m.target;
        if (alvo.nodeType !== 1 || alvo.closest('.clk-selo, .clk-media, .clk-pilha')) continue;
        if (m.type === 'attributes') {
          if (m.attributeName === 'src' && alvo.tagName === 'IMG') novo = true;
          else if (m.attributeName === 'class' && !alvo.classList.contains('clk-selo')) marcarCarta(alvo);
          continue;
        }
        // carta tirada da troca: o painel de propostas em aberto precisa saber
        if ([...m.removedNodes].some((n) => n.nodeType === 1 && n.matches('.resumo-troca__carta'))) novo = true;
        // filtros da "Quem quer" recolhidos ou sem o campo de ordem: ver examinarTipos
        if ([...m.removedNodes].some((n) => n.nodeType === 1 && n.matches('.filtros__meio, .donos__ordem'))) novo = true;
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && !n.matches('.clk-selo, .clk-media')) { novo = true; marcarCarta(alvo); }
        }
      }
      return novo;
    };
    new MutationObserver((ms) => { if (relevante(ms)) agendar(); }).observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'class'],
    });
    agendar();
    contarNovidade();
    checarVersao();
    setInterval(checarVersao, 60 * 1000); // só consulta quando completar 1 h
    document.addEventListener('visibilitychange', checarVersao);
    procurarMedianas();
    setInterval(procurarMedianas, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', procurarMedianas);
  };
  // ---------- "Quem quer": só quem tem carta rara de um tipo na sua lista de desejos ----------
  // A lista do jogo não diz que cartas cada pessoa tem. A busca é a mesma que ele faz ao abrir a linha dela, 1 por pessoa, e a
  // resposta já traz a contagem de todos os tipos: trocar de tipo não busca de novo. Só busca com um tipo ligado.
  const TIPOS_DA_LISTA = { holo: 'holo', shard: 'shard', lent: 'lent', pix: 'pix', inv: 'inv', prism: 'prism', hal: 'halloween', nat: 'christmas' }; // chave em RARAS -> nome na contagem do site
  const TTL_RARAS = PRAZOS.raras;
  const PESSOAS_POR_VEZ = 10;
  const BUSCA_DAS_RARAS = { group_by: 'character', include_summary: 'true', page: '1', wanted_parts: 'both', wanted_only: 'true', unlocked_only: 'true', untradeable_last: 'true', free_only: 'true' };
  const rarasDaPessoa = new Map(); // id da pessoa -> { em, n: contagem por tipo, ou null se o site não deixou ver }
  const filtrosDeTipo = new Map(); // .modal__caixa -> { el, texto, tipos, rodando }
  let meuId = null;
  const guardarRaras = (id, d) => {
    rarasDaPessoa.set(id, { em: Date.now(), n: (d && d.summary && d.summary.by_rarity) || null });
    guardarCurto('raras', id, rarasDaPessoa.get(id));
  };
  // A busca do script traz 48 cartas, as mais raras primeiro. A do jogo traz 12 e deixa algumas para o fim (untradeable_last),
  // mesmo raras: por isso a carta do tipo escolhido podia não aparecer.
  // "Incluir fora da lista": as contas são outras, guardadas à parte. A chave deixa de ser só o id da pessoa: "<id>:todas" é a coleção
  // inteira (a contagem por tipo) e "<id>:todas:<tipo>" as mais queridas de um tipo, ou de todos se ele for vazio. O site filtra o
  // tipo: numa coleção de milhares de cartas, as raras não estariam entre as 48 mais queridas.
  const chaveDaPessoa = (f, id) => (f.fora ? id + ':todas' : id);
  const chavesQueridas = (f, id) => (f.fora ? (f.tipos.length ? f.tipos : ['']).map((t) => `${id}:todas:${t}`) : [id]);
  const buscaDasCartas = (chave, eu, mais = {}) => {
    const { untradeable_last: _, wanted_parts, wanted_only, ...busca } = BUSCA_DAS_RARAS, [id, todas, tipo] = chave.split(':');
    const recorte = todas ? (tipo ? { rarity: tipo } : {}) : { wanted_parts, wanted_only, wanted_user_id: eu };
    return `/users/${encodeURIComponent(id)}/cards?${new URLSearchParams({ ...busca, ...recorte, per_page: '48', ...mais })}`;
  };
  const cartasDaPessoa = new Map(); // id da pessoa -> { em, total, slots }
  const guardarCartas = (id, d) => {
    cartasDaPessoa.set(id, { em: Date.now(), total: d.total || 0, slots: d.slots || [] });
    guardarCurto('cartas', id, cartasDaPessoa.get(id));
  };
  // O que o banco tem de cada pessoa vem para a memória, uma vez por visita: quem já foi visto não gasta busca.
  const trazidas = new Map(); // id da pessoa -> Promise
  const trazerPessoas = (ids) => Promise.all(ids.map((id) => {
    if (!trazidas.has(id)) {
      trazidas.set(id, Promise.all([['raras', rarasDaPessoa], ['queridas', queridasDaPessoa], ['cartas', cartasDaPessoa]].map(async ([tipo, mapa]) => {
        const g = await pegarCurto(tipo, id), tenho = mapa.get(id);
        if (g && !(tenho && tenho.em >= g.em)) mapa.set(id, g);
      })).catch((e) => console.warn(e)));
    }
    return trazidas.get(id);
  }));
  const guardarMeuId = (id) => {
    if (!id || id === meuId) return;
    meuId = id;
    guardarCurto('eu', 'id', { em: Date.now(), id });
  };
  // Linha aberta pela pessoa: o jogo já fez a busca, e o script aproveita. Com outro filtro na busca, a contagem seria outra.
  const buscaDaLinha = (url) => {
    const u = new URL(url), id = (/^\/v1\/users\/([0-9a-f-]{36})\/cards$/i.exec(u.pathname) || [])[1], eu = u.searchParams.get('wanted_user_id');
    if (!id || !eu || [...u.searchParams].length !== Object.keys(BUSCA_DAS_RARAS).length + 1) return null;
    return Object.entries(BUSCA_DAS_RARAS).some(([k, v]) => u.searchParams.get(k) !== v) ? null : { id, eu };
  };
  // A mesma resposta traz a lista de desejos inteira da pessoa: dela sai o selo laranja nas cartas da linha, sem busca nenhuma.
  const desejosDaPessoa = new Map(); // id da pessoa -> { nome, personagens, obras }
  const guardarDesejos = (url, j) => {
    const id = (/^\/v1\/users\/([0-9a-f-]{36})\/cards$/i.exec(new URL(url).pathname) || [])[1], w = j && j.wishlist;
    if (!id || !w) return;
    desejosDaPessoa.set(id, {
      nome: j.display_name || j.nickname || '',
      personagens: new Set((w.characters || []).map((c) => c.character_id)),
      obras: new Set((w.works || []).map((o) => o.id)),
    });
  };
  const lerRarasDoJogo = (url, j) => {
    guardarDesejos(url, j);
    const b = buscaDaLinha(url);
    if (!b) return;
    guardarMeuId(b.eu);
    guardarRaras(b.id, j);
  };
  // Ordem das cartas na linha aberta: o tipo ligado no filtro, a raridade (a ordem do site: raras, depois o nível; foil antes da
  // comum do mesmo nível) e, no empate, mais corações.
  const ORDEM_DAS_RARAS = ['holo', 'shard', 'lent', 'pix', 'inv', 'prism', 'hal', 'nat'];
  const tipoDaCarta = (c) => tipoDaVersao(versaoSolta(c.finish, c.level, c.foil));
  const pesoDaCarta = (c) => {
    const i = ORDEM_DAS_RARAS.indexOf(tipoDaCarta(c));
    return (i >= 0 ? 100 - i : c.level || 1) * 2 + (c.foil ? 1 : 0);
  };
  const porRaridade = (cartas, tipos, min = null) => [...cartas].sort((a, b) => (min !== null ? ((b.wanters_character || 0) >= min) - ((a.wanters_character || 0) >= min) : 0)
    || tipos.includes(tipoDaCarta(b)) - tipos.includes(tipoDaCarta(a))
    || pesoDaCarta(b) - pesoDaCarta(a) || (b.wanters_character || 0) - (a.wanters_character || 0));
  // Linha aberta com "Incluir fora da lista": as cartas de cada tipo ligado que a pessoa tem (1 busca por tipo, ou nenhuma se o filtro de
  // corações já as leu); sem tipo, as mais raras dela, ou as mais queridas com o filtro de corações.
  const cartasDeFora = async (f, b) => {
    const r = rarasDe(chaveDaPessoa(f, b.id)), porCoracoes = f.min !== null || f.tipos.length > 0;
    const chaves = porCoracoes ? chavesQueridas(f, b.id).filter((k) => { const t = k.split(':')[2]; return !t || !r || (r.n && r.n[TIPOS_DA_LISTA[t]] > 0); }) : [chaveDaPessoa(f, b.id)];
    await comPrazo(trazerPessoas(chaves), 2000, 'cartas guardadas').catch(() => {});
    const partes = await Promise.all(chaves.map(async (k) => {
      const g = cartasDaPessoa.get(k);
      if (!g || Date.now() - g.em > PRAZOS.cartas) guardarCartas(k, await api(buscaDasCartas(k, b.eu, porCoracoes ? { sort: 'wanted' } : {}), true));
      return cartasDaPessoa.get(k);
    }));
    return { slots: partes.flatMap((x) => x.slots), total: partes.reduce((t, x) => t + x.total, 0) };
  };
  // O jogo mostra só as 12 que recebe. Quando a pessoa tem mais, o script vê as outras (1 busca; 2 com mais de 48 cartas) e
  // entrega ao jogo as 12 primeiras da ordem acima. Se algo falhar ou demorar, vão as 12 dele, também em ordem.
  const cartasEmOrdem = async (url, j) => {
    const b = buscaDaLinha(url);
    if (!b || !j || !Array.isArray(j.slots) || desligadaAqui()) return j;
    const f = [...filtrosDeTipo].filter(([caixa]) => caixa.isConnected).map(([, x]) => x).find((x) => filtrando(x) || x.carta || x.fora);
    let cartas = j.slots, total = j.total, cabem = j.slots.length;
    if (f && f.fora && !f.carta) {
      try {
        const todas = await comPrazo(cartasDeFora(f, b), 8000, 'cartas fora da lista');
        cartas = todas.slots;
        total = todas.total;
        cabem = 12;
      } catch (e) { console.warn(e); }
    } else if (j.total > cartas.length) {
      try {
        await comPrazo(trazerPessoas([b.id]), 2000, 'cartas guardadas').catch(() => {});
        const g = cartasDaPessoa.get(b.id);
        const ver = async () => {
          if (!g || Date.now() - g.em > 5 * 60 * 1000) guardarCartas(b.id, await api(buscaDasCartas(b.id, b.eu), true));
          const c = cartasDaPessoa.get(b.id);
          if (c.total > c.slots.length && !c.queridas) c.queridas = (await api(buscaDasCartas(b.id, b.eu, { sort: 'wanted' }), true)).slots || [];
          return [...c.slots, ...(c.queridas || [])];
        };
        const vistas = new Map();
        for (const c of await comPrazo(ver(), 5000, 'cartas da pessoa')) vistas.set(c.character_id + '|' + versaoSolta(c.finish, c.level, c.foil), c);
        if (vistas.size >= cartas.length) cartas = [...vistas.values()];
      } catch (e) { console.warn(e); }
    }
    const slots = porRaridade(cartas, f && !f.carta ? f.tipos : [], f && !f.carta ? f.min : null).slice(0, cabem);
    const donos = f && donosDe(f.carta);
    if (!donos || !donos.mapa.has(b.id)) return { ...j, slots, total };
    // Com uma carta procurada, ela vem na frente, esteja ou não na lista de desejos (1 busca).
    let dela = [];
    const { cid } = f.carta;
    try {
      const busca = new URLSearchParams({ group_by: 'character', page: '1', per_page: '48', character_id: cid, wanted_user_id: b.eu, unlocked_only: 'true', free_only: 'true' });
      dela = ((await comPrazo(api(`/users/${encodeURIComponent(b.id)}/cards?${busca}`, true), 5000, 'carta procurada')).slots || []).filter((c) => c.character_id === cid);
    } catch (e) { console.warn(e); }
    const juntas = [...porRaridade(dela, f.tipos), ...slots.filter((c) => !dela.length || c.character_id !== cid)].slice(0, Math.max(12, j.slots.length));
    return { ...j, slots: juntas, total: Math.max(j.total || 0, juntas.length) };
  };
  // A própria "Quem quer" diz quantas cartas da sua lista cada pessoa tem: quem não tem nenhuma não gasta busca.
  const temDaLista = new Map(); // id da pessoa -> quantas
  const lerQuemQuer = (j) => {
    for (const u of j.wanters || []) {
      if (typeof u.has_for_viewer === 'number') temDaLista.set(u.user_id, u.has_for_viewer);
      if (u.has_for_viewer === 0) guardarRaras(u.user_id, null);
    }
  };
  // Filtro de corações: 1 busca por pessoa, as 48 cartas mais queridas dela que estão na sua lista. O site ordena por personagem + 5% da
  // obra: quem ainda não foi lido não passa da nota da última carta. Só quando essa nota ainda alcança o mínimo é que lê a página seguinte.
  const PESSOAS_POR_PAGINA = 12, MAX_PAGINAS_POR_PESSOA = 4;
  const queridasDaPessoa = new Map(); // id da pessoa -> { em, paginas, piso, cartas: [{ quer, tipo }] }
  const queridasDe = (id) => { const q = queridasDaPessoa.get(id); return q && Date.now() - q.em < TTL_RARAS ? q : null; };
  const lerQueridas = async (id) => { // id: uma das chavesQueridas
    const antes = queridasDe(id), pagina = (antes ? antes.paginas : 0) + 1;
    const d = await api(buscaDasCartas(id, meuId, { sort: 'wanted', page: String(pagina) }), true), slots = d.slots || [];
    guardarRaras(id.split(':').slice(0, 2).join(':'), d); // a contagem vem inteira, mesmo com um tipo só na busca
    if (pagina === 1 && id.includes(':')) guardarCartas(id, d);
    const ultima = slots[slots.length - 1], acabou = !ultima || pagina * 48 >= (d.total || 0);
    queridasDaPessoa.set(id, {
      em: antes ? antes.em : Date.now(), paginas: pagina,
      piso: acabou ? -1 : (ultima.wanters_character || 0) + 0.05 * (ultima.wanters_work || 0),
      cartas: [...(antes ? antes.cartas : []), ...slots.map((c) => ({ quer: c.wanters_character || 0, tipo: tipoDaCarta(c) }))],
    });
    guardarCurto('queridas', id, queridasDaPessoa.get(id));
  };
  // Com mais de um tipo ligado, basta a pessoa ter um deles.
  const temTipo = (f, r) => !!(r && r.n) && f.tipos.some((t) => r.n[TIPOS_DA_LISTA[t]] > 0);
  const deOnde = (f, resto) => (f.fora ? 'na lista de desejos ou fora dela' : resto);
  const nomeDosTipos = (f) => {
    const nomes = f.tipos.map((t) => Object.keys(RARAS).find((n) => RARAS[n][1] === t));
    return nomes.length > 1 ? nomes.slice(0, -1).join(', ') + ' ou ' + nomes[nomes.length - 1] : nomes[0] || '';
  };
  // true: tem carta com esse mínimo de corações (e de um dos tipos ligados); false: não tem; null: falta ver
  const olharQueridas = (f, id) => { // -> { tem, falta: a chave a ler agora }
    const r = rarasDe(chaveDaPessoa(f, id));
    if (r && (!r.n || (f.tipos.length && !temTipo(f, r)))) return { tem: false };
    let falta = null;
    for (const k of chavesQueridas(f, id)) {
      const tipo = k.split(':')[2], q = queridasDe(k);
      if (tipo && r && !(r.n[TIPOS_DA_LISTA[tipo]] > 0)) continue;
      if (q && q.cartas.some((c) => c.quer >= f.min && (!f.tipos.length || f.tipos.includes(c.tipo)))) return { tem: true };
      if (!q || (q.piso >= f.min && q.paginas < MAX_PAGINAS_POR_PESSOA)) falta = falta || k;
    }
    return falta ? { tem: null, falta } : { tem: false };
  };
  const temQuerida = (f, id) => olharQueridas(f, id).tem;
  const filtrando = (f) => f.tipos.length > 0 || f.min !== null;
  const rarasDe = (id) => { const r = rarasDaPessoa.get(id); return r && Date.now() - r.em < TTL_RARAS ? r : null; };
  const donoDaLinha = (item) => {
    const nome = Object.keys(item).find((n) => n.startsWith('__reactFiber$'));
    for (let f = nome && item[nome], n = 0; f && n < 4; f = f.return, n++) {
      const p = f.memoizedProps && f.memoizedProps.pessoa;
      if (p && p.id) return p;
    }
    return null;
  };
  const pessoaDaLinha = (item) => (donoDaLinha(item) || {}).id || null;
  const linhasDaJanela = (caixa) => [...caixa.querySelectorAll('.donos > .donos__item')].map((el) => ({ el, id: pessoaDaLinha(el) }));
  // sem as pessoas que o "Sem quem já tem" escondeu: não entram na conta nem gastam busca
  const linhasQueContam = (caixa) => linhasDaJanela(caixa).filter(({ el }) => !el.hasAttribute('data-clk-repetida'));
  // "Quem tem": o coração (ou a obra) de quem também tem a carta na lista de desejos, do lado das cópias. Vem da lista da "Quem quer",
  // 1 busca a cada 100 pessoas. Obra muito querida daria até 40 buscas por personagem: aí lê só quem quer o personagem, e quem quer
  // a obra vem de lerQueremAObra: a lista inteira de um personagem qualquer dela, lida uma vez para todos os outros.
  // (O site tem /works/<obra>/wanters, mas ela só entrega as 100 primeiras pessoas.)
  const MAX_PAGINAS_COM_OBRA = 10, MAX_PAGINAS_DE_DESEJOS = 20;
  const queremACarta = new Map(); // personagem -> { em, lendo, falhou, semObra, pessoas: id -> 'personagem' ou 'obra' }
  const MAX_PAGINAS_DA_OBRA = 80;
  const queremAObra = new Map(); // obra -> { em, lendo, falhou, pronta, cid, pagina, pessoas: Set de ids }
  const lerQueremAObra = async (wid, cid, precisa) => {
    let o = queremAObra.get(wid);
    if (o && (o.lendo || (o.falhou && Date.now() - o.falhou < ESPERA_FALHA) || (o.pronta && Date.now() - o.em < PRAZOS.queremobra))) return;
    // leitura interrompida (janela fechada, recusa) continua da página em que parou, se for o mesmo personagem
    if (!o || Date.now() - o.em >= PRAZOS.queremobra) o = { em: Date.now(), pronta: false, cid, pagina: 0, pessoas: new Set() };
    if (o.cid !== cid) { o.cid = cid; o.pagina = 0; }
    o.lendo = true;
    o.falhou = 0;
    queremAObra.set(wid, o);
    try {
      const guardada = !o.pagina && await pegarCurto('queremobra', wid);
      if (guardada) { Object.assign(o, { em: guardada.em, pessoas: guardada.pessoas, pronta: true }); return; }
      for (let total = o.pagina + 1; o.pagina < Math.min(total, MAX_PAGINAS_DA_OBRA);) {
        while (vagasNoMinuto() <= 0 && precisa()) await sono(2000); // lista longa: espera o minuto ter folga
        const res = await naFila([], async () => {
          await esperarVez();
          const n = !o.pagina || siteReclamou() ? 1 : Math.max(1, Math.min(5, vagasNoMinuto(), Math.min(total, MAX_PAGINAS_DA_OBRA) - o.pagina));
          return Promise.all(Array.from({ length: n }, (_, i) => api(`/catalog/${encodeURIComponent(cid)}/wanters?offset=${(o.pagina + i) * 100}`, true)));
        }, { precisa, nota: () => 8 });
        if (res === 'pulado') return;
        for (const d of res) for (const u of d.wanters || []) if (u.work) o.pessoas.add(u.user_id);
        total = Math.ceil((res[0].total || 0) / 100);
        o.pagina += res.length;
        agendar();
      }
      o.pronta = true;
      guardarCurto('queremobra', wid, { em: o.em, pessoas: o.pessoas });
    } catch (e) {
      console.warn(e);
      o.falhou = Date.now();
      setTimeout(agendar, ESPERA_FALHA + 500);
    } finally { o.lendo = false; agendar(); }
  };
  const lerQueremACarta = async (cid, precisa) => {
    const antes = queremACarta.get(cid);
    if (antes && (antes.lendo || Date.now() - antes.em < (antes.falhou ? ESPERA_FALHA : PRAZOS.querem))) return;
    const q = { em: Date.now(), lendo: true, falhou: false, semObra: !!antes && antes.semObra, pessoas: antes ? antes.pessoas : new Map() };
    queremACarta.set(cid, q);
    const novas = new Map();
    const ler = async (paginas, filtro) => {
      const res = await naFila([], async () => {
        await esperarVez();
        return Promise.all(paginas.map((p) => api(`/catalog/${encodeURIComponent(cid)}/wanters?offset=${p * 100}${filtro}`, true)));
      }, { precisa, nota: () => 9 });
      if (res === 'pulado') return null;
      for (const d of res) for (const u of d.wanters || []) if (u.character || u.work) novas.set(u.user_id, u.character ? 'personagem' : 'obra');
      const total = Math.ceil((res[0].total || 0) / 100);
      if (filtro || total <= MAX_PAGINAS_COM_OBRA) { for (const [id, tipo] of novas) q.pessoas.set(id, tipo); agendar(); }
      return total;
    };
    try {
      const guardada = !antes && await pegarCurto('querem', cid);
      // sem "semObra" é de uma versão antiga, que não dizia se a obra ficou de fora
      if (guardada && 'semObra' in guardada) { q.em = guardada.em; q.pessoas = guardada.pessoas; q.semObra = guardada.semObra; return; }
      let filtro = '', total = await ler([0], filtro);
      if (total > MAX_PAGINAS_COM_OBRA) {
        novas.clear(); // sem a lista toda, o selo da obra sairia só em alguns: ele vem da lista da obra
        q.semObra = true;
        filtro = '&scope=character';
        total = await ler([0], filtro);
      }
      for (let p = 1; total !== null && p < Math.min(total, MAX_PAGINAS_DE_DESEJOS);) {
        const n = siteReclamou() ? 1 : Math.max(1, Math.min(5, vagasNoMinuto(), Math.min(total, MAX_PAGINAS_DE_DESEJOS) - p));
        if (await ler(Array.from({ length: n }, (_, i) => p + i), filtro) === null) total = null;
        p += n;
      }
      if (total === null) queremACarta.delete(cid); // fechou a janela no meio: lê de novo na próxima
      else { q.pessoas = novas; guardarCurto('querem', cid, { em: q.em, pessoas: novas, semObra: q.semObra }); }
    } catch (e) {
      console.warn(e);
      q.falhou = true;
      q.em = Date.now();
      setTimeout(agendar, ESPERA_FALHA + 500);
    } finally { q.lendo = false; agendar(); }
  };
  // Os corações e as obras desta carta ainda estão chegando? Falha não conta: ela tenta de novo sozinha, e ninguém fica preso esperando.
  const lendoDesejos = (carta, cid) => {
    const q = queremACarta.get(cid);
    if (!q || q.falhou) return false;
    const o = q.semObra && queremAObra.get(obraDaCarta(carta, cid));
    return q.lendo || !!(o && o.lendo);
  };
  const obraDaCarta = (carta, cid) => carta.obraId || ([...refs.values()].find((x) => x.cid === cid && x.wid) || {}).wid;
  const desejoDe = (carta, cid) => { // -> id da pessoa -> 'personagem', 'obra' ou ''
    const { pessoas, semObra, lendo } = queremACarta.get(cid) || {}, daObra = semObra && queremAObra.get(obraDaCarta(carta, cid));
    return (id) => (pessoas && pessoas.get(id)) || (daObra && !lendo && daObra.pessoas.has(id) ? 'obra' : '');
  };
  const examinarQuemTemEQuer = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const carta = /^\s*Quem tem/.test(caixa.textContent) ? cartaNoReact(caixa) : null, cid = carta && (carta.characterId || carta.id);
      if (!cid) { caixa.removeAttribute('data-clk-lendo-desejos'); continue; }
      lerQueremACarta(cid, () => caixa.isConnected);
      const { semObra, lendo, falhou } = queremACarta.get(cid) || {};
      const wid = semObra && obraDaCarta(carta, cid);
      if (wid && !lendo) lerQueremAObra(wid, cid, () => caixa.isConnected); // primeiro os corações
      const daObra = wid && queremAObra.get(wid);
      // depois de uma falha a leitura recomeça sozinha: até lá a lista segue incompleta, e o aviso fica
      caixa.toggleAttribute('data-clk-lendo-desejos', !!(lendo || falhou || (daObra && (daObra.lendo || daObra.falhou))));
      const desejo = desejoDe(carta, cid);
      for (const { el, id } of linhasDaJanela(caixa)) {
        const direita = el.querySelector('.donos__direita'), tipo = desejo(id);
        if (!direita) continue;
        let selo = direita.querySelector(':scope > .clk-desejo');
        if ((selo ? selo.dataset.tipo : '') === tipo) continue;
        if (selo) selo.remove();
        if (!tipo) continue;
        selo = document.createElement('span');
        selo.className = 'clk-desejo' + (tipo === 'obra' ? ' clk-so-obra' : '');
        selo.dataset.tipo = tipo;
        selo.innerHTML = tipo === 'obra' ? ICONE_OBRA : ICONE_QUER;
        selo.title = tipo === 'obra' ? 'Tem a obra na lista de desejos' : 'Tem este personagem na lista de desejos';
        selo.setAttribute('role', 'img');
        selo.setAttribute('aria-label', selo.title);
        direita.prepend(selo);
      }
    }
  };
  // A caixa das figurinhas do recado aumenta ao puxar os cantos de cima, e as figurinhas crescem junto. O tamanho fica guardado;
  // dois cliques voltam ao do jogo.
  const ALTURA_DAS_FIGURAS = 128;
  const porAlturaDasFiguras = (px) => {
    const raiz = document.documentElement, valor = px > ALTURA_DAS_FIGURAS ? px + 'px' : '';
    if (raiz.style.getPropertyValue('--clk-figuras') === valor) return;
    if (valor) raiz.style.setProperty('--clk-figuras', valor); else raiz.style.removeProperty('--clk-figuras');
  };
  const puxadorDasFiguras = () => {
    const el = document.createElement('div');
    let de = null; // { y, alto }: onde o arrasto começou
    const grade = () => el.nextElementSibling;
    const mudar = (px) => { // a figurinha que estava no alto da caixa continua lá
      const g = grade(), parte = g.scrollTop / g.scrollHeight;
      porAlturaDasFiguras(Math.round(Math.max(ALTURA_DAS_FIGURAS, Math.min(px, innerHeight * .45))));
      g.scrollTop = parte * g.scrollHeight;
    };
    const guardar = () => gmGravar('alturaDasFiguras', parseInt(document.documentElement.style.getPropertyValue('--clk-figuras'), 10) || 0);
    el.className = 'clk-puxar';
    el.title = 'Arraste para cima para aumentar as figurinhas. Dois cliques voltam ao tamanho normal';
    el.addEventListener('pointerdown', (ev) => {
      if (ev.button || !grade()) return;
      ev.preventDefault();
      el.setPointerCapture(ev.pointerId);
      el.setAttribute('data-clk-puxando', '');
      de = { y: ev.clientY, alto: parseFloat(getComputedStyle(grade()).maxHeight) || ALTURA_DAS_FIGURAS };
    });
    el.addEventListener('pointermove', (ev) => { if (de && grade()) mudar(de.alto + de.y - ev.clientY); });
    el.addEventListener('lostpointercapture', () => { if (!de) return; de = null; el.removeAttribute('data-clk-puxando'); guardar(); });
    el.addEventListener('dblclick', () => { if (grade()) { mudar(0); guardar(); } });
    return el;
  };
  const tirarPuxadores = () => { for (const x of document.querySelectorAll('.clk-puxar')) x.remove(); porAlturaDasFiguras(0); };
  const examinarFiguras = () => {
    for (const x of document.querySelectorAll('.clk-puxar')) if (!x.nextElementSibling || !x.nextElementSibling.matches('.recado__grade')) x.remove();
    const grades = document.querySelectorAll('.recado__figurinha > .recado__grade');
    if (!grades.length || document.querySelector('[data-clk-puxando]')) return;
    porAlturaDasFiguras(Number(gmLer('alturaDasFiguras', 0)) || 0);
    for (const g of grades) if (!g.previousElementSibling || !g.previousElementSibling.matches('.clk-puxar')) g.before(puxadorDasFiguras());
  };
  // Figurinhas fixadas sem limite. O jogo guarda só 8, no próprio navegador (nada vai para o site). A lista inteira fica com o script,
  // que atende o clique no alfinete e põe as fixadas no topo; as 8 primeiras vão para a lista do jogo, e valem com o script desligado.
  const FIXADAS_DO_JOGO = 'cartinha:figurinhas-fixadas', MAX_DO_JOGO = 8;
  const fixadasDoJogo = () => { try { const l = JSON.parse(localStorage.getItem(FIXADAS_DO_JOGO) || '[]'); return Array.isArray(l) ? l.map(String) : []; } catch { return []; } };
  const figurasFixadas = () => { // a mais nova primeiro, como no jogo; as fixadas com o script desligado entram na frente
    const l = gmLer('figurinhasFixadas', []), minhas = Array.isArray(l) ? l : [];
    return [...fixadasDoJogo().filter((id) => !minhas.includes(id)), ...minhas];
  };
  const codigoDaFigura = (li) => { const n = Object.keys(li).find((k) => k.startsWith('__reactFiber$')); return n && li[n].key != null ? String(li[n].key) : ''; };
  const marcarFigura = (li, fixa, ordem) => {
    if (li.style.order !== ordem) li.style.order = ordem;
    if (li.classList.contains('is-fixada') !== fixa) li.classList.toggle('is-fixada', fixa);
    const b = li.querySelector('.recado__fixar');
    if (!b || b.getAttribute('aria-pressed') === String(fixa)) return;
    b.setAttribute('aria-pressed', String(fixa));
    b.title = fixa ? 'Desafixar do topo' : 'Fixar no topo';
    const nome = ((li.querySelector('button:not(.recado__fixar)') || {}).title || '').trim();
    b.setAttribute('aria-label', fixa ? `Desafixar ${nome}` : `Fixar ${nome} no topo`);
  };
  const arrumarFixadas = () => {
    const grades = document.querySelectorAll('.recado__grade');
    if (!grades.length) return;
    const lugar = new Map(figurasFixadas().map((id, i, todas) => [id, String(i - todas.length)])); // ordem negativa: antes das outras
    for (const g of grades) for (const li of g.children) { const id = codigoDaFigura(li); if (id) marcarFigura(li, lugar.has(id), lugar.get(id) || ''); }
  };
  const tirarFixadas = () => {
    const doJogo = new Set(fixadasDoJogo());
    for (const li of document.querySelectorAll('.recado__grade > li')) marcarFigura(li, doJogo.has(codigoDaFigura(li)), '');
  };
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('.recado__grade .recado__fixar'), id = b && codigoDaFigura(b.closest('li'));
    if (!id || desligadaAqui()) return;
    ev.preventDefault();
    ev.stopPropagation(); // o jogo cortaria a lista em 8
    const antes = figurasFixadas(), lista = antes.includes(id) ? antes.filter((x) => x !== id) : [id, ...antes];
    gmGravar('figurinhasFixadas', lista);
    try { localStorage.setItem(FIXADAS_DO_JOGO, JSON.stringify(lista.slice(0, MAX_DO_JOGO))); } catch (e) { console.warn(e); }
    arrumarFixadas();
  }, true);
  // "Quem tem", com um tipo escolhido: quantas pessoas com ele estão abertas para troca. Vale a regra do "Só quem aceita trocar" do
  // jogo: a pessoa troca com você e não travou a carta. O jogo só tem as pessoas já mostradas; a conta lê a lista toda, 1 busca a
  // cada 100 pessoas, só depois que um tipo é escolhido e a lista de desejos chega. Os outros tipos da mesma carta saem da mesma lista.
  const leiturasDeDonos = new Map(); // personagem -> { lendo, falhou }
  const lerDonosParaContar = async (cid, precisa) => {
    const antes = leiturasDeDonos.get(cid);
    if (antes && (antes.lendo || Date.now() - antes.falhou < ESPERA_FALHA)) return;
    const l = { lendo: true, falhou: 0 }, d = { em: Date.now(), total: 0, pronto: true, erro: '', mapa: new Map() };
    leiturasDeDonos.set(cid, l);
    try {
      const guardada = await pegarCurto('donos', cid);
      if (guardada) { donosDaCarta.set(cid, Object.assign(d, { em: guardada.em, total: guardada.total, mapa: guardada.mapa })); return; }
      for (let pag = 0, paginas = 1; pag < paginas;) {
        const res = await naFila([], async () => {
          await esperarVez();
          const n = !pag || siteReclamou() ? 1 : Math.max(1, Math.min(5, vagasNoMinuto(), paginas - pag));
          return Promise.all(Array.from({ length: n }, (_, i) => api(`/catalog/${encodeURIComponent(cid)}/owners?offset=${(pag + i) * DONOS_POR_PAGINA}`, true)));
        }, { precisa, nota: () => 7 }); // depois dos corações (9) e das obras (8)
        if (res === 'pulado') return;
        for (const r of res) for (const o of r.owners || []) d.mapa.set(o.user_id, o);
        d.total = res[0].total || 0;
        paginas = Math.min(Math.ceil(d.total / DONOS_POR_PAGINA), MAX_PAGINAS_DA_BUSCA);
        pag += res.length;
      }
      donosDaCarta.set(cid, d);
      guardarCurto('donos', cid, { em: d.em, total: d.total, mapa: d.mapa });
    } catch (e) {
      console.warn(e);
      l.falhou = Date.now();
      setTimeout(agendar, ESPERA_FALHA + 500);
    } finally { l.lendo = false; agendar(); }
  };
  // "Quem quer": o ✓ de quem já tem a carta, do lado da seta. Vem da lista da "Quem tem" (1 busca a cada 100 donos), guardada por 10 min.
  const examinarQuemJaTem = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const carta = cartaDeQuemQuer(caixa), cid = carta && (carta.characterId || carta.id);
      if (!cid) continue;
      if (!donosDe({ cid })) lerDonosParaContar(cid, () => caixa.isConnected);
      const d = donosDaCarta.get(cid); // vencida, continua valendo na tela até a nova chegar
      if (!d || !d.pronto) continue;
      for (const { el, id } of linhasDaJanela(caixa)) {
        const direita = el.querySelector('.donos__direita'), dono = d.mapa.get(id);
        if (!direita) continue;
        let selo = direita.querySelector(':scope > .clk-ja-tem');
        if (!dono) { if (selo) selo.remove(); continue; }
        if (!selo) {
          selo = document.createElement('span');
          selo.className = 'clk-desejo clk-ja-tem';
          selo.innerHTML = ICONE_JA_TEM;
          selo.setAttribute('role', 'img');
          direita.prepend(selo);
        }
        const texto = 'Já tem esta carta: ' + [...new Set(versoesDe(dono).map(nomeDaVersao))].join(', ');
        if (selo.title !== texto) { selo.title = texto; selo.setAttribute('aria-label', texto); }
      }
    }
  };
  // "Quem quer": coração em quem quer o personagem, livro em quem quer a obra inteira, os dois em quem quer ambos. Sai do texto que o
  // jogo já põe embaixo do nome ("@fulano · quer o personagem e a obra inteira"): nenhuma busca. Esse texto fica sem o "quer o".
  const QUER_O = { personagem: [ICONE_QUER, 'Quer o personagem'], obra: [ICONE_OBRA, 'Quer a obra inteira'], ambos: [ICONE_QUER + '|' + ICONE_OBRA, 'Quer o personagem e a obra inteira'] };
  const frasesDoJogo = new WeakMap(); // texto encurtado -> { curta, inteira }, para devolver ao desligar
  const encurtarQuerO = (apelido) => {
    const no = apelido.lastChild;
    if (!no || no.nodeType !== 3) return;
    const inteira = no.data, curta = inteira.replace(/(^|· )quer [oa] (?=(?:personagem|obra)\b)([^·]*)$/, (_, antes, resto) => antes + resto.replace(' e a obra', ' e obra'));
    if (curta === inteira) return;
    frasesDoJogo.set(no, { curta, inteira });
    no.data = curta;
  };
  const tirarQuerO = () => {
    for (const e of document.querySelectorAll('.clk-quer-o')) e.remove();
    for (const e of document.querySelectorAll('.donos__item .pessoa__apelido')) {
      const no = e.lastChild, f = no && frasesDoJogo.get(no);
      if (f && no.data === f.curta) no.data = f.inteira;
    }
  };
  const examinarQuerO = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      if (!cartaDeQuemQuer(caixa)) continue; // na de uma obra inteira todos querem a mesma coisa
      for (const el of caixa.querySelectorAll('.donos > .donos__item')) {
        const direita = el.querySelector('.donos__direita'), apelido = el.querySelector('.pessoa__apelido');
        if (!direita || !apelido) continue;
        encurtarQuerO(apelido);
        const texto = apelido.textContent.split(' · ').pop(), quer = /^\s*(quer [oa] )?(personagem|obra)\b/.test(texto);
        const personagem = quer && /personagem/.test(texto), obra = quer && /\bobra\b/.test(texto);
        const tipo = personagem && obra ? 'ambos' : personagem ? 'personagem' : obra ? 'obra' : '';
        let selo = direita.querySelector(':scope > .clk-quer-o');
        if ((selo ? selo.dataset.quer : '') === tipo) continue;
        if (selo) selo.remove();
        if (!tipo) continue;
        const [icones, titulo] = QUER_O[tipo];
        selo = document.createElement('span');
        selo.className = 'clk-quer-o';
        selo.dataset.quer = tipo;
        selo.innerHTML = icones.split('|').map((i) => `<i>${i}</i>`).join('');
        selo.title = titulo;
        selo.setAttribute('role', 'img');
        selo.setAttribute('aria-label', titulo);
        direita.prepend(selo);
      }
    }
  };
  // "Sem foil": esconde quem só tem a carta em foil; com um tipo escolhido, quem só tem aquele tipo em foil. Fica guardado.
  const semFoil = () => gmLer('semFoil', false) === true;
  const doTipo = (v, nome) => {
    const [acabamento, nivel] = versaoSolta(v.finish, v.level).split('|');
    return RARAS[nome] ? acabamento === RARAS[nome][0] : acabamento === 'normal' && +nivel === ROMANOS.indexOf(nome.slice(6)) + 1;
  };
  const tirarSemFoil = () => {
    for (const x of document.querySelectorAll('.clk-sem-foil, .clk-so-foil')) x.remove();
    for (const x of document.querySelectorAll('[data-clk-so-foil]')) x.removeAttribute('data-clk-so-foil');
  };
  const examinarSemFoil = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const fichas = caixa.querySelector('.donos__filtros .filtros__fichas');
      if (!/^\s*Quem tem/.test(caixa.textContent)) continue;
      const tipo = fichasDeEstilo(caixa).find(ligada), ligado = semFoil();
      let temFoil = false, fora = 0;
      for (const el of caixa.querySelectorAll('.donos > .donos__item')) {
        const versoes = (donoDaLinha(el) || {}).versoes || [], contam = tipo ? versoes.filter((v) => doTipo(v, tipo.nome)) : versoes;
        if (versoes.some((v) => v.foil)) temFoil = true;
        const some = ligado && !!fichas && contam.length > 0 && contam.every((v) => v.foil);
        if (some) fora++;
        if (el.hasAttribute('data-clk-so-foil') !== some) el.toggleAttribute('data-clk-so-foil', some);
      }
      if (!fichas) continue;
      let b = fichas.querySelector(':scope > .clk-sem-foil'), aviso = caixa.querySelector('.clk-so-foil');
      if (!temFoil && !ligado) { if (b) b.remove(); } else {
        if (!b) {
          b = document.createElement('button');
          b.type = 'button';
          b.className = 'ficha clk-sem-foil';
          b.textContent = 'Sem foil';
          b.title = 'Esconder quem só tem a carta em foil';
          b.addEventListener('click', () => { gmGravar('semFoil', !semFoil()); examinarSemFoil(); examinarTrocam(); });
        }
        if (fichas.lastElementChild !== b) fichas.append(b); // os tipos que chegam com "Mostrar mais" entram antes dele
        if (b.getAttribute('aria-pressed') !== String(ligado)) b.setAttribute('aria-pressed', String(ligado));
      }
      if (!fora) { if (aviso) aviso.remove(); continue; }
      const texto = fora === 1 ? '1 pessoa só com foil escondida' : `${fora} pessoas só com foil escondidas`;
      if (!aviso) { aviso = document.createElement('p'); aviso.className = 'clk-so-foil'; fichas.parentElement.append(aviso); }
      if (aviso.textContent !== texto) aviso.textContent = texto;
    }
  };
  // Quem tem a carta e também a quer: a "Quem quer" esconde quem já tem (os do ✓) e a "Quem tem" esconde quem a deseja (os do coração ou
  // da obra). Vale o selo que já está na linha: não busca nada. Cada janela guarda a sua escolha.
  const REPETIDAS = {
    quer: { chave: 'semQuemJaTem', nome: 'Sem quem já tem', titulo: 'Esconder quem já tem esta carta', fim: ['que já tem a carta escondida', 'que já têm a carta escondidas'] },
    tem: { chave: 'semQuemQuer', nome: 'Sem quem quer', titulo: 'Esconder quem tem a carta e também a quer: o personagem ou a obra está na lista de desejos da pessoa', fim: ['que também quer a carta escondida', 'que também querem a carta escondidas'] },
  };
  const semRepetidas = (qual) => gmLer(REPETIDAS[qual].chave, false) === true;
  const tirarRepetidas = () => {
    for (const x of document.querySelectorAll('.clk-sem-repetidas, .clk-repetidas')) x.remove();
    for (const x of document.querySelectorAll('[data-clk-repetida]')) x.removeAttribute('data-clk-repetida');
  };
  const examinarRepetidas = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const qual = /^\s*Quem quer/.test(caixa.textContent) ? 'quer' : /^\s*Quem tem/.test(caixa.textContent) ? 'tem' : '';
      const carta = qual && cartaNoReact(caixa), f = filtrosDeTipo.get(caixa);
      // na "Quem quer" o botão fica na linha dos corações; na "Quem tem", no fim dos tipos, antes do "Sem foil"
      const lugar = !carta || !(carta.characterId || carta.id) ? null : qual === 'quer' ? f && f.cor.querySelector('.clk-filtro__linha') : caixa.querySelector('.donos__filtros .filtros__fichas');
      const ligado = !!lugar && semRepetidas(qual);
      let fora = 0;
      for (const el of caixa.querySelectorAll('.donos > .donos__item')) {
        const some = ligado && !!el.querySelector('.donos__direita > .clk-desejo');
        if (some) fora++;
        if (el.hasAttribute('data-clk-repetida') !== some) el.toggleAttribute('data-clk-repetida', some);
      }
      let b = caixa.querySelector('.clk-sem-repetidas'), aviso = caixa.querySelector('.clk-repetidas');
      if (!lugar) { if (b) b.remove(); if (aviso) aviso.remove(); continue; }
      const r = REPETIDAS[qual];
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'ficha clk-sem-repetidas' + (qual === 'quer' ? ' clk-fora-da-lista' : '');
        b.textContent = r.nome;
        b.title = r.titulo;
        b.addEventListener('click', () => {
          gmGravar(r.chave, !semRepetidas(qual));
          examinarRepetidas();
          examinarTrocam();
          const f = filtrosDeTipo.get(caixa);
          if (!f) return;
          aplicarTipo(caixa);
          if (filtrando(f) && !f.carta) procurarTipo(caixa); // quem voltou para a lista ainda não foi visto
        });
      }
      const foil = lugar.querySelector(':scope > .clk-sem-foil');
      if (qual === 'quer') { if (f.botaoFora.nextElementSibling !== b) f.botaoFora.after(b); } else if (b.parentElement !== lugar || b.nextElementSibling !== foil) lugar.insertBefore(b, foil);
      if (b.getAttribute('aria-pressed') !== String(ligado)) b.setAttribute('aria-pressed', String(ligado));
      if (!fora) { if (aviso) aviso.remove(); continue; }
      const texto = fora === 1 ? `1 pessoa ${r.fim[0]}` : `${fora} pessoas ${r.fim[1]}`;
      if (!aviso) { aviso = document.createElement('p'); aviso.className = 'clk-repetidas'; caixa.querySelector('.donos__filtros').append(aviso); }
      if (aviso.textContent !== texto) aviso.textContent = texto;
    }
  };
  const contarTrocas = (donos, nome, soSemFoil) => {
    let abertas = 0, fechadas = 0;
    for (const o of donos) {
      if (!(o.versions || []).some((v) => doTipo(v, nome) && !(soSemFoil && v.foil))) continue;
      if (o.locked || o.trades_with_viewer === false) fechadas++; else abertas++;
    }
    return { abertas, fechadas };
  };
  const tirarTrocam = () => { for (const x of document.querySelectorAll('.clk-trocam')) x.remove(); };
  const examinarTrocam = () => {
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const filtros = caixa.querySelector('.donos__filtros');
      if (!filtros) continue;
      const escolhido = () => (/^\s*Quem tem/.test(caixa.textContent) && fichasDeEstilo(caixa).find(ligada)) || null;
      const tipo = escolhido(), carta = tipo && cartaNoReact(caixa), cid = carta && (carta.characterId || carta.id);
      let linha = filtros.querySelector(':scope > .clk-trocam');
      if (!cid) { if (linha) linha.remove(); continue; }
      const d = donosDe({ cid }), pronto = d && d.pronto;
      // a lista de desejos vem primeiro; quando ela termina, a tela é examinada de novo e a contagem começa
      if (!pronto && !lendoDesejos(carta, cid)) lerDonosParaContar(cid, () => caixa.isConnected && !!escolhido());
      const l = leiturasDeDonos.get(cid), desejo = semRepetidas('tem') && desejoDe(carta, cid);
      const t = pronto && contarTrocas([...d.mapa.values()].filter((o) => !desejo || !desejo(o.user_id)), tipo.nome, semFoil());
      const html = t ? `<span style="--cor:var(--marca)"><b>${t.abertas}</b>${t.abertas === 1 ? 'aberta' : 'abertas'} para troca</span>`
        + `<span style="--cor:var(--erro)"><b>${t.fechadas}</b>${t.fechadas === 1 ? 'fechada' : 'fechadas'} para troca</span>`
        : l && l.falhou ? 'Não deu para contar agora. Tentando de novo…' : 'Contando quem troca…';
      if (!linha) { linha = document.createElement('p'); linha.className = 'clk-trocam'; filtros.append(linha); }
      if (linha.dataset.html === tipo.nome + semFoil() + !!desejo + html) continue;
      linha.dataset.html = tipo.nome + semFoil() + !!desejo + html;
      linha.innerHTML = html;
      linha.title = t ? `Pessoas que têm a carta em ${tipo.nome}${semFoil() ? ', sem contar as foil' : ''}${desejo ? ', sem contar quem também a quer' : ''}. Fechada: travou a carta ou não aceita trocar com você.`
        + (d.total > MAX_PAGINAS_DA_BUSCA * DONOS_POR_PAGINA ? ` Conta só os primeiros ${MAX_PAGINAS_DA_BUSCA * DONOS_POR_PAGINA} donos.` : '') : '';
    }
  };
  // O jogo enche de verde o sinal de troca de quem tem qualquer proposta em aberto com esta carta. Aqui ele só fica cheio se você
  // propôs uma troca manual com ela; Troca rápida e proposta recebida ficam só com o contorno. Sai da lista que o jogo já baixa.
  const tirarSinais = () => { for (const x of document.querySelectorAll('[data-clk-vazado]')) x.removeAttribute('data-clk-vazado'); };
  const examinarSinais = () => {
    const d = pendentesDoJogo.d;
    if (!d) return;
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      const sinais = caixa.querySelectorAll('.donos__item .donos__sinal--proposta');
      if (!sinais.length) continue;
      const carta = cartaNoReact(caixa), cid = carta && (carta.characterId || carta.id);
      if (!cid) continue;
      const manuais = new Set((d.sent || []).filter((t) => !t.counter_only && t.receiver
        && [...(t.offered_cards || []), ...(t.wanted_cards || [])].some((c) => c && c.character_id === cid)).map((t) => t.receiver.id));
      for (const x of sinais) x.toggleAttribute('data-clk-vazado', !manuais.has(pessoaDaLinha(x.closest('.donos__item'))));
    }
  };
  // "Buscar carta": em vez de perguntar as cartas de cada pessoa, pergunta uma vez quem tem a carta (a lista da "Quem tem", 1 busca
  // a cada 100 donos) e cruza com a "Quem quer". A lista já diz as versões e se está travada: os tipos não pedem busca nenhuma.
  const MAX_PAGINAS_DA_BUSCA = 20;
  const donosDaCarta = new Map(); // personagem -> { em, total, pronto, erro, mapa: id da pessoa -> dono }
  const donosDe = (carta) => { const d = carta && donosDaCarta.get(carta.cid); return d && Date.now() - d.em < PRAZOS.donos ? d : null; };
  const versoesDe = (dono) => (dono.versions || []).map((v) => versaoSolta(v.finish, v.level, v.foil));
  const procurarDonos = async (caixa) => {
    const f = filtrosDeTipo.get(caixa), carta = f && f.carta;
    if (!carta || donosDe(carta)) return;
    const d = { em: Date.now(), total: 0, pronto: false, erro: '', mapa: new Map() };
    donosDaCarta.set(carta.cid, d);
    const interessa = () => caixa.isConnected && f.carta === carta;
    const ler = async (pag) => {
      const r = await api(`/catalog/${encodeURIComponent(carta.cid)}/owners?offset=${pag * DONOS_POR_PAGINA}`, true);
      for (const o of r.owners || []) d.mapa.set(o.user_id, o);
      d.total = r.total || 0;
    };
    try {
      const guardada = await pegarCurto('donos', carta.cid);
      if (guardada) {
        Object.assign(d, { em: guardada.em, total: guardada.total, mapa: guardada.mapa, pronto: true });
        if (interessa()) aplicarTipo(caixa);
        return;
      }
      if (!interessa()) { donosDaCarta.delete(carta.cid); return; }
      await ler(0);
      const paginas = Math.min(Math.ceil(d.total / DONOS_POR_PAGINA), MAX_PAGINAS_DA_BUSCA);
      for (let pag = 1; pag < paginas; pag += 3) { // de 3 em 3, para não despejar tudo de uma vez no site
        if (!interessa()) { donosDaCarta.delete(carta.cid); return; }
        aplicarTipo(caixa);
        await Promise.all([pag, pag + 1, pag + 2].filter((p) => p < paginas).map(ler));
      }
      d.pronto = true;
      guardarCurto('donos', carta.cid, { em: d.em, total: d.total, mapa: d.mapa });
    } catch (e) {
      console.warn(e);
      donosDaCarta.delete(carta.cid);
      f.erro = pausaAte() > Date.now() ? 'O site pediu uma pausa. Tente de novo daqui a pouco.' : 'Não deu para ver quem tem esta carta. Tente de novo.';
    }
    if (interessa()) aplicarTipo(caixa);
  };
  const aplicarCarta = (f, linhas, mais) => {
    const d = donosDe(f.carta);
    let achadas = 0, travadas = 0;
    for (const { el, id } of linhas) {
      const dono = d && d.mapa.get(id), versoes = dono ? versoesDe(dono) : [];
      const serve = !!dono && (!f.tipos.length || versoes.some((v) => f.tipos.includes(tipoDaVersao(v))));
      if (serve && dono.locked) travadas++;
      const tem = serve && !dono.locked;
      if (tem) achadas++;
      if (el.hasAttribute('data-clk-fora') === tem) el.toggleAttribute('data-clk-fora', !tem);
      const linha = el.querySelector('.donos__linha'), rotulo = tem ? 'Tem: ' + versoes.map(nomeDaVersao).join(', ') : null;
      if (linha && linha.getAttribute('data-clk-tem') !== rotulo) { if (rotulo) linha.setAttribute('data-clk-tem', rotulo); else linha.removeAttribute('data-clk-tem'); }
    }
    if (f.erro) return f.erro;
    const tipo = f.tipos.length ? ' ' + nomeDosTipos(f) : '';
    return `Quem tem ${f.carta.nome}${tipo}: ${achadas === 1 ? '1 pessoa' : achadas + ' pessoas'} entre ${linhas.length}`
      + (travadas ? ` · ${travadas === 1 ? '1 com a carta travada ficou' : travadas + ' com a carta travada ficaram'} de fora` : '')
      + (!d || !d.pronto ? ' · procurando…' : '')
      + (d && d.pronto && d.total > MAX_PAGINAS_DA_BUSCA * DONOS_POR_PAGINA ? ` · só vi os primeiros ${MAX_PAGINAS_DA_BUSCA * DONOS_POR_PAGINA} donos` : '')
      + (mais && d && d.pronto ? ' · "Mostrar mais" procura nas próximas' : '');
  };
  const segurarAltura = (f, caixa) => { if (!filtrando(f) && !f.carta) f.altura = caixa.offsetHeight; };
  const escolherCarta = (caixa, carta) => {
    const f = filtrosDeTipo.get(caixa);
    if (!f) return;
    if (carta) segurarAltura(f, caixa);
    f.carta = carta;
    f.erro = '';
    aplicarTipo(caixa);
    if (carta) procurarDonos(caixa); else if (filtrando(f)) procurarTipo(caixa);
  };
  const sugestoesVistas = new Map(); // o que foi digitado -> cartas
  const porBuscaDeCarta = (caixa, campo) => {
    const doJogo = campo.querySelector('input.entrada');
    if (!doJogo) return;
    const modos = document.createElement('span'), entrada = document.createElement('input'), lista = document.createElement('div');
    modos.className = 'clk-modos';
    modos.setAttribute('role', 'group');
    modos.setAttribute('aria-label', 'O que buscar');
    modos.innerHTML = '<button type="button" aria-pressed="false">Jogador</button><button type="button" aria-pressed="true">Carta</button>';
    Object.assign(entrada, { type: 'search', className: 'entrada clk-busca-carta', placeholder: 'Buscar carta', autocomplete: 'off' });
    entrada.setAttribute('aria-label', 'Buscar carta');
    lista.className = 'clk-sugestoes';
    lista.hidden = true;
    let vez = 0, espera = 0;
    const fechar = () => { vez++; clearTimeout(espera); lista.hidden = true; lista.replaceChildren(); };
    const escolher = (e) => {
      fechar();
      entrada.value = e.character_name;
      escolherCarta(caixa, { cid: e.character_id, nome: `${e.character_name}${e.work && e.work.name ? ` (${e.work.name})` : ''}` });
    };
    const mostrar = (cartas) => {
      lista.replaceChildren(...cartas.map((e) => {
        const b = document.createElement('button'), img = document.createElement('img'), texto = document.createElement('span'), obra = document.createElement('small');
        b.type = 'button';
        img.alt = '';
        img.src = e.image_thumb || e.image || '';
        obra.textContent = [e.work && e.work.name, typeof e.owners === 'number' ? (e.owners === 1 ? '1 pessoa tem' : `${e.owners} pessoas têm`) : ''].filter(Boolean).join(' · ');
        texto.append(e.character_name, obra);
        b.append(img, texto);
        b.addEventListener('mousedown', (ev) => ev.preventDefault()); // o campo não perde o cursor
        b.addEventListener('click', () => escolher(e));
        return b;
      }));
      if (!cartas.length) lista.textContent = 'Nenhuma carta com esse nome';
      lista.hidden = false;
    };
    const sugerir = async () => {
      const q = entrada.value.trim().toLowerCase(), minha = ++vez;
      if (q.length < 2) { fechar(); return; }
      try {
        if (!sugestoesVistas.has(q)) sugestoesVistas.set(q, (await api(`/catalog?q=${encodeURIComponent(q)}&page=1&per_page=12`, true)).entries || []);
        const comeca = (e) => (String(e.character_name).toLowerCase().startsWith(q) ? 0 : 1); // quem começa com o digitado vem antes
        if (minha === vez) mostrar([...sugestoesVistas.get(q)].sort((a, b) => comeca(a) - comeca(b)));
      } catch (e) {
        console.warn(e);
        if (minha === vez) { lista.textContent = 'Não deu para buscar agora. Tente de novo daqui a pouco.'; lista.hidden = false; }
      }
    };
    entrada.addEventListener('input', () => {
      if (filtrosDeTipo.get(caixa)?.carta) escolherCarta(caixa, null);
      vez++;
      clearTimeout(espera);
      espera = setTimeout(sugerir, 450); // 1 busca quando a pessoa para de digitar, e não uma por letra
    });
    entrada.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); lista.querySelector('button')?.click(); }
      if (ev.key === 'Escape' && !lista.hidden) { ev.preventDefault(); ev.stopPropagation(); fechar(); }
    });
    entrada.addEventListener('blur', () => setTimeout(() => { if (!campo.contains(document.activeElement)) lista.hidden = true; }, 150));
    entrada.addEventListener('focus', () => { if (lista.childNodes.length) lista.hidden = false; });
    modos.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b || b.getAttribute('aria-pressed') === 'true') return;
      const naCarta = b === modos.lastElementChild;
      [...modos.children].forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      campo.toggleAttribute('data-clk-carta', naCarta);
      fechar();
      entrada.value = '';
      if (filtrosDeTipo.get(caixa)?.carta) escolherCarta(caixa, null);
      if (naCarta && doJogo.value) { // o nome digitado continuaria filtrando, escondido
        Object.getOwnPropertyDescriptor(pagina.HTMLInputElement.prototype, 'value').set.call(doJogo, '');
        doJogo.dispatchEvent(new Event('input', { bubbles: true }));
      }
      (naCarta ? entrada : doJogo).focus();
    });
    const comCursor = document.activeElement === doJogo;
    campo.append(entrada, modos, lista);
    campo.setAttribute('data-clk-carta', ''); // a janela abre em Carta
    if (comCursor) entrada.focus();
  };
  const aplicarTipo = (caixa) => {
    const f = filtrosDeTipo.get(caixa);
    if (!f) return;
    for (const b of f.el.children) { const v = String(f.tipos.includes(b.dataset.tipo)); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); }
    const lista = caixa.querySelector('.donos');
    const tipoDaLista = f.carta ? '' : f.tipos.join(' ');
    if (lista && (lista.dataset.clkTipo || '') !== tipoDaLista) { if (tipoDaLista) lista.dataset.clkTipo = tipoDaLista; else delete lista.dataset.clkTipo; }
    const linhas = linhasQueContam(caixa);
    f.texto.hidden = !filtrando(f) && !f.carta;
    if (f.cor.hidden !== !!f.carta) f.cor.hidden = !!f.carta; // carta procurada pelo nome: os corações já são os dela
    if (f.botaoFora.getAttribute('aria-pressed') !== String(f.fora)) f.botaoFora.setAttribute('aria-pressed', String(f.fora));
    const rotulo = f.min !== null && f.rodando && !f.parado ? 'Parar' : 'Buscar';
    if (f.buscar.textContent !== rotulo) f.buscar.textContent = rotulo;
    const restam = f.min !== null && !f.carta && rotulo === 'Buscar' && f.limite < linhas.length;
    if (f.mais.hidden === restam) f.mais.hidden = !restam;
    // A janela fica no meio da tela: sem segurar a altura, ela se mexeria a cada pessoa achada e o clique cairia fora.
    if (!f.texto.hidden) porEstilo(caixa, 'min-height', `min(${f.altura}px,100vh - 32px)`); else caixa.style.removeProperty('min-height');
    if (f.carta) {
      const texto = aplicarCarta(f, linhas, caixa.querySelector('.donos__mais-gente'));
      if (f.texto.textContent !== texto) f.texto.textContent = texto;
      return;
    }
    for (const el of caixa.querySelectorAll('[data-clk-tem]')) el.removeAttribute('data-clk-tem');
    let achadas = 0, vistas = 0;
    if (f.min !== null) {
      linhas.forEach(({ el, id }, i) => {
        const tem = i < f.limite ? (id ? temQuerida(f, id) : false) : null;
        if (tem !== null) vistas++;
        if (tem) achadas++;
        if (el.hasAttribute('data-clk-fora') === !!tem) el.toggleAttribute('data-clk-fora', !tem);
      });
      const nome = f.tipos.length ? nomeDosTipos(f) + ' ' : '', ate = Math.min(f.limite, linhas.length);
      const texto = `${nome}${deOnde(f, 'da sua lista')} com ${num(f.min)} corações ou mais: ${achadas === 1 ? '1 pessoa' : achadas + ' pessoas'}`
        + (vistas < ate ? ` · ${f.parado ? 'parei, vi' : (pausaAte() > Date.now() ? 'o site pediu uma pausa, ' : '') + 'vendo'} ${vistas} de ${ate}${f.parado ? '' : '…'}` : ` entre ${ate}`)
        + (caixa.querySelector('.donos__mais-gente') && vistas === linhas.length ? ' · "Mostrar mais" traz as próximas' : '');
      const inicial = texto[0].toUpperCase() + texto.slice(1);
      if (f.texto.textContent !== inicial) f.texto.textContent = inicial;
      return;
    }
    for (const { el, id } of linhas) {
      const r = f.tipos.length && id && rarasDe(chaveDaPessoa(f, id)), tem = temTipo(f, r);
      if (r) vistas++;
      if (tem) achadas++;
      const fora = f.tipos.length > 0 && !tem;
      if (el.hasAttribute('data-clk-fora') !== fora) el.toggleAttribute('data-clk-fora', fora);
    }
    if (!f.tipos.length) return;
    const mais = caixa.querySelector('.donos__mais-gente');
    const texto = `${nomeDosTipos(f)} ${deOnde(f, 'da sua lista de desejos')}: ${achadas === 1 ? '1 pessoa' : achadas + ' pessoas'}`
      + (vistas < linhas.length ? ` · ${pausaAte() > Date.now() ? 'o site pediu uma pausa, ' : ''}vendo ${vistas} de ${linhas.length}…` : ` entre ${linhas.length}`)
      + (mais && vistas === linhas.length ? ' · "Mostrar mais" procura nas próximas' : '');
    if (f.texto.textContent !== texto) f.texto.textContent = texto;
  };
  const procurarTipo = async (caixa) => {
    const f = filtrosDeTipo.get(caixa);
    if (!f || f.rodando) return;
    f.rodando = true;
    const precisa = () => caixa.isConnected && (f.min !== null ? !f.parado : f.tipos.length > 0) && !f.carta && filtrosDeTipo.get(caixa) === f;
    const faltam = () => {
      const linhas = linhasQueContam(caixa).filter(({ id }) => id);
      return f.min === null ? linhas.filter(({ id }) => !rarasDe(chaveDaPessoa(f, id))) : linhasQueContam(caixa).slice(0, f.limite).filter(({ id }) => id && temQuerida(f, id) === null);
    };
    let erros = 0;
    try {
      while (precisa() && erros < 5) {
        await trazerPessoas(linhasQueContam(caixa).filter(({ id }) => id).flatMap(({ id }) => [...new Set([chaveDaPessoa(f, id), ...(f.min !== null ? chavesQueridas(f, id) : [])])]));
        // Em grupos, no intervalo de sempre; antes, quem tem mais cartas da sua lista. Se o site andou reclamando, grupos menores.
        const quantas = Math.min(siteReclamou() ? 3 : PESSOAS_POR_VEZ, vagasNoMinuto());
        const grupo = faltam()
          .sort((a, b) => (temDaLista.get(b.id) || 0) - (temDaLista.get(a.id) || 0)).slice(0, Math.max(0, quantas));
        if (!grupo.length) {
          if (quantas > 0 || !faltam().length) break;
          await sono(1000); // já foram as buscas deste minuto
          continue;
        }
        try {
          if (!meuId) meuId = ((await pegarCurto('eu', 'id')) || {}).id || null;
          if (!meuId) {
            const eu = await naFila([], () => api('/me'), { precisa, nota: () => 4 });
            if (eu === 'pulado') break;
            guardarMeuId(eu && (eu.id || eu.user_id));
            if (!meuId) throw new Error('cartinha-likes: sem o código do jogador');
          }
          const ver = async ({ id }) => {
            const chave = chaveDaPessoa(f, id);
            try {
              if (f.min !== null) { const { falta } = olharQueridas(f, id); if (falta) await lerQueridas(falta); return; }
              const d = await api(buscaDasCartas(chave, meuId), true);
              guardarRaras(chave, d);
              guardarCartas(chave, d);
            } catch (e) {
              if (!/: (403|404) em /.test(e.message)) throw e;
              guardarRaras(chave, null); // coleção fechada: conta como quem não tem
            }
          };
          const res = await naFila([], async () => {
            await esperarVez();
            return Promise.allSettled(grupo.map(ver));
          }, { precisa, nota: () => 4 });
          if (res === 'pulado') break;
          const ruim = res.find((r) => r.status === 'rejected');
          if (ruim) throw ruim.reason;
          erros = 0;
        } catch (e) {
          console.warn(e);
          erros++; // o esperarVez() já espera a pausa do site antes do próximo grupo
        }
        aplicarTipo(caixa);
      }
    } finally { f.rodando = false; }
    if (f.min !== null) aplicarTipo(caixa); // o botão volta a "Buscar"
    if (erros >= 5 && filtrando(f) && !f.carta) { f.tipos = []; f.min = null; aplicarTipo(caixa); mostrarAviso('Não deu para ver as cartas das pessoas agora. Tente de novo daqui a pouco.'); }
  };
  // "a partir de X corações": o mesmo filtro da janela de troca, aqui para achar pessoas. Só busca quando se clica em Buscar.
  const porFiltroDeCoracoes = (caixa, f) => {
    const el = f.cor = document.createElement('div');
    el.className = 'clk-filtro';
    el.innerHTML = `<div class="clk-filtro__linha">
        <label title="Só quem tem, da sua lista de desejos, um personagem com pelo menos esse número de corações">${ICONE_QUER}<span>a partir de</span><input class="entrada" inputmode="numeric" maxlength="5" aria-label="Mínimo de corações"></label>
        <label title="Quantas pessoas ver: cada página são ${PESSOAS_POR_PAGINA} pessoas desta lista, 1 busca por pessoa"><span>Páginas</span><input class="entrada" inputmode="numeric" maxlength="3" value="${PAGINAS_FILTRO}" aria-label="Quantas páginas de pessoas ver"></label>
        <button type="button" class="ficha clk-fora-da-lista" aria-pressed="false" title="Contar também as cartas que não estão na sua lista de desejos">Incluir fora da lista</button>
        <button type="button" class="ficha" hidden>Buscar mais</button><button type="button" class="ficha">Buscar</button>
      </div>`;
    const [coracoes, paginas] = el.querySelectorAll('input');
    [f.botaoFora, f.mais, f.buscar] = el.querySelectorAll('button');
    f.botaoFora.addEventListener('click', () => {
      segurarAltura(f, caixa);
      f.fora = !f.fora;
      aplicarTipo(caixa);
      if (filtrando(f)) procurarTipo(caixa);
    });
    const comecar = (somar) => {
      const min = inteiro(coracoes), n = inteiro(paginas);
      if (min === null) { coracoes.focus(); return; }
      if (!n) { paginas.focus(); return; }
      segurarAltura(f, caixa);
      f.limite = n * PESSOAS_POR_PAGINA + (somar ? f.limite : 0);
      f.min = min;
      f.parado = false;
      procurarTipo(caixa);
      aplicarTipo(caixa);
    };
    f.buscar.addEventListener('click', () => {
      if (f.min === null || !f.rodando || f.parado) { comecar(false); return; }
      f.parado = true; // o que já foi achado continua na tela
      aplicarTipo(caixa);
    });
    f.mais.addEventListener('click', () => comecar(true));
    for (const campo of [coracoes, paginas]) campo.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); comecar(false); } });
    coracoes.addEventListener('input', () => { // apagou o número: desliga o filtro
      if (coracoes.value.trim() || f.min === null) return;
      f.min = null;
      aplicarTipo(caixa);
      if (f.tipos.length) procurarTipo(caixa);
    });
  };
  const tirarTipos = () => {
    for (const [caixa, f] of filtrosDeTipo) { f.tipos = []; f.fora = false; f.min = null; f.carta = null; f.el.remove(); f.cor.remove(); f.texto.remove(); caixa.style.removeProperty('min-height'); }
    filtrosDeTipo.clear();
    for (const el of document.querySelectorAll('.clk-modos, .clk-busca-carta, .clk-sugestoes')) el.remove();
    for (const nome of ['data-clk-fora', 'data-clk-tem', 'data-clk-carta']) for (const el of document.querySelectorAll(`[${nome}]`)) el.removeAttribute(nome);
  };
  const examinarTipos = () => {
    for (const [caixa, f] of filtrosDeTipo) {
      if (!caixa.isConnected) { filtrosDeTipo.delete(caixa); continue; }
      const recolhido = !caixa.querySelector('.donos__filtros > .filtros__meio');
      if (f.cor.hasAttribute('data-clk-recolhido') !== recolhido) f.cor.toggleAttribute('data-clk-recolhido', recolhido);
    }
    for (const meio of document.querySelectorAll('.modal__caixa .donos__filtros > .filtros__meio')) {
      const caixa = meio.closest('.modal__caixa');
      if (!/^\s*Quem quer/.test(caixa.textContent)) continue;
      let f = filtrosDeTipo.get(caixa);
      if (!f) {
        const el = document.createElement('div'), texto = document.createElement('p');
        el.className = 'clk-raras';
        el.setAttribute('role', 'group');
        el.setAttribute('aria-label', 'Só quem tem, da sua lista de desejos');
        el.innerHTML = Object.keys(TIPOS_DA_LISTA).map((tipo) => {
          const [nome, [, , sigla]] = Object.entries(RARAS).find(([, r]) => r[1] === tipo);
          const frase = `Só quem tem ${nome} da sua lista de desejos`;
          return `<button type="button" class="ficha" data-tipo="${tipo}" aria-pressed="false" aria-label="${frase}" title="${frase}"><i class="ficha__ponto tcg-lvl-${tipo}"></i>${sigla}</button>`;
        }).join('');
        texto.className = 'clk-raras__texto';
        texto.setAttribute('role', 'status');
        texto.hidden = true;
        f = { el, texto, tipos: [], fora: false, min: null, limite: 0, parado: false, carta: null, erro: '', rodando: false };
        porFiltroDeCoracoes(caixa, f);
        filtrosDeTipo.set(caixa, f);
        el.addEventListener('click', (ev) => {
          const b = ev.target.closest('button');
          if (!b) return;
          segurarAltura(f, caixa);
          f.tipos = Object.keys(TIPOS_DA_LISTA).filter((t) => f.tipos.includes(t) !== (t === b.dataset.tipo)); // liga ou desliga só o clicado
          aplicarTipo(caixa);
          if (!f.carta) procurarTipo(caixa);
        });
      }
      if (f.el.parentElement !== meio) meio.prepend(f.el);
      const ordem = meio.querySelector('.donos__ordem') ? 'sim' : 'nao';
      if (f.el.dataset.clkOrdem !== ordem) f.el.dataset.clkOrdem = ordem;
      if (f.cor.parentElement !== meio.parentElement) meio.parentElement.append(f.cor);
      if (f.texto.parentElement !== meio.parentElement) meio.parentElement.append(f.texto);
      const campo = meio.parentElement.querySelector('.filtros__topo .entrada-com');
      if (campo && !campo.querySelector('.clk-modos')) porBuscaDeCarta(caixa, campo);
      if (f.carta) aplicarTipo(caixa);
      else if (filtrando(f)) { aplicarTipo(caixa); procurarTipo(caixa); } // "Mostrar mais" e os outros filtros trazem gente nova
    }
  };
  // ---------- chat sem travar ----------
  // O site deixa todas as mensagens na página e, a cada mensagem que chega e a cada rolagem, o navegador recalcula o visual de
  // todas elas: com 400 passa de 100 ms, e a digitação engasga. As que estão longe da parte visível ficam marcadas para o
  // navegador pular (content-visibility), guardando a altura exata: a rolagem não muda. Perto da tela a marca sai.
  const LONGE_NO_CHAT = 1000; // px acima e abaixo do que aparece
  const chats = new Map();    // .chat__lista -> { olho, tamanho, vistas }
  const acordarMensagem = (m) => { m.removeAttribute('data-clk-longe'); m.style.removeProperty('--clk-altura'); };
  const vigiarChat = (lista) => {
    const olho = new IntersectionObserver((itens) => {
      const medidas = [];
      for (const { target: m, isIntersecting, boundingClientRect: r } of itens) {
        if (isIntersecting) { if (m.hasAttribute('data-clk-longe')) medidas.push([m]); continue; }
        if (!r.height || m.hasAttribute('data-clk-longe') || m.contains(document.activeElement)) continue; // sem altura: chat fechado
        const e = getComputedStyle(m);
        medidas.push([m, r.height - ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((t, x) => t + parseFloat(e[x]), 0)]);
      }
      // primeiro mede tudo, depois marca: marcar no meio faria o navegador recalcular a cada mensagem
      for (const [m, altura] of medidas) {
        if (altura === undefined) { acordarMensagem(m); continue; }
        m.style.setProperty('--clk-altura', altura + 'px');
        m.setAttribute('data-clk-longe', '');
      }
    }, { root: lista, rootMargin: LONGE_NO_CHAT + 'px 0px' });
    const chat = { olho, vistas: new WeakSet(), largura: lista.clientWidth };
    // com outra largura o texto quebra diferente: mede tudo de novo
    chat.tamanho = new ResizeObserver(() => {
      if (lista.clientWidth === chat.largura) return;
      chat.largura = lista.clientWidth;
      for (const m of lista.querySelectorAll('.chat-msg')) { acordarMensagem(m); olho.unobserve(m); olho.observe(m); }
    });
    chat.tamanho.observe(lista);
    return chat;
  };
  const largarChat = (lista, chat) => { chat.olho.disconnect(); chat.tamanho.disconnect(); chats.delete(lista); };
  const tirarChat = () => {
    for (const [lista, chat] of chats) { largarChat(lista, chat); lista.querySelectorAll('[data-clk-longe]').forEach(acordarMensagem); }
  };
  const examinarChat = () => {
    for (const [lista, chat] of chats) if (!lista.isConnected) largarChat(lista, chat);
    for (const lista of document.querySelectorAll('.chat__lista')) {
      let chat = chats.get(lista);
      if (!chat) chats.set(lista, chat = vigiarChat(lista));
      for (const m of lista.querySelectorAll('.chat-msg')) {
        if (chat.vistas.has(m)) continue;
        chat.vistas.add(m);
        chat.olho.observe(m);
      }
    }
  };

  // ---------- "vsf": recusar uma proposta recebida sem abrir a janela ----------
  // Aciona o "Recusar" do próprio jogo e confirma na janela dele, que fica escondida e sem recado. Uma recusa por vez.
  // Se a janela não aparecer ou o site não responder, ela volta a ser mostrada e a pessoa resolve por ali.
  const ESPERA_VSF = 8000;
  let filaVsf = Promise.resolve();
  const recusarDoCartao = (cartao) => [...cartao.querySelectorAll('.proposta__acoes > button')].find((b) => b.textContent.trim() === 'Recusar');
  const recusarDireto = async (cartao) => {
    const recusar = cartao.isConnected && recusarDoCartao(cartao);
    if (!recusar || recusar.disabled || document.querySelector('.modal')) return; // com outra janela aberta, não mexe
    const janela = await new Promise((ok) => {
      const achar = () => {
        const m = [...document.querySelectorAll('.modal')].find((x) => x.querySelector('.recusar'));
        if (!m) return;
        m.setAttribute('data-clk-escondida', ''); // antes de ser desenhada: não chega a piscar
        fim(m);
      };
      const vigia = new MutationObserver(achar);
      const fim = (m) => { vigia.disconnect(); clearTimeout(prazo); ok(m); };
      const prazo = setTimeout(() => fim(null), 1500);
      vigia.observe(document.body, { childList: true, subtree: true });
      recusar.click();
    });
    const confirmar = janela && [...janela.querySelectorAll('button.botao--perigo')].find((b) => b.textContent.trim() === 'Recusar');
    if (confirmar) {
      confirmar.click();
      for (const ate = Date.now() + ESPERA_VSF; janela.isConnected && Date.now() < ate;) await sono(50);
    }
    if (janela) janela.removeAttribute('data-clk-escondida');
  };
  const tirarVsf = () => { for (const b of document.querySelectorAll('.clk-vsf')) b.remove(); };
  const examinarVsf = () => {
    for (const cartao of document.querySelectorAll('.proposta')) {
      const rodape = cartao.querySelector('.proposta__rodape'), tipo = cartao.querySelector('.proposta__tipo');
      const serve = rodape && tipo && recusarDoCartao(cartao);
      const rapida = serve && tipo.textContent.trim() === 'Troca rápida';
      let b = cartao.querySelector('.clk-vsf');
      if (!serve) { if (b) b.remove(); continue; }
      if (b && b.matches('.clk-vsf--topo') === !rapida) continue;
      if (b) b.remove();
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'botao botao--fantasma clk-vsf' + (rapida ? '' : ' clk-vsf--topo');
      b.textContent = 'Vsf';
      b.title = 'Recusar na hora, sem recado';
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (ev.detail > 1) return; // o segundo clique de um duplo cairia na proposta seguinte, que sobe para o lugar desta
        b.disabled = true;
        filaVsf = filaVsf.then(() => recusarDireto(cartao)).catch((e) => console.warn(e)).then(() => { b.disabled = false; });
      });
      if (rapida) rodape.prepend(b); else tipo.before(b); // nas normais o rodapé já está cheio: vai no topo, menor
    }
  };

  // ---------- likes, renda e raridades de cada proposta ----------
  // Embaixo das cartas: quanto você ganha ou perde de likes (do personagem) e de renda por janela. Dentro da caixa de cada lado, à direita das cartas, as raridades. Os números já vêm na proposta, sem busca.
  const propostaDoCartao = (cartao) => {
    for (let f = fibraDe(cartao), n = 0; f && n < 4; f = f.return, n++) if (f.memoizedProps && f.memoizedProps.troca) return f.memoizedProps.troca;
    return null;
  };
  const likesDoLado = (cartas) => cartas.reduce((t, c) => t + c.queremPersonagem * Math.max(1, (c.cardIds || []).length), 0);
  // As raridades de um lado, uma por linha, da mais rara para a mais comum. A ordem é a da renda na tabela "Os números" das regras
  // do jogo, que segue as chances de sair: cada nível rende 3 vezes o anterior, e a foil, o dobro. Halloween, que já acabou, antes de Natal.
  const PESO_DA_RARA = { prism: 150, inv: 125, pix: 100, lent: 75, holo: 50, shard: 25, hal: 5.2, nat: 5.1 };
  const pesoDaRaridade = (c) => {
    const rara = Object.values(RARAS).find((x) => x[0] === c.variant), outra = !rara && c.variant && c.variant !== 'standard'; // outra: ex. Prêmio, que rende 100
    return (rara ? PESO_DA_RARA[rara[1]] : outra ? 100 : 3 ** ((c.level || 1) - 1)) * (c.foil ? 2 : 1);
  };
  const raridadesDoLado = (cartas) => {
    const grupos = new Map();
    for (const c of cartas) {
      const rara = Object.entries(RARAS).find(([, x]) => x[0] === c.variant), nivel = c.level || 1;
      const outra = !rara && c.variant && c.variant !== 'standard';
      const nome = (rara ? rara[0] : outra ? 'Especial' : 'Nível\u00a0' + (ROMANOS[nivel - 1] || nivel)) + (c.foil ? ' foil' : '');
      const sigla = (rara ? rara[1][2] : outra ? 'ESP' : ROMANOS[nivel - 1] || nivel) + (c.foil ? '\u00a0foil' : '');
      const g = grupos.get(nome) || { nome, sigla, classe: rara ? rara[1][1] : outra ? '' : nivel, ordem: pesoDaRaridade(c), n: 0 };
      g.n += Math.max(1, (c.cardIds || []).length);
      grupos.set(nome, g);
    }
    return [...grupos.values()].sort((a, b) => b.ordem - a.ordem).map((g) => {
      const quantas = g.n > 1 ? `<b>${g.n}</b>\u00a0` : '';
      return `<span class="clk-raridade${g.classe ? ' tcg-lvl-' + g.classe : ''}" title="${g.n > 1 ? g.n + ' ' : ''}${g.nome}">${g.classe ? `<i class="ficha__ponto tcg-lvl-${g.classe}"></i>` : ''}`
        + `<span class="clk-raridade__nome">${quantas}${g.nome}</span><span class="clk-raridade__sigla">${quantas}${g.sigla}</span></span>`;
    }).join('');
  };
  // Ao lado das cartas, sem mover nada: se os nomes não cabem no que sobra da caixa, viram as siglas do jogo; se nem elas cabem, somem.
  const arrumarRaridades = (lados) => {
    const partes = lados.map((lado) => ({ lado, el: lado.querySelector(':scope > .clk-raridades'), monte: lado.querySelector('.monte') })).filter((x) => x.el && x.monte);
    const naoCabe = ({ el }) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    for (const { el } of partes) el.dataset.cabe = 'nome';
    for (const x of partes) {
      const caixa = x.lado.getBoundingClientRect(), monte = x.monte.getBoundingClientRect();
      x.esquerda = Math.max(monte.left, ...[...x.monte.children].map((c) => c.getBoundingClientRect().right)) - caixa.left;
      x.topo = monte.top - caixa.top;
      x.altura = monte.height;
    }
    for (const { el, esquerda, topo, altura } of partes) el.style.cssText = `left:${esquerda + 6}px;top:${topo}px;height:${altura}px`;
    const curtos = partes.filter(naoCabe);
    for (const { el } of curtos) el.dataset.cabe = 'sigla';
    const semLugar = curtos.filter(({ el }) => el.scrollWidth > el.clientWidth + 1); // na altura, pode passar um pouco
    for (const { el } of semLugar) el.dataset.cabe = 'nada';
  };
  const olheiroDosLados = new ResizeObserver((itens) => arrumarRaridades(itens.map((x) => x.target).filter((x) => x.isConnected)));
  const tirarRaridades = (el) => { olheiroDosLados.unobserve(el.parentElement); el.remove(); };
  // Das cartas que você recebe, quais estão na sua lista: com a foto, da mais rara para a mais comum (sem contar a foil) ou
  // na ordem escolhida. Em verde, as de personagem que você ainda não tem. O ícone diz o que está na lista: coração, o personagem; livro, só a obra. Se você tem, o próprio jogo diz em cada carta da proposta.
  const corDaRaridade = (c) => {
    const rara = Object.values(RARAS).find((x) => x[0] === c.variant);
    return rara ? 'tcg-lvl-' + rara[1] : c.variant && c.variant !== 'standard' ? '' : 'tcg-lvl-' + (c.level || 1);
  };
  // A ordem delas, igual em todas as propostas, escolhida nos botões ao lado dos likes e da renda. No empate vale a outra (raridade ou likes).
  const ordemDesejadas = () => {
    const o = gmLer('ordemDesejadas', null) || {};
    return { por: o.por === 'likes' ? 'likes' : 'raridade', inversa: o.inversa === true, faltam: o.faltam === true };
  };
  const compararDesejadas = () => {
    const o = ordemDesejadas(), sinal = o.inversa ? -1 : 1;
    const raridade = (x, y) => y.peso - x.peso, likes = (x, y) => (y.likes || 0) - (x.likes || 0);
    const [primeiro, depois] = o.por === 'likes' ? [likes, raridade] : [raridade, likes];
    return (x, y) => (o.faltam && y.falta - x.falta) || sinal * primeiro(x, y) || depois(x, y);
  };
  const botoesDaOrdem = () => {
    const o = ordemDesejadas();
    const botao = (ordem, ligado, texto, dica) => `<button type="button" data-ordem="${ordem}" aria-pressed="${ligado}" title="${dica}" aria-label="${dica}">${texto}</button>`;
    const seta = (ordem) => o.por === ordem ? (o.inversa ? ' ↑' : ' ↓') : '';
    const dica = (ordem, mais, menos) => o.por !== ordem ? `Ordenar: ${mais} primeiro` : `${o.inversa ? menos : mais} primeiro (clique para inverter)`;
    return '<span class="clk-ordem-desejadas">' + botao('raridade', o.por === 'raridade', 'Raras' + seta('raridade'), dica('raridade', 'mais raras', 'menos raras'))
      + botao('likes', o.por === 'likes', ICONE_QUER + seta('likes'), dica('likes', 'mais likes', 'menos likes'))
      + botao('faltam', o.faltam, 'Faltam', 'As que você não tem primeiro') + '</span>';
  };
  const mudarOrdemDesejadas = (ordem) => {
    const o = ordemDesejadas();
    if (ordem === 'faltam') o.faltam = !o.faltam; // vale junto com a raridade ou os likes
    else if (o.por === ordem) o.inversa = !o.inversa;
    else { o.por = ordem; o.inversa = false; }
    gmGravar('ordemDesejadas', o);
    examinarDiferencas();
  };
  // Em que nível e raridades você já tem o personagem. Os da sua lista vêm com ela; os que entram só pela obra, 1 busca cada, quando
  // aparecem na tela, guardada por PRAZOS.meustipos.
  const pedidosDeTipos = new Map(); // character_id -> 'buscando' ou quando pode pedir de novo
  const noQuadrinho = (cid) => compararTrocas() && [...document.querySelectorAll(`.clk-desejadas>[data-sem-tipo="${CSS.escape(cid)}"]`)].some((x) => x.offsetParent && perto(x));
  const pedirMeusTipos = async (cid, precisa = () => noQuadrinho(cid), nota = 3) => {
    const p = pedidosDeTipos.get(cid);
    if (p === 'buscando' || Date.now() < p) return;
    pedidosDeTipos.set(cid, 'buscando');
    let espera = 0;
    try {
      const g = await pegarCurto('meustipos', cid);
      if (g) meusTipos.set(cid, { em: g.em, nivel: g.nivel, raras: g.raras });
      else {
        const d = await naFila([], () => api(`/catalog?character_id=${encodeURIComponent(cid)}&page=1&per_page=60`), { precisa, nota: () => nota });
        if (d === 'pulado') return;
        guardarMeusTipos(d.entries);
        if (meusTipos.has(cid)) guardarCurto('meustipos', cid, meusTipos.get(cid));
      }
      espera = PRAZOS.meustipos; // se nem assim há tipo (ex. só Prêmio), não insiste
    } catch (e) {
      console.warn(e);
      espera = ESPERA_FALHA;
      setTimeout(() => { for (const x of document.querySelectorAll(`.clk-desejadas>[data-sem-tipo="${CSS.escape(cid)}"]`)) { olheiroDosTipos.unobserve(x); olheiroDosTipos.observe(x); } }, ESPERA_FALHA + 500);
    } finally { pedidosDeTipos.set(cid, Date.now() + espera); }
    agendar();
  };
  const olheiroDosTipos = new IntersectionObserver((itens) => {
    for (const x of itens) if (x.isIntersecting && x.target.dataset.semTipo) pedirMeusTipos(x.target.dataset.semTipo);
  });
  const tiposQueTenho = (cid) => { // do mais raro para o mais comum: [classe, nome, sigla]
    const t = meusTipos.get(cid);
    if (!t) return [];
    const raras = Object.entries(RARAS).filter(([, x]) => t.raras.includes(x[1])).sort(([, x], [, y]) => PESO_DA_RARA[y[1]] - PESO_DA_RARA[x[1]]);
    return [...raras.map(([nome, x]) => [x[1], nome, x[2]]), ...(t.nivel ? [[t.nivel, 'Nível ' + (ROMANOS[t.nivel - 1] || t.nivel), ROMANOS[t.nivel - 1] || t.nivel]] : [])];
  };
  // Mouse no ✓ de uma carta ("Você tem este personagem"): diz em que tipos. Fora da sua lista de desejos, 1 busca, só ao passar o mouse.
  const cartaDoSelo = (el) => {
    for (let f = fibraDe(el), n = 0; f && n < 12; f = f.return, n++) {
      const c = f.memoizedProps && f.memoizedProps.carta;
      if (c && c.characterId) return c;
    }
    return null;
  };
  document.addEventListener('pointerover', (ev) => {
    const selo = ev.target.closest && ev.target.closest('.mini-selos__tenho'), c = selo && !desligadaAqui() && cartaDoSelo(selo);
    if (!c) return;
    const dizer = () => {
      const tipos = tiposQueTenho(c.characterId), texto = 'Você já tem: ' + tipos.map((x) => x[1]).join(', ');
      if (tipos.length && selo.title !== texto) selo.title = texto;
      return tipos.length > 0;
    };
    if (!dizer()) pedirMeusTipos(c.characterId, () => selo.isConnected && selo.matches(':hover'), 10).then(dizer);
  }, true);
  const MAX_DESEJADAS = 8; // as outras ficam escondidas, e o botão "+3" as mostra
  const desejadasDoLado = (cartas) => {
    if (!meusDesejos) return '';
    const seguro = (x) => String(x).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const vistas = new Map();
    for (const c of cartas) {
      const soObra = !meusDesejos.personagens.has(c.characterId);
      if (soObra && !meusDesejos.obras.has(c.obraId)) continue;
      const k = c.characterId + '|' + versaoNaTela(c), g = vistas.get(k) || { nome: seguro(c.nome), obra: seguro(c.serieNome || ''), foto: seguro(fotoDaCarta(c)), soObra, cid: c.characterId, falta: c.euTenho === false, tipos: c.euTenho ? tiposQueTenho(c.characterId) : [], cor: corDaRaridade(c), likes: c.queremPersonagem, peso: pesoDaRaridade({ ...c, foil: false }), n: 0 };
      g.n += Math.max(1, (c.cardIds || []).length);
      vistas.set(k, g);
    }
    if (!vistas.size) return '';
    const todas = [...vistas.values()].sort(compararDesejadas()), porExtenso = todas.length <= 2; // com mais cartas, só as siglas
    const nome = (g) => g.nome + (g.n > 1 ? ' ×' + g.n : ''), resto = todas.slice(MAX_DESEJADAS);
    return `${todas.length > 1 ? botoesDaOrdem() : ''}<div class="clk-desejadas">`
      + todas.map((g, i) => `<span${i < MAX_DESEJADAS ? '' : ' data-resto'}${g.falta ? ' data-falta' : ''}${g.soObra ? ' data-obra' : ''}${g.tipos.length ? ' data-tipos' : g.falta ? '' : ` data-sem-tipo="${seguro(g.cid)}"`} title="${nome(g)}${g.obra ? ` (${g.obra})` : ''}: ${g.soObra ? 'a obra está' : 'está'} na sua lista de desejos, e você ${g.falta ? 'não tem' : 'já tem'} este personagem${g.tipos.length ? ' em ' + g.tipos.map((x) => x[1]).join(', ') : ''}${Number.isFinite(g.likes) ? `. ${num(g.likes)} ${g.likes === 1 ? 'quer' : 'querem'} este personagem` : ''}">`
        + `<img src="${g.foto}" alt=""${i < MAX_DESEJADAS ? '' : ' loading="lazy"'}><span class="clk-desejadas__likes">${g.soObra ? ICONE_OBRA : ICONE_QUER}${Number.isFinite(g.likes) ? `<b>${g.soObra ? ICONE_QUER : ''}${num(g.likes)}</b>` : ''}</span><span><span class="clk-raridade ${g.cor}">${g.cor ? `<i class="ficha__ponto ${g.cor}"></i>` : ''}<span>${nome(g)}</span></span>${g.obra ? `<small>${g.obra}</small>` : ''}</span>`
        + `${g.tipos.length ? `<span class="clk-desejadas__tenho"${porExtenso ? ' data-extenso' : ''}>${porExtenso ? '<small>Você já tem</small>' : ''}${g.tipos.map(([classe, tipo, sigla]) => `<span class="clk-raridade tcg-lvl-${classe}"><i class="ficha__ponto tcg-lvl-${classe}"></i><span>${porExtenso ? tipo : sigla}</span></span>`).join('')}</span>` : ''}</span>`).join('')
      + (resto.length ? `<button type="button" class="clk-desejadas__mais" title="${resto.map(nome).join(', ')}"><span>+${num(resto.length)}</span><span>Ver menos</span></button>` : '') + '</div>';
  };
  const tirarDiferencas = () => {
    for (const el of document.querySelectorAll('.clk-diferencas')) el.remove();
    for (const el of document.querySelectorAll('.clk-raridades')) tirarRaridades(el);
    for (const el of document.querySelectorAll('[data-clk-vantagem]')) el.removeAttribute('data-clk-vantagem');
  };
  const examinarDiferencas = () => {
    if (!compararTrocas()) { tirarDiferencas(); return; }
    const mudaram = [];
    for (const cartao of document.querySelectorAll('.tela .proposta')) {
      const mesa = cartao.querySelector(':scope > .proposta__mesa'), t = mesa && propostaDoCartao(cartao);
      const da = (t && t.gives) || [], recebe = (t && t.gets) || [];
      const lados = mesa ? [...mesa.querySelectorAll(':scope > .proposta__lado')] : [];
      let el = cartao.querySelector(':scope > .clk-diferencas');
      if (!da.length || !recebe.length || lados.length !== 2) { // Troca rápida só tem um lado: não há o que comparar
        if (el) el.remove();
        cartao.removeAttribute('data-clk-vantagem');
        for (const x of cartao.querySelectorAll('.clk-raridades')) tirarRaridades(x);
        continue;
      }
      const pilulas = [];
      const por = (nome, antes, depois) => { if (Number.isFinite(antes) && Number.isFinite(depois)) pilulas.push({ nome, antes, depois, dif: depois - antes }); };
      por('Likes', likesDoLado(da), likesDoLado(recebe));
      por('Renda', t.valorDa, t.valorRecebe);
      cartao.toggleAttribute('data-clk-vantagem', pilulas.length === 2 && pilulas[0].dif > 0 && pilulas[1].dif >= 0); // ganha likes sem perder renda: destaque em volta
      if (!el) {
        el = document.createElement('div');
        el.className = 'clk-diferencas';
        el.addEventListener('click', (ev) => { // o "+3": aberto fica marcado aqui, que não se refaz quando os números mudam
          const ordem = ev.target.closest('.clk-ordem-desejadas>button');
          if (ordem) { ev.stopPropagation(); mudarOrdemDesejadas(ordem.dataset.ordem); return; }
          if (!ev.target.closest('.clk-desejadas__mais')) return;
          ev.stopPropagation();
          ev.currentTarget.toggleAttribute('data-todas');
        });
      }
      if (mesa.nextElementSibling !== el) mesa.after(el);
      const html = pilulas.map(({ nome, antes, depois, dif }) => `<span class="pilula" title="${nome}: você dá ${num(antes)} e recebe ${num(depois)}">`
        + `${nome === 'Likes' ? ICONE_QUER : '<i class="moeda" aria-hidden="true"></i>'}<b${dif ? ` data-tom="${dif > 0 ? 'bom' : 'ruim'}"` : ''}>${dif > 0 ? '+' : ''}${num(dif)}</b></span>`).join('') + desejadasDoLado(recebe);
      if (el.dataset.html !== html) {
        for (const x of el.querySelectorAll('[data-sem-tipo]')) olheiroDosTipos.unobserve(x);
        el.dataset.html = html;
        el.innerHTML = html;
        for (const x of el.querySelectorAll('[data-sem-tipo]')) olheiroDosTipos.observe(x);
      }
      lados.forEach((lado, i) => {
        const raridades = raridadesDoLado(i ? recebe : da);
        let r = lado.querySelector(':scope > .clk-raridades');
        if (r && r.dataset.html === raridades) return;
        if (!r) { r = document.createElement('span'); r.className = 'clk-raridades'; lado.append(r); olheiroDosLados.observe(lado); }
        r.dataset.html = raridades;
        r.innerHTML = raridades;
        mudaram.push(lado);
      });
    }
    if (mudaram.length) arrumarRaridades(mudaram);
  };

  // ---------- notas dos amigos ----------
  // Na aba Amigos, o lápis de cada pessoa abre a janela da nota, que aparece à esquerda do cartão (sem espaço ali, ao lado do @). Só a própria pessoa vê: ficam
  // no Tampermonkey (id -> texto), sem busca no site. O id não muda quando o amigo troca de nome ou de apelido.
  const LAPIS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z"></path><path d="M14 6.5l3.5 3.5"></path></svg>';
  const lerNotas = () => { const n = gmLer('notasDosAmigos', {}); return n && typeof n === 'object' ? n : {}; };
  const lerObras = () => { const n = gmLer('obrasDosAmigos', {}); return n && typeof n === 'object' ? n : {}; }; // o campo "Obras", separado da nota
  const gravarEm = (onde, ler) => (id, texto) => {
    const notas = { ...ler() }; // relê na hora: outra aba pode ter gravado
    if (texto) notas[id] = texto; else delete notas[id];
    gmGravar(onde, notas);
  };
  const gravarNota = gravarEm('notasDosAmigos', lerNotas), gravarObras = gravarEm('obrasDosAmigos', lerObras);
  // "salvo" (na fita das Trocas): { tirar, desfazer }. O botão da esquerda tira dos salvos, em vez de apagar o que está escrito.
  const abrirNota = (id, nome, apelido, salvo) => {
    if (document.querySelector('.clk-nota')) return;
    const criar = (tag, classe, texto) => {
      const e = document.createElement(tag);
      if (classe) e.className = classe;
      if (texto) e.textContent = texto;
      if (tag === 'button') e.type = 'button';
      return e;
    };
    const el = criar('dialog', 'clk-historico clk-nota'), topo = criar('header'), titulo = criar('h3', '', nome);
    const fechar = criar('button', '', '×'), rodape = criar('div', 'clk-nota__rodape');
    const apagar = criar('button', 'botao botao--fantasma botao--p', salvo ? 'Tirar dos salvos' : 'Apagar tudo'), cancelar = criar('button', 'botao botao--p', 'Cancelar');
    const salvarNota = criar('button', 'botao botao--primario botao--p', 'Salvar');
    const campos = [['Nota', 'Escreva uma nota (só você vê)', lerNotas, gravarNota], ['Obras', 'Escreva as obras (só você vê)', lerObras, gravarObras]].map(([rotulo, dica, ler, gravar]) => {
      const caixa = criar('label', 'clk-nota__campo', rotulo), campo = criar('textarea'), antes = ler()[id] || '';
      campo.value = antes;
      campo.maxLength = 2000;
      campo.placeholder = dica;
      caixa.append(campo);
      return { caixa, campo, antes, gravar };
    });
    let guardar = true; // fechar pelo ×, por fora ou com Esc também salva: só o "Cancelar" joga fora o que foi escrito
    el.setAttribute('aria-label', 'Nota sobre ' + nome);
    fechar.setAttribute('aria-label', 'Salvar e fechar');
    titulo.append(criar('small', '', apelido));
    apagar.style.display = salvo || campos.some((c) => c.antes) ? '' : 'none';
    apagar.addEventListener('click', () => {
      if (salvo) salvo.tirar(); else for (const c of campos) c.campo.value = '';
      el.close();
    });
    cancelar.addEventListener('click', () => { guardar = false; if (salvo) salvo.desfazer(); el.close(); });
    for (const b of [fechar, salvarNota]) b.addEventListener('click', () => el.close());
    // mousedown: selecionar o texto e soltar o mouse fora do quadro não fecha
    el.addEventListener('mousedown', (ev) => {
      if (ev.target !== el) return;
      const r = el.getBoundingClientRect(); // a margem interna do quadro também é "el"
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) el.close();
    });
    el.addEventListener('keydown', (ev) => {
      ev.stopPropagation(); // os atalhos do jogo não reagem ao que é digitado
      // Enter salva; Shift+Enter pula linha. isComposing: o Enter que só confirma um acento ou sugestão do teclado não conta
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.target.tagName === 'TEXTAREA') { ev.preventDefault(); el.close(); }
    });
    el.addEventListener('close', () => {
      if (guardar) for (const { campo, antes, gravar } of campos) {
        const texto = campo.value.trim();
        if (texto !== antes) gravar(id, texto);
      }
      el.remove();
      examinarNotas();
      examinarSalvarNaQuemTem(); // as fitas de lá e das Trocas também abrem esta janela
      examinarSalvarNasTrocas();
    });
    topo.append(titulo, fechar);
    rodape.append(apagar, cancelar, salvarNota);
    el.append(topo, ...campos.map((c) => c.caixa), rodape);
    document.body.append(el);
    el.showModal();
    const { campo, antes } = campos[0];
    campo.focus();
    campo.setSelectionRange(antes.length, antes.length);
  };
  const tirarNotas = () => { for (const e of document.querySelectorAll('.clk-nota-botao, .clk-nota-previa, .clk-nota-lado')) e.remove(); };
  const examinarNotas = () => {
    if (telaAtual() !== '/amigos' || desligadaAqui()) return;
    const notas = lerNotas(), obras = lerObras(), lista = document.querySelectorAll('[data-coluna="amigos"] li.cartao-pessoa');
    const miolo = lista.length && lista[0].closest('.casca__miolo');
    // vão entre o menu do jogo e os cartões, menos as folgas dos dois lados
    const vao = miolo ? Math.min(260, Math.floor(lista[0].getBoundingClientRect().left - miolo.getBoundingClientRect().left) - 16) : 0;
    const noLado = vao >= 110;
    for (const li of lista) {
      const acoes = li.querySelector('.cartao-pessoa__acoes'), apelido = li.querySelector('.pessoa__apelido');
      const fibra = fibraDe(li), id = fibra && fibra.key;
      if (!acoes || !apelido || !id) continue;
      const nota = [notas[id], obras[id] && 'Obras: ' + obras[id]].filter(Boolean).join('\n');
      const abrir = () => {
        const nome = li.querySelector('.pessoa__nome');
        abrirNota(id, nome ? nome.textContent : '', apelido.firstChild ? apelido.firstChild.textContent : '');
      };
      let b = acoes.querySelector('.clk-nota-botao'), previa = apelido.querySelector('.clk-nota-previa'), lado = li.querySelector(':scope > .clk-nota-lado');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'botao botao--fantasma botao--icone botao--p clk-nota-botao';
        b.innerHTML = LAPIS;
        b.addEventListener('click', abrir);
        acoes.prepend(b);
      }
      b.classList.toggle('clk-com-nota', !!nota);
      b.title = nota || 'Criar nota';
      b.setAttribute('aria-label', nota ? 'Ver ou mudar a nota' : 'Criar nota');
      if (lado && !(nota && noLado)) lado.remove();
      if (previa && (!nota || noLado)) previa.remove();
      if (!nota) continue;
      if (noLado) {
        if (!lado) {
          lado = document.createElement('button');
          lado.type = 'button';
          lado.className = 'clk-nota-lado';
          lado.append(document.createElement('span'));
          lado.addEventListener('click', abrir);
          li.append(lado);
        }
        lado.style.setProperty('--clk-vao', vao + 'px');
        if (lado.firstChild.textContent !== nota) lado.firstChild.textContent = nota;
        lado.title = nota;
        continue;
      }
      if (!previa) {
        previa = document.createElement('span');
        previa.className = 'clk-nota-previa';
        apelido.append(previa);
      }
      const texto = ' · ' + nota.replace(/\s+/g, ' ');
      if (previa.textContent !== texto) previa.textContent = texto;
      previa.title = nota;
    }
  };

  window.addEventListener('resize', () => { if (telaAtual() === '/amigos') agendar(); }); // o vão muda com a janela

  // ---------- perfis salvos ----------
  // Aba da extensão no menu do jogo, abaixo de Amigos: os perfis que a pessoa salvou, cada um com a nota (a mesma da aba Amigos) e os
  // recados das trocas. Tudo fica no Tampermonkey. A aba é um "#perfis-salvos" no endereço: a tela do jogo continua montada por baixo,
  // escondida, e volta como estava. Só o botão "Recados" faz busca no site.
  const FITA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4.5L6 21z"></path></svg>';
  const FITA_CHEIA = FITA.replace('fill="none"', 'fill="currentColor"');
  const BALAO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"></path></svg>';
  const BALAO_CHEIO = BALAO.replace('fill="none"', 'fill="currentColor"');
  const criarEl = (tag, classe = '', texto = '') => {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    if (tag === 'button') e.type = 'button';
    return e;
  };
  const objetoDoGm = (nome) => { const o = gmLer(nome, {}); return o && typeof o === 'object' ? o : {}; };
  const lerSalvos = () => objetoDoGm('perfisSalvos'); // id -> { nome, apelido, foto, em }
  const gravarSalvo = (id, dados) => {
    const salvos = { ...lerSalvos() }; // relê na hora: outra aba pode ter gravado
    if (dados) salvos[id] = dados; else delete salvos[id];
    gmGravar('perfisSalvos', salvos);
  };

  // O jogo apaga o histórico de trocas em 7 dias; aqui os recados ficam. id da pessoa -> { lido, trocas: { id da troca -> {em, fim, deu, veio, recados} } }
  // Tirar a pessoa dos salvos não apaga a nota nem os recados: salvando de novo, eles voltam.
  const lerRecados = () => objetoDoGm('recadosDasTrocas');
  // Automático: guarda todos os recados dos perfis salvos, e os marcados ganham destaque. Senão, só entram e só aparecem os marcados;
  // o que já estava guardado fica escondido e volta ao ligar de novo.
  const recadosAutomaticos = () => gmLer('recadosAutomaticos', true) !== false;
  const recadosDe = (id) => Object.entries((lerRecados()[id] || {}).trocas || {}).map(([troca, t]) => ({ ...t, troca }))
    .filter((t) => t.marcado || recadosAutomaticos()).sort((a, b) => b.em - a.em);
  const contarRecados = (id) => recadosDe(id).reduce((n, t) => n + t.recados.length, 0);
  // Também recebe as respostas que o próprio jogo pede (pendentes, histórico): dos perfis salvos, guarda sem busca nenhuma.
  // "origem": a pessoa marcou os recados no cartão desta troca. Devolve quantas trocas tinham recado.
  function guardarRecados(trocas, quem, origem) {
    const salvos = lerSalvos(), tudo = { ...lerRecados() }, automatico = recadosAutomaticos();
    let mudou = false, comRecado = 0;
    for (const t of trocas) {
      const dela = t && [t.initiator, t.receiver].find((p) => p && (quem ? p.id === quem : salvos[p.id]));
      if (!dela) continue;
      const elaPropos = t.initiator === dela, recados = [];
      const por = (meu, texto, figura) => {
        if (texto || figura) recados.push({ meu, texto: texto || '', ...(figura ? { figurinha: figura.name || 'figurinha', url: figura.url || '' } : {}) });
      };
      por(!elaPropos, t.message, t.sticker);
      por(elaPropos, t.reject_message || t.accept_message, t.reject_sticker || t.accept_sticker); // quem responde é quem recebeu
      if (!recados.length) continue;
      comRecado++;
      const nomes = (cartas) => (cartas || []).map((c) => c && c.character_name).filter(Boolean);
      const propos = nomes(t.initiator_cards || t.offered_cards), pediu = nomes(t.receiver_cards || t.wanted_cards);
      const nova = { em: Date.parse(t.completed_at || t.moved_at || t.created_at) || Date.now(), fim: /^(countered|cancelled)$/.test(t.close_reason) ? t.close_reason : t.status || '', deu: elaPropos ? pediu : propos, veio: elaPropos ? propos : pediu, recados };
      const pessoa = tudo[dela.id] || {}, antes = (pessoa.trocas || {})[t.id];
      if (origem || (antes && antes.marcado)) {
        nova.marcado = true;
        nova.origens = [...new Set([...((antes && antes.marcado && antes.origens) || []), ...(origem ? [origem] : [])])];
      } else if (!automatico) continue;
      // o endereço da figurinha vem assinado e muda a cada resposta: sozinho, não é motivo para gravar
      const semUrl = (x) => JSON.stringify(x, (k, v) => (k === 'url' ? undefined : v));
      if (antes && semUrl(antes) === semUrl(nova)) continue;
      tudo[dela.id] = { ...pessoa, trocas: { ...pessoa.trocas, [t.id]: nova } };
      mudou = true;
    }
    if (mudou) gmGravar('recadosDasTrocas', tudo);
    return comRecado;
  }
  // Põe ou tira a marca das trocas escolhidas, sem apagar o recado.
  const marcarRecados = (id, quais, sim) => {
    const tudo = lerRecados(), trocas = { ...(tudo[id] || {}).trocas };
    for (const [troca, t] of Object.entries(trocas)) {
      if (!quais(troca, t)) continue;
      const { marcado, origens, ...resto } = t;
      trocas[troca] = sim ? { ...resto, marcado: true, origens: [troca] } : resto;
    }
    gmGravar('recadosDasTrocas', { ...tudo, [id]: { ...tudo[id], trocas } });
  };
  // As trocas com a pessoa, 10 por busca, até onde já tinha sido lido. Quando houve contraproposta, as propostas de antes dela são outra busca.
  const PAGINAS_DE_RECADOS = 5;
  const lidosAgora = new Map(); // abrir de novo em seguida não busca outra vez
  const buscarRecados = async (id, precisa) => {
    if (!recadosAutomaticos() || Date.now() - (lidosAgora.get(id) || 0) < 60 * 1000) return;
    const pedir = async (caminho) => {
      const d = await naFila([], () => api(caminho), { precisa, nota: () => 10 });
      if (d === 'pulado') throw new Error('cartinha-likes: busca de recados cancelada');
      return d;
    };
    const comeco = Date.now(), lido = (lerRecados()[id] || {}).lido || 0;
    const novas = [];
    let cursor = '', acabou = false;
    for (let n = 0; n < PAGINAS_DE_RECADOS && !acabou; n++) {
      const d = await pedir('/me/trades/history?with_user_id=' + encodeURIComponent(id) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
      const itens = (d && d.items) || [], daqui = itens.filter((t) => !(Date.parse(t.completed_at) < lido));
      guardarRecados(daqui, id);
      novas.push(...daqui);
      cursor = (d && d.next_cursor) || '';
      acabou = !cursor || daqui.length < itens.length;
    }
    for (const t of novas.filter((x) => x.has_previous).slice(0, 10)) {
      const d = await pedir('/me/trades/' + encodeURIComponent(t.id) + '/previous');
      guardarRecados((d && d.items) || [], id);
    }
    lidosAgora.set(id, Date.now());
    if (acabou) { // 5 min de folga para o relógio do computador
      const tudo = lerRecados();
      gmGravar('recadosDasTrocas', { ...tudo, [id]: { ...tudo[id], lido: comeco - 5 * 60 * 1000 } });
    }
  };
  const FIM_DA_TROCA = { completed: 'Aceita', rejected: 'Recusada', expired: 'Expirada', cancelled: 'Cancelada', pending: 'Em aberto', countered: 'Contraproposta' };
  const abrirRecados = (id, nome) => {
    if (document.querySelector('.clk-recados')) return;
    const el = criarEl('dialog', 'clk-historico clk-recados'), topo = criarEl('header'), fechar = criarEl('button', '', '×');
    const estado = criarEl('p', 'clk-recados__estado'), lista = criarEl('div');
    el.setAttribute('aria-label', 'Recados das trocas com ' + nome);
    estado.setAttribute('role', 'status');
    fechar.setAttribute('aria-label', 'Fechar');
    fechar.addEventListener('click', () => el.close());
    el.addEventListener('mousedown', (ev) => {
      const r = el.getBoundingClientRect();
      if (ev.target === el && (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)) el.close();
    });
    el.addEventListener('keydown', (ev) => ev.stopPropagation());
    el.addEventListener('close', () => { el.remove(); acertarContas(); });
    const desenharRecados = () => lista.replaceChildren(...recadosDe(id).map((t) => {
      const bloco = criarEl('section', 'clk-recados__troca'), marca = criarEl('button', 'clk-recados__marca');
      const pintar = (sim) => {
        bloco.classList.toggle('clk-marcado', sim);
        marca.innerHTML = sim ? BALAO_CHEIO : BALAO;
        marca.title = sim ? 'Desmarcar este recado' : 'Marcar este recado';
        marca.setAttribute('aria-label', marca.title);
        marca.setAttribute('aria-pressed', String(sim));
      };
      pintar(!!t.marcado);
      // desmarcado por engano: continua na janela até ela fechar
      marca.addEventListener('click', () => { const sim = marca.getAttribute('aria-pressed') !== 'true'; marcarRecados(id, (x) => x === t.troca, sim); pintar(sim); });
      bloco.append(marca);
      const quando = new Date(t.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
      bloco.append(criarEl('small', '', [FIM_DA_TROCA[t.fim], quando].filter(Boolean).join(' · ')));
      const cartas = [t.deu.length && 'Suas: ' + t.deu.join(', '), t.veio.length && 'De ' + nome + ': ' + t.veio.join(', ')].filter(Boolean).join(' · ');
      if (cartas) bloco.append(criarEl('small', '', cartas));
      for (const r of t.recados) {
        const p = criarEl('p', r.meu ? 'clk-recado-meu' : '');
        p.append(criarEl('b', '', (r.meu ? 'Você' : nome) + ': '), r.texto);
        if (r.figurinha) {
          const escrita = () => document.createTextNode(`${r.texto ? ' ' : ''}[figurinha: ${r.figurinha}]`);
          if (/^https:\/\/([\w-]+\.)*cartinha\.net\//.test(r.url)) {
            const img = criarEl('img');
            img.alt = r.figurinha;
            img.addEventListener('error', () => img.replaceWith(escrita())); // o endereço venceu
            img.src = r.url;
            p.append(img);
          } else p.append(escrita());
        }
        bloco.append(p);
      }
      return bloco;
    }));
    const h = criarEl('h3', '', 'Recados');
    h.append(criarEl('small', '', nome));
    topo.append(h, fechar);
    el.append(topo, estado, lista);
    desenharRecados();
    const automatico = recadosAutomaticos();
    estado.textContent = automatico ? 'Procurando recados novos…' : '';
    document.body.append(el);
    el.showModal();
    buscarRecados(id, () => el.isConnected).then(() => {
      if (!automatico) {
        estado.textContent = lista.childElementCount ? 'Só os recados que você marcou.' : 'Nenhum recado marcado. Use o balão no Histórico das trocas para salvar um.';
        return;
      }
      desenharRecados();
      estado.textContent = lista.childElementCount ? 'Os recados ficam guardados aqui mesmo depois de a troca sair do histórico do jogo.' : 'Nenhum recado nas trocas com esta pessoa. O jogo só mostra os últimos 7 dias.';
    }).catch((e) => {
      console.warn(e);
      desenharRecados();
      estado.textContent = 'Não consegui consultar o site agora. ' + (lista.childElementCount ? 'Estes são os recados já guardados.' : 'Tente de novo daqui a pouco.');
    });
  };

  // ---- a tela ----
  const MARCA_SALVOS = '#perfis-salvos';
  const naTelaSalvos = () => location.hash === MARCA_SALVOS;
  // Troca de tela sem recarregar a página: muda o endereço e avisa o roteador do jogo, como o "voltar" do navegador faz.
  const mudarEndereco = (ir, avisarJogo) => {
    const antes = pagina.history.state || {};
    const estado = { ...antes, key: Math.random().toString(36).slice(2, 10), idx: (antes.idx || 0) + 1 };
    pagina.history.pushState(estado, '', ir);
    if (avisarJogo) pagina.dispatchEvent(new pagina.PopStateEvent('popstate', { state: estado }));
  };
  let buscaSalvos = '', ordemSalvos = 'recentes';
  function acertarContas(onde = document) {
    for (const b of onde.querySelectorAll('.clk-salvo__recados')) {
      const n = contarRecados(b.dataset.id), texto = 'Recados' + (n ? ' · ' + n : '');
      if (b.textContent !== texto) b.textContent = texto;
    }
  }
  const fichaDoSalvo = (id, p) => {
    const el = criarEl('article', 'clk-salvo'), linha = criarEl('div', 'clk-salvo__linha'), link = criarEl('a', 'clk-salvo__pessoa'), textos = criarEl('span');
    const recados = criarEl('button', 'botao botao--p clk-salvo__recados'), marca = criarEl('button', 'botao botao--fantasma botao--icone botao--p clk-salvo__marca');
    link.href = '/jogadores/' + encodeURIComponent(p.apelido);
    link.addEventListener('click', (ev) => {
      if (ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return; // abrir em outra aba continua valendo
      ev.preventDefault();
      mudarEndereco(link.getAttribute('href'), true);
      acertarSalvos();
    });
    const inicial = criarEl('span', 'avatar clk-salvo__inicial', ([...(p.nome || p.apelido).trim()][0] || '?').toUpperCase()); // o círculo do jogo para quem não tem foto
    inicial.setAttribute('aria-hidden', 'true');
    if (!p.foto) link.append(inicial);
    else { // endereço vencido: fica a inicial, sem busca para achar outra foto
      const img = criarEl('img');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => img.replaceWith(inicial));
      img.src = p.foto;
      link.append(img);
    }
    textos.append(criarEl('b', '', p.nome), criarEl('small', '', '@' + p.apelido));
    link.append(textos);
    recados.dataset.id = id;
    recados.title = 'Ver e guardar os recados das trocas';
    recados.addEventListener('click', () => abrirRecados(id, p.nome));
    marca.innerHTML = FITA_CHEIA;
    marca.title = 'Tirar dos salvos';
    marca.setAttribute('aria-label', `Tirar ${p.nome} dos salvos`);
    const campos = [['Nota', 'Escrever nota', lerNotas, gravarNota], ['Obras', 'Escrever obras', lerObras, gravarObras]].map(([rotulo, dica, ler, gravar]) => {
      const caixa = criarEl('label', 'clk-salvo__campo', rotulo), campo = criarEl('textarea');
      campo.rows = 1;
      campo.maxLength = 2000;
      campo.placeholder = dica;
      campo.setAttribute('aria-label', `${rotulo} de ${p.nome}`);
      campo.value = ler()[id] || '';
      let espera = 0;
      const guardar = () => {
        if (!espera) return;
        clearTimeout(espera);
        espera = 0;
        gravar(id, campo.value.trim());
      };
      campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(guardar, 400); });
      campo.addEventListener('blur', guardar);
      campo.addEventListener('keydown', (ev) => ev.stopPropagation()); // os atalhos do jogo não reagem ao que é digitado
      caixa.append(campo);
      return { caixa, guardar };
    });
    const caixas = campos.map((c) => c.caixa);
    marca.addEventListener('click', () => {
      for (const c of campos) c.guardar();
      gravarSalvo(id, null);
      const saiu = criarEl('div', 'clk-salvo__linha'), desfazer = criarEl('button', 'botao botao--p', 'Desfazer');
      saiu.append(criarEl('span', 'clk-salvo__saiu', p.nome + ' saiu dos salvos'), desfazer);
      desfazer.addEventListener('click', () => { gravarSalvo(id, p); el.replaceChildren(linha, ...caixas); marca.focus(); });
      el.replaceChildren(saiu);
      desfazer.focus();
    });
    linha.append(link, recados, marca);
    el.append(linha, ...caixas);
    return el;
  };
  const encherSalvos = (grade) => {
    const salvos = lerSalvos(), notas = lerNotas(), obras = lerObras(), busca = buscaSalvos.trim().toLowerCase();
    const lista = Object.entries(salvos).filter(([id, p]) => `${p.nome} @${p.apelido} ${notas[id] || ''} ${obras[id] || ''}`.toLowerCase().includes(busca))
      .sort(([, a], [, b]) => (ordemSalvos === 'az' ? a.nome.localeCompare(b.nome, 'pt-BR') : b.em - a.em));
    if (lista.length) grade.replaceChildren(...lista.map(([id, p]) => fichaDoSalvo(id, p)));
    else {
      const vazio = criarEl('div', 'clk-salvos__vazio');
      if (busca) vazio.append(criarEl('b', '', 'Ninguém encontrado'), 'Tente outro nome ou uma palavra da nota ou das obras.');
      else vazio.append(criarEl('b', '', 'Nenhum perfil salvo'), 'Abra o perfil de alguém e clique em "Salvar perfil".');
      grade.replaceChildren(vazio);
    }
    acertarContas(grade); // na abertura a grade ainda não está na página
  };
  const montarSalvos = () => {
    const tela = criarEl('div', 'tela clk-salvos'), topo = criarEl('div', 'clk-salvos__topo'), campo = criarEl('input'), grade = criarEl('div', 'clk-salvos__grade');
    campo.type = 'search';
    campo.value = buscaSalvos;
    campo.placeholder = 'Filtrar por nome, nota ou obra';
    campo.setAttribute('aria-label', campo.placeholder);
    campo.addEventListener('input', () => { buscaSalvos = campo.value; encherSalvos(grade); });
    campo.addEventListener('keydown', (ev) => ev.stopPropagation());
    topo.append(campo);
    const botoes = [['recentes', 'Mais recentes'], ['az', 'A–Z']].map(([qual, nome]) => {
      const b = criarEl('button', 'ficha', nome);
      b.dataset.ordem = qual;
      b.addEventListener('click', () => { ordemSalvos = qual; acertarOrdem(); encherSalvos(grade); });
      return b;
    });
    const acertarOrdem = () => {
      for (const b of botoes) b.setAttribute('aria-pressed', String(b.dataset.ordem === ordemSalvos));
    };
    acertarOrdem();
    topo.append(...botoes);
    const modo = criarEl('div', 'clk-salvos__modo', 'Recados');
    const modos = [[true, 'Todos', 'Guardar todos os recados dos perfis salvos; os marcados ficam em destaque'], [false, 'Só os marcados', 'Guardar só os que você marcar no Histórico das trocas']].map(([sim, nome, dica]) => {
      const b = criarEl('button', 'ficha', nome);
      b.title = dica;
      b.addEventListener('click', () => { gmGravar('recadosAutomaticos', sim); acertarModo(); acertarContas(tela); });
      return [b, sim];
    });
    const acertarModo = () => { for (const [b, sim] of modos) b.setAttribute('aria-pressed', String(sim === recadosAutomaticos())); };
    acertarModo();
    modo.append(...modos.map(([b]) => b));
    topo.append(modo);
    tela.append(topo, grade);
    encherSalvos(grade);
    return tela;
  };
  let apagados = []; // itens do menu do jogo que perderam o destaque enquanto a aba está aberta
  const fecharSalvos = () => {
    const tela = document.querySelector('.clk-salvos');
    if (tela && tela.contains(document.activeElement)) document.activeElement.blur(); // grava a nota que estava sendo escrita
    if (tela) tela.remove();
    for (const e of document.querySelectorAll('.clk-titulo')) e.remove();
    document.documentElement.removeAttribute('data-clk-salvos');
    for (const a of apagados) if (a.isConnected && a.getAttribute('aria-current') === 'page') a.classList.add('active');
    apagados = [];
    const item = document.querySelector('.clk-nav-salvos');
    if (item) { item.classList.remove('active'); item.removeAttribute('aria-current'); }
  };
  const acertarSalvos = () => {
    const raiz = document.documentElement, conteudo = document.querySelector('.casca__conteudo');
    if (!naTelaSalvos() || !conteudo || desligadaAqui()) { if (raiz.hasAttribute('data-clk-salvos')) fecharSalvos(); return; }
    porCss();
    if (!conteudo.querySelector(':scope > .clk-salvos')) {
      const nova = !raiz.hasAttribute('data-clk-salvos');
      conteudo.append(montarSalvos());
      raiz.setAttribute('data-clk-salvos', '');
      if (nova) scrollTo(0, 0);
    }
    const titulo = document.querySelector('.casca__titulo:not(.clk-titulo)');
    if (titulo && !document.querySelector('.clk-titulo')) titulo.after(criarEl('h1', titulo.className + ' clk-titulo', 'Perfis salvos'));
    for (const a of document.querySelectorAll('.nav__item.active:not(.clk-nav-salvos), .casca__eu.active')) { a.classList.remove('active'); apagados.push(a); }
    const item = document.querySelector('.clk-nav-salvos');
    if (item) { item.classList.add('active'); item.setAttribute('aria-current', 'page'); }
  };
  window.addEventListener('popstate', () => { setTimeout(acertarSalvos); agendar(); }); // a nota do perfil pode ter mudado na aba
  // o clique num item do menu da tela que está por baixo não muda nada na página, só o endereço
  document.addEventListener('click', () => { if (document.documentElement.hasAttribute('data-clk-salvos')) { setTimeout(acertarSalvos); agendar(); } }, true);

  // O perfil aberto, como o jogo o tem na memória. No próprio perfil não há o que salvar.
  const perfilAberto = () => {
    const topo = document.querySelector('.perfil');
    for (let f = fibraDe(topo), n = 0; f && n < 8; f = f.return, n++) {
      const p = f.memoizedProps && f.memoizedProps.perfil;
      const apelido = p && String(p.apelido || p.handle || '').replace(/^@/, '');
      if (apelido && p.id) return { ...p, apelido };
    }
    return null;
  };
  const dadosDoPerfil = (p, em) => ({ nome: p.nome || p.apelido, apelido: p.apelido, foto: p.avatarPequena || p.avatarUrl || '', em });
  const alternarSalvo = (p) => {
    gravarSalvo(p.id, lerSalvos()[p.id] ? null : dadosDoPerfil(p, Date.now()));
    examinarSalvos();
  };
  // A outra pessoa da troca, que o cartão já traz. Troca rápida mandada a várias de uma vez não tem uma pessoa só.
  const pessoaDaTroca = (cartao) => {
    for (let f = fibraDe(cartao), n = 0; f && n < 4; f = f.return, n++) {
      const t = f.memoizedProps && (f.memoizedProps.troca || f.memoizedProps.item);
      if (!t) continue;
      if (t.lote && t.lote.total > 1) return null;
      const p = t.with || [t.a, t.b].map((x) => x && x.pessoa).find((x) => x && x.id && !x.euMesmo);
      return p && p.id && p.apelido ? p : null;
    }
    return null;
  };
  // A fita das Trocas salva a pessoa e abre a nota dela. "Cancelar" desfaz também o salvar, se foi este clique que salvou.
  const abrirNotaDaTroca = (p) => {
    const antes = lerSalvos()[p.id];
    const mudar = (dados) => { gravarSalvo(p.id, dados); examinarSalvos(); };
    if (!antes) mudar(dadosDoPerfil(p, Date.now()));
    abrirNota(p.id, p.nome || p.apelido, '@' + p.apelido, { tirar: () => mudar(null), desfazer: () => { if (!antes) mudar(null); } });
  };
  const criarFita = (pessoaDaVez) => { // pessoaDaVez: lida no clique, porque o jogo reaproveita o cartão e a linha para outra pessoa
    const b = criarEl('button', 'botao botao--fantasma clk-salvar-troca');
    b.addEventListener('click', (ev) => {
      ev.preventDefault(); // nas Trocas está dentro do link do perfil; na "Quem tem", dentro da linha que abre
      ev.stopPropagation();
      const atual = pessoaDaVez();
      if (atual) (notaAoSalvar() ? abrirNotaDaTroca : alternarSalvo)(atual);
    });
    return b;
  };
  const pintarFita = (b, p, salvos) => {
    const salvo = String(!!salvos[p.id]), nome = (notaAoSalvar() ? (salvo === 'true' ? 'Salvo. Abrir a nota: ' : 'Salvar perfil e escrever nota: ') : salvo === 'true' ? 'Tirar dos salvos: ' : 'Salvar perfil: ') + (p.nome || p.apelido);
    if (b.getAttribute('aria-pressed') !== salvo) { b.setAttribute('aria-pressed', salvo); b.innerHTML = salvo === 'true' ? FITA_CHEIA : FITA; }
    if (b.title !== nome) { b.title = nome; b.setAttribute('aria-label', nome); }
  };
  // ---------- "Quem tem": com quem uma troca já não deu certo ----------
  // As flechas vermelhas ao lado da fita. Conta proposta manual recusada, por qualquer um dos dois; cancelada, vencida (a carta saiu em outra
  // troca) e Troca rápida, não. O site só dá o Histórico de 10 em 10 e o apaga em 7 dias: o script lê tudo uma vez, devagar e deixando
  // folga para o jogo, guarda, e depois lê só o que é novo. O que já foi lido continua valendo depois dos 7 dias.
  let recusas = null; // { em, ate, cursor, completo, paginas, pessoas: id -> { em, eu } }; eu: fui eu que recusei
  let lendoRecusas = false, recusasVistas = 0;
  const RELER_RECUSAS = 60 * 1000, FOLGA_DAS_RECUSAS = 30, MAX_PAGINAS_DE_RECUSAS = 300;
  const anotarRecusas = (trocas) => {
    const conta = contaNaTela();
    if (!conta) return;
    for (const t of trocas || []) {
      if (t.status !== 'rejected' || t.close_reason !== 'declined' || t.quick || !t.initiator || !t.receiver) continue;
      const eu = '@' + t.receiver.nickname === conta, p = eu ? t.initiator : t.receiver, antes = recusas.pessoas[p.id]; // quem recebe é quem recusa
      if (!antes || antes.em < t.completed_at) recusas.pessoas[p.id] = { em: t.completed_at, eu };
    }
  };
  const lerQuemRecusou = async () => {
    if (lendoRecusas || Date.now() - recusasVistas < RELER_RECUSAS || !contaNaTela()) return;
    lendoRecusas = true;
    const pagina10 = async (cursor, calma) => {
      while (calma && vagasNoMinuto() < FOLGA_DAS_RECUSAS) await sono(3000);
      const d = await naFila([], () => api('/me/trades/history?status=rejected' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '')), { precisa: () => true, nota: () => calma ? 0 : 5 });
      if (d === 'pulado') throw new Error('leitura das recusas interrompida');
      anotarRecusas(d.items);
      agendar();
      return d;
    };
    const guardar = () => guardarCurto('recusas', 'todas', recusas);
    try {
      if (!recusas) recusas = await pegarCurto('recusas', 'todas') || { em: Date.now(), ate: '', cursor: '', completo: false, paginas: 0, pessoas: {} };
      agendar();
      // o que é novo: do começo até encostar no que já foi lido. "ate" só anda no fim, para não deixar buraco se parar no meio
      let d = await pagina10(''), topo = '';
      for (const t of d.items || []) if (t.completed_at > topo) topo = t.completed_at;
      if (!recusas.ate) recusas.cursor = d.next_cursor || '';
      else {
        const limite = new Date(Date.parse(recusas.ate) - 10 * 60 * 1000).toISOString(); // a ordem do site tem pequenas trocas de lugar
        while (d.next_cursor && !(d.items || []).some((t) => t.completed_at < limite)) d = await pagina10(d.next_cursor, true);
      }
      if (topo > recusas.ate) recusas.ate = topo;
      if (!recusas.cursor) recusas.completo = true;
      recusasVistas = Date.now();
      await guardar();
      while (!recusas.completo) {
        await sono(700);
        d = await pagina10(recusas.cursor, true);
        recusas.cursor = d.next_cursor || '';
        recusas.completo = !recusas.cursor || ++recusas.paginas >= MAX_PAGINAS_DE_RECUSAS;
        if (recusas.completo || recusas.paginas % 5 === 0) await guardar();
      }
    } catch (e) {
      console.warn(e);
      recusasVistas = Date.now(); // tenta de novo, de onde parou, na próxima "Quem tem" depois de 1 minuto
    } finally { lendoRecusas = false; }
  };
  const pintarDeuErrado = (item, fita, p) => {
    const r = p && recusas && recusas.pessoas[p.id];
    let el = item.querySelector('.clk-deu-errado');
    if (!r) { if (el) el.remove(); return; }
    if (!el) { el = criarEl('span', 'clk-deu-errado'); el.innerHTML = ICONE_TROCA; el.setAttribute('role', 'img'); }
    if (fita.nextSibling !== el) fita.after(el);
    const dia = new Date(r.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), nome = p.nome || p.apelido;
    const texto = r.eu ? `Troca que não deu certo: você recusou a proposta de ${nome} em ${dia}` : `Troca que não deu certo: ${nome} recusou a sua proposta em ${dia}`;
    if (el.title !== texto) { el.title = texto; el.setAttribute('aria-label', texto); }
  };
  // Na "Quem tem" e nas propostas das Trocas, a nota da pessoa (a mesma dos Amigos e dos Perfis salvos) do lado da fita, numa linha só; inteira ao parar o mouse.
  const pintarNotaDoDono = (item, fita, nota) => {
    let el = item.querySelector('.clk-nota-dono');
    if (!nota) { if (el) el.remove(); return; }
    if (!el) el = criarEl('span', 'clk-nota-dono');
    const antes = item.querySelector('.clk-deu-errado') || fita;
    if (antes.nextSibling !== el) antes.after(el);
    const texto = nota.replace(/\s+/g, ' ');
    if (el.textContent !== texto) el.textContent = texto;
    if (el.title !== nota) el.title = nota;
  };
  const examinarSalvarNaQuemTem = () => {
    let salvos = null, notas = null;
    for (const caixa of document.querySelectorAll('.modal__caixa')) {
      if (!/^\s*Quem tem/.test(caixa.textContent)) continue;
      const eu = document.querySelector('.casca__eu .pessoa__apelido');
      lerQuemRecusou();
      for (const item of caixa.querySelectorAll('.donos > .donos__item')) {
        const p = donoDaLinha(item), nomeDela = item.querySelector('.donos__linha .pessoa__nome');
        let b = item.querySelector('.clk-salvar-troca');
        if (!p || !p.apelido || !nomeDela || (eu && eu.textContent.trim() === '@' + p.apelido)) { if (b) b.remove(); pintarDeuErrado(item); pintarNotaDoDono(item); continue; }
        if (!b) {
          b = criarFita(() => donoDaLinha(item));
          const linha = nomeDela.closest('.pessoa__linha');
          if (linha) linha.append(b); else nomeDela.after(b); // sem etiquetas, o nome fica solto
        }
        pintarFita(b, p, salvos || (salvos = lerSalvos()));
        pintarDeuErrado(item, b, p);
        pintarNotaDoDono(item, b, (notas || (notas = lerNotas()))[p.id]);
      }
    }
  };
  const examinarSalvarNasTrocas = () => {
    if (telaAtual() !== '/trocas') return;
    const salvos = lerSalvos(), notas = lerNotas();
    for (const cartao of document.querySelectorAll('.tela .proposta, .tela .troca-feita-item')) {
      const p = pessoaDaTroca(cartao);
      // no Histórico há dois lados: o da outra pessoa é o que leva ao perfil dela
      const link = p && [...cartao.querySelectorAll('.proposta__topo a.pessoa, .troca-feita__ponta > a.pessoa, .ida-ao-monte a.pessoa')]
        .find((a) => cartao.matches('.proposta') || decodeURIComponent(a.pathname).toLowerCase() === '/jogadores/' + p.apelido.toLowerCase());
      let b = cartao.querySelector('.clk-salvar-troca');
      if (b && !(link && link.contains(b))) { b.remove(); b = null; }
      if (!link) { pintarNotaDoDono(cartao); continue; }
      if (!b) {
        b = criarFita(() => pessoaDaTroca(cartao));
        const linha = link.querySelector('.pessoa__linha'), nomeDela = link.querySelector('.pessoa__nome');
        if (cartao.matches('.troca-feita-item') || !nomeDela) link.append(b);
        else if (linha) linha.append(b); // nome com etiquetas: depois delas
        else nomeDela.after(b);
      }
      pintarFita(b, p, salvos);
      if (cartao.matches('.proposta')) pintarNotaDoDono(cartao, b, notas[p.id]); // no Histórico não sobra largura
    }
  };
  // O balão no pé de cada troca do Histórico: salva os recados dela. Quando houve contraproposta, os das propostas de antes vêm numa busca,
  // só no clique. Se a pessoa ainda não está nos Perfis salvos, entra: é lá que os recados aparecem.
  const temRecado = (t) => !!(t.message || t.sticker || t.reject_message || t.accept_message || t.reject_sticker || t.accept_sticker);
  const salvarRecadosDaTroca = async (p, t, b) => {
    const id = p.id;
    let quantos = guardarRecados([t], id, t.id), falhou = false;
    if (t.has_previous) {
      b.disabled = true;
      try {
        const d = await naFila([], () => api('/me/trades/' + encodeURIComponent(t.id) + '/previous'), { precisa: () => b.isConnected, nota: () => 10 });
        if (d === 'pulado') falhou = true; else quantos += guardarRecados((d && d.items) || [], id, t.id);
      } catch (e) { console.warn(e); falhou = true; }
      b.disabled = false;
    }
    if (quantos && !lerSalvos()[id]) gravarSalvo(id, dadosDoPerfil(p, Date.now()));
    if (falhou) mostrarAviso(quantos ? 'Salvei o recado desta troca, mas não consegui buscar os das propostas anteriores.' : 'Não consegui buscar os recados agora. Tente de novo daqui a pouco.');
    else if (!quantos) mostrarAviso('Esta troca não tem nenhum recado.');
    examinarSalvos();
  };
  const examinarBaloes = () => {
    if (telaAtual() !== '/trocas') return;
    const guardados = lerRecados(), automatico = recadosAutomaticos();
    const itemDe = (cartao) => {
      for (let f = fibraDe(cartao), n = 0; f && n < 4; f = f.return, n++) {
        const t = f.memoizedProps && (f.memoizedProps.troca || f.memoizedProps.item);
        if (t) return historicoVisto.get(t.id);
      }
      return undefined;
    };
    const marcada = (tudo, id, troca) => Object.entries((tudo[id] || {}).trocas || {}).some(([k, x]) => x.marcado && (k === troca || (x.origens || []).includes(troca)));
    for (const cartao of document.querySelectorAll('.tela .troca-feita-item')) {
      const p = pessoaDaTroca(cartao), t = p && itemDe(cartao), acoes = cartao.querySelector('.troca-feita__acoes');
      let b = cartao.querySelector('.clk-balao');
      if (!t || !acoes || !(temRecado(t) || t.has_previous)) { if (b) b.remove(); continue; }
      if (!b) {
        b = criarEl('button', 'clk-balao');
        b.addEventListener('click', () => {
          const pessoa = pessoaDaTroca(cartao), troca = pessoa && itemDe(cartao); // o jogo reaproveita o cartão para outra troca
          if (!troca) return;
          if (!marcada(lerRecados(), pessoa.id, troca.id)) { salvarRecadosDaTroca(pessoa, troca, b); return; }
          marcarRecados(pessoa.id, (k, x) => k === troca.id || (x.origens || []).includes(troca.id), false);
          examinarSalvos();
        });
        acoes.append(b);
      }
      const sim = String(marcada(guardados, p.id, t.id));
      if (b.getAttribute('aria-pressed') !== sim) { b.setAttribute('aria-pressed', sim); b.innerHTML = sim === 'true' ? BALAO_CHEIO : BALAO; }
      const dica = sim === 'true' ? 'Recado salvo. Clique para desmarcar' : automatico ? 'Salvar e destacar o recado' : 'Salvar o recado';
      if (b.title !== dica) { b.title = dica; b.setAttribute('aria-label', dica); }
    }
  };
  const tirarSalvos = () => {
    fecharSalvos();
    for (const e of document.querySelectorAll('.clk-nav-salvos, .clk-salvar, .clk-nota-linha, .clk-salvar-troca, .clk-nota-dono, .clk-deu-errado, .clk-balao')) e.remove();
  };
  // A nota embaixo do "Salvar perfil" (a mesma da aba): o botão guarda as duas coisas. Com o perfil já salvo, o que muda aqui se guarda sozinho.
  // Dentro da caixa, ✓ salva o perfil e a nota, e ✕ volta a nota ao que era antes de a pessoa mexer (mesmo que já tenha se guardado sozinha).
  const linhaDeNota = ({ id, nome, apelido }) => {
    const campo = criarEl('textarea', 'clk-nota-perfil');
    campo.dataset.id = id;
    campo.dataset.lida = campo.value = lerNotas()[id] || '';
    campo.rows = 1;
    campo.maxLength = 2000;
    campo.placeholder = 'Escrever nota (só você vê)';
    campo.setAttribute('aria-label', 'Nota sobre ' + (nome || apelido));
    const linha = criarEl('div', 'clk-nota-linha'), botoes = criarEl('div', 'clk-nota-acoes');
    const [salvar, cancelar] = [['Salvar perfil e nota', 'M5 12.5l4.5 4.5L19 7.5'], ['Cancelar o que mudou na nota', 'M6 6l12 12M18 6L6 18']].map(([texto, traco]) => {
      const b = criarEl('button');
      b.title = texto;
      b.setAttribute('aria-label', texto);
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${traco}"></path></svg>`;
      botoes.append(b);
      return b;
    });
    let antes = campo.value, espera = 0;
    linha.clkAcertar = () => {
      const texto = campo.value.trim(), mudou = texto !== antes.trim();
      cancelar.hidden = !mudou;
      salvar.hidden = !mudou && !(texto && !lerSalvos()[id]);
      campo.toggleAttribute('data-clk-mudou', !salvar.hidden);
    };
    linha.clkFirmar = () => { antes = campo.value; linha.clkAcertar(); }; // o que está escrito passa a ser o "antes"
    salvar.addEventListener('click', () => {
      const atual = perfilAberto();
      if (!atual || atual.id !== id) return;
      clearTimeout(espera);
      espera = 0;
      gravarNota(id, campo.dataset.lida = campo.value.trim());
      if (!lerSalvos()[id]) gravarSalvo(id, dadosDoPerfil(atual, Date.now()));
      linha.clkFirmar();
      examinarSalvos();
    });
    cancelar.addEventListener('click', () => {
      clearTimeout(espera);
      espera = 0;
      campo.value = antes;
      if ((lerNotas()[id] || '') !== antes.trim()) gravarNota(id, antes.trim());
      campo.dataset.lida = antes.trim();
      linha.clkAcertar();
    });
    const guardar = () => {
      if (!espera) return;
      clearTimeout(espera);
      espera = 0;
      if (lerSalvos()[id]) gravarNota(id, campo.dataset.lida = campo.value.trim());
    };
    campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(guardar, 400); linha.clkAcertar(); });
    campo.addEventListener('blur', guardar);
    campo.addEventListener('keydown', (ev) => ev.stopPropagation()); // os atalhos do jogo não reagem ao que é digitado
    linha.append(campo, botoes);
    return linha;
  };
  window.addEventListener('resize', () => { if (document.querySelector('.clk-nota-perfil')) agendar(); }); // o botão muda de lugar com a janela
  const examinarSalvos = () => {
    const amigos = document.querySelector('.nav a.nav__item[href="/amigos"]');
    if (amigos && !document.querySelector('.clk-nav-salvos')) {
      const item = criarEl('a', 'nav__item clk-nav-salvos'), nome = criarEl('span', 'nav__nome', 'Perfis salvos');
      item.href = MARCA_SALVOS;
      item.title = 'Perfis salvos';
      item.innerHTML = FITA;
      item.firstChild.setAttribute('class', 'icone');
      item.append(nome);
      item.addEventListener('click', (ev) => {
        if (ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        if (!naTelaSalvos()) mudarEndereco(location.pathname + location.search + MARCA_SALVOS, false);
        acertarSalvos();
      });
      amigos.after(item);
    }
    acertarSalvos();
    examinarSalvarNasTrocas();
    examinarSalvarNaQuemTem();
    examinarBaloes();
    const acoes = document.querySelector('.perfil__acoes'), p = acoes && perfilAberto(), eu = document.querySelector('.casca__eu .pessoa__apelido');
    let b = document.querySelector('.clk-salvar'), campo = document.querySelector('.clk-nota-perfil'), linha = campo && campo.parentElement;
    if (!p || p.euMesmo || (eu && eu.textContent.trim() === '@' + p.apelido)) { for (const e of [b, linha]) if (e) e.remove(); return; }
    if (b && b.dataset.id !== p.id) { b.remove(); b = null; }
    if (campo && campo.dataset.id !== p.id) { linha.remove(); campo = null; }
    if (!b) {
      b = criarEl('button', 'botao clk-salvar');
      b.dataset.id = p.id;
      for (const [desenho, texto] of [[FITA, 'Salvar perfil'], [FITA_CHEIA, 'Salvo']]) {
        const s = criarEl('span');
        s.innerHTML = desenho;
        s.append(texto);
        b.append(s);
      }
      b.addEventListener('click', () => {
        const atual = perfilAberto();
        if (!atual || atual.id !== b.dataset.id) return;
        const nota = document.querySelector('.clk-nota-perfil');
        if (nota && !lerSalvos()[atual.id]) { gravarNota(atual.id, nota.value.trim()); nota.parentElement.clkFirmar(); }
        alternarSalvo(atual);
      });
      const propor = [...acoes.children].find((x) => x.textContent.trim() === 'Propor troca');
      if (propor) propor.after(b); else acoes.prepend(b);
    }
    if (!campo) {
      linha = linhaDeNota(p);
      campo = linha.firstChild;
    }
    if (linha.parentElement !== acoes || linha.nextElementSibling) acoes.append(linha);
    const nota = lerNotas()[p.id] || '';
    if (nota !== campo.dataset.lida) { // mudou em outro lugar: não passa por cima do que está sendo escrito aqui
      if (campo.value.trim() === campo.dataset.lida) { campo.value = nota; linha.clkFirmar(); }
      campo.dataset.lida = nota;
    }
    const recuo = (b.getBoundingClientRect().left - acoes.getBoundingClientRect().left).toFixed(1) + 'px';
    if (linha.style.getPropertyValue('--clk-x') !== recuo) linha.style.setProperty('--clk-x', recuo);
    linha.clkAcertar();
    const salvo = lerSalvos()[p.id];
    if (salvo) { // a pessoa mudou de nome, de @ ou de foto: a ficha acompanha, com o que a tela já tem
      const atual = dadosDoPerfil(p, salvo.em);
      const semAssinatura = (x) => JSON.stringify({ ...x, foto: x.foto.split('?')[0] });
      const fotoVelha = salvo.foto !== atual.foto && !b.dataset.fotoNova;
      if (semAssinatura(atual) !== semAssinatura(salvo) || fotoVelha) { b.dataset.fotoNova = '1'; gravarSalvo(p.id, atual); }
    }
    b.setAttribute('aria-pressed', String(!!salvo));
    b.title = salvo ? 'Tirar dos salvos' : 'Guardar na aba Perfis salvos';
    b.setAttribute('aria-label', salvo ? 'Salvo. Tirar dos salvos' : 'Salvar perfil');
  };

  // ---------- atalho: em "Quem tem", clicar na pessoa já abre a tela de propor troca ----------
  // Aciona o próprio "Propor troca" do jogo; nada é enviado. Clicar na seta ("1 cópia") continua
  // só abrindo a linha, para ver as cópias e o "Ver perfil".
  const botaoPropor = (item) => [...item.querySelectorAll('.donos__menu button')]
    .find((b) => b.textContent.trim() === 'Propor troca');
  // Quando a tela de troca aparece, recolhe a linha: ao voltar para a lista ela já está fechada.
  const trocaAberta = () => [...document.querySelectorAll('.modal__caixa')]
    .some((j) => /^\s*Propor troca/.test(j.textContent));
  const recolherDepois = (linha, limite = Date.now() + 10000) => {
    if (!linha.isConnected || linha.getAttribute('aria-expanded') !== 'true' || Date.now() > limite) return;
    if (!trocaAberta()) { setTimeout(() => recolherDepois(linha, limite), 50); return; }
    const seta = linha.querySelector('.donos__direita'); // na seta, o atalho abaixo não reage
    if (seta) seta.click();
  };
  const emAndamento = new WeakSet(); // evita acionar duas vezes num clique duplo
  document.addEventListener('click', (ev) => {
    const linha = ev.target.closest && ev.target.closest('.donos__linha');
    if (!linha || !atalhoTroca() || desligadaAqui() || ev.target.closest('.donos__direita, a, button, .tag')) return;
    const janela = linha.closest('.modal__caixa, [role="dialog"]');
    const item = linha.closest('.donos__item');
    // A janela "Quem quer" usa as mesmas linhas; lá o clique fica como é.
    if (!item || !janela || !/^\s*Quem tem/.test(janela.textContent)) return;
    const aberta = linha.getAttribute('aria-expanded') === 'true';
    if (aberta || emAndamento.has(item)) { ev.preventDefault(); ev.stopPropagation(); }
    if (emAndamento.has(item)) return;
    emAndamento.add(item);
    setTimeout(() => emAndamento.delete(item), 1000);
    // Linha fechada: o clique segue para o jogo, que abre a linha e cria o botão logo depois.
    const limite = Date.now() + 1000;
    const acionar = () => {
      const b = item.isConnected && botaoPropor(item);
      if (b) { if (!b.disabled) { b.click(); recolherDepois(linha); } return; }
      if (item.isConnected && Date.now() < limite) setTimeout(acionar, 30);
    };
    setTimeout(acionar, 0);
  }, true);

  // ---------- fundir sem a animação ----------
  // Quando a cena entra na página, a fusão já foi feita: o jogo só espera o fim da animação para mostrar o resultado. O script avisa
  // o fim na hora, antes de ela aparecer. Girar em lote usa a mesma cena da fusão por lote, com outro texto: essa fica como é.
  const cenaDeFundir = (el) => el.nodeType === 1 && (el.matches('.tcg-fusion-flight')
    || (el.matches('.tcg-fundir-todas') && /^fus/.test((el.querySelector('.tcg-fundir-todas__rotulo') || {}).textContent || '')));
  // O som da cena é todo marcado de uma vez, logo antes de ela entrar: guarda o que começou agora, para calar junto.
  let sonsDeAgora = [];
  for (const nome of ['AudioScheduledSourceNode', 'AudioBufferSourceNode']) {
    const base = pagina[nome] && pagina[nome].prototype;
    if (!base || !Object.prototype.hasOwnProperty.call(base, 'start')) continue;
    const original = base.start;
    base.start = function (...a) {
      if (!sonsDeAgora.length) setTimeout(() => { sonsDeAgora = []; }, 0);
      sonsDeAgora.push(this);
      return original.apply(this, a);
    };
  }
  const pularFusao = (ms) => {
    for (const m of ms) for (const el of m.addedNodes) {
      if (!cenaDeFundir(el) || animacaoDeFundir() || desligadaAqui()) continue;
      for (const som of sonsDeAgora) try { som.stop(); } catch {}
      el.dispatchEvent(new Event('animationend'));
    }
  };
  const vigiarFusao = () => new MutationObserver(pularFusao).observe(document.body, { childList: true });
  if (document.body) vigiarFusao(); else document.addEventListener('DOMContentLoaded', vigiarFusao);

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();

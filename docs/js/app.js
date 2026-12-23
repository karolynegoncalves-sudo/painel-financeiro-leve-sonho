const CFG = window.PAINEL_CONFIG;

const fmtBRL = (v, dec = 0) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: dec, maximumFractionDigits: dec });
const fmtPct = (v, dec = 1) => (v >= 0 ? '+' : '') + (Number(v || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + '%';
const fmtPctSimples_ = (v, dec = 1) => (Number(v || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + '%';
const fmtDataBR = (d) => d.toLocaleDateString('pt-BR');
/* VERSAO DESTE ARQUIVO, mostrada na DRE ao lado do carimbo do backend.
 *
 * POR QUE: o `?v=` no index.html protege o js e o css do cache, mas NAO protege
 * o proprio index.html - se ele vier do cache do navegador ou da CDN do GitHub
 * Pages, ele aponta para a versao ANTIGA do js e a correcao nova nao chega. Em
 * 14/09/2026 a Karolyne disse "nao esta clicavel" sobre a gaveta que eu acabara
 * de publicar, e eu nao tinha como saber se era bug ou cache.
 *
 * Com o numero na tela a pergunta morre: se o que ela ve e menor que o que eu
 * acabei de subir, e cache, e o conserto e recarregar - nao e codigo.
 *
 * TROCAR JUNTO com o ?v= do index.html. Sao os dois lados da mesma versao.
 */
/* Lida do proprio ?v= do app.js (07/10/2026): o valor fixo ficou parado em
   20260926a por duas semanas porque ninguem lembrava de trocar junto - e um
   carimbo errado e pior que nenhum. Assim ele nunca desencontra. */
const PAINEL_VERSAO = (function () {
  try {
    const sc = Array.from(document.scripts).find(function (x) { return /js\/app\.js/.test(x.src); });
    const m = sc && sc.src.match(/[?&]v=([^&]+)/);
    return m ? m[1] : '(sem ?v=)';
  } catch (e) { return '(sem ?v=)'; }
})();

const escapeHtml_ = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const monthLabel = (p) => {
  const m = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const [y, mo] = String(p).split('-');
  return m[parseInt(mo, 10) - 1] + '/' + y.slice(2);
};
const dayLabel = (d) => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');

const PALETTE = { entrada: '#2F6F4E', saida: '#C0392B', sage: '#557571', sageSoft: '#9DB8B5', terracotta: '#D49A89', terracottaDark: '#B97A67', peach: '#F7D1BA', brick: '#AB3B32', amber: '#B9791F', ink: '#2B2926', muted: '#C9BFB4' };

/* O token mora no localStorage, e nao mais no sessionStorage (04/10/2026).
   sessionStorage e por ABA: cada aba nova e cada reabertura do app no tablet
   pedia login de novo, mesmo com um token valido guardado na aba do lado. O
   token continua durando 1 hora (isso e do Google); o que muda e que ele
   passa a valer para todas as abas enquanto vive. Ler os dois lugares
   aproveita quem ja estava logado antes desta versao. */
const TOKEN_KEY_ = 'id_token';
function lerTokenGuardado_() {
  try { return localStorage.getItem(TOKEN_KEY_) || sessionStorage.getItem(TOKEN_KEY_) || null; }
  catch (e) { return null; }
}
function guardarToken_(t) {
  try { localStorage.setItem(TOKEN_KEY_, t); } catch (e) { /* sem storage: so esta aba */ }
}
function esquecerToken_() {
  try { localStorage.removeItem(TOKEN_KEY_); sessionStorage.removeItem(TOKEN_KEY_); } catch (e) { /* idem */ }
}
let idToken = lerTokenGuardado_();

/* ---------------- App so de Precificacao (06/10/2026) ----------------
   O mesmo painel, aberto por ./?app=precificacao (ou precificacao.html, que
   redireciona para ca). NAO e uma copia: copiar 4.600 linhas faria cada
   correcao ser feita duas vezes, e as duas versoes acabariam mostrando
   numeros diferentes.
   Neste modo o boot pula o fluxoCaixa (~30s, ver verificarESeguir_) e abre
   direto na Precificacao, que vive inteira do precificacaoTudo - nao le
   FLUXO_ROWS, VENDAS_ROWS nem DRE_FONTES. Tem manifest proprio para
   instalar como segundo icone no celular. */
const MODO_PRECIF_ = new URLSearchParams(location.search).get('app') === 'precificacao';
(function prepararModoPrecif_() {
  if (!MODO_PRECIF_) return;
  document.title = 'Leve Sonho — Precificação';
  const man = document.querySelector('link[rel="manifest"]');
  if (man) man.href = 'manifest-precificacao.json?v=20261029c';
  const tit = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (tit) tit.content = 'Preço LS';
  const h1Gate = document.querySelector('#loginGate h1');
  if (h1Gate) h1Gate.textContent = 'Precificação';
  const brand = document.querySelector('.brand');
  if (brand) brand.textContent = 'Precificação';
  const sub = document.querySelector('.brand-sub');
  if (sub) sub.innerHTML = 'Ficha de preço: custo, taxa por canal e margem. '
    + '<a href="./" style="color:inherit;">Abrir o painel completo →</a>';
  const nav = document.getElementById('tabNav');
  if (nav) nav.style.display = 'none';
})();

function abrirModoPrecificacao_(token) {
  document.getElementById('userEmail').textContent = decodeJwtEmail(token);
  document.getElementById('loginGate').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  PAINEL_ABERTO = true;
  setupTabs();
  document.querySelectorAll('#tabNav button').forEach(function (b) {
    b.classList.toggle('active', b.dataset.tab === 'precificacao');
  });
  document.querySelectorAll('.tab-panel').forEach(function (p) {
    p.classList.toggle('active', p.id === 'tab-precificacao');
  });
  safeRenderTab('precificacao');
}

/* ---------------- Dado guardado no aparelho (05/10/2026) ----------------
   O login leva ~30s (o Apps Script varre a aba inteira). Para a tela abrir
   na hora, a ultima resposta de cada rota fica no IndexedDB e e desenhada
   JA, com a faixa amarela "Dados de HH:MM · atualizando…", enquanto a busca
   de verdade corre por tras. Quando o fresco chega, substitui e a faixa some.

   As regras, todas por causa da licao do dashboard de producao (numero velho
   com cara de novo e pior que tela lenta - a lentidao a pessoa percebe, o
   numero velho nao):
   - a faixa fica na tela ENQUANTO houver qualquer dado guardado em uso;
   - salvar (apiPost_) fica travado enquanto a faixa existir;
   - F5 / recarregar e o botao "Atualizar agora" NUNCA leem o guardado;
   - 7 dias sem abrir o painel apagam o guardado e o login juntos (um
     aparelho esquecido nao mostra o financeiro).
   Precificacao nao usa o guardado: ali se decide preco. */
const SNAP_DIAS_ = 7;
const SNAP_RELOAD_ = (function () {
  try { const n = performance.getEntriesByType('navigation')[0]; return !!n && n.type === 'reload'; }
  catch (e) { return false; }
})();
let SNAP_DB_ = null;
function snapDb_() {
  if (SNAP_DB_) return SNAP_DB_;
  SNAP_DB_ = new Promise(function (res) {
    try {
      const r = indexedDB.open('painel-ls', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('snap'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { res(null); };
    } catch (e) { res(null); }
  });
  return SNAP_DB_;
}
async function snapLer_(chave) {
  if (SNAP_RELOAD_) return null;
  const db = await snapDb_();
  if (!db) return null;
  return new Promise(function (res) {
    try {
      const q = db.transaction('snap').objectStore('snap').get(chave);
      q.onsuccess = function () {
        const v = q.result;
        res(v && v.data && (Date.now() - v.ts) < SNAP_DIAS_ * 864e5 ? v : null);
      };
      q.onerror = function () { res(null); };
    } catch (e) { res(null); }
  });
}
/* Periodos do fluxo: guarda so os 8 mais recentes, para o aparelho nao
   acumular um mes por clique no filtro. */
async function snapGravar_(chave, data) {
  const db = await snapDb_();
  if (!db) return;
  try {
    const st = db.transaction('snap', 'readwrite').objectStore('snap');
    st.put({ ts: Date.now(), data: data }, chave);
    if (chave.indexOf('fluxoCaixa|') === 0) {
      let lista = [];
      try { lista = JSON.parse(localStorage.getItem('snap_fluxo') || '[]'); } catch (e) { lista = []; }
      lista = lista.filter(function (k) { return k !== chave; });
      lista.unshift(chave);
      lista.slice(8).forEach(function (k) { st.delete(k); });
      try { localStorage.setItem('snap_fluxo', JSON.stringify(lista.slice(0, 8))); } catch (e) { /* so nao poda */ }
    }
  } catch (e) { /* sem guardado: so fica mais lento na proxima */ }
}
async function snapApagarTudo_() {
  const db = await snapDb_();
  if (!db) return;
  try { db.transaction('snap', 'readwrite').objectStore('snap').clear(); } catch (e) { /* idem */ }
  try { localStorage.removeItem('snap_fluxo'); } catch (e) { /* idem */ }
}

/* 7 dias sem abrir: esquece token e guardado, e pede clique no proximo
   login (initGoogle desliga o auto_select quando ve 'exigir_clique'). */
(function limiteInatividade_() {
  try {
    const ult = +localStorage.getItem('ultimo_uso') || 0;
    if (ult && Date.now() - ult > SNAP_DIAS_ * 864e5) {
      esquecerToken_();
      idToken = null;
      snapApagarTudo_();
      localStorage.setItem('exigir_clique', '1');
    }
    localStorage.setItem('ultimo_uso', String(Date.now()));
  } catch (e) { /* sem storage: nada guardado, nada a expirar */ }
})();

/* Fontes em uso que vieram do guardado: fonte -> carimbo de quando foram
   baixadas. Vazio = tudo fresco = sem faixa. */
const VELHOS_ = new Map();
let FAIXA_ERRO_ = '';
function dadoVelho_() { return VELHOS_.size > 0; }
function marcarVelho_(fonte, ts) { VELHOS_.set(fonte, ts); desenharFaixa_(); }
function marcarFresco_(fonte) { VELHOS_.delete(fonte); if (!dadoVelho_()) FAIXA_ERRO_ = ''; desenharFaixa_(); }
function desenharFaixa_() {
  let f = document.getElementById('faixaVelho');
  if (!dadoVelho_()) { if (f) f.remove(); return; }
  if (!f) {
    f = document.createElement('div');
    f.id = 'faixaVelho';
    f.className = 'faixa-velho';
    f.setAttribute('role', 'status');
    const app = document.getElementById('app');
    app.insertBefore(f, app.firstChild);
  }
  const d = new Date(Math.min.apply(null, Array.from(VELHOS_.values())));
  const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const dia = ymdLocal_(d) === ymdLocal_(new Date()) ? 'hoje' : fmtDataBR(d);
  f.innerHTML = '<span><b>Dados de ' + dia + ' às ' + hora + '</b> · '
    + (FAIXA_ERRO_ || 'atualizando com a planilha…')
    + ' <span class="faixa-trava">Salvar fica travado até atualizar.</span></span>'
    + '<button type="button">Atualizar agora</button>';
  f.querySelector('button').onclick = function () { location.reload(); };
}
const cache = {};
let FLUXO_ROWS = null; // [{date, tipo, grupoDRE, categoria, contato, banco, valor}]
/* Receita pela data do pedido e CMV por consumo, mensais, vindos das abas
   _Receita_Pedidos e _CMV_Consumo. Ficam FORA de FLUXO_ROWS de propósito: a
   aba Fluxo de Caixa é espelho do razão do Bling, e a DFC lê a mesma aba —
   injetar receita reconstruída ali faria a DFC contar a venda duas vezes,
   uma no recebimento real e outra na linha sintética. */
let DRE_FONTES = { receita: [], cmv: [] };
/* Carimbo da versao implantada do Apps Script, mostrado na DRE. Ver
   BACKEND_VERSAO_ no Code.gs para o motivo. */
let BACKEND_VERSAO = '(nao informado)';
let VENDAS_ROWS = null; // [{date, canal, cliente, numero, situacao, contaReceita, total}]
/* A DRE e SEMPRE por competencia desde 09/09/2026. Receita e CMV passaram a
   vir de fontes mensais por data do pedido (_Receita_Pedidos e _CMV_Consumo),
   entao um "modo caixa" misturaria receita pelo fato gerador com despesa pela
   data de pagamento - duas reguas na mesma tabela. Quem responde caixa e a
   DFC, logo abaixo na mesma tela, que le o dinheiro que de fato mexeu. */
let DRE_REGIME = 'competencia';

/* ---------------- Precificação: estado local ---------------- */
let precifProdutos = null;       // array de produtos vinda do backend (cache mutável local)
let precifConfig = null;         // {despesasFixasPctPadrao, canais:{...}}
let precifBusca = '';
let precifFiltroCanal = '';
let precifExpandidoId = null;    // id do produto expandido, ou '__novo__'
let precifDraftOrigem = null;    // valores iniciais pro produto sendo criado/duplicado
let precifMateriais = null;      // catálogo de tecidos/materiais (_Precificacao_Materiais)
let precifRendimento = null;     // tabela tipoProduto+tamanho -> metros (_Precificacao_Rendimento)
let precifFuncionarios = null;   // cadastro de funcionários (_Precificacao_Funcionarios)
let precifMaoDeObraPecas = null; // mão de obra por peça (_Precificacao_MaoDeObra_Pecas)
let precifCorte = null;          // corte por peça (_Precificacao_Corte)
let precifProducao = null;       // tecido e costura por grupo de canal (_Precificacao_Producao)
let precifAviamentos = null;     // vivo/elástico por tamanho (_Precificacao_Aviamentos_Tamanho)
let precifAcabamentos = null;    // renda, guipir e vivo opcionais (_Precificacao_Acabamentos)
let precifModelos = null;        // modelo -> tipo de peca (_Precificacao_Modelos)
let precifFicha = null;          // aviamento/embalagem/mao de obra por peca (_Precificacao_Ficha)
/* Estado da Ficha de Preço. Fica fora da função pra sobreviver ao
   redesenho a cada tecla. */
/* `acabamentos` é um mapa nome -> metros dos que estão marcados. Ausente
   significa não marcado — por isso mapa e não lista de booleanos. */
const FICHA = { modelo: '', tamanho: '', tecido: '', acabamentos: {}, canal: '', preco: '' };
let precifDespesasFixas = null;  // despesas fixas mensais (_Despesas_Fixas)

const CANAL_LABELS = {
  NuvemShop_Cartao: 'NuvemShop (Cartão)',
  NuvemShop_Pix: 'NuvemShop (Pix)',
  MercadoLivre: 'Mercado Livre',
  Shopee: 'Shopee',
  SHEIN: 'SHEIN',
  TikTokShop: 'TikTok Shop'
};

/* ---------------- Auth ---------------- */

function decodeJwt_(token) {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  } catch (e) { return null; }
}

function decodeJwtEmail(token) {
  const p = decodeJwt_(token);
  return (p && p.email) || '';
}

/* O token do Google vale 1 hora. Passado esse tempo o servidor recusa, e
   ate aqui o painel mostrava a MESMA tela de "acesso negado" que aparece
   quando o e-mail nao tem permissao - dava a entender que a pessoa tinha
   perdido o acesso, quando so precisava entrar de novo. */
function tokenExpirado_(token) {
  const p = decodeJwt_(token);
  if (!p || !p.exp) return false;
  return (p.exp * 1000) < Date.now();
}

function initGoogle() {
  if (!window.google || !CFG.GOOGLE_CLIENT_ID || CFG.GOOGLE_CLIENT_ID.indexOf('COLE_AQUI') === 0) {
    document.getElementById('loginGate').innerHTML = '<p>Configuração pendente: preencha js/config.js com GOOGLE_CLIENT_ID e APPS_SCRIPT_URL.</p>';
    return;
  }
  /* auto_select: quem ja entrou neste aparelho e esta logado no Google
     recebe token novo sem clicar. E o que deixa a renovacao de hora em hora
     invisivel (ver renovarToken_). O botao continua como plano B. */
  google.accounts.id.initialize({
    client_id: CFG.GOOGLE_CLIENT_ID,
    callback: handleCredentialResponse,
    auto_select: true,
    use_fedcm_for_prompt: true
  });
  google.accounts.id.renderButton(document.getElementById('googleBtn'), { theme: 'outline', size: 'large' });
  try {
    if (localStorage.getItem('exigir_clique')) {
      google.accounts.id.disableAutoSelect();
      localStorage.removeItem('exigir_clique');
    }
  } catch (e) { /* segue */ }

  if (idToken && !tokenVencendo_(idToken)) verificarESeguir_(idToken);
  else google.accounts.id.prompt();
}

/* Painel ja aberto? Entao o token novo e so renovacao: troca o token e
   destrava quem estava esperando, sem refazer o login nem o setupTabs (que
   religaria os ouvintes das abas em dobro). */
let PAINEL_ABERTO = false;
let ESPERANDO_TOKEN = [];

async function handleCredentialResponse(response) {
  idToken = response.credential;
  guardarToken_(idToken);
  const esperando = ESPERANDO_TOKEN; ESPERANDO_TOKEN = [];
  esperando.forEach(fn => fn(idToken));
  if (PAINEL_ABERTO) return;
  await verificarESeguir_(idToken);
}

/* Vence em menos de 2 minutos conta como vencido: a chamada ao Web App leva
   segundos e o token nao pode morrer no meio do caminho. */
function tokenVencendo_(token) {
  const p = decodeJwt_(token);
  if (!p || !p.exp) return false;
  return (p.exp * 1000) - Date.now() < 2 * 60 * 1000;
}

/* Pede token novo ao Google sem tela (auto_select). Se o Google nao
   conseguir sozinho em 8s - outra conta, cookie bloqueado, saiu do Google -
   devolve null e quem chamou segue com o fluxo de sessao expirada. Varias
   chamadas ao mesmo tempo esperam o MESMO pedido. */
function renovarToken_() {
  return new Promise(resolve => {
    const primeiro = ESPERANDO_TOKEN.length === 0;
    const timer = setTimeout(() => {
      ESPERANDO_TOKEN = ESPERANDO_TOKEN.filter(f => f !== fim);
      resolve(null);
    }, 8000);
    const fim = (t) => { clearTimeout(timer); resolve(t); };
    ESPERANDO_TOKEN.push(fim);
    if (primeiro && window.google && google.accounts) google.accounts.id.prompt();
  });
}

async function tokenFresco_(token) {
  if (token && !tokenVencendo_(token)) return token;
  /* Quem chamou pode ter guardado um token velho; o global pode ja ser novo. */
  if (idToken && !tokenVencendo_(idToken)) return idToken;
  return (await renovarToken_()) || token;
}

async function verificarESeguir_(token) {
  /* O PERIODO PRECISA EXISTIR ANTES DA PRIMEIRA BUSCA. Antes era o setupTabs
     que o calculava, DEPOIS do fetch - e agora o fetch depende dele. */
  if (!FILTER.start || !FILTER.end) {
    const [s0, e0] = computeRange_(FILTER.preset);
    FILTER.start = s0; FILTER.end = e0;
  }
  /* Token guardado de outra visita pode estar vencido: tenta renovar
     sozinho antes de mandar a pessoa clicar no botao. */
  if (tokenVencendo_(token)) token = await tokenFresco_(token);
  if (tokenExpirado_(token)) {
    esquecerToken_();
    idToken = null;
    document.getElementById('loginGate').style.display = 'block';
    const g = document.getElementById('loginGate');
    if (g && !document.getElementById('avisoExpirou')) {
      const p = document.createElement('p');
      p.id = 'avisoExpirou';
      p.textContent = 'Sua sessão expirou. Entre de novo com o Google.';
      g.insertBefore(p, g.firstChild);
    }
    return;
  }

  if (MODO_PRECIF_) { abrirModoPrecificacao_(token); return; }

  /* O login ja pede o periodo, e registra a chave no cache para a primeira
     troca de aba nao rebuscar o mesmo intervalo. */
  const [ps0] = periodoAnterior_(FILTER.start, FILTER.end);
  const de0 = ymdLocal_(ps0), ate0 = ymdLocal_(FILTER.end);
  const chave0 = de0 + '|' + ate0;
  /* Abre JA com o guardado deste periodo, se houver (ver SNAP_DIAS_). */
  const guardado = await snapLer_('fluxoCaixa|' + chave0);
  if (guardado) {
    aplicarLogin_(guardado.data, chave0);
    marcarVelho_('login', guardado.ts);
  }
  const data = await apiFetch_('fluxoCaixa', token, 3, { de: de0, ate: ate0 });
  if (data && data.error === 'not_authorized') {
    document.getElementById('app').style.display = 'none';
    snapApagarTudo_();
    document.getElementById('deniedEmail').textContent = decodeJwtEmail(token);
    document.getElementById('loginDenied').style.display = 'block';
    esquecerToken_();
    idToken = null;
    return;
  }
  if (data && data.error) {
    if (guardado) {
      /* Fica no guardado, com a faixa dizendo que nao atualizou. */
      FAIXA_ERRO_ = 'não consegui atualizar agora (' + data.error + ').';
      desenharFaixa_();
      return;
    }
    document.getElementById('loginGate').innerHTML = '<p>Erro ao conectar com o painel: ' + data.error + '</p>';
    return;
  }
  aplicarLogin_(data, chave0);
  snapGravar_('fluxoCaixa|' + chave0, data);
  marcarFresco_('login');
  /* Depois do login, nao antes: duas rotas pesadas juntas disputam o limite
     de execucoes simultaneas do Apps Script (ver carregarEmLotes_). */
  preCarregarJanela_();
  if (!Array.isArray(data.obrigacoes)) buscarObrigacoes_();
}

/* Obrigacoes atrasadas (meta de caixa) por view propria, DEPOIS da tela
   aberta. Le do Bling, entao e lenta e pode falhar - por isso nunca segura o
   login. Backend que ainda nao tem a view responde unknown_view: fica o
   "pendente" de antes, sem erro na tela. */
async function buscarObrigacoes_() {
  const d = await apiFetch_('obrigacoes', idToken, 1);
  if (!d || d.error || d._falhou || !Array.isArray(d.obrigacoes)) return;
  OBRIGACOES = d.obrigacoes;
  OBRIGACOES_EM = d.atualizadoEm || null;
  rerenderSeUsa_(['kpis']);   // a barra da meta de caixa mora nos KPIs
}

/* Aplica a resposta do login - a guardada ou a fresca, o mesmo caminho para
   as duas, para a tela nao ter dois jeitos de interpretar o mesmo dado. */
function aplicarLogin_(data, chave0) {
  if (data && data.janelaDesde) JANELA_DESDE = data.janelaDesde;
  LINHAS_NA_ABA = (data && data.linhasNaAba) || 0;
  const rows = parseFluxoRows_(data);
  FLUXO_CACHE[chave0] = rows;
  /* Se a pessoa trocou de periodo enquanto o fresco vinha, nao pisa no
     periodo que ela esta olhando. */
  if (!FLUXO_CHAVE || FLUXO_CHAVE === chave0) { FLUXO_ROWS = rows; FLUXO_CHAVE = chave0; }
  /* Vendas NAO entra no login. Sao 8.824 pedidos e 7,6 segundos - o
     login inteiro esperava por eles mesmo quando a pessoa ia direto pra
     precificacao, que nem usa vendas. Quem precisa e a aba KPIs, e ela
     carrega sozinha quando for aberta (ver garantirVendas_).

     As despesas fixas vem DENTRO desta mesma resposta. Medido em
     24/08/2026: buscar as 24 linhas delas numa chamada separada custava
     2,26s - quase tudo pedagio do Web App, nao leitura. */
  precifDespesasFixas = data.despesas || [];
  /* Saldos conferidos pelo Caixa (15/10/2026). undefined = backend antigo,
     sem o campo; [] + saldosErro = arquivo ausente ou ilegivel. */
  SALDOS = Array.isArray(data.saldos) ? data.saldos : null;
  SALDOS_ERRO = data.saldosErro || null;
  FANTASMAS = (data.fantasmas && typeof data.fantasmas === 'object') ? data.fantasmas : null;
  /* Meta do mes (22/10/2026): obrigacoes atrasadas derivadas do Bling (DRE). */
  /* Desde 12/11/2026 as obrigacoes saem do login e vem por view propria
     (buscarObrigacoes_), porque varrer o Bling dentro do login derrubava o
     painel com 503. Backend antigo ainda manda aqui: usa. Backend novo nao
     manda: NAO zera o que a view propria ja trouxe. */
  if (Array.isArray(data.obrigacoes)) OBRIGACOES = data.obrigacoes;
  PE_REF_BACKEND = data.peReferencia || null;
  DEVOLUCOES = Array.isArray(data.devolucoes) ? data.devolucoes
    : (data.dreFontes && Array.isArray(data.dreFontes.devolucoes) ? data.dreFontes.devolucoes : null);
  DRE_FONTES = (data.dreFontes && data.dreFontes.receita)
    ? data.dreFontes : { receita: [], cmv: [] };
  /* Que versao do Apps Script respondeu. Salvar o codigo nao publica: o Web App
     serve a versao IMPLANTADA. Sem este carimbo, "nao atualizou" e uma pergunta
     sem resposta - pode ser codigo, dado ou implantacao. */
  BACKEND_VERSAO = data.backend || '(sem carimbo)';
  document.getElementById('userEmail').textContent = data.email || '';
  if (!PAINEL_ABERTO) {
    document.getElementById('loginGate').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    PAINEL_ABERTO = true;
    setupTabs();
    safeRenderTab('hoje');
  } else {
    rerenderSeUsa_(['hoje', 'kpis', 'fluxoCaixa', 'dre', 'balanco', 'vendas', 'configuracoes']);
  }
}

/* Redesenha a aba ativa so se ela le o dado que acabou de chegar. A
   Precificacao fica de fora de proposito: redesenhar no meio de uma
   edicao apagaria o que a pessoa esta digitando. */
function rerenderSeUsa_(views) {
  const ativa = document.querySelector('#tabNav button.active');
  if (ativa && views.indexOf(ativa.dataset.tab) >= 0) safeRenderTab(ativa.dataset.tab);
}

document.getElementById('btnSair').addEventListener('click', () => {
  esquecerToken_();
  /* Sem isto o auto_select entra de novo sozinho no reload e o Sair nao sai. */
  if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
  location.reload();
});

/* ---------------- API ---------------- */

/* O Apps Script devolve uma pagina HTML de erro quando passa do limite de
   execucoes concorrentes - e nao um JSON com erro. Sem tratar, o
   resp.json() estoura com "Unexpected token '<'" e a aba inteira morre por
   causa de um soluco. Aqui a resposta e lida como texto primeiro: se nao
   for JSON, tenta de novo com espera crescente. `_falhou` marca a
   diferenca entre "nao consegui falar com a planilha" e "a planilha
   respondeu e esta vazia", que sao problemas distintos. */
async function apiFetch_(view, token, tentativas, extra) {
  const max = tentativas === undefined ? 3 : tentativas;
  /* `extra` vira querystring. Serve para o periodo do fluxo de caixa, que
     deixou de ser fixo em 15/09/2026 - ver garantirFluxo_. */
  const qsExtra = Object.keys(extra || {})
    .map(function (k) { return '&' + k + '=' + encodeURIComponent(extra[k]); }).join('');
  let ultimoErro = '';
  /* Token de 1 hora vencendo no meio do uso: renova antes de chamar, senao o
     servidor responde not_authorized e a aba mostra erro sem motivo. */
  token = await tokenFresco_(token);
  for (let t = 1; t <= max; t++) {
    try {
      /* `_` quebra cache. O /exec do Apps Script redireciona para
         googleusercontent.com, e essa resposta pode ser servida do cache do
         navegador - o painel mostraria dado de antes da republicacao mesmo
         depois de recarregar. Dashboard nunca deve ler dado de cache. */
      const resp = await fetch(CFG.APPS_SCRIPT_URL + '?view=' + view
        + '&token=' + encodeURIComponent(token) + qsExtra + '&_=' + Date.now(),
        { cache: 'no-store' });
      const txt = await resp.text();
      try {
        return JSON.parse(txt);
      } catch (e) {
        ultimoErro = 'resposta nao e JSON (HTTP ' + resp.status + ')';
      }
    } catch (e) {
      ultimoErro = String(e);
    }
    /* ESPERA LONGA de proposito. O erro que cai aqui e quase sempre "limite de
       execucoes simultaneas" do Google, e nao um soluco de rede: alguma outra
       rota ainda esta rodando e ocupando o slot. Repetir em 700ms empilha mais
       uma chamada no mesmo limite e garante o fracasso das tres tentativas -
       foi assim que a aba Precificacao passou o dia dizendo "nao consegui falar
       com a planilha". 3s, 6s, 9s da tempo de o slot liberar. */
    if (t < max) await new Promise(r => setTimeout(r, 3000 * t));
  }
  return { error: ultimoErro, _falhou: true, _view: view };
}

/* Carrega em lotes em vez de tudo de uma vez. A aba de precificacao pedia
   12 rotas simultaneas, o que sozinho ja estourava o limite de execucoes
   concorrentes do Apps Script. */
async function carregarEmLotes_(views, token, porLote) {
  const n = porLote || 4;
  const out = [];
  for (let i = 0; i < views.length; i += n) {
    const lote = views.slice(i, i + n);
    const r = await Promise.all(lote.map(v => apiFetch_(v, token)));
    r.forEach(x => out.push(x));
  }
  return out;
}

/**
 * Único ponto de escrita. Manda o body como texto puro (não application/json)
 * de propósito — assim o navegador não dispara um preflight CORS, que o
 * Apps Script Web App não responde direito.
 */
async function apiPost_(action, payload) {
  if (dadoVelho_()) {
    return { ok: false, error: 'o painel ainda está mostrando dados guardados (faixa amarela no topo). '
      + 'Espere atualizar, ou toque em "Atualizar agora", e salve de novo.' };
  }
  idToken = await tokenFresco_(idToken);
  try {
    const resp = await fetch(CFG.APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ token: idToken, action: action }, payload))
    });
    return await resp.json();
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

function parseFluxoRows_(data) {
  const headers = (data.rows && data.rows.headers) || [];
  const rows = (data.rows && data.rows.rows) || [];
  const idx = (n) => headers.indexOf(n);
  const iData = idx('data'), iTipo = idx('tipo'), iSit = idx('situacao'), iGrupo = idx('grupoDRE'),
    iCategoria = idx('categoriaNome'), iContato = idx('contatoNome'),
    iBanco = idx('contaBancariaNome'), iValor = idx('valor'),
    iComp = idx('competencia'), iDesc = idx('descricao');
  return rows.map(r => {
    const date = new Date(String(r[iData]).slice(0, 10) + 'T00:00:00');
    // COMPETENCIA: quando o fato aconteceu, que nem sempre e quando o dinheiro
    // mexeu. Na Shopee a venda so e liberada dias depois, entao a mesma linha
    // alimenta as duas visoes. Conta sem competencia cai na data do caixa - e o
    // melhor palpite, e some do radar em vez de sumir da tela.
    const bruto = iComp >= 0 ? String(r[iComp] || '').slice(0, 10) : '';
    let dateComp = bruto ? new Date(bruto + 'T00:00:00') : null;
    if (!dateComp || isNaN(dateComp.getTime())) dateComp = date;
    // Situacoes do Bling: 1 em aberto, 2 baixada, 3 parcial, 5 cancelada.
    // Desconhecida entra como paga, pra nao sumir lancamento sem aviso.
    const sit = String(iSit >= 0 ? r[iSit] : '2').trim();
    return {
      date,
      dateComp,
      temComp: !!bruto,
      tipo: r[iTipo],
      situacao: sit,
      cancelada: sit === '5',
      aberta: sit === '1',
      paga: sit !== '1' && sit !== '5',
      grupoDRE: r[iGrupo] || '(sem mapear)',
      categoria: r[iCategoria] || '(sem categoria)',
      contato: r[iContato] || '',
      banco: r[iBanco] || '',
      // o texto que explica o lancamento. Vinha vazio ate 10/09/2026, quando o
      // sync passou a gravar d.historico no lugar de d.numeroDocumento.
      descricao: (iDesc >= 0 ? r[iDesc] : '') || '',
      valor: Math.abs(Number(r[iValor]) || 0)
    };
  }).filter(r => !isNaN(r.date.getTime()) && !r.cancelada);
}

/* Vendas vem como lista de objetos (nao {headers,rows} como o fluxo). */
function parseVendasRows_(data) {
  return (data.rows || []).map(r => ({
    date: new Date(String(r.data).slice(0, 10) + 'T00:00:00'),
    canal: r.canal || 'Sem canal',
    cliente: r.cliente || '',
    numero: r.numero || '',
    situacao: r.situacao || '',
    contaReceita: r.contaReceita !== false,
    total: Number(r.total) || 0
  })).filter(r => !isNaN(r.date.getTime()));
}

/* ---------------- Filtro de período ---------------- */

const FILTER = { preset: 'mes', start: null, end: null, monthStr: '' };

/*
 * CORRIDA DE RENDERIZACAO (09/09/2026).
 *
 * safeRenderTab e async: entre o `await` que busca as vendas e o desenho da
 * tela cabe um clique no filtro. Quando isso acontece, `aplicarFiltro_` troca
 * o FILTER e dispara uma renderizacao nova - mas a ANTIGA continua de onde
 * parou e desenha na mesma tela, com as linhas do periodo velho e os rotulos
 * lidos do FILTER novo.
 *
 * Foi o que produziu a coluna impossivel "07/09-31/08" na DFC: linhas de
 * setembro (periodo antigo, "Este mes") rotuladas com o fim de agosto
 * (periodo novo, "Mes passado"). A DFC mostrava setembro com titulo de agosto,
 * e nada na tela dizia isso.
 *
 * Cada chamada agora pega um numero. Depois de cada await, quem nao e a
 * renderizacao mais recente para em silencio - a nova ja esta desenhando.
 */
/* Ate onde o painel baixou lancamento, vindo do Apps Script
   (JANELA_PAINEL_MESES). Serve para AVISAR quando o filtro pede periodo mais
   antigo do que o que foi carregado: sem o aviso a tela mostraria zero, e zero
   parece numero, nao parece falta. */
/* PERIODO JA BAIXADO, por chave "de|ate". O painel deixou de trazer 13 meses
   no login (4,1 MB, 19.405 linhas, 3 minutos) e passou a trazer o periodo do
   filtro mais o anterior comparavel.
   O cache existe para a troca de mes doer uma vez so: voltar a um mes ja
   aberto e instantaneo. Guarda as linhas ja interpretadas, nao o JSON - o
   custo maior era justamente interpretar. */
const FLUXO_CACHE = {};
let FLUXO_CHAVE = '';

/**
 * Garante que FLUXO_ROWS cobre o periodo do filtro. Chamada antes de desenhar.
 *
 * PEDE O PERIODO ANTERIOR JUNTO porque os KPIs comparam com ele ("x% vs.
 * periodo anterior", em rowsAnterior). Sem isso a comparacao sumiria calada, e
 * numero que falta sem avisar e o pior defeito que este painel teve.
 *
 * Conta EM ABERTO vem sempre do servidor, de qualquer data, porque a aba Hoje
 * lista atrasada sem limite para tras - ver getFluxoCaixaRows_ no Code.gs.
 */
async function garantirFluxo_(el) {
  if (!FILTER.start || !FILTER.end) return;
  const [ps] = periodoAnterior_(FILTER.start, FILTER.end);
  const de = ymdLocal_(ps), ate = ymdLocal_(FILTER.end);
  const chave = de + '|' + ate;
  if (chave === FLUXO_CHAVE) return;
  if (FLUXO_CACHE[chave]) { FLUXO_ROWS = FLUXO_CACHE[chave]; FLUXO_CHAVE = chave; return; }
  /* Periodo dentro da janela larga ja baixada (ver preCarregarJanela_):
     desenha na hora. Se a janela ainda esta vindo e o periodo cabe nela,
     espera por ela em vez de abrir uma segunda chamada igual. */
  let cobre = chaveQueCobre_(de, ate);
  if (!cobre && JANELA_PROMESSA_ && de >= JANELA_DE_) {
    if (el) el.innerHTML = '<div class="state-msg carregando">Carregando o período…</div>';
    await JANELA_PROMESSA_;
    cobre = chaveQueCobre_(de, ate);
  }
  if (cobre) { FLUXO_ROWS = FLUXO_CACHE[cobre]; FLUXO_CHAVE = cobre; return; }

  /* Periodo ja visto neste aparelho: desenha o guardado e busca o fresco por
     tras. Quando chegar, so redesenha se a pessoa ainda estiver nele. */
  const guardado = await snapLer_('fluxoCaixa|' + chave);
  if (guardado) {
    usarFluxo_(guardado.data, chave, true);
    marcarVelho_('fluxo|' + chave, guardado.ts);
    apiFetch_('fluxoCaixa', idToken, 3, { de: de, ate: ate }).then(function (d) {
      if (!d || d.error || d._falhou) {
        FAIXA_ERRO_ = 'não consegui atualizar esse período agora.';
        desenharFaixa_();
        return;
      }
      snapGravar_('fluxoCaixa|' + chave, d);
      const atual = FLUXO_CHAVE === chave;
      usarFluxo_(d, chave, atual);
      marcarFresco_('fluxo|' + chave);
      if (atual) rerenderSeUsa_(['hoje', 'kpis', 'fluxoCaixa', 'dre', 'balanco', 'vendas']);
    });
    return;
  }

  if (el) el.innerHTML = '<div class="state-msg carregando">Carregando o período…</div>';
  const d = await apiFetch_('fluxoCaixa', idToken, 3, { de: de, ate: ate });
  if (!d || d.error || d._falhou) {
    /* Nao apaga o que ja estava na tela: periodo que falhou com FLUXO_ROWS
       zerado desenharia "sem lancamentos", que e mentira diferente de erro. */
    if (el) el.innerHTML = '<div class="state-msg">Não consegui carregar esse período. '
      + 'Tente de novo em alguns segundos.</div>';
    return;
  }
  snapGravar_('fluxoCaixa|' + chave, d);
  usarFluxo_(d, chave, true);
}

/* ---------------- Janela larga (07/10/2026) ----------------
   Cada periodo novo era uma ida de 6-8s ao servidor, a cada troca de mes.
   Depois do login, uma chamada por tras traz do 1o dia de 3 meses atras ate
   hoje; dai em diante qualquer periodo dentro disso (com o anterior para
   comparar) sai da memoria. Custa quase o mesmo que pedir uma semana: o
   servidor le a aba inteira de qualquer jeito (leitura-unica), so a resposta
   cresce.
   Seguro porque as telas sempre receberam superconjunto - ate 15/09 o login
   trazia 13 meses - e todas recortam por FILTER (ou usam so conta em aberto,
   que vem em toda resposta). Conferido nos leitores sem filtro em 07/10.
   A garantia e estrutural: o servidor inclui conta EM ABERTO em qualquer
   janela (getFluxoCaixaRows_: dentro = noPeriodo || emAberto), entao alargar
   so acrescenta linha PAGA, e toda leitura de linha paga recorta por FILTER.
   O QUE QUEBRARIA ISSO: uma tela nova que leia FLUXO_ROWS sem recortar por
   FILTER e que NAO seja so-em-aberto. O numero dela inflaria em silencio com
   a janela - o periodo muda e o valor nao acompanha. (Revisao do DRE.) */
/* 4 e nao 3 (15/10/2026): o PE de referencia usa os 3 ultimos meses FECHADOS,
   e o mes recem-encerrado ainda nao conta como fechado - entao a janela
   precisa alcancar 4 meses atras para ter os 3 na memoria. */
const JANELA_MESES_ = 4;
let JANELA_PROMESSA_ = null;
let JANELA_DE_ = '9999-12-31';

function chaveQueCobre_(de, ate) {
  const ks = Object.keys(FLUXO_CACHE);
  for (let i = 0; i < ks.length; i++) {
    const [kde, kate] = ks[i].split('|');
    if (kde <= de && kate >= ate) return ks[i];
  }
  return null;
}

function preCarregarJanela_() {
  if (JANELA_PROMESSA_) return JANELA_PROMESSA_;
  const hoje = new Date();
  const de = ymdLocal_(new Date(hoje.getFullYear(), hoje.getMonth() - JANELA_MESES_, 1));
  const ate = ymdLocal_(hoje);
  const chave = de + '|' + ate;
  JANELA_DE_ = de;
  JANELA_PROMESSA_ = (async function () {
    const guardado = await snapLer_('fluxoCaixa|' + chave);
    if (guardado && !FLUXO_CACHE[chave]) {
      FLUXO_CACHE[chave] = parseFluxoRows_(guardado.data);
      marcarVelho_('janela', guardado.ts);
    }
    const d = await apiFetch_('fluxoCaixa', idToken, 2, { de: de, ate: ate });
    if (!d || d.error || d._falhou) {
      /* Sem a janela o painel so volta a buscar periodo a periodo, como antes.
         Se havia guardado em uso, a faixa diz que nao atualizou. */
      if (guardado) { FAIXA_ERRO_ = 'não consegui atualizar os últimos meses agora.'; desenharFaixa_(); }
      return;
    }
    snapGravar_('fluxoCaixa|' + chave, d);
    const atual = FLUXO_CHAVE === chave;
    usarFluxo_(d, chave, atual);
    marcarFresco_('janela');
    if (atual) rerenderSeUsa_(['hoje', 'kpis', 'fluxoCaixa', 'dre', 'balanco', 'vendas']);
    else rerenderSeUsa_(['kpis']);   // o PE de referencia le a janela larga
  })();
  return JANELA_PROMESSA_;
}

function usarFluxo_(d, chave, tornarAtual) {
  const rows = parseFluxoRows_(d);
  FLUXO_CACHE[chave] = rows;
  if (tornarAtual) { FLUXO_CHAVE = chave; FLUXO_ROWS = rows; }
  if (d.janelaDesde) JANELA_DESDE = d.janelaDesde;
  if (d.backend) BACKEND_VERSAO = d.backend;
  if (d.linhasNaAba) LINHAS_NA_ABA = d.linhasNaAba;
}

let JANELA_DESDE = null;
let LINHAS_NA_ABA = 0;

let RENDER_GEN = 0;
function renderObsoleta_(gen) { return gen !== RENDER_GEN; }

function startOfDay_(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function endOfDay_(d) { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; }
function addDays_(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function toDateInputValue_(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

function computeRange_(preset, monthStr, customStart, customEnd) {
  const hoje = new Date();
  if (preset === 'hoje') return [startOfDay_(hoje), endOfDay_(hoje)];
  if (preset === 'ontem') { const y = addDays_(hoje, -1); return [startOfDay_(y), endOfDay_(y)]; }
  if (preset === 'semana') {
    const diaSemana = (hoje.getDay() + 6) % 7;
    return [startOfDay_(addDays_(hoje, -diaSemana)), endOfDay_(hoje)];
  }
  if (preset === 'semana_passada') {
    const diaSemana = (hoje.getDay() + 6) % 7;
    const segAtual = addDays_(hoje, -diaSemana);
    const segPassada = addDays_(segAtual, -7);
    return [startOfDay_(segPassada), endOfDay_(addDays_(segPassada, 6))];
  }
  if (preset === 'mes') {
    return [startOfDay_(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), endOfDay_(hoje)];
  }
  /* Ultimos 12 meses (07/10/2026): 12 meses de calendario contando o atual,
     do dia 1 de 11 meses atras ate hoje - mes inteiro, para os graficos
     mensais nao comecarem com um mes cortado. */
  /* ANO (15/10/2026): o ano escolhido, de 1/jan a 31/dez - ou ate hoje no ano
     corrente, para a DRE nao abrir colunas de meses que nao aconteceram. */
  if (preset === 'ano' && monthStr) {
    const ano = Number(monthStr);
    const fim = ano === hoje.getFullYear() ? hoje : new Date(ano, 11, 31);
    return [startOfDay_(new Date(ano, 0, 1)), endOfDay_(fim)];
  }
  if (preset === 'ultimo_ano') {
    return [startOfDay_(new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1)), endOfDay_(hoje)];
  }
  if (preset === 'mes_passado') {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
    return [startOfDay_(ini), endOfDay_(fim)];
  }
  if (preset === 'mes_selecionado' && monthStr) {
    const [y, m] = monthStr.split('-').map(Number);
    return [startOfDay_(new Date(y, m - 1, 1)), endOfDay_(new Date(y, m, 0))];
  }
  if (preset === 'personalizado' && customStart && customEnd) {
    return [startOfDay_(new Date(customStart + 'T00:00:00')), endOfDay_(new Date(customEnd + 'T00:00:00'))];
  }
  // fallback: mês atual
  return [startOfDay_(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), endOfDay_(hoje)];
}

async function aplicarFiltro_(preset, monthStr, customStart, customEnd) {
  const [start, end] = computeRange_(preset, monthStr, customStart, customEnd);
  FILTER.preset = preset;
  FILTER.start = start;
  FILTER.end = end;
  FILTER.monthStr = monthStr || '';
  /* Buscar ANTES de redesenhar. Redesenhar primeiro mostraria o periodo novo
     com os dados do antigo por alguns segundos - rotulo de um mes sobre numero
     de outro, que e exatamente a corrida de 09/09/2026. */
  const ativa = document.querySelector('#tabNav button.active');
  const alvo = ativa ? document.getElementById('tab-' + ativa.dataset.tab) : null;
  await garantirFluxo_(alvo);
  rerenderAbaAtiva_();
}

function periodoAnterior_(start, end) {
  const durMs = end.getTime() - start.getTime();
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durMs);
  return [startOfDay_(prevStart), endOfDay_(prevEnd)];
}

const FILTER_LABELS = {
  hoje: 'Hoje', ontem: 'Ontem', semana: 'Esta semana', semana_passada: 'Semana passada',
  mes: 'Este mês', mes_passado: 'Mês passado', ultimo_ano: 'Últimos 12 meses', ano: 'Ano', mes_selecionado: 'Mês selecionado', personalizado: 'Período personalizado'
};

/**
 * Aviso de periodo fora da janela baixada.
 *
 * O painel le apenas os ultimos JANELA_PAINEL_MESES meses de lancamento (ver
 * getFluxoCaixaRows_ no Code.gs). Escolher um periodo anterior a isso mostraria
 * R$ 0,00 em tudo - e zero parece resposta, nao parece ausencia. Este aviso e a
 * unica coisa que separa "nao teve movimento" de "nao foi carregado".
 */
function avisoJanela_() {
  if (!JANELA_DESDE || !FILTER.start) return '';
  const ini = ymdLocal_(FILTER.start);
  if (ini >= JANELA_DESDE) return '';
  const [y, m, d] = JANELA_DESDE.split('-');
  return '<p class="dre-nota" style="color:var(--brick);"><b>Período fora do que foi '
    + 'carregado.</b> O painel lê lançamento a partir de <b>' + d + '/' + m + '/' + y
    + '</b> para carregar rápido. O período escolhido começa antes disso, então o que '
    + 'aparece abaixo está <b>incompleto — não é zero, é dado que não foi baixado</b>. '
    + 'Para ver mais atrás, aumente <code>JANELA_PAINEL_MESES</code> no Apps Script.</p>';
}

/** Data em 'yyyy-MM-dd' no fuso local, para comparar com JANELA_DESDE. */
function ymdLocal_(dt) {
  const p = (n) => String(n).padStart(2, '0');
  return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
}

const ANO_MAIS_ANTIGO_ = 2020;

function renderFiltroBar_() {
  const presets = ['hoje', 'ontem', 'semana', 'semana_passada', 'mes', 'mes_passado'];
  /* Anos oferecidos: de ANO_MAIS_ANTIGO_ ate o atual, e nao so os que a
     janela de hoje cobre - a Karol vai alimentar 2025 pra tras aos poucos
     (15/10/2026). Ano fora do que o servidor devolve aparece com o aviso de
     periodo incompleto (avisoJanela_), nunca como zero. */
  const anoAtual = new Date().getFullYear();
  const anoIni = ANO_MAIS_ANTIGO_;
  const anos = [];
  for (let a = anoAtual; a >= anoIni; a--) anos.push(String(a));
  const custIni = FILTER.preset === 'personalizado' ? toDateInputValue_(FILTER.start) : '';
  const custFim = FILTER.preset === 'personalizado' ? toDateInputValue_(FILTER.end) : '';
  return `
    <div class="filterbar">
      ${presets.map(p => `<button type="button" class="fbtn ${FILTER.preset === p ? 'active' : ''}" data-preset="${p}">${FILTER_LABELS[p]}</button>`).join('')}
      <label class="flabel">Ano: <select id="filtroAno"><option value="">—</option>
        ${anos.map(a => `<option value="${a}" ${FILTER.preset === 'ano' && FILTER.monthStr === a ? 'selected' : ''}>${a}</option>`).join('')}
      </select></label>
      <label class="flabel">Mês: <input type="month" id="filtroMes" value="${FILTER.preset === 'mes_selecionado' ? FILTER.monthStr : ''}"></label>
      <label class="flabel">De <input type="date" id="filtroDe" value="${custIni}"> até <input type="date" id="filtroAte" value="${custFim}"></label>
      <span class="filtro-resumo">${fmtDataBR(FILTER.start)} – ${fmtDataBR(FILTER.end)}</span>
    </div>
  `;
}

function ligarFiltroBar_(container) {
  container.querySelectorAll('.fbtn').forEach(btn => {
    btn.addEventListener('click', () => aplicarFiltro_(btn.dataset.preset));
  });
  const anoSel = container.querySelector('#filtroAno');
  if (anoSel) anoSel.addEventListener('change', () => { if (anoSel.value) aplicarFiltro_('ano', anoSel.value); });
  const mesInput = container.querySelector('#filtroMes');
  if (mesInput) mesInput.addEventListener('change', () => { if (mesInput.value) aplicarFiltro_('mes_selecionado', mesInput.value); });
  const deInput = container.querySelector('#filtroDe');
  const ateInput = container.querySelector('#filtroAte');
  const tentarPersonalizado = () => { if (deInput.value && ateInput.value) aplicarFiltro_('personalizado', null, deInput.value, ateInput.value); };
  if (deInput) deInput.addEventListener('change', tentarPersonalizado);
  if (ateInput) ateInput.addEventListener('change', tentarPersonalizado);
}

/* ---------------- Tabs ---------------- */

function setupTabs() {
  const [start, end] = computeRange_(FILTER.preset);
  FILTER.start = start; FILTER.end = end;
  document.querySelectorAll('#tabNav button').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.querySelectorAll('#tabNav button').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const view = btn.dataset.tab;
      const painel = document.getElementById('tab-' + view);
      painel.classList.add('active');
      await garantirFluxo_(painel);
      safeRenderTab(view);
    });
  });
}

function rerenderAbaAtiva_() {
  const ativa = document.querySelector('#tabNav button.active');
  if (ativa) safeRenderTab(ativa.dataset.tab);
}

/* Carrega a aba Vendas na primeira vez que alguem abre KPIs. Sao 8.824
   pedidos, entao segurar isso ate ser necessario tira 7,6s do login. */
async function garantirVendas_(el) {
  if (VENDAS_ROWS !== null) return;
  const guardado = await snapLer_('vendas');
  if (guardado) {
    VENDAS_ROWS = parseVendasRows_(guardado.data);
    marcarVelho_('vendas', guardado.ts);
    apiFetch_('vendas', idToken).then(function (dv) {
      if (!dv || dv.error || dv._falhou) {
        FAIXA_ERRO_ = 'não consegui atualizar as vendas agora.';
        desenharFaixa_();
        return;
      }
      snapGravar_('vendas', dv);
      VENDAS_ROWS = parseVendasRows_(dv);
      marcarFresco_('vendas');
      rerenderSeUsa_(['kpis', 'dre', 'vendas']);
    });
    return;
  }
  if (el) el.innerHTML = '<div class="state-msg carregando">Carregando vendas...</div>';
  const dv = await apiFetch_('vendas', idToken);
  VENDAS_ROWS = (dv && !dv.error) ? parseVendasRows_(dv) : [];
  if (dv && !dv.error && !dv._falhou) snapGravar_('vendas', dv);
}

/*
 * A taxa por canal mora na aba Precificação_Config, e ate 03/09/2026 a aba
 * KPIs nunca a carregava - garantia so as vendas. Com precifConfig nulo, o
 * margemPorCanal_ nao achava chave nenhuma e TODO canal aparecia como "sem
 * taxa cadastrada", taxa R$ 0,00 e margem 100%. As taxas estavam cadastradas
 * o tempo todo (Shopee 50,78%, Mercado Livre 36,92%, SHEIN 23%, TikTok
 * 32,73%, Nuvemshop 20,74% + R$ 0,50).
 *
 * O sintoma denunciava a causa: abrir a aba Precificacao antes e voltar pra
 * KPIs fazia as taxas aparecerem, porque ai o config ja estava em memoria.
 */
async function garantirConfigCanais_(el) {
  if (precifConfig !== null) return;
  const guardado = await snapLer_('precificacaoConfig');
  if (guardado && guardado.data.config) {
    precifConfig = guardado.data.config;
    marcarVelho_('config', guardado.ts);
    apiFetch_('precificacaoConfig', idToken).then(function (dc) {
      if (!dc || !dc.config) {
        FAIXA_ERRO_ = 'não consegui atualizar as taxas por canal agora.';
        desenharFaixa_();
        return;
      }
      snapGravar_('precificacaoConfig', dc);
      precifConfig = dc.config;
      marcarFresco_('config');
      rerenderSeUsa_(['kpis']);
    });
    return;
  }
  if (el) el.innerHTML = '<div class="state-msg carregando">Carregando taxas por canal...</div>';
  const dc = await apiFetch_('precificacaoConfig', idToken);
  precifConfig = (dc && dc.config) || { despesasFixasPctPadrao: 0, canais: {} };
  if (dc && dc.config) snapGravar_('precificacaoConfig', dc);
}

/* O Chart.js carrega com defer (nao trava a primeira tela). Os new Chart so
   rodam dentro dos render*, bem depois do login, mas numa rede muito lenta
   o CDN poderia chegar depois da primeira aba: sem esta espera seria
   "Chart is not defined" e um grafico em branco que parece dado que nao
   veio. Espera ate 15s; passado isso desenha o resto e o erro aparece. */
function chartPronto_() {
  if (window.Chart) return Promise.resolve();
  return new Promise(resolve => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (window.Chart || Date.now() - t0 > 15000) { clearInterval(iv); resolve(); }
    }, 50);
  });
}

async function safeRenderTab(view) {
  const el = document.getElementById('tab-' + view);
  const gen = ++RENDER_GEN;   // ver RENDER_GEN
  await chartPronto_();
  try {
    if (view === 'precificacao') {
      if (precifProdutos === null || precifConfig === null) {
        el.innerHTML = '<div class="state-msg carregando">Carregando...</div>';
        /* Uma chamada em vez de doze. Enquanto a versao implantada do
           Apps Script nao tiver a rota nova, cai no jeito antigo - assim
           o painel funciona antes e depois de republicar. */
        let d = await apiFetch_('precificacaoTudo', idToken);
        if (d && d.error === 'not_authorized') {
          el.innerHTML = '<div class="state-msg">A conta ' + decodeJwtEmail(idToken)
            + ' não está na lista de acesso do painel (aba _Acesso da planilha).</div>';
          return;
        }
        if (!d || d.error) {
          const partes = await Promise.all([
            'precificacaoConfig', 'precificacaoMateriais', 'precificacaoRendimento',
            'precificacaoMaoDeObraPecas', 'precificacaoCorte', 'precificacaoProducao',
            'precificacaoAviamentos', 'precificacaoAcabamentos', 'precificacaoModelos',
            'precificacaoFicha'
          ].map(v => apiFetch_(v, idToken)));
          if (partes.some(x => x && x._falhou)) {
            el.innerHTML = '<div class="state-msg">Não consegui falar com a planilha agora. '
              + 'Costuma ser limite temporário do Google, não erro de configuração. '
              + 'Espere um minuto e recarregue.</div>';
            return;
          }
          d = {
            config: partes[0].config, materiais: partes[1].materiais,
            rendimento: partes[2].rendimento, maoDeObraPecas: partes[3].maoDeObraPecas,
            corte: partes[4].corte, producao: partes[5].producao,
            aviamentos: partes[6].aviamentos, acabamentos: partes[7].acabamentos,
            modelos: partes[8].modelos, ficha: partes[9].ficha
          };
        }

        /* produtos e funcionarios alimentavam o editor antigo, que saiu do
           ar quando a Ficha entrou. Ficam como lista vazia so pra guarda
           de carregamento continuar funcionando. */
        precifProdutos = [];
        precifFuncionarios = [];
        precifConfig = d.config || { despesasFixasPctPadrao: 0, canais: {} };
        precifMateriais = d.materiais || [];
        precifRendimento = d.rendimento || [];
        precifMaoDeObraPecas = d.maoDeObraPecas || [];
        precifCorte = d.corte || [];
        precifProducao = d.producao || [];
        precifAviamentos = d.aviamentos || [];
        precifAcabamentos = d.acabamentos || [];
        precifModelos = d.modelos || [];
        precifFicha = d.ficha || [];
      }
      return renderPrecificacao(el);
    }
    if (view === 'configuracoes') {
      if (precifDespesasFixas === null || precifConfig === null) {
        el.innerHTML = '<div class="state-msg carregando">Carregando...</div>';
        const [dataDespesas, dataConfig] = await Promise.all([
          apiFetch_('despesasFixas', idToken),
          apiFetch_('precificacaoConfig', idToken)
        ]);
        precifDespesasFixas = (dataDespesas && dataDespesas.despesas) || [];
        if (precifConfig === null) precifConfig = (dataConfig && dataConfig.config) || { despesasFixasPctPadrao: 0, canais: {} };
      }
      return renderConfiguracoes(el);
    }
    if (!FLUXO_ROWS) { el.innerHTML = '<div class="state-msg carregando">Carregando...</div>'; return; }
    if (view === 'hoje') return renderHoje(el);

    /* Recorta na hora de desenhar, nunca antes do await: o FILTER pode ter
       mudado no meio. KPIs e DFC sao regime de CAIXA - so entra o que foi
       efetivamente pago/recebido. O Fluxo de Caixa mostra os dois, com a
       situacao visivel e filtravel. */
    const recortar_ = () => FLUXO_ROWS.filter(r => r.date >= FILTER.start && r.date <= FILTER.end);
    if (view === 'fluxoCaixa') return renderFluxoCaixa(el, recortar_());
    if (view === 'kpis') {
      await garantirVendas_(el); await garantirConfigCanais_(el);
      if (renderObsoleta_(gen)) return;
      return renderKpis(el, recortar_().filter(r => r.paga));
    }
    // a DRE em regime de competencia le VENDAS_ROWS; sem garantir aqui,
    // ela cairia calada pro regime de caixa na primeira abertura
    if (view === 'dre') {
      await garantirVendas_(el);
      if (renderObsoleta_(gen)) return;
      return renderDre(el, recortar_().filter(r => r.paga));
    }
    if (view === 'balanco') return renderBalanco(el);
    if (view === 'vendas') {
      await garantirVendas_(el);
      if (renderObsoleta_(gen)) return;
      return renderVendas(el, recortar_().filter(r => r.paga));
    }
  } catch (e) {
    el.innerHTML = '<div class="state-msg">Erro ao desenhar esta aba (' + e.message + ').</div>';
  }
}

/* ---------------- Agregação (DRE a partir do Fluxo de Caixa) ---------------- */

/*
 * O nome do grupo é digitado à mão no _DRE_Mapa, e acento é onde isso quebra:
 * a planilha ficou com "Despesas Variaveis de Venda" e a estrutura da DRE
 * espera "Despesas Variáveis de Venda". Sem casar, o grupo virava "extra" e
 * caía no bloco de fora do resultado — em agosto/2026 isso escondeu
 * R$ 14.676,67 de taxa de marketplace e frete, e a margem de contribuição
 * apareceu igual ao lucro bruto.
 *
 * Comparar sem acento e sem caixa resolve na leitura, sem exigir que ninguém
 * digite certo na planilha.
 */
/* Nome antigo -> nome atual. Renomear grupo e barato no codigo e caro na
   planilha, e os dois nao mudam juntos. Entrada aqui pode ser removida depois
   que manutencaoDre rodar e nenhuma linha carregar mais o nome velho - mas
   custa nada deixar, e protege planilha restaurada de backup. */
const ALIAS_GRUPO_ = {
  /* 14/09/2026: o nome antigo lia como "receita ignorada" e e o oposto - e a
     copia da venda que NAO conta, porque a que conta vem do pedido. */
  'Receita pelo pedido (ignorar na DRE)': 'Venda já contada pelo pedido (ignorar na DRE)'
};

let GRUPOS_CANONICOS = null;

function chaveGrupo_(s) {
  // ̀-ͯ e o bloco de acentos combinantes. Escrito como escape de
  // proposito: os caracteres literais nao sobrevivem a copiar e colar.
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/*
 * "Venda ja contada pelo pedido (ignorar na DRE)" NAO e lixo: no regime de
 * CAIXA ela e a unica receita que existe.
 *
 * O "(ignorar na DRE)" fala da TABELA da DRE, que toma a receita de
 * _Receita_Pedidos por competencia - se a conta a receber entrasse la
 * tambem, a receita dobrava. Fora daquela tabela, ignorar este grupo e
 * apagar o faturamento.
 *
 * Em 02/10/2026 a sessao Caixa achou o efeito no ponto de equilibrio, e a
 * varredura mostrou SETE leitores de receita de caixa. Cinco procuravam o
 * nome 'Receita Bruta', que nenhuma linha de caixa carrega desde o
 * remapeamento - respondiam R$ 0 em todo mes, hoje e no historico. Dois ja
 * tinham sido consertados a mao (ver GRUPOS_RECEBIMENTO_), cada um com sua
 * copia do filtro. Estes helpers existem pra que o oitavo lugar nao precise
 * lembrar da regra.
 */
function ehRecebimento_(grupo) {
  return GRUPOS_RECEBIMENTO_.some(g => chaveGrupo_(g) === chaveGrupo_(grupo));
}

/*
 * Agregado da DRE no periodo filtrado, pela MESMA base da tabela da DRE:
 * competencia, conta em aberto incluida (competencia e o fato, nao o
 * pagamento), cancelada fora, e receita/CMV/imposto vindos das abas externas.
 *
 * Existe porque o ponto de equilibrio remontava essa conta por fora, com
 * outro conjunto de grupos, e chegava a um mcPct que nao era o da DRE. Duas
 * margens de contribuicao na mesma tela e pior do que uma errada: nao ha como
 * saber qual seguir.
 *
 * Devolve null quando as abas externas nao chegaram - a tela precisa dizer
 * isso em vez de mostrar margem calculada sem receita nem CMV.
 */
function agregadoDre_(start, end, rowsBase) {
  const fontes = (DRE_FONTES && (DRE_FONTES.receita || []).length
                              && (DRE_FONTES.cmv || []).length) ? DRE_FONTES : null;
  if (!fontes) return null;

  /* rowsBase (15/10/2026): o PE de referencia calcula meses fora do filtro a
     partir da janela larga, sem trocar o FLUXO_ROWS da tela. */
  const base = (rowsBase || FLUXO_ROWS || [])
    .filter(r => !r.cancelada && r.dateComp >= start && r.dateComp <= end);
  const pg = agregarPorGrupo_(base);

  /* As fontes externas sao MENSAIS - receita pela data do pedido, CMV por
     consumo - e nao ha como recortar meia competencia sem inventar rateio. E
     o mesmo motivo do `forcarMes` em serieTemporal_. Periodo que pega pedaco
     de mes leva o mes inteiro dessas tres linhas. */
  const mesesChave = {};
  mesesDoPeriodo_(start, end).forEach(m => { mesesChave[m.chave] = 1; });
  const soma = (lista) => (lista || [])
    .filter(r => mesesChave[r.mes])
    .reduce((s, r) => s + Math.abs(Number(r.valor) || 0), 0);

  pg['Receita Bruta'] = soma(fontes.receita);
  pg['CMV'] = -soma(fontes.cmv);
  pg[GRUPO_IMPOSTO] = -soma(fontes.imposto);
  pg[GRUPO_PROVISAO] = -soma(fontes.provisao);

  /* QUAIS MESES DO PERIODO A FONTE AINDA NAO TEM (05/10/2026).
   *
   * `_Receita_Pedidos` e `_CMV_Consumo` sao alimentadas por fora e param no
   * ultimo mes fechado. Em 05/10 elas iam ate 2026-09, e o ponto de equilibrio
   * respondia "Sem receita no periodo" para outubro - dizendo que a loja nao
   * vendeu, quando ela tinha vendido R$ 6.775,01 em 81 pedidos (a aba Vendas
   * mostrava, no cartao ao lado, na MESMA tela).
   *
   * "Sem receita" e afirmacao sobre o NEGOCIO; "mes ainda nao agregado" e
   * afirmacao sobre o DADO. A tela estava fazendo a primeira com base na
   * segunda, que e a mesma familia de erro que custou o dia inteiro aqui: a
   * ausencia do dado se disfarcando de fato medido.
   *
   * Guardo os meses sem fonte pra mensagem poder dizer QUAL mes falta, em vez
   * de concluir pela loja. */
  const semFonteMeses = [];
  const temRec = {};
  (fontes.receita || []).forEach(r => { temRec[r.mes] = 1; });
  Object.keys(mesesChave).forEach(m => { if (!temRec[m]) semFonteMeses.push(m); });
  pg.__mesesSemFonte = semFonteMeses.sort();
  return pg;
}

function canonizarGrupo_(nome) {
  /* Montado na PRIMEIRA CHAMADA, nao no topo do arquivo: DRE_ESTRUTURA e
     DRE_FORA sao declaradas mais abaixo, e ler um `const` antes da declaracao
     e ReferenceError - derrubaria o painel inteiro no carregamento. */
  if (!GRUPOS_CANONICOS) {
    GRUPOS_CANONICOS = {};
    DRE_ESTRUTURA.filter(i => i.tipo === 'grupo').map(i => i.nome)
      .concat(DRE_FORA)
      .forEach(n => { GRUPOS_CANONICOS[chaveGrupo_(n)] = n; });
    /* NOMES ANTIGOS. O painel e a planilha nao viram a mesma hora: o JS chega
       pelo GitHub Pages na hora, e as ~19 mil linhas do Fluxo de Caixa so
       recebem o nome novo quando alguem roda manutencaoDre. Sem esta tabela, a
       DRE nessa janela mostraria o grupo DUAS vezes - o nome novo zerado e o
       antigo como grupo desconhecido, em vermelho, como se fosse problema. */
    Object.keys(ALIAS_GRUPO_).forEach(function (antigo) {
      GRUPOS_CANONICOS[chaveGrupo_(antigo)] = ALIAS_GRUPO_[antigo];
    });
  }
  return GRUPOS_CANONICOS[chaveGrupo_(nome)] || nome;
}

function agregarPorGrupo_(rows) {
  const porGrupo = {};
  rows.forEach(r => {
    const sinal = r.tipo === 'entrada' ? 1 : -1;
    const g = canonizarGrupo_(r.grupoDRE);
    porGrupo[g] = (porGrupo[g] || 0) + sinal * r.valor;
  });
  return porGrupo;
}

function totais_(rows) {
  const porGrupo = agregarPorGrupo_(rows);
  /* Era `porGrupo['Receita Bruta']`, que devolvia 0 sempre - nenhuma linha de
     caixa tem esse grupo desde o remapeamento. Com isso o cartao "Receita
     bruta recebida" mostrava R$ 0,00, o PMR saia 0 dias, e as duas series do
     grafico desenhavam receita no chao. Ver ehRecebimento_. */
  const receitaBruta = Object.keys(porGrupo)
    .filter(ehRecebimento_)
    .reduce((s, g) => s + porGrupo[g], 0);
  /* "(sem mapear)" nao entra no resultado, pelo mesmo motivo dos "(ignorar na
     DRE)": a tabela da DRE ja o deixa fora (DRE_FORA), e com ele aqui o KPI e
     a tabela discordavam em R$ 1.065,90 sem nada na tela explicando a
     diferenca. Ele nao desaparece - fica listado em "Fora do resultado", com o
     motivo em vermelho, porque e pendencia de classificacao e nao decisao. */
  /* EXCECAO pro grupo de recebimento: ele tem "(ignorar na DRE)" no nome e
     ainda assim e a receita do caixa. Sem a excecao, "Resultado liquido"
     somava despesa e nenhuma receita - um numero negativo enorme, que nao era
     o resultado de nada. Os outros "(ignorar)" continuam fora, cada um por
     motivo proprio: compra de estoque e giro, amortizacao e baixa de passivo,
     desconto de vitrine nunca foi dinheiro. */
  let resultadoLiquido = 0;
  Object.keys(porGrupo).forEach(g => {
    if (g === '(sem mapear)') return;
    if (g.indexOf('ignorar') >= 0 && !ehRecebimento_(g)) return;
    resultadoLiquido += porGrupo[g];
  });
  return { porGrupo, receitaBruta, resultadoLiquido };
}

/** Agrupa linhas em intervalos (dia se período <=45 dias, senão mês), pra desenhar séries temporais. */
/* Segunda-feira da semana da data (semana comeca na segunda, como no Bling). */
function inicioSemana_(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

/*
 * Quebra os lancamentos em colunas. Tres granularidades, escolhidas pelo
 * tamanho do periodo — antes so existia dia ou mes, e um mes inteiro virava
 * ~30 colunas, que nao cabem na tela.
 */
/*
 * `campoData` escolhe por qual data a linha cai na coluna: 'date' (caixa,
 * quando o dinheiro mexeu) ou 'dateComp' (competência, quando o fato
 * aconteceu). Default 'date' — todo chamador antigo continua igual.
 */
function serieTemporal_(rows, start, end, campoData, forcarMes) {
  const campo = campoData || 'date';
  const dias = Math.round((end - start) / 86400000) + 1;
  /* forcarMes existe para a DRE (08/09/2026). Receita e CMV passaram a vir de
     fontes MENSAIS - receita pela data do pedido, CMV por consumo - e não há
     como recortá-las por semana sem inventar rateio. Uma DRE semanal também
     não diz nada: despesa fixa não acontece em fatias de sete dias. */
  const modo = forcarMes ? 'mes' : (dias <= 14 ? 'dia' : (dias <= 92 ? 'semana' : 'mes'));

  const chave = (d) => {
    if (modo === 'dia') return toDateInputValue_(d);
    if (modo === 'semana') return toDateInputValue_(inicioSemana_(d));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  const label = (k) => {
    if (modo === 'mes') return monthLabel(k);
    const ini = new Date(k + 'T00:00:00');
    if (modo === 'dia') return dayLabel(ini);
    // semana: rotulo de intervalo, recortado no periodo filtrado
    /* Semana que comeca DEPOIS do fim do periodo: nao existe recorte honesto,
       e o rotulo sairia com o inicio depois do fim ("07/09-31/08"). Isso so
       acontece com linha fora do periodo filtrado, o que e sintoma de bug -
       melhor a coluna se denunciar do que mentir uma data. */
    if (ini > end) return dayLabel(ini) + ' (fora do período)';
    let fim = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + 6);
    const iniVis = ini < start ? start : ini;
    if (fim > end) fim = end;
    return dayLabel(iniVis) + '–' + dayLabel(fim);
  };

  /* As colunas saem do PERIODO, nao dos dados.
     Antes so existia coluna onde havia lancamento, e por isso a DFC e a tabela
     de canais logo acima dela apareciam com numeros de colunas diferentes na
     mesma tela - dava a impressao de serem periodos diferentes, e foi parte do
     que escondeu a corrida de renderizacao de 09/09/2026. Semana sem
     movimento agora aparece como R$ 0,00, que tambem e informacao. */
  const buckets = {};
  const ordem = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
       d <= end;
       d.setDate(d.getDate() + 1)) {
    const k = chave(d);
    if (!buckets[k]) { buckets[k] = []; ordem.push(k); }
  }
  const foraDoPeriodo = [];
  rows.forEach(r => {
    const k = chave(r[campo] || r.date);
    if (!buckets[k]) { buckets[k] = []; ordem.push(k); foraDoPeriodo.push(k); }
    buckets[k].push(r);
  });
  ordem.sort();
  return ordem.map(k => ({
    chave: k, label: label(k), rows: buckets[k],
    fora: foraDoPeriodo.indexOf(k) >= 0
  }));
}

/* ---------------- Os 5 indicadores ---------------- */
/*
 * Baseados no cardapio da apostila Acelera Time Financeiro (p.59) e nas
 * 4 perguntas da p.58: caixa esta saudavel / clientes estao pagando /
 * estamos pagando bem / a empresa esta ganhando dinheiro.
 *
 * PMP ficou de fora de proposito: a Leve Sonho compra tecido a vista e
 * paga salario em dia, entao prazo de fornecedor nao e alavanca hoje.
 */

/*
 * 1) Saldo em caixa: NAO e calculado aqui.
 *
 * Somar os lancamentos sincronizados nao devolve o saldo bancario —
 * os lancamentos avulsos do Caixas e Bancos do Bling nao aparecem na
 * API (mesmo motivo que impediu apagar os lotes antigos por script).
 * Resultado: entram quase todas as entradas e falta parte das saidas.
 * Na pratica deu R$ 446 mil contra ~R$ 1 mil de saldo real.
 *
 * Enquanto nao houver saldo informado, o painel mostra so o que ele
 * sabe de verdade: quanto entra e quanto sai, pelo vencimento das
 * contas em aberto. Melhor nao ter o numero do que ter um errado.
 */

/**
 * 2) Movimento previsto nos proximos N dias, a partir das contas EM ABERTO.
 * Confiavel: sai direto do vencimento das contas do Bling.
 * O que ja venceu e nao foi baixado entra separado como atrasado.
 */
function projecaoCaixa_(dias) {
  const hoje = startOfDay_(new Date());
  const limite = endOfDay_(addDays_(hoje, dias));
  let aReceber = 0, aPagar = 0, vencidoReceber = 0, vencidoPagar = 0;
  /* Contagens junto dos valores (15/10/2026): ver AVISO_A_RECEBER_. */
  let nReceber = 0, nPagar = 0, nVencidoReceber = 0, nVencidoPagar = 0;
  (FLUXO_ROWS || []).forEach(r => {
    if (!r.aberta) return;
    if (r.date < hoje) {
      if (r.tipo === 'entrada') { vencidoReceber += r.valor; nVencidoReceber++; }
      else { vencidoPagar += r.valor; nVencidoPagar++; }
      return;
    }
    if (r.date > limite) return;
    if (r.tipo === 'entrada') { aReceber += r.valor; nReceber++; } else { aPagar += r.valor; nPagar++; }
  });
  return { aReceber, aPagar, vencidoReceber, vencidoPagar, necessidade: aPagar - aReceber,
           nReceber, nPagar, nVencidoReceber, nVencidoPagar };
}

/** 3) PMR: quantos dias, em media, o dinheiro leva pra chegar depois da venda. */
function pmr_(rows) {
  const abertas = (FLUXO_ROWS || []).filter(r => r.aberta && r.tipo === 'entrada');
  const aReceber = abertas.reduce((s, r) => s + r.valor, 0);
  const receita = totais_(rows).receitaBruta;
  const dias = Math.round((FILTER.end - FILTER.start) / 86400000) + 1;
  return { aReceber, receita, pmr: receita ? (aReceber / receita) * dias : 0, nReceber: abertas.length };
}

/**
 * 4) Margem de contribuicao por canal.
 * v1: receita do canal menos as taxas daquele canal. Ainda NAO desconta o
 * custo do produto (CMV) — isso depende do custo por SKU, que e a trilha
 * de estoque. Por isso a tela chama de "antes do CMV", pra nao dar a
 * impressao de que essa e a margem final.
 */
/* O nome do canal na aba Vendas (vem do Bling) nao e o mesmo da
   _Precificacao_Config (vem do FPV). Sem esta ponte, a taxa medida de
   cada canal nao encontra a receita dele. */
const CANAL_PARA_CONFIG = {
  'Shopee': ['Shopee'],
  'Mercado Livre': ['MercadoLivre'],
  'MercadoLivre': ['MercadoLivre'],
  'Site (Nuvemshop)': ['NuvemShop_Cartao', 'NuvemShop_Pix'],
  'Nuvemshop': ['NuvemShop_Cartao', 'NuvemShop_Pix'],
  'TikTok Shop': ['TikTokShop'],
  'SHEIN': ['SHEIN']
};

/* DEVOLUCAO POR CANAL (contrato com o DRE, 22/12/2026). O backend manda
   devolucoes: [{mes, canal, pedidos, valorReceitaDevolvida, valorPerdido,
   pecasPerdidas, fonte, medidoEm}], com mes = MES DA VENDA (decisao da Karol).
   A coluna usa SO valorPerdido: CMV das pecas que nao voltaram + 0,49/pedido.
   Nao e o valor devolvido: na devolucao a comissao e o Simples voltam, e
   descontar o pedido inteiro mostraria um prejuizo ~3x maior que o real.
   valorReceitaDevolvida NAO e usado aqui de proposito: o DRE vai tirar a
   venda reembolsada da receita na origem, e usar os dois descontaria duas
   vezes. Regras de exibicao:
   - so desconta quando TODOS os meses inteiros do filtro estao medidos para o
     canal; senao "não medido" (nunca proporcional, nunca de outro canal);
   - devolucao e medida por mes inteiro: filtro que corta mes no meio mostra
     "mês incompleto" em vez de ratear. */
let DEVOLUCOES = null;
function mesesDoFiltro_() {
  const ini = FILTER.start, fim = FILTER.end;
  const inteiroIni = ini.getDate() === 1;
  const ultimo = new Date(fim.getFullYear(), fim.getMonth() + 1, 0).getDate();
  const inteiroFim = fim.getDate() === ultimo;
  const meses = [];
  for (let d = new Date(ini.getFullYear(), ini.getMonth(), 1); d <= fim; d = new Date(d.getFullYear(), d.getMonth() + 1, 1))
    meses.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
  return { meses: meses, inteiro: inteiroIni && inteiroFim };
}
function canalChave_(x) {
  const n = String(x || '').toLowerCase().replace(/[^a-z]/g, '').replace('nuvemshop', 'site');
  return /^site/.test(n) ? 'site' : /^mercado/.test(n) ? 'mercadolivre' : /^tiktok/.test(n) ? 'tiktok' : n;
}

/* CUSTO DAS PECAS POR CANAL (pedido da Karol, 22/12/2026). Sem ele a coluna
   "margem de contribuicao" era so venda menos taxa (63% a 85%) e nao batia
   com a Ficha de Preco (~30%). O custo vem da MESMA base da aba DRE: a
   _CMV_Consumo (DRE_FONTES.cmv, por mes e canal) dividida pela receita do
   mesmo mes e canal (DRE_FONTES.receita) da o custo % daquele mes; ele se
   aplica a venda do filtro naquele mes. Mes sem custo publicado (o corrente,
   ate o DRE fechar) NAO ganha custo inventado: a venda dele fica "sem custo
   apurado" e, se for mais de 5% da venda do canal, a margem nao e mostrada. */
function custoPecasDoCanal_(canal, vendasPorMes) {
  const k = canalChave_(canal);
  const linhasCmv = ((DRE_FONTES && DRE_FONTES.cmv) || []).filter(r => canalChave_(r.canal) === k);
  const soma = (lista, m, campo) => lista.filter(r => r.mes === m)
    .reduce((t, r) => t + (Number(r[campo || 'valor']) || 0), 0);
  const recDo = m => soma(((DRE_FONTES && DRE_FONTES.receita) || []).filter(r => canalChave_(r.canal) === k), m);
  /* Regras do DRE (22/12):
     - celula (mes x canal) so vale se pecas sem ficha <= 10% das pecas
       (peca sem ficha entra com custo ZERO: site set/26 tinha 98%);
     - mes ABERTO (por data) nunca usa o CMV gravado (dez/26 saiu ~45% baixo);
     - mes sem celula valida usa a media das ate 3 ultimas celulas validas do
       canal, rotulada com os meses que entraram; com menos de 2 validas, nao
       estima ("sem custo"). */
  const hoje = new Date();
  const mesAberto = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0');
  /* - mes que o DRE marcou em dreFontes.cmvEmRevisao nunca vale;
     - regua do proprio numero (DRE 22/12): custo medio por peca do mes contra
       a mediana das ate 3 celulas validas anteriores do canal; desvio > 20%
       derruba a celula sozinho. Limite 35% (com 20% a mudanca de mix
     derrubava set da Shopee e ago/set/nov do ML, que o DRE mediu bons). Teria pego o dez/26 da Shopee em 02/12 (-47%). */
  const emRevisao = new Set((DRE_FONTES && DRE_FONTES.cmvEmRevisao) || []);
  const mediana = a => { const b = a.slice().sort((x, y) => x - y), h = b.length >> 1;
    return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };
  const okMes = {}, porPeca = {}, desvio = {}, qtdMes = {};
  [...new Set(linhasCmv.map(r => r.mes))].sort().forEach(m => {
    okMes[m] = false;
    const cmv = soma(linhasCmv, m), rec = recDo(m), qtd = soma(linhasCmv, m, 'qtd');
    if (!(cmv > 0 && rec > 0 && qtd > 0)) return;
    porPeca[m] = cmv / qtd; qtdMes[m] = qtd;
    /* Amostra < 20 pecas: a regua nao compara (2 robes no lugar de 2 pijamas ja
       dao -60%), entao nunca vira "em revisao". O CMV% dela continua sendo o
       custo exato daquelas pecas e vale se passar no sem-ficha (venda direta
       set/26 = 10 fechos). */
    const ant = qtd < 20 ? [] : Object.keys(okMes).filter(x => x < m && okMes[x] && qtdMes[x] >= 20).sort().slice(-3).map(x => porPeca[x]);
    if (ant.length >= 2) desvio[m] = porPeca[m] / mediana(ant) - 1;
    if (m >= mesAberto || emRevisao.has(m)) return;
    if (soma(linhasCmv, m, 'alerta') / qtd > 0.10) return;
    if (desvio[m] !== undefined && Math.abs(desvio[m]) > 0.35) return;
    okMes[m] = true;
  });
  const valida = m => okMes[m] === true;
  const validas = Object.keys(okMes).filter(valida).sort();
  let custo = 0, coberta = 0, total = 0; const semCusto = [], estimados = [], base = new Set();
  Object.keys(vendasPorMes).forEach(m => {
    const v = vendasPorMes[m]; total += v;
    if (!(v > 0)) return;
    if (valida(m)) { custo += v * soma(linhasCmv, m) / recDo(m); coberta += v; return; }
    /* DRE 22/12: so celulas com ate 6 meses de idade; so mais velhas -> sem custo */
    const idx = x => (+x.slice(0, 4)) * 12 + (+x.slice(5, 7));
    const ref = validas.filter(x => x < m && idx(m) - idx(x) <= 6).slice(-3);
    if (ref.length >= 2) {
      const c3 = ref.reduce((t, x) => t + soma(linhasCmv, x), 0), r3 = ref.reduce((t, x) => t + recDo(x), 0);
      custo += v * c3 / r3; coberta += v; estimados.push(m); ref.forEach(x => base.add(x));
    } else semCusto.push(m);
  });
  return { custo: custo, cobertura: total ? coberta / total : 0, semCusto: semCusto.sort(),
           estimados: estimados.sort(), base: [...base].sort(),
           alarmes: Object.keys(desvio).filter(m => Math.abs(desvio[m]) > 0.35 && vendasPorMes[m] > 0)
             .sort().map(m => ({ mes: m, desvio: desvio[m] })) };
}

function devolucaoDoCanal_(canal) {
  if (!DEVOLUCOES || !DEVOLUCOES.length) return { estado: 'naoMedido' };
  const f = mesesDoFiltro_();
  if (!f.inteiro) return { estado: 'mesIncompleto' };
  const alvo = canalChave_(canal);
  const casa = (c) => canalChave_(c) === alvo;
  const doCanal = DEVOLUCOES.filter(d => casa(d.canal));
  const medidos = new Set(doCanal.map(d => String(d.mes).slice(0, 7)));
  if (!f.meses.every(m => medidos.has(m))) return { estado: 'naoMedido' };
  const doPeriodo = doCanal.filter(d => f.meses.indexOf(String(d.mes).slice(0, 7)) >= 0);
  const datas = doPeriodo.map(d => String(d.medidoEm || '')).filter(Boolean).sort();
  return {
    estado: 'medido',
    valor: doPeriodo.reduce((t, d) => t + (Number(d.valorPerdido) || 0), 0),
    pedidos: doPeriodo.reduce((t, d) => t + (Number(d.pedidos) || 0), 0),
    medidoEm: datas.length ? datas[datas.length - 1] : ''
  };
}

/**
 * Margem de contribuicao por canal, com a taxa REAL de cada um.
 *
 * Antes isto pegava o total de taxas do financeiro e rateava proporcional
 * a receita. Sendo proporcional, a razao taxa÷receita saia identica em
 * todo canal - os 85,4% que apareciam em Shopee, Mercado Livre, site,
 * TikTok e SHEIN na mesma coluna. A tabela dizia servir pra comparar
 * canais e era exatamente o que ela nao conseguia fazer.
 *
 * Agora usa as taxas medidas da _Precificacao_Config: imposto, comissao,
 * extras e a cobranca fixa por pedido (a Shopee cobra R$ 4,00 por item).
 * Canal com mais de uma forma de pagamento, como o site, entra pela media
 * das duas - o financeiro nao separa cartao de pix na venda.
 *
 * Continua sem descontar custo de produto: para isso existe o painel de
 * ponto de equilibrio logo acima.
 */
/*
 * Faturamento do período: a venda pela DATA DA VENDA, não pela data em que
 * o dinheiro entrou.
 *
 * É outra coisa do que a "Receita bruta recebida" do primeiro cartão, e as
 * duas precisam conviver: uma diz quanto a loja vendeu, a outra quanto o
 * caixa recebeu. Na Shopee a diferença é de semanas — a venda de 28/08 só
 * cai na carteira em setembro. Sem o faturamento, um mês de venda forte com
 * liberação lenta aparece como mês fraco.
 *
 * Pedido cancelado não entra (contaReceita = false na aba Vendas), mas é
 * contado à parte pra ficar visível.
 */
/* CANCELADO = situacao 12 "Cancelado", SO (DRE, 29/10/2026). contaReceita =
   false junta cancelado E pedido-clone ("Financeiro Auxiliar", 890573), que e
   duplicata de lancamento - contar clone como cancelamento inflava o KPI (em
   julho/2026 os clones eram 31% da receita bruta). Para EXCLUIR do faturamento
   o contaReceita continua certo; para CONTAR cancelado, so este. */
function ehCancelado_(v) { return /^cancelad/i.test(String(v.situacao || '')) || String(v.situacao) === '12'; }

function faturamento_(inicio, fim) {
  const todas = (VENDAS_ROWS || []).filter(v => v.date >= inicio && v.date <= fim);
  const vendas = todas.filter(v => v.contaReceita);
  const total = vendas.reduce((s, v) => s + v.total, 0);
  const canceladas = todas.filter(ehCancelado_);
  return {
    total: total,
    pedidos: vendas.length,
    ticket: vendas.length ? total / vendas.length : 0,
    canceladas: canceladas.length,
    valorCancelado: canceladas.reduce((s, v) => s + v.total, 0),
    temDados: todas.length > 0
  };
}

function margemPorCanal_(rows) {
  const vendas = (VENDAS_ROWS || []).filter(v => v.date >= FILTER.start && v.date <= FILTER.end && v.contaReceita);
  const porCanal = {};
  vendas.forEach(v => {
    if (!porCanal[v.canal]) porCanal[v.canal] = { receita: 0, pedidos: 0, porMes: {} };
    porCanal[v.canal].receita += v.total;
    porCanal[v.canal].pedidos++;
    const m = v.date.getFullYear() + '-' + String(v.date.getMonth() + 1).padStart(2, '0');
    porCanal[v.canal].porMes[m] = (porCanal[v.canal].porMes[m] || 0) + v.total;
  });

  const cfg = (precifConfig && precifConfig.canais) || {};

  return Object.keys(porCanal).sort().map(canal => {
    const receita = porCanal[canal].receita;
    const pedidos = porCanal[canal].pedidos;

    const chaves = (CANAL_PARA_CONFIG[canal] || []).filter(k => cfg[k]);
    let taxa = 0, pct = 0, fixaUnit = 0, medido = false;

    if (chaves.length) {
      chaves.forEach(k => {
        const c = cfg[k];
        pct += (Number(c.impostosPct) || 0) + (Number(c.comissaoPct) || 0)
          + (Number(c.extra1Pct) || 0) + (Number(c.extra2Pct) || 0);
        fixaUnit += Number(c.taxaFixaReais) || 0;
      });
      pct = pct / chaves.length;
      fixaUnit = fixaUnit / chaves.length;
      taxa = receita * pct + pedidos * fixaUnit;
      medido = chaves.every(k => cfg[k].confirmado === true || String(cfg[k].confirmado).toUpperCase() === 'TRUE');
    }
    /* TAXA POR FAIXA NAO CABE NESTA CONTA (combinado com o DRE, 02/12/2026).
       A Shopee cobra faixa pelo PRECO UNITARIO e fixo POR PECA; aqui so ha o
       total e a contagem de pedidos, sem quantidade nem preco de item. Quando
       o cadastro ganhar faixas, este numero vira estimativa grosseira e a
       tela diz isso, ate a rota taxaPorCanal do DRE (taxa real lancada +
       estimativa so do nao liquidado) substituir a conta. Se ativa sozinho. */
    const faixado = chaves.some(k => Array.isArray(cfg[k].faixas) && cfg[k].faixas.length > 1);

    const dev = devolucaoDoCanal_(canal);
    const devValor = dev.estado === 'medido' ? dev.valor : 0;
    const cp = custoPecasDoCanal_(canal, porCanal[canal].porMes);
    const custoOk = cp.cobertura >= 0.95;
    const mc = receita - taxa - cp.custo - devValor;
    return {
      canal, receita, pedidos, taxa, pct, fixaUnit, medido, faixado, dev, devValor, cp, custoOk,
      semTaxa: !chaves.length,
      mc, mcPct: receita ? mc / receita : 0,
      ticket: pedidos ? receita / pedidos : 0
    };
  });
}

/**
 * 5) Ponto de equilibrio: quanto precisa faturar pra pagar o custo fixo.
 *
 * Dois consertos em 24/08/2026:
 *
 *  - a margem vinha do margemPorCanal_, que desconta so a taxa do canal e
 *    NAO o custo do produto (a propria tabela avisa isso). Com CMV de
 *    fora, a margem parecia bem maior e o ponto de equilibrio saia baixo
 *    demais - justo o numero que serve pra decidir se o mes fecha.
 *    Agora a margem sai da DRE: receita menos deducoes, CMV e despesas
 *    comerciais, que sao os tres que andam junto com a venda.
 *
 *  - o custo fixo e MENSAL e era comparado com a receita do periodo
 *    filtrado, fosse ele de uma semana ou de um trimestre. Agora e
 *    proporcional aos dias selecionados.
 */
/* Nao recebe mais `rows`: o que chegava ali era o recorte de CAIXA, e era
   justamente lendo ele que a funcao respondia zero. Agora busca a propria base
   por competencia em agregadoDre_. Param removido de proposito, pra ninguem
   voltar a passar linha de caixa aqui achando que e a fonte. */
/* PONTO DE EQUILIBRIO DE REFERENCIA (15/10/2026, desenho do DRE).
   O PE de um mes so herdava o ruido de competencia das variaveis: agosto com
   1,5 mes de taxa Shopee dava MC 29% e PE 71k; setembro sem a taxa ainda nao
   liberada dava MC 60% e PE 35k. O negocio nao mudou - a regua sim.
   A meta passa a usar a MC AGREGADA (soma das MC / soma das receitas) dos 3
   ultimos meses FECHADOS com fonte completa:
   - fechado = ultimo dia do mes + 30 dias <= hoje. O 30 vem da LIBERACAO da
     Shopee: a taxa entra quando o pedido libera, 7 a 14 dias depois da venda;
     30 cobre com folga. Setembro so conta a partir de 30/10;
   - (a ressalva fixa do CMV saiu em 22/12: o PE agora vem pronto do DRE)
   - fonte completa = agregadoDre_ sem __mesesSemFonte.
   O fixo e o do cadastro (vigente), como no PE do periodo. Sem financiamento:
   este e o PE CONTABIL; o de caixa (com servico da divida) espera o numero do
   DRE, que sai da DRE e nao da FPV. */
/* 22/12/2026: O PE DE REFERENCIA VEM PRONTO DO BACKEND (contrato com o DRE).
   Havia tres lugares calculando o mesmo numero (o DRE, este front e uma
   ressalva fixa escrita a mao) e eles divergiram: a tela mostrou ~47 mil com o
   aviso de "uns R$ 4 mil a mais" enquanto o DRE media 58.945. Agora quem calcula
   o numero tambem redige o aviso (campo ressalva), e o front so le e formata.
   SEM FALLBACK: se o campo nao vier, a tela diz "meta em revisao". Voltar ao
   calculo antigo quando o backend falha e exatamente como se volta a ter dois
   numeros sem ninguem perceber. */
let PE_REF_BACKEND = null;
/* META DO MES (pedido da Karol, 22/10/2026; formula do DRE).
     MC   = MC de referencia (agregada dos 3 meses fechados, peReferencia_)
     PE   = custo fixo vigente / MC                -> "nao dar prejuizo"
     META = PE + obrigacoes ATRASADAS / MC         -> "fechar o mes em dia"
   Obrigacoes vem do backend (DRE): contas a pagar em aberto e vencidas,
   derivadas do Bling, menos as que a Karol excluir - sem aba digitada que
   divirja do Bling. Entra so o que a MC NAO cobre: atrasado, parcela de
   emprestimo, investimento. Imposto do mes, taxa e CMV ja estao na MC.
   O DAS DO PROPRIO MES NAO ENTRA: ele ja esta dentro da MC (os ~7,7% de
   imposto). Soma-lo de novo cobraria o imposto duas vezes (~R$ 11 mil a mais
   em out/2026). So entra DAS de competencia anterior, que a MC do mes nunca
   cobriu. E a obrigacao entra DIVIDIDA pela MC: para sobrar R$ 4.580 de caixa
   e preciso vender R$ 4.580 / 0,406 = R$ 11.275 (o resto vai em taxa,
   imposto e CMV).
   Duas barras, dois rotulos: uma so esconderia que out/2026 passa o PE e nao
   passa a meta de caixa. Faturado = "vendi" (data do pedido) do mes corrente.
   Conferencia do DRE para 22/10/2026: PE 51.365,72; meta 62.640,48; ritmo
   1.879,86/dia; falta/dia 1.112,09 (PE) e 2.364,84 (meta). */
let OBRIGACOES = null;
/* Quando a lista foi tirada do Bling (cache do gatilho de 2h). Dado velho
   mostrado como atual e pior que a falta dele: a tela diz a idade. */
let OBRIGACOES_EM = null;
function idadeObrigacoes_() {
  if (!OBRIGACOES_EM) return '';
  const t = new Date(OBRIGACOES_EM).getTime();
  if (isNaN(t)) return '';
  const h = (Date.now() - t) / 3600000;
  const quando = h < 1 ? 'há ' + Math.max(1, Math.round(h * 60)) + ' min'
    : h < 48 ? 'há ' + Math.round(h) + 'h' : 'há ' + Math.round(h / 24) + ' dias';
  return h > 4
    ? ' <span style="color:#b26a00;">⚠ lista de obrigações tirada do Bling ' + quando + ' — pode estar desatualizada.</span>'
    : ' <small style="color:var(--muted);">(lista de ' + quando + ')</small>';
}

function metaDoMes_() {
  const hoje = startOfDay_(new Date());
  const y = hoje.getFullYear(), m = hoje.getMonth();
  const chaveMes = y + '-' + String(m + 1).padStart(2, '0');
  const diasMes = new Date(y, m + 1, 0).getDate();
  const decorridos = hoje.getDate();
  const restantes = diasMes - decorridos;   // dias DEPOIS de hoje
  const ref = peReferencia_();
  const fixas = ref.fixasMes;
  /* MC = REGUA dos 3 ultimos meses fechados (peReferencia_), nao a do mes:
     mes isolado e ruido de mix e de cancelamento (set 60%, ago 29%). Combinado
     com o DRE em 22/10. Numero de um mes especifico que o DRE der e outra
     pergunta ("como estou ESTE mes") e vem rotulado por ele. */
  if (!ref.pronto) return null;
  const mc = ref.mcPct, cobertura = null;
  const fonteMc = 'medida pelo DRE em ' + (ref.medidoEm ? ref.medidoEm.split('-').reverse().join('/') : '—')
    + (ref.meses.length ? ', com ' + ref.meses.map(monthLabel).join(', ') : '');
  if (!mc) return null;
  const vendas = (VENDAS_ROWS || []).filter(v => v.contaReceita && v.date.getFullYear() === y && v.date.getMonth() === m);
  const faturado = vendas.reduce((t, v) => t + v.total, 0);
  const obrig = (OBRIGACOES || []).filter(o => String(o.quitada || '').toUpperCase() !== 'S');
  const somaObrig = obrig.reduce((t, o) => t + (Number(o.valor) || 0), 0);
  const pe = ref.pe;
  const meta = pe + somaObrig / mc;
  const ritmo = decorridos ? faturado / decorridos : 0;
  const projecao = ritmo * diasMes;
  return { chaveMes, diasMes, decorridos, restantes, fixas, mc, fonteMc, cobertura, faturado,
           obrig, somaObrig, pe, meta, ritmo, projecao,
           porDiaPe: restantes ? Math.max(0, pe - faturado) / restantes : 0,
           porDiaMeta: restantes ? Math.max(0, meta - faturado) / restantes : 0 };
}

function blocoMetaMes_() {
  const d = metaDoMes_();
  if (!d) {
    const r = peReferencia_();
    return r.emRevisao ? `<div class="panel meta-mes"><h3>Meta do mês</h3>
      <div class="sub"><b>Meta em revisão:</b> ${escapeHtml_(r.motivo)}. Assim que o número chegar, a barra volta.</div></div>` : '';
  }
  const F = (v) => fmtBRL(v, 2);
  const barra = (titulo, sub, alvo, porDia) => {
    const cob = alvo ? d.faturado / alvo : 0;
    const passa = d.projecao >= alvo;
    const cls = cob >= 1 ? 'ok' : passa ? 'warn' : 'bad';
    return `<div class="meta-linha ${cls}">
      <div class="meta-topo"><b>${titulo}</b> <small>${sub}</small><span class="meta-alvo">${F(alvo)}</span></div>
      <div class="meta-barra"><div style="width:${Math.min(100, cob * 100).toFixed(1)}%"></div></div>
      <div class="meta-pe">${fmtPctSimples_(cob)} atingido · ${cob >= 1 ? 'meta batida' : 'falta ' + F(alvo - d.faturado)
        + (d.restantes ? ' · precisa de <b>' + F(porDia) + '/dia</b> nos ' + d.restantes + ' dias que faltam' : '')}
        · no ritmo atual fecha <b class="${passa ? 'val-in' : 'val-out'}">${passa ? F(d.projecao - alvo) + ' acima' : F(alvo - d.projecao) + ' abaixo'}</b></div>
    </div>`;
  };
  const obrigTxt = d.obrig.length
    ? d.obrig.map(o => escapeHtml_(o.descricao || 'obrigação') + ' ' + F(Number(o.valor) || 0)).join(' · ')
    : (OBRIGACOES === null ? 'lista de obrigações ainda não disponível no servidor' : 'sem obrigações atrasadas cadastradas');
  return `<div class="panel meta-mes">
    <h3>Meta do mês — ${monthLabel(d.chaveMes)}</h3>
    <div class="sub">Faturado (vendas pela data do pedido) até hoje: <b>${F(d.faturado)}</b> em ${d.decorridos} dia(s) —
      ritmo de ${F(d.ritmo)}/dia, projeção de <b>${F(d.projecao)}</b> no mês.</div>
    ${barra('Ponto de equilíbrio', 'cobre o custo fixo do mês', d.pe, d.porDiaPe)}
    ${OBRIGACOES === null
      ? '<div class="meta-linha"><div class="meta-topo"><b>Meta de caixa</b> <small>cobre também o que está atrasado</small></div><div class="meta-pe" style="color:var(--muted);">Aparece quando a lista de obrigações atrasadas chegar do servidor (republicação pendente). Até lá, não dá para dizer que não há dívida.</div></div>'
      : barra('Meta de caixa', 'cobre também o que está atrasado', d.meta, d.porDiaMeta)}
    <div class="sub" style="margin-top:.5rem;">
      Custo fixo ${F(d.fixas)} ÷ margem de contribuição <b>${fmtPctSimples_(d.mc)}</b> (${d.fonteMc})${d.cobertura != null && d.cobertura < 1
        ? ' · <span style="color:#b26a00;">⚠ cobertura do CMV: ' + fmtPctSimples_(d.cobertura) + ' — parte das vendas não tem custo cadastrado, o PE real pode ser maior</span>' : ''}.<br>
      Meta de caixa = ponto de equilíbrio + obrigações atrasadas ÷ margem (${F(d.somaObrig)} ÷ ${fmtPctSimples_(d.mc)} = ${F(d.meta - d.pe)}). Hoje: ${obrigTxt}.${idadeObrigacoes_()}
      O DAS do próprio mês não entra: ele já está dentro da margem.
    </div>
  </div>`;
}

/* Le o PE de referencia do backend (DRE). Confere que os componentes somam
   1 - MC; se nao somam, o defeito e do backend e a tela mostra "em revisao"
   em vez de um numero inconsistente (regra do DRE, 22/12). */
function peReferencia_() {
  const r = PE_REF_BACKEND;
  const emRevisao = (motivo) => ({ pronto: false, emRevisao: true, motivo: motivo });
  if (!r) return emRevisao('o DRE ainda está publicando a meta');
  const pe = Number(r.pe) || 0, mcPct = Number(r.mcPct) || 0;
  if (pe <= 0 || mcPct <= 0) return emRevisao('o DRE marcou a meta como indisponível');
  const c = r.componentes || {};
  const somaComp = ['cmvPct', 'taxaPct', 'impostoPct', 'devolucaoPct'].reduce((t, k) => t + (Number(c[k]) || 0), 0);
  if (Math.abs(somaComp + mcPct - 1) > 0.002) return emRevisao('as partes da margem não fecham; o DRE foi avisado');
  return {
    pronto: true, pe: pe, mcPct: mcPct, fixasMes: Number(r.fixasMes) || pe * mcPct,
    meses: Array.isArray(r.meses) ? r.meses : [],
    excluidos: Array.isArray(r.excluidos) ? r.excluidos : [],
    componentes: c, base: String(r.base || ''), medidoEm: String(r.medidoEm || ''),
    ressalva: String(r.ressalva || '')
  };
}

function pontoEquilibrio_() {
  /* Custo fixo VIGENTE. O filtro antigo era `d.ativo !== false`, e o campo
     `ativo` nunca existiu no cadastro - entao ele nao filtrava nada e somava
     inclusive despesa ja encerrada. Agora usa `vigente`, que o backend calcula
     com a vigencia de cada linha e o mes de hoje no fuso de Sao Paulo. */
  const fixasMes = (precifDespesasFixas || [])
    .filter(d => d.vigente !== false)
    .reduce((s, d) => s + (Number(d.valorMensal || d.valor || 0)), 0);

  /*
   * MARGEM DE CONTRIBUICAO PELA BASE DA DRE (02/10/2026).
   *
   * O que estava aqui tinha QUATRO erros somados, e os quatro empurravam na
   * mesma direcao - o cartao mostrava "-" e a tela culpava o custo fixo, que
   * foi o que mandou a Karolyne procurar no lugar errado:
   *
   *   1. `somaGrupo('Receita Bruta')` sobre linhas de CAIXA = 0 sempre. Nenhuma
   *      linha de caixa carrega esse grupo desde o remapeamento, entao
   *      mcPct = 0 e faturamentoNecessario = 0, hoje e no historico.
   *   2. subtraia 'Despesas Comerciais', que e grupo de custo FIXO na DRE
   *      (ver CUSTO_FIXO_GRUPOS) - descontava dentro da margem o mesmo
   *      dinheiro que depois voltava como fixasPeriodo. Contado duas vezes.
   *      ESTE E O PIOR DOS SETE: erra nas duas pontas e ainda assim produz um
   *      numero plausivel na tela. Nao aparece como "-", aparece como resposta.
   *   3. NAO subtraia 'Despesas Variaveis de Venda' - taxa de canal e frete,
   *      a maior despesa variavel que existe aqui (R$ 14.676 em agosto/2026).
   *      Era justamente o que a margem de contribuicao precisa descontar.
   *   4. `somaGrupo('Dedu')` pegava 'Deducoes da Receita' e deixava de fora o
   *      'Imposto do Simples (competencia)', que vem da guia por fonte externa.
   *
   * Agora le o MESMO agregado da tabela da DRE e usa a MESMA lista de grupos
   * (ATE_MC), entao a margem daqui e a margem de la por construcao. Nao ha
   * mais como as duas telas discordarem.
   *
   * O custo fixo continua vindo do CADASTRO (_Despesas_Fixas) e nao do
   * realizado: ponto de equilibrio e pergunta de frente ("quanto preciso
   * vender"), e o aluguel do mes que vem nao depende de ter sido pago.
   */
  const pg = agregadoDre_(FILTER.start, FILTER.end);
  const semFonte = !pg;
  const mesesSemFonte = (pg && pg.__mesesSemFonte) || [];
  const g = (nome) => (pg && pg[nome]) || 0;

  const receita = g('Receita Bruta');
  // os grupos de custo chegam NEGATIVOS do agregador; a tela mostra o modulo
  const deducoes = -(g('Deduções da Receita') + g(GRUPO_IMPOSTO));
  const cmv = -g('CMV');
  const variaveis = -g('Despesas Variáveis de Venda');
  const mc = receita - deducoes - cmv - variaveis;
  const mcPct = receita ? mc / receita : 0;

  /* Sem zerar a hora, 01/07 00:00 ate 31/07 23:59 da 30,99 dias, que
     arredonda pra 31, e o +1 leva a 32 - julho ganhava um dia de custo
     fixo que nao existe. Os dias seguem sendo calculados porque a tela
     mostra o periodo, mas nao entram mais no custo fixo (ver abaixo). */
  const dias = Math.max(1, Math.round(
    (startOfDay_(FILTER.end) - startOfDay_(FILTER.start)) / 86400000) + 1);

  /*
   * CUSTO FIXO E DO MES INTEIRO, NAO RATEADO POR DIA (mudado em 03/09/2026).
   *
   * Antes isto era fixasMes * (dias / 30,44). No dia 3 de setembro o painel
   * cobrava 3/30 do aluguel e anunciava "95,9% da meta" - uma meta de tres
   * dias. A Karolyne apontou: "da uma sensacao burra de meta atingida".
   * Ela esta certa. Aluguel, salario e contador nao chegam em parcelas
   * diarias: o mes inteiro vence de qualquer jeito, entao a meta do mes
   * nasce cheia no dia 1 e vai sendo coberta conforme a venda entra.
   *
   * Para periodo que cruza meses, conta os meses do CALENDARIO tocados
   * (jul+ago = 2), nao a fracao - dois meses custam dois alugueis.
   */
  const meses = Math.max(1,
    (FILTER.end.getFullYear() - FILTER.start.getFullYear()) * 12
    + (FILTER.end.getMonth() - FILTER.start.getMonth()) + 1);
  const fixasPeriodo = fixasMes * meses;

  const faturamentoNecessario = mcPct > 0 ? fixasPeriodo / mcPct : 0;
  return {
    fixasMes, fixasPeriodo, dias, meses, receita, deducoes, cmv, variaveis, mc, mcPct,
    semFonte, mesesSemFonte,
    faturamentoNecessario,
    cobertura: faturamentoNecessario ? receita / faturamentoNecessario : 0
  };
}

/* ---------------- Hoje (o que olhar no dia) ---------------- */
/*
 * Tela de rotina diaria. Nao usa o filtro de periodo de proposito: a
 * pergunta aqui e sempre "e hoje?". Responde as duas primeiras perguntas
 * da apostila — caixa esta saudavel, e tem algo vencendo.
 */
/* Filtro de entrada/saida da aba Hoje. Fica fora da funcao pra
   sobreviver ao redesenho quando a pessoa troca a opcao. */
const HOJE_F = { tipo: '' };

/* SALDO POR CONTA (15/10/2026). O numero e do Caixa, conferido contra
   extrato/export/API e gravado em saldos_conferidos.csv; o DRE o poe no
   pacote do fluxoCaixa. Regras combinadas com os dois:
   - cada conta com o SEU "conferido ate" - nunca um carimbo geral;
   - bancos e carteiras de canal SEPARADOS, sem total geral: carteira e dinheiro
     que ainda vai cair, somar com banco da um numero que nao se pode gastar;
   - conta que movimenta todo dia e esta mais de 1 dia sem conferir fica
     amarela: data sozinha nao grita (foram 5 dias sem fecho em 08-13/10, e
     um furo de R$ 2.980 passou nesse intervalo);
   - sem projecao saldo + a receber - a pagar: o a receber esta inflado (ver
     AVISO_A_RECEBER_). */
let SALDOS = null;
let SALDOS_ERRO = null;

/* ÍCONE DE CADA CONTA (08/12/2026, pedido dela: "poem o icone de cada banco").
 *
 * Monograma colorido, desenhado aqui — NÃO o logotipo do banco. Dois motivos
 * práticos, antes do jurídico: logo de verdade é imagem externa, e esta tela
 * roda em tablet dentro do ateliê com wi-fi que cai (é por isso que existe o
 * service worker); e o painel não tem pasta de imagem. Letra em cor da marca
 * é reconhecível à distância de um olhar, que é o que a lista precisa.
 *
 * A COR É O QUE IDENTIFICA, não a letra: Sicoob e Shopee começam com letras
 * diferentes, mas Pagar.me e Pix começariam com P. Quem for somar conta nova
 * aqui, escolha a cor antes da letra.
 *
 * Conta que não está no mapa não fica sem ícone: cai no cinza com a inicial.
 * Ícone faltando numa linha e presente nas outras lê-se como "esta é
 * diferente", e não é — é só uma conta que ninguém cadastrou aqui ainda. */
const ICONES_CONTA_ = [
  [/nubank|nu\s*pagamentos/i, '#820AD1', 'N'],
  [/sicoob/i, '#00AE9D', 'S'],
  [/ita[uú]/i, '#EC7000', 'I'],
  [/bradesco/i, '#CC092F', 'B'],
  [/banco\s*do\s*brasil|^bb$/i, '#F9DD16', 'BB'],
  [/caixa\s*econ/i, '#0070AF', 'C'],
  [/inter/i, '#FF7A00', 'I'],
  [/mercado\s*pago/i, '#00B1EA', 'MP'],
  [/pagar\.?\s*me/i, '#1FA06A', 'P'],
  [/shopee/i, '#EE4D2D', 'S'],
  [/shein/i, '#2B2B2B', 'SH'],
  [/tiktok/i, '#111111', 'TT'],
  [/nuvem|site/i, '#5A8F7B', 'NS'],
  [/pix|dinheiro|esp[eé]cie/i, '#777777', '$']
];

function iconeDaConta_(nome) {
  const n = String(nome || '').trim();
  for (let i = 0; i < ICONES_CONTA_.length; i++) {
    if (ICONES_CONTA_[i][0].test(n)) {
      return '<span class="saldo-ico" style="background:' + ICONES_CONTA_[i][1] + '">'
        + escapeHtml_(ICONES_CONTA_[i][2]) + '</span>';
    }
  }
  return '<span class="saldo-ico saldo-ico-sem">'
    + escapeHtml_((n.charAt(0) || '?').toUpperCase()) + '</span>';
}

function blocoSaldos_() {
  if (SALDOS === null) return '';   // backend sem o campo: nao promete nada
  const F = (v) => fmtBRL(v, 2);
  if (!SALDOS.length) {
    return `<div class="alerta warn"><b>Saldos indisponíveis agora.</b> ${escapeHtml_(SALDOS_ERRO || 'O arquivo de saldos do Caixa não foi encontrado.')}</div>`;
  }
  const hoje = startOfDay_(new Date());
  const linha = function (c) {
    const dt = /^\d{4}-\d{2}-\d{2}$/.test(String(c.conferidoAte || '')) ? new Date(c.conferidoAte + 'T00:00:00') : null;
    const dias = dt ? Math.round((hoje - dt) / 864e5) : null;
    const diaria = String(c.movimentaDiario || '').toUpperCase() === 'S';
    const velho = dt === null || (diaria && dias > 1);
    /* RESUMIDO NA TELA, INTEIRO NO TITLE (08/12/2026, pedido da Karol: "faz
       aqui mais resumido, sem tanta coisa, só Nubank - saldo").
       A conciliação (`c.origem`) é o rastro de COMO o número foi conferido -
       três linhas de extrato, acerto e pedido por conta. Ela precisa disso
       quando algo não bate, não quando quer saber quanto tem. Então sai da
       tela e fica no `title` de cada linha: um toque do mouse devolve tudo,
       e nada foi apagado.
       A DATA FICA, de propósito e contra o "só saldo": saldo conferido há 29
       dias exibido sem a idade vira número de hoje na cabeça de quem lê, e
       foi exatamente assim que passou um furo de R$ 2.980 em outubro. O que
       encurtou foi o texto - "há 29 dias" em vez da frase inteira. */
    const quando = dt === null ? 'sem data'
      : (dias > 0 ? 'há ' + dias + ' dia' + (dias > 1 ? 's' : '') : 'hoje');
    const porExtenso = dt === null ? 'sem data de conferência'
      : 'conferido até ' + fmtDataBR(dt);
    const detalhe = [porExtenso, String(c.origem || '')].filter(Boolean).join(' — ');
    return `<tr class="${velho ? 'saldo-velho' : ''}" title="${escapeHtml_(detalhe)}">
      <td class="saldo-nome">${iconeDaConta_(c.conta)}${escapeHtml_(c.conta)}</td>
      <td class="num">${F(Number(c.saldo) || 0)}</td>
      <td class="saldo-quando">${velho ? '⚠ ' : ''}${quando}</td></tr>`;
  };
  const grupo = function (tipo, titulo, nota) {
    const cs = SALDOS.filter(c => String(c.tipo || '').toLowerCase() === tipo);
    if (!cs.length) return '';
    const sub = cs.reduce((t, c) => t + (Number(c.saldo) || 0), 0);
    return `<div class="saldo-grupo"><h4>${titulo} <small>${nota}</small></h4>
      <table class="simple">${cs.map(linha).join('')}
      <tr class="dre-subtotal"><th>Subtotal</th><th class="num">${F(sub)}</th><th></th></tr></table></div>`;
  };
  return `<div class="panel saldos">
    <h3>Saldo das contas</h3>
    <div class="sub">Passe o mouse numa linha para ver a conferência inteira. Amarelo: conta que mexe todo dia e está há mais de 1 dia sem conferir.</div>
    ${SALDOS_ERRO ? `<div class="alerta warn">${escapeHtml_(SALDOS_ERRO)}</div>` : ''}
    <div class="grid-2">
      ${grupo('banco', 'Bancos', 'dinheiro disponível')}
      ${grupo('carteira', 'Carteiras dos canais', 'ainda vai cair no banco — não somar com os bancos')}
    </div>
  </div>`;
}

/* A RECEBER EM INVESTIGACAO (15/10/2026). O Bling esta criando contas a
   receber de Shopee e Mercado Livre sozinho - ~19 por dia, ~R$ 1.400/dia,
   medido pelo Contas entre 07 e 14/10 - e a causa ainda nao e conhecida.
   Toda tela que soma conta a receber EM ABERTO herda isso pra mais: o "a
   receber", o "precisa nos 7 dias" (que sai MENOR do que e - o unico que
   pode ser lido como "esta tranquilo") e o PMR. Nao ha criterio que separe
   as suspeitas na tela (canal so sai do idOrigem), entao a defesa e mostrar
   a CONTAGEM ao lado do valor e este aviso. Desligar (false) quando o Contas
   resolver. Texto combinado com o DRE: a causa esta no Bling, nao no canal. */
const AVISO_A_RECEBER_ = true;
const TEXTO_AVISO_A_RECEBER_ = 'O a receber inclui contas de Shopee e Mercado Livre criadas automaticamente '
  + 'no Bling, em investigação — por isso as vencidas a receber e o PMR aparecem maiores do que são. '
  + 'Veja a contagem ao lado de cada valor.';
/* QUANDO O FUTURO COMECA A SUJAR (DRE, 15/10/2026). O estoque de fantasmas
   foi zerado em 14/10 e elas nascem com vencimento +30d: a primeira viva vence
   em 13/11. Antes disso as janelas de 7 e 15 dias estao LIMPAS, e avisar ali
   seria alarme sem motivo - o que ensina a ignorar aviso. A janela de 7 dias
   comeca a sujar em 06/11 e a de 15 em 29/10 (~R$ 1.365/dia dai em diante).
   O passado (vencidas, PMR) segue sujo de levas antigas nao apagadas.
   As datas vem do backend (campo fantasmas do fluxoCaixa, DRE ff088c6), que
   as recalcula sozinho a cada zeramento - conferir fantasmas.zeradasEm. As
   constantes abaixo so valem para backend sem o campo. Data null = calculo
   falhou = aviso LIGADO (avisar sem precisar so incomoda; o contrario engana). */
const SUJA_7D_DESDE_ = '2026-11-06';
const SUJA_15D_DESDE_ = '2026-10-29';
let FANTASMAS = null;
function aReceberSujo_(chave, fallback) {
  if (!AVISO_A_RECEBER_) return false;
  let desde = fallback;
  if (FANTASMAS) {
    desde = FANTASMAS[chave];
    if (!desde) return true;
  }
  return ymdLocal_(new Date()) >= String(desde).slice(0, 10);
}

/* MARCA de conta a receber suspeita (15/10/2026), criterio do Contas pelo
   historico, 20/20 na amostra: legitima = TEM "Metodo de pagamento" e NAO TEM
   "Pedidos Vinculados". So MARCA - nunca tira do total: legitima marcada como
   fantasma sumiria dinheiro real do a receber, o erro do lado perigoso.
   ATENCAO: a metade Shopee da regra e por AUSENCIA de campo. Se a integracao
   passar a escrever o metodo, toda fantasma da Shopee vira "legitima" de uma
   vez, sem erro nenhum - por isso contagem zero NAO apaga o aviso: vira
   "nenhuma suspeita - se mudou de repente, conferir o filtro". */
/* TRES CLASSES (revisao do DRE, 15/10/2026). A coluna descricao da aba e
   `historico || numeroDocumento` (BlingSync.gs:911): quando o historico vem
   vazio, o que esta ali e o numero do pedido - e a regra nunca foi testada
   nessas contas. Texto livre digitado a mao (ex.: "30 camisetas - 02/10")
   tambem nao e o formato da integracao. As duas viram NAO CLASSIFICAVEL:
   marcadas, com texto proprio, e NUNCA candidatas a sair do total. So o
   formato da integracao ("Ref. ao pedido de venda...") entra na regra.
     'legitima'  Ref. ao pedido + "Metodo de pagamento" e sem "Pedidos Vinculados"
     'suspeita'  Ref. ao pedido que nao se encaixa em legitima
     'semHist'   historico vazio (so numero) - nao da pra classificar
     'manual'    texto livre fora do formato da integracao */
function classeReceber_(r) {
  if (!r || r.tipo !== 'entrada' || !ehRecebimento_(r.grupoDRE)) return null;
  const h = String(r.descricao || '').trim();
  if (!h || /^\d+$/.test(h)) return 'semHist';
  if (!/Ref\. ao pedido de venda/i.test(h)) return 'manual';
  return (/M[ée]todo de pagamento/i.test(h) && !/Pedidos Vinculados/i.test(h)) ? 'legitima' : 'suspeita';
}
const MARCA_RECEBER_ = {
  suspeita: '⚠ suspeita',
  semHist: '⚠ sem histórico',
  manual: '⚠ lançada à mão'
};
const TITULO_MARCA_RECEBER_ = {
  suspeita: 'Parece ter sido criada automaticamente no Bling',
  semHist: 'Sem histórico no Bling: não dá para classificar',
  manual: 'Texto digitado à mão, fora do formato da integração: não dá para classificar'
};
function avisoSuspeitas_() {
  if (!AVISO_A_RECEBER_) return '';
  const abertas = (FLUXO_ROWS || []).filter(r => r.aberta && classeReceber_(r));
  if (!abertas.length) return '';
  const de = (c) => abertas.filter(r => classeReceber_(r) === c);
  const soma = (a) => fmtBRL(a.reduce((t, r) => t + r.valor, 0), 2);
  const susp = de('suspeita'), sem = de('semHist'), man = de('manual');
  const naoClass = sem.length + man.length;
  const linhas = [];
  if (susp.length) linhas.push(`<b>${susp.length}</b> parecem ter sido criadas automaticamente no Bling (${soma(susp)})`);
  if (naoClass) linhas.push(`<b>${naoClass}</b> não dá para classificar — ${sem.length} sem histórico, ${man.length} digitadas à mão (${soma(sem.concat(man))})`);
  if (!susp.length) {
    return `<div class="alerta info">Nenhuma conta a receber suspeita entre as ${abertas.length} em aberto${naoClass ? ' (' + naoClass + ' não classificáveis)' : ''}.
      Se isso mudou de repente sem ninguém ter resolvido a causa, conferir o filtro (a regra depende de um campo
      que a Shopee hoje não escreve).</div>`;
  }
  return `<div class="alerta warn">Das <b>${abertas.length}</b> contas a receber de venda em aberto: ${linhas.join('; ')}.
    Marcadas com ⚠ nas listas abaixo. Todas continuam somadas nos totais.</div>`;
}

function renderHoje(el) {
  const p7 = projecaoCaixa_(7);
  const p15 = projecaoCaixa_(15);
  const p30 = projecaoCaixa_(30);
  const hoje = startOfDay_(new Date());

  // o filtro vale so pras tres listas; os KPIs de cima continuam
  // mostrando o quadro completo, senao "precisa nos 7 dias" mentiria
  const doTipo = (r) => !HOJE_F.tipo || r.tipo === HOJE_F.tipo;
  const vencemHoje = (FLUXO_ROWS || []).filter(r => r.aberta && startOfDay_(r.date).getTime() === hoje.getTime()).filter(doTipo);
  const atrasadas = (FLUXO_ROWS || []).filter(r => r.aberta && r.date < hoje).filter(doTipo).sort((a, b) => a.date - b.date);
  const proximas = (FLUXO_ROWS || []).filter(r => r.aberta && r.date >= hoje && r.date <= addDays_(hoje, 7)).filter(doTipo).sort((a, b) => a.date - b.date);

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Hoje</h2>
      <div class="section-desc">${fmtDataBR(hoje)} — o que precisa da sua atenção agora. Esta tela ignora o filtro de período.</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi ${p7.necessidade > 0 ? 'warn' : 'ok'}">
        <div class="kpi-label">Precisa nos 7 dias</div>
        <div class="kpi-value">${p7.necessidade > 0 ? fmtBRL(p7.necessidade) : fmtBRL(0)}</div>
        <div class="kpi-foot">${p7.necessidade > 0
          ? 'Sai mais do que entra na semana'
          : 'A semana se paga sozinha'}${aReceberSujo_('suja7d', SUJA_7D_DESDE_) ? ' <span style="color:#b26a00;">⚠ conta com o a receber inflado</span>' : ''}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">A pagar · 7 dias</div>
        <div class="kpi-value val-out">${fmtBRL(p7.aPagar)}</div>
        <div class="kpi-foot">${p7.nPagar} conta(s) · 30 dias: ${fmtBRL(p30.aPagar)} (${p30.nPagar})</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">A receber · 7 dias</div>
        <div class="kpi-value val-in">${fmtBRL(p7.aReceber)}</div>
        <div class="kpi-foot">${p7.nReceber} conta(s)${aReceberSujo_('suja7d', SUJA_7D_DESDE_) ? ' <span style="color:#b26a00;">⚠</span>' : ''} · 30 dias: ${fmtBRL(p30.aReceber)} (${p30.nReceber})${aReceberSujo_('suja30d', '2026-10-14') ? ' <span style="color:#b26a00;">⚠</span>' : ''}</div>
      </div>
      <div class="kpi ${atrasadas.length ? 'bad' : 'ok'}">
        <div class="kpi-label">Vencidas em aberto</div>
        <div class="kpi-value">${atrasadas.length}</div>
        <div class="kpi-foot">${atrasadas.length
          ? fmtBRL(p7.vencidoPagar) + ' a pagar (' + p7.nVencidoPagar + ') · ' + fmtBRL(p7.vencidoReceber) + ' a receber (' + p7.nVencidoReceber + ')'
            + (AVISO_A_RECEBER_ && p7.nVencidoReceber ? ' <span style="color:#b26a00;">⚠ inflado</span>' : '')
          : 'Nada atrasado'}</div>
      </div>
    </div>

    ${AVISO_A_RECEBER_ ? `<div class="alerta warn"><b>Atenção ao a receber.</b> ${TEXTO_AVISO_A_RECEBER_}</div>` : ''}
    ${avisoSuspeitas_()}
    ${p15.necessidade > 0 ? `<div class="alerta warn">Nos próximos 15 dias sai <b>${fmtBRL(p15.necessidade)}</b> a mais do que entra${aReceberSujo_('suja15d', SUJA_15D_DESDE_) ? ' (e o que entra pode estar inflado)' : ''}. Confira se o saldo em conta cobre.</div>` : ''}

    ${SALDOS !== null ? blocoSaldos_() : `<div class="alerta info">
      <b>O saldo em conta não aparece aqui de propósito.</b> A API do Bling não expõe os lançamentos
      avulsos do Caixas e Bancos, então qualquer saldo que eu calculasse viria errado — e errado pra
      mais. Os valores acima saem do vencimento das contas, que é informação confiável.
      Pra ver saldo, use o Caixas e Bancos do Bling.
    </div>`}

    <div class="tbl-filtros" style="margin-bottom:12px;">
      <select id="hjTipo">
        <option value="">Entradas e saídas</option>
        <option value="entrada" ${HOJE_F.tipo === 'entrada' ? 'selected' : ''}>Só o que entra</option>
        <option value="saida" ${HOJE_F.tipo === 'saida' ? 'selected' : ''}>Só o que sai</option>
      </select>
      ${HOJE_F.tipo ? '<button type="button" id="hjLimpar" class="link-btn">Limpar</button>' : ''}
    </div>

    <div class="grid-2">
      <div class="panel">
        <h3>Vence hoje</h3>
        ${vencemHoje.length ? '<table class="simple" id="tblHoje"></table>' : '<div class="state-msg">Nada vencendo hoje.</div>'}
      </div>
      <div class="panel">
        <h3>Próximos 7 dias</h3>
        ${proximas.length ? '<div style="max-height:320px; overflow:auto;"><table class="simple" id="tblProximas"></table></div>' : '<div class="state-msg">Nada previsto pros próximos 7 dias.</div>'}
      </div>
    </div>

    ${atrasadas.length ? `<div class="panel"><h3>Atrasadas <span class="badge-bad">${atrasadas.length}</span></h3>
      <div class="sub">Contas com vencimento passado que ainda não foram baixadas no Bling. Pode ser pagamento em atraso de verdade, ou baixa esquecida.</div>
      <div style="overflow-x:auto; max-height:420px;"><table class="simple" id="tblAtrasadas"></table></div></div>` : ''}
  `;

  const linhaConta = (r) => `<tr>
      <td>${fmtDataBR(r.date)}</td>
      <td>${escapeHtml_(r.contato || '—')}${(() => { const c = AVISO_A_RECEBER_ ? classeReceber_(r) : null; return c && MARCA_RECEBER_[c] ? ' <span title="' + TITULO_MARCA_RECEBER_[c] + '" style="color:#b26a00;">' + MARCA_RECEBER_[c] + '</span>' : ''; })()}</td>
      <td>${escapeHtml_(r.categoria)}</td>
      <td class="num ${r.tipo === 'entrada' ? 'val-in' : 'val-out'}">${r.tipo === 'entrada' ? '' : '\u2212'}${fmtBRL(r.valor, 2)}</td>
    </tr>`;
  const cab = '<tr><th>Venc.</th><th>Quem</th><th>Categoria</th><th>Valor</th></tr>';

  if (vencemHoje.length) document.getElementById('tblHoje').innerHTML = cab + vencemHoje.map(linhaConta).join('');
  if (atrasadas.length) document.getElementById('tblAtrasadas').innerHTML = cab + atrasadas.map(linhaConta).join('');
  if (proximas.length) document.getElementById('tblProximas').innerHTML = cab + proximas.map(linhaConta).join('');

  const selTipo = document.getElementById('hjTipo');
  if (selTipo) selTipo.addEventListener('change', (e) => { HOJE_F.tipo = e.target.value; renderHoje(el); });
  const btnLimpar = document.getElementById('hjLimpar');
  if (btnLimpar) btnLimpar.addEventListener('click', () => { HOJE_F.tipo = ''; renderHoje(el); });
}

/* ---------------- KPIs & Gráficos ---------------- */

/*
 * CRUZAMENTO vendas × resultado × caixa (07/09/2026).
 *
 * As três respondem perguntas diferentes e a confusão entre elas foi o que
 * gerou "por que a DRE não bate com o relatório de vendas?":
 *   VENDI    - data da venda            (competência) "quanto saiu da loja"
 *   RECEBI   - data do dinheiro         (caixa)       "quanto entrou na conta"
 *   RESULTADO- receita menos despesa    (competência) "quanto o mês rendeu"
 *   CAIXA    - entradas menos saídas    (caixa)       "quanto o saldo andou"
 *
 * Lado a lado elas mostram o comportamento que nenhuma mostra sozinha: mês que
 * vende bem e não gera caixa (venda a prazo, liberação lenta), mês que gera
 * caixa de venda velha, mês que dá lucro e mesmo assim o saldo cai porque teve
 * retirada ou compra de máquina.
 */
function mesesDoPeriodo_(start, end) {
  const out = [];
  let d = new Date(start.getFullYear(), start.getMonth(), 1);
  while (d <= end) {
    out.push({
      chave: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
      label: monthLabel(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'))
    });
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  }
  return out;
}

function renderCruzamento_(rows) {
  const meses = mesesDoPeriodo_(FILTER.start, FILTER.end);
  if (meses.length < 1) return '';
  const chaveDe = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const val = (r) => (r.tipo === 'entrada' ? 1 : -1) * r.valor;

  // competência precisa do conjunto completo: `rows` chegou filtrado por caixa
  const todasComp = (FLUXO_ROWS || []).filter(r => r.paga
    && r.dateComp >= FILTER.start && r.dateComp <= FILTER.end);

  const linha = meses.map(m => {
    const vendi = (VENDAS_ROWS || [])
      .filter(v => v.contaReceita && chaveDe(v.date) === m.chave
        && v.date >= FILTER.start && v.date <= FILTER.end)
      .reduce((s, v) => s + v.total, 0);

    const doMesCaixa = rows.filter(r => chaveDe(r.date) === m.chave);
    /* Era `r.grupoDRE === 'Receita Bruta'`, igualdade exata contra um nome que
       nenhuma linha de caixa carrega desde o remapeamento - a coluna "Recebi"
       respondia R$ 0,00 em todo mes. Pior aqui do que nos outros lugares: a
       tabela existe justamente pra explicar por que vendi, recebi e resultado
       sao diferentes, e com uma das colunas zerada ela ENSINAVA errado. */
    const recebi = doMesCaixa.filter(r => ehRecebimento_(r.grupoDRE)).reduce((s, r) => s + val(r), 0);

    // caixa: tudo menos transferência entre contas (sai de um portador, entra em outro)
    const caixa = doMesCaixa
      .filter(r => !/transfer/i.test(r.categoria || ''))
      .reduce((s, r) => s + val(r), 0);

    /* resultado: competência, fora o não operacional e o que não tem grupo.
       A exceção do recebimento é a mesma de totais_: o grupo tem "(ignorar na
       DRE)" no nome e ainda assim é a receita. Sem ela, a coluna "Resultado"
       somava despesa e nenhuma receita — todo mês dava prejuízo, inclusive os
       que deram lucro. */
    const resultado = todasComp
      .filter(r => chaveDe(r.dateComp) === m.chave)
      .filter(r => r.grupoDRE !== '(sem mapear)')
      .filter(r => r.grupoDRE.indexOf('ignorar') < 0 || ehRecebimento_(r.grupoDRE))
      .reduce((s, r) => s + val(r), 0);

    return { ...m, vendi, recebi, resultado, caixa };
  });
  KPI_DRILL = { rows: rows, todasComp: todasComp };

  const somaDe = (k) => linha.reduce((s, l) => s + l[k], 0);
  const tv = somaDe('vendi'), tr = somaDe('recebi'), tres = somaDe('resultado'), tc = somaDe('caixa');

  let tab = `<tr><th>Mês</th><th class="num">Vendi <small>data da venda</small></th>
    <th class="num">Recebi <small>data do dinheiro</small></th>
    <th class="num">Resultado <small>competência</small></th>
    <th class="num">Caixa <small>variação</small></th></tr>`;
  linha.forEach(l => {
    tab += `<tr class="dre-abre" data-mes="${l.chave}" data-rotulo="${escapeHtml_(l.label)}" title="Clique num valor para ver o que tem dentro"><td>${l.label}</td>
      <td class="num">${fmtBRL(l.vendi, 2)}</td>
      <td class="num">${fmtBRL(l.recebi, 2)}</td>
      <td class="num ${l.resultado >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(l.resultado, 2)}</td>
      <td class="num ${l.caixa >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(l.caixa, 2)}</td></tr>`;
  });
  tab += `<tr class="dre-subtotal dre-abre" data-mes="" title="Clique num valor para ver o que tem dentro"><th>Total</th>
    <th class="num">${fmtBRL(tv, 2)}</th>
    <th class="num">${fmtBRL(tr, 2)}</th>
    <th class="num ${tres >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(tres, 2)}</th>
    <th class="num ${tc >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(tc, 2)}</th></tr>`;

  // leituras: só o que os números sustentam, uma frase por achado
  const notas = [];
  const dif = tr - tv;
  if (Math.abs(dif) > tv * 0.03 && tv > 0) {
    notas.push(dif > 0
      ? `Entrou <b>${fmtBRL(dif, 2)}</b> a mais do que se vendeu no período — é venda anterior sendo liberada agora.`
      : `Entrou <b>${fmtBRL(Math.abs(dif), 2)}</b> a menos do que se vendeu — esse valor ainda está para liberar.`);
  }
  const difRC = tc - tres;
  if (Math.abs(difRC) > 500) {
    notas.push(difRC > 0
      ? `O caixa cresceu <b>${fmtBRL(difRC, 2)}</b> a mais que o resultado — entrou dinheiro que não é lucro (empréstimo, venda de ativo, ou recebimento de venda antiga).`
      : `O caixa ficou <b>${fmtBRL(Math.abs(difRC), 2)}</b> abaixo do resultado — saiu dinheiro que não é despesa do mês (retirada, compra de máquina, ou pagamento de conta antiga).`);
  }
  const descolados = linha.filter(l => l.resultado > 0 && l.caixa < 0);
  if (descolados.length) {
    notas.push(`${descolados.map(l => l.label).join(', ')}: deu <b>lucro mas o caixa caiu</b> —
      o mês rendeu, mas o dinheiro saiu para outra coisa ou ainda não entrou.`);
  }
  const inverso = linha.filter(l => l.resultado < 0 && l.caixa > 0);
  if (inverso.length) {
    notas.push(`${inverso.map(l => l.label).join(', ')}: <b>caixa subiu com resultado negativo</b> —
      o saldo enganou; o mês deu prejuízo e o dinheiro veio de fora da operação.`);
  }

  return `<div class="panel">
    <h3>Vendas × Resultado × Caixa</h3>
    <div class="sub">As quatro colunas respondem perguntas diferentes, e por isso quase nunca são iguais.
    <b>Vendi</b> é o que saiu da loja; <b>Recebi</b> é o que entrou na conta; <b>Resultado</b> é o que o mês
    rendeu de fato; <b>Caixa</b> é o quanto o saldo andou.</div>
    <div style="overflow-x:auto;"><table class="simple dre" id="tblCruz">${tab}</table></div>
    ${notas.length ? '<ul class="sub" style="margin-top:.7rem;padding-left:1.1rem;">'
      + notas.map(n => `<li style="margin-bottom:.35rem;">${n}</li>`).join('') + '</ul>' : ''}
  </div>`;
}

/*
 * Por que o ponto de equilibrio nao tem numero. QUATRO causas, e antes de
 * 02/10/2026 as quatro mostravam o mesmo texto: "Cadastre o custo fixo na aba
 * Custo Fixo". A causa real era a receita zerada (ver pontoEquilibrio_), e a
 * mensagem mandou a Karolyne conferir o cadastro de custo fixo, que estava
 * certo - 23 linhas, todas vigentes. Mensagem de erro que acusa a coisa errada
 * custa mais caro que mensagem nenhuma: ela gera trabalho no lugar errado.
 */
function motivoSemEquilibrio_(eq) {
  if (eq.semFonte) return 'Receita e CMV vêm das abas _Receita_Pedidos e _CMV_Consumo — rode a carga do mês';
  if (!eq.fixasMes) return 'Cadastre o custo fixo na aba Custo Fixo';

  /* ANTES DE DIZER "sem receita", conferir se o mes FOI AGREGADO. As fontes
     param no ultimo mes fechado, e em 05/10/2026 a tela respondia "Sem receita
     no periodo" para outubro enquanto o cartao ao lado, na mesma tela, mostrava
     R$ 6.775,01 em 81 pedidos. "Sem receita" fala do NEGOCIO; "nao agregado"
     fala do DADO - e so o segundo era verdade. */
  const falta = eq.mesesSemFonte || [];
  if (eq.receita <= 0 && falta.length) {
    return falta.length === 1
      ? 'O mês ' + monthLabel(falta[0]) + ' ainda não foi agregado em _Receita_Pedidos — a venda existe, o total do mês não'
      : falta.length + ' meses do período ainda não foram agregados em _Receita_Pedidos (' + falta.join(', ') + ')';
  }
  if (eq.receita <= 0) return 'Sem receita no período';

  return 'Margem de contribuição zerada ou negativa — o preço não cobre o custo variável'
    + (falta.length ? ' (e ' + falta.join(', ') + ' ainda não agregado)' : '');
}

/* Aviso para o periodo PARCIALMENTE agregado - o caso perigoso, porque aqui o
   ponto de equilibrio TEM numero e ele parece completo. Mes faltando puxa a
   receita pra baixo e o custo fixo nao cai junto, entao a cobertura sai pior do
   que a realidade e a meta sai inatingivel sem motivo. */
function avisoParcial_(eq) {
  const falta = (eq && eq.mesesSemFonte) || [];
  if (!falta.length || !eq.faturamentoNecessario) return '';
  return '<div class="kpi-foot" style="color:#b26a00;">⚠ '
    + falta.map(monthLabel).join(', ')
    + ' ainda não agregado em <code>_Receita_Pedidos</code> — este número cobre só o resto do período.</div>';
}

function renderKpis(el, rows) {
  const { receitaBruta, resultadoLiquido } = totais_(rows);
  const margem = receitaBruta ? resultadoLiquido / receitaBruta : 0;
  const [prevStart, prevEnd] = periodoAnterior_(FILTER.start, FILTER.end);
  const rowsAnterior = FLUXO_ROWS.filter(r => r.date >= prevStart && r.date <= prevEnd);
  const anterior = totais_(rowsAnterior.filter(r => r.paga));
  /* Periodo anterior que comeca antes do que o painel baixa (JANELA_DESDE)
     vem incompleto, e a variacao sairia +300% contra meio periodo - numero
     plausivel e falso. Acontece com "Ultimos 12 meses", cujo anterior sao os
     12 meses de antes. Sem comparacao e melhor que comparacao errada. */
  const anteriorIncompleto = !!JANELA_DESDE && ymdLocal_(prevStart) < JANELA_DESDE;
  const variacaoReceita = (!anteriorIncompleto && anterior.receitaBruta) ? (receitaBruta / anterior.receitaBruta - 1) : null;
  const indPmr = pmr_(rows);
  const eq = pontoEquilibrio_();
  const ref = peReferencia_();
  const canais = margemPorCanal_(rows);
  const fat = faturamento_(FILTER.start, FILTER.end);
  const fatAnterior = faturamento_(prevStart, prevEnd);
  const variacaoFat = (!anteriorIncompleto && fatAnterior.total) ? (fat.total / fatAnterior.total - 1) : null;
  const totalCanais = canais.reduce((s, c) => s + c.receita, 0);

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">KPIs &amp; Gráficos</h2>
      <div class="section-desc">Faturamento e distribuição por canal saem da aba Vendas (pela data da venda). O resto vem dos lançamentos do Bling — contas a pagar/receber já baixadas, por categoria.</div>
    </div>
    ${renderFiltroBar_()}
    ${avisoJanela_()}
    <div class="kpi-grid k5">
      <div class="kpi ${fat.total > 0 ? 'ok' : ''}">
        <div class="kpi-label">Faturamento — vendas</div>
        <div class="kpi-value">${fat.temDados ? fmtBRL(fat.total) : '—'}</div>
        <div class="kpi-foot">${fat.temDados
          ? fat.pedidos + ' pedido(s) · ticket ' + fmtBRL(fat.ticket, 2)
            + (variacaoFat !== null ? ' · ' + fmtPct(variacaoFat) + ' vs. anterior'
               : anteriorIncompleto ? ' · sem período anterior comparável' : '')
            + (fat.canceladas ? ' · ' + fat.canceladas + ' cancelado(s), ' + fmtBRL(fat.valorCancelado, 2) + ' fora' : '')
          : 'A aba Vendas alimenta este número'}</div>
      </div>
      <div class="kpi ${receitaBruta >= 0 ? 'ok' : 'bad'}">
        <div class="kpi-label">Receita bruta recebida <small style="text-transform:none;letter-spacing:0;">(antes das deduções)</small></div>
        <div class="kpi-value">${fmtBRL(receitaBruta)}</div>
        <div class="kpi-foot">${variacaoReceita === null ? 'Sem período anterior comparável' : fmtPct(variacaoReceita) + ' vs. período anterior'}</div>
      </div>
      <div class="kpi ${resultadoLiquido >= 0 ? 'ok' : 'bad'}">
        <div class="kpi-label">Resultado líquido</div>
        <div class="kpi-value">${fmtBRL(resultadoLiquido)}</div>
        <div class="kpi-foot">${resultadoLiquido >= 0 ? 'Positivo no período' : 'Negativo no período'}</div>
      </div>
      <div class="kpi ${indPmr.pmr <= 15 ? 'ok' : 'warn'}">
        <div class="kpi-label">PMR — prazo de recebimento</div>
        <div class="kpi-value">${indPmr.pmr.toFixed(0)} dias</div>
        <div class="kpi-foot">${fmtBRL(indPmr.aReceber)} vendidos e ainda não recebidos (${indPmr.nReceber} contas)${AVISO_A_RECEBER_
          ? '<br><span style="color:#b26a00;">⚠ inflado: ' + escapeHtml_(TEXTO_AVISO_A_RECEBER_.split(' — ')[0]) + '</span>' : ''}</div>
      </div>
      ${ref.pronto ? (() => {
        const metaPeriodo = ref.pe * eq.meses;
        const cob = metaPeriodo ? eq.receita / metaPeriodo : 0;
        return `<div class="kpi ${cob >= 1 ? 'ok' : (cob >= 0.7 ? 'warn' : 'bad')}">
        <div class="kpi-label">Ponto de equilíbrio <small style="text-transform:none;letter-spacing:0;">meta mensal</small></div>
        <div class="kpi-value">${fmtBRL(ref.pe)}</div>
        <div style="margin:.45rem 0 .3rem;height:6px;border-radius:3px;background:rgba(0,0,0,.08);overflow:hidden;">
          <div style="height:100%;width:${Math.min(100, cob * 100).toFixed(1)}%;border-radius:3px;background:currentColor;opacity:.55;"></div>
        </div>
        <div class="kpi-foot">Custo fixo ${fmtBRL(ref.fixasMes)} ÷ margem de ${fmtPctSimples_(ref.mcPct)}.
          No período: ${fmtBRL(eq.receita)} de ${fmtBRL(metaPeriodo)} (${fmtPctSimples_(cob)}).</div>
        ${ref.ressalva ? '<div class="kpi-foot" style="color:#b26a00;">⚠ ' + escapeHtml_(ref.ressalva) + '</div>' : ''}
        ${avisoParcial_(eq)}
      </div>`; })() : `
      <div class="kpi warn">
        <div class="kpi-label">Ponto de equilíbrio <small style="text-transform:none;letter-spacing:0;">meta mensal</small></div>
        <div class="kpi-value">em revisão</div>
        <div class="kpi-foot">${escapeHtml_(ref.motivo || '')}.</div>
      </div>`}
    </div>

    ${blocoMetaMes_()}

    ${renderCruzamento_(rows)}

    <div class="panel">
      <h3>Ponto de equilíbrio</h3>
      ${ref.pronto ? `<div class="alerta info pe-meta" style="margin-bottom:.6rem;">
        <div class="pe-meta-valor">Meta mensal: <b>${fmtBRL(ref.pe, 2)}</b></div>
        <div>custo fixo ${fmtBRL(ref.fixasMes, 2)} ÷ margem de contribuição de <b>${fmtPctSimples_(ref.mcPct)}</b></div>
        ${ref.ressalva ? '<div style="color:#b26a00;margin-top:.3rem;">⚠ ' + escapeHtml_(ref.ressalva) + '</div>' : ''}</div>`
      : `<div class="alerta pe-meta" style="margin-bottom:.6rem;"><div class="pe-meta-valor">Meta mensal: em revisão</div>
        <div>${escapeHtml_(ref.motivo || '')}.</div></div>`}
      <details class="sub pe-como"><summary>Como é calculado</summary>
        ${ref.pronto ? (() => {
          const c = ref.componentes, P = (k) => fmtPctSimples_(Number(c[k]) || 0);
          return `<p>De cada R$ 100 vendidos: custo do produto ${P('cmvPct')}, taxa dos canais ${P('taxaPct')}, imposto ${P('impostoPct')} e devolução ${P('devolucaoPct')}. Sobram <b>${fmtPctSimples_(ref.mcPct)}</b> para pagar o custo fixo.</p>
          <p>Meses usados: ${ref.meses.map(monthLabel).join(', ') || '—'}.${ref.excluidos.length ? ' Fora da conta: ' + ref.excluidos.map(x => monthLabel(x.mes) + ' (' + escapeHtml_(x.motivo || '') + ')').join(', ') + '.' : ''}
          Número calculado pelo DRE${ref.base === 'regua' ? ' com a régua de taxas medida' : ''}${ref.medidoEm ? ', em ' + ref.medidoEm.split('-').reverse().join('/') : ''}. Sem as parcelas do financiamento.</p>`; })() : ''}
        <p>Quanto precisa entrar pra pagar o custo fixo. A margem aqui já desconta o custo do produto, diferente da tabela por canal abaixo. <b>Mesma base da aba DRE</b>: por competência, com receita e CMV vindos de <code>_Receita_Pedidos</code> e <code>_CMV_Consumo</code> — conta em aberto entra, porque competência é o fato e não o pagamento. Por isso a margem daqui é a mesma da DRE, e não a do Fluxo de Caixa. A tabela abaixo é a conta do período filtrado.</p></details>
      <div style="overflow-x:auto;"><table class="simple" id="tblPE">
        <tr><td>Receita bruta <small>por competência, pela data do pedido</small></td><td class="num val-in">${fmtBRL(eq.receita, 2)}</td></tr>
        <tr><td>Deduções (devolução, desconto) + imposto do Simples <small>pela guia, na competência</small></td><td class="num val-out">−${fmtBRL(eq.deducoes, 2)}</td></tr>
        <tr><td>CMV (tecido, aviamento, facção)</td><td class="num val-out">−${fmtBRL(eq.cmv, 2)}</td></tr>
        <tr><td>Despesas variáveis de venda (taxa de canal, frete, ads)</td><td class="num val-out">−${fmtBRL(eq.variaveis, 2)}</td></tr>
        <tr><th>Margem de contribuição <small>é isto que sobra pra pagar o custo fixo</small></th><th class="num val-in">${fmtBRL(eq.mc, 2)} · ${fmtPctSimples_(eq.mcPct)}</th></tr>
        <tr><td>Custo fixo no período <small>${fmtBRL(eq.fixasMes, 2)}/mês × ${eq.meses} mês(es) — cheio, não rateado por dia</small></td><td class="num val-out">−${fmtBRL(eq.fixasPeriodo, 2)}</td></tr>
        <tr><th>Resultado</th><th class="num ${eq.mc - eq.fixasPeriodo >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(eq.mc - eq.fixasPeriodo, 2)}</th></tr>
        <tr><th>Faturamento necessário <small>com a margem só deste período, não é a meta</small></th><th class="num">${eq.faturamentoNecessario ? fmtBRL(eq.faturamentoNecessario, 2) : '—'}</th></tr>
      </table></div>
      <div class="sub" style="margin-top:.6rem;">${eq.faturamentoNecessario
        ? (eq.cobertura >= 1
          ? `Com ${fmtPctSimples_(eq.mcPct)} de margem, cada R$ 100 vendidos deixam ${fmtBRL(eq.mcPct * 100, 2)} para pagar o custo fixo. Eram necessários <b>${fmtBRL(eq.faturamentoNecessario, 2)}</b> e entraram ${fmtBRL(eq.receita, 2)} — <b>${fmtPctSimples_(eq.cobertura)}</b> do necessário, com ${fmtBRL(eq.receita - eq.faturamentoNecessario, 2)} acima da conta.`
          : `Com ${fmtPctSimples_(eq.mcPct)} de margem, cada R$ 100 vendidos deixam ${fmtBRL(eq.mcPct * 100, 2)} para pagar o custo fixo. Eram necessários <b>${fmtBRL(eq.faturamentoNecessario, 2)}</b> e entraram ${fmtBRL(eq.receita, 2)} — faltaram <b>${fmtBRL(eq.faturamentoNecessario - eq.receita, 2)}</b>.`)
        : ''}</div>
    </div>

    <div class="panel">
      <h3>Vendas e margem por canal</h3>
      <div class="sub">Receita pela data da venda, menos a taxa real de cada canal — imposto, comissão, antecipação e a cobrança fixa por pedido. <b>Agora desconta o custo das peças</b> (mesma base da aba DRE), então a margem é comparável com a da Ficha de Preço. Mês cujo custo o DRE ainda não fechou (o corrente) usa o custo médio dos últimos meses fechados do mesmo canal, como a Ficha de Preço faz, e troca sozinho pelo custo exato quando o mês é fechado. Canal marcado com <span class="pill md">estimado</span> tem taxa não medida ainda. A coluna <b>Devolução</b> desconta só o que se perde de verdade (a peça que não volta e R$ 0,49 por pedido), pelo mês da venda; canal sem medição aparece como “não medido”.</div>
      <div style="overflow-x:auto;"><table class="simple" id="tblCanais"></table></div>
      <div class="chart-box" style="height:260px; margin-top:16px;"><canvas id="chartCanais"></canvas></div>
    </div>
    <div class="panel">
      <h3>Faturamento × imposto × custo fixo × margem</h3>
      <div class="sub">Por mês, por competência — os mesmos números da aba DRE. Barra: receita bruta. Linhas: imposto do Simples (vermelho), custo fixo realizado (Pessoal + Administrativas + Comerciais, só contas pagas) e margem de contribuição em R$. O tracejado é o custo fixo cadastrado <b>sem o financiamento</b>, que na DRE fica em Resultado Financeiro. As duas linhas de custo fixo não batem por motivos que não são desempenho: o cadastro não tem os encargos de folha (FGTS e DAS das MEI, ~R$ 305/mês), e uma fatura de cartão lançada de uma vez cai inteira no mês em que foi lançada.</div>
      <div id="avisoGisele1"></div>
      <div class="chart-box" style="height:320px;"><canvas id="chartGisele1"></canvas></div>
    </div>
    <div class="panel">
      <h3>Tendência: pedidos, ticket médio e cancelados</h3>
      <div class="sub">Pela data do pedido. Tracejado = projeção: o mês corrente pelo ritmo diário, e os 3 próximos pela tendência dos últimos 6 meses fechados. Projeção é tendência, não promessa — muda com sazonalidade e promoção.</div>
      <div class="chart-box" style="height:320px;"><canvas id="chartGisele2"></canvas></div>
    </div>
    <div class="panel">
      <h3>Receita bruta x Resultado líquido</h3>
      <div class="sub">${FILTER.start.toDateString() === FILTER.end.toDateString() ? 'Único dia selecionado — sem série temporal.' : 'Ao longo do período selecionado, em R$.'}</div>
      <div class="chart-box" style="height:300px;"><canvas id="chartKpis"></canvas></div>
    </div>
  `;
  ligarFiltroBar_(el);

  /* GAVETA NOS KPIs (07/10/2026), como na DRE, DFC e Fluxo: clicar num valor
     da tabela Vendas x Resultado x Caixa abre aquele mes e coluna, com o
     acumulado do periodo embaixo. */
  fecharGaveta_();
  const COLS_CRUZ = [null, 'vendi', 'recebi', 'resultado', 'caixa'];
  document.querySelectorAll('#tblCruz tr.dre-abre').forEach(function (tr) {
    tr.addEventListener('click', function (ev) {
      const cel = ev.target.closest('td, th');
      const tipo = cel ? COLS_CRUZ[cel.cellIndex] : null;
      if (!tipo) return;
      abrirGavetaKpi_(tipo, tr.dataset.mes || null, tr.dataset.rotulo || '');
    });
  });

  const tblC = document.getElementById('tblCanais');
  if (canais.length) {
    // "Part." e a fatia do faturamento que cada canal representa. E o numero
    // que responde "de onde vem meu dinheiro" — sem ele a tabela so mostra
    // valores absolutos e a concentracao num canal so passa despercebida.
    let h = '<tr><th>Canal</th><th class="num">Pedidos</th><th class="num">Ticket</th>'
      + '<th class="num">Receita</th><th class="num">Part.</th><th class="num">Taxa do canal</th>'
      + '<th class="num" title="Custo de tecido, aviamento e costura das peças vendidas, da mesma base da aba DRE.">Custo das peças</th>'
      + '<th class="num" title="Só o que se perde de verdade: o custo das peças que não voltaram + R$ 0,49 por pedido. A comissão e o imposto voltam na devolução.">Devolução</th>'
      + '<th class="num">Margem de contrib.</th><th class="num">%</th></tr>';
    const ordenados = canais.slice().sort((a, b) => b.receita - a.receita);
    ordenados.forEach(c => {
      /* SHEIN e TikTok tem parte FIXA por pedido (SHEIN 18% + R$ 4,00 em
         29/10; TikTok 19,74% + R$ 6,00 em 25/10) que o cadastro ainda carrega
         como percentual - o erro gira com o ticket. O conserto e o DRE mover
         para taxaFixaReais (depende do pode da Karol); ate la, aviso. Quando o
         fixo estiver no cadastro, o aviso some sozinho (fixaUnit > 0). */
      const fixoPendente = !c.semTaxa && !c.fixaUnit && /shein|tiktok/i.test(c.canal);
      const selo = c.semTaxa
        ? ' <span class="pill md">sem taxa cadastrada</span>'
        : (c.medido ? '' : ' <span class="pill md">estimado</span>')
          + (c.faixado ? ' <span class="pill md" title="A taxa deste canal muda por faixa de preço da peça e tem um valor fixo por peça. Esta tabela só conhece o total de cada pedido, então a taxa aqui é aproximada e tende a ficar baixa em pedido com várias peças. O número exato vem dos lançamentos de taxa do marketplace.">taxa aproximada</span>' : '')
          + (fixoPendente ? ' <span class="pill md" title="A taxa real tem uma parte fixa por pedido (SHEIN 18% + R$ 4,00/pedido; TikTok 19,74% + R$ 6,00/item). Já medida em 29/10; falta você autorizar a gravação no cadastro, que ainda usa só %, então a margem erra mais quanto mais longe o ticket estiver da média.">taxa fixa medida, aguardando cadastro</span>' : '');
      const detTaxa = c.semTaxa ? '—'
        : fmtPctSimples_(c.pct) + (c.fixaUnit ? ' + ' + fmtBRL(c.fixaUnit, 2) + '/pedido' : '');
      h += `<tr class="dre-abre" data-canal="${escapeHtml_(c.canal)}" title="Clique para ver o canal mês a mês"><td>${escapeHtml_(c.canal)}${selo}</td>`
        + `<td class="num">${c.pedidos}</td>`
        + `<td class="num">${fmtBRL(c.ticket, 2)}</td>`
        + `<td class="num val-in">${fmtBRL(c.receita, 2)}</td>`
        + `<td class="num">${totalCanais ? fmtPctSimples_(c.receita / totalCanais) : '—'}</td>`
        + `<td class="num val-out">−${fmtBRL(c.taxa, 2)}<small>${detTaxa}</small></td>`
        + (c.cp.custo > 0
          ? `<td class="num val-out">−${fmtBRL(c.cp.custo, 2)}<small>${c.receita ? fmtPctSimples_(c.cp.custo / c.receita) : '—'} da venda${c.cp.estimados.length ? ' · ' + c.cp.estimados.map(monthLabel).join(', ') + ' estimado pela média de ' + c.cp.base.map(monthLabel).join(', ') : ''}${c.cp.semCusto.length ? ' · sem custo: ' + c.cp.semCusto.map(monthLabel).join(', ') : ''}${c.cp.alarmes.length ? ' · <b>custo gravado em revisão: ' + c.cp.alarmes.map(a => monthLabel(a.mes) + ' ' + (a.desvio > 0 ? '+' : '') + Math.round(a.desvio * 100) + '% por peça').join(', ') + '</b>' : ''}</small></td>`
          : `<td class="num" style="color:var(--muted)">—<small>custo ainda não apurado${c.cp.semCusto.length ? ' (' + c.cp.semCusto.map(monthLabel).join(', ') + ')' : ''}</small></td>`)
        + (c.dev.estado === 'medido'
          ? `<td class="num val-out">−${fmtBRL(c.devValor, 2)}<small>${c.dev.pedidos} pedido(s) · peça perdida${c.dev.medidoEm ? ' · medido ' + escapeHtml_(c.dev.medidoEm.split('-').reverse().join('/')) : ''}</small></td>`
          : `<td class="num" style="color:var(--muted)">—<small>${c.dev.estado === 'mesIncompleto' ? 'medida por mês inteiro' : 'não medido'}</small></td>`)
        + (c.custoOk
          ? `<td class="num ${c.mc >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(c.mc, 2)}</td><td class="num">${fmtPctSimples_(c.mcPct)}</td></tr>`
          : `<td class="num" style="color:var(--muted)" colspan="2">—<small>falta o custo de parte das vendas</small></td></tr>`);
    });
    const totPedidos = ordenados.reduce((s, c) => s + c.pedidos, 0);
    const totTaxa = ordenados.reduce((s, c) => s + c.taxa, 0);
    const totMc = ordenados.reduce((s, c) => s + c.mc, 0);
    const totDev = ordenados.reduce((s, c) => s + c.devValor, 0);
    const totCusto = ordenados.reduce((s, c) => s + c.cp.custo, 0);
    const custoTodos = ordenados.every(c => c.custoOk || !c.receita);
    const devTodos = ordenados.every(c => c.dev.estado === 'medido'), devAlgum = ordenados.some(c => c.dev.estado === 'medido');
    h += `<tr class="linha-total"><th>Total</th>`
      + `<th class="num">${totPedidos}</th>`
      + `<th class="num">${totPedidos ? fmtBRL(totalCanais / totPedidos, 2) : '—'}</th>`
      + `<th class="num val-in">${fmtBRL(totalCanais, 2)}</th>`
      + `<th class="num">100%</th>`
      + `<th class="num val-out">−${fmtBRL(totTaxa, 2)}</th>`
      + `<th class="num val-out">−${fmtBRL(totCusto, 2)}</th>`
      + (devAlgum ? `<th class="num val-out">−${fmtBRL(totDev, 2)}${devTodos ? '' : '<small>só dos canais medidos</small>'}</th>` : '<th class="num" style="color:var(--muted)">—</th>')
      + (custoTodos
        ? `<th class="num val-in">${fmtBRL(totMc, 2)}</th><th class="num">${totalCanais ? fmtPctSimples_(totMc / totalCanais) : '—'}</th></tr>`
        : `<th class="num" colspan="2" style="color:var(--muted)">—<small>filtre só meses fechados para ver o total</small></th></tr>`);
    tblC.innerHTML = h;
    linhaPrivateLabel_(tblC);   // 21/12: abaixo do total, fora da participacao (DRE 21/12)
    /* GAVETA DO CANAL (07/10/2026): a linha (ou a fatia do grafico) abre o
       canal mes a mes e os maiores pedidos. */
    KPI_CANAIS = ordenados;
    tblC.querySelectorAll('tr.dre-abre').forEach(function (tr) {
      tr.addEventListener('click', function () { abrirGavetaCanal_(tr.dataset.canal); });
    });

    // Cor fixa por canal, na cor da marca de cada um: a mesma fatia tem a
    // mesma cor todo mes, mesmo quando a ordem muda. Canal fora da lista cai
    // na paleta rotativa.
    const CORES_CANAL = {
      'shopee': '#D9342B',           // vermelho
      'mercado livre': '#E8B500',    // amarelo
      'tiktok': '#141414',           // preto
      'nuvemshop': '#2B50D8',        // azul royal
      'site': '#2B50D8'
    };
    const coresFallback = [PALETTE.sage, PALETTE.terracotta, PALETTE.sageSoft, PALETTE.amber, PALETTE.peach, PALETTE.terracottaDark, PALETTE.brick];
    function corDoCanal_(nome, i) {
      const n = String(nome || '').toLowerCase();
      const chave = Object.keys(CORES_CANAL).find(k => n.indexOf(k) >= 0);
      return chave ? CORES_CANAL[chave] : coresFallback[i % coresFallback.length];
    }
    new Chart(document.getElementById('chartCanais'), {
      type: 'doughnut',
      data: {
        labels: ordenados.map(c => c.canal),
        datasets: [{ data: ordenados.map(c => c.receita), backgroundColor: ordenados.map((c, i) => corDoCanal_(c.canal, i)), borderWidth: 0 }]
      },
      options: {
        onHover: (ev, els) => { if (ev.native && ev.native.target) ev.native.target.style.cursor = els.length ? 'pointer' : 'default'; },
        onClick: (ev, els) => { if (els.length) abrirGavetaCanal_(ordenados[els[0].index].canal); },
        responsive: true, maintainAspectRatio: false, cutout: '58%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
          tooltip: { callbacks: { label: (c) => c.label + ': ' + fmtBRL(c.raw, 2)
            + (totalCanais ? ' (' + fmtPctSimples_(c.raw / totalCanais) + ')' : '') } }
        }
      }
    });
  } else {
    tblC.outerHTML = '<div class="state-msg">Sem vendas no período (a aba Vendas alimenta esta tabela).</div>';
    const cv = document.getElementById('chartCanais');
    if (cv && cv.parentElement) cv.parentElement.style.display = 'none';
  }

  const serie = serieTemporal_(rows, FILTER.start, FILTER.end);
  const serieReceita = serie.map(b => totais_(b.rows).receitaBruta);
  const serieResultado = serie.map(b => totais_(b.rows).resultadoLiquido);

  new Chart(document.getElementById('chartKpis'), {
    data: {
      labels: serie.map(b => b.label),
      datasets: [
        { type: 'bar', label: 'Receita bruta', data: serieReceita, backgroundColor: PALETTE.sageSoft, borderRadius: 3 },
        { type: 'line', label: 'Resultado líquido', data: serieResultado, borderColor: PALETTE.terracottaDark, borderWidth: 2, pointRadius: 3, tension: .2 }
      ]
    },
    options: {
      /* Barra ou ponto de um mes abre a gaveta daquele mes: receita (o que
         entrou) ou resultado liquido (pela data do caixa, como esta linha). */
      onHover: (ev, els) => { if (ev.native && ev.native.target) ev.native.target.style.cursor = els.length ? 'pointer' : 'default'; },
      onClick: (ev, els) => {
        if (!els.length) return;
        const b = serie[els[0].index];
        abrirGavetaKpi_(els[0].datasetIndex === 0 ? 'recebi' : 'resultadoCaixa', null, b.label, b.rows);
      },
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + fmtBRL(c.raw) } } },
      scales: { y: { ticks: { callback: (v) => fmtBRL(v) }, grid: { color: '#EFE7DB' } }, x: { grid: { display: false } } }
    }
  });

  desenharGraficosGisele_();
}

/* GRAFICOS DA REUNIAO COM A GISELE (consultoria, 29/10/2026).
   1) Faturamento x imposto x custo fixo x margem, mensal, por COMPETENCIA - a
      mesma base da tabela DRE (agregadoDre_), para os numeros baterem. A linha
      do IMPOSTO e SEMPRE vermelha (pedido dela). Custo fixo: REALIZADO (Pessoal
      + Administrativas + Comerciais), com o CADASTRO tracejado como referencia -
      combinar com o DRE se a consultora preferir o cadastro. Meses: os do
      filtro; com menos de 4, os meses que a janela pre-carregada cobre. Mes sem
      fonte agregada fica sem barra (nunca zero).
   2) Tendencia: pedidos, ticket e cancelados por mes (rota vendas, data do
      pedido; cancelado = contaReceita false, o mesmo criterio do cartao de
      Faturamento? NAO: so situacao Cancelado, ver ehCancelado_). Projecao: mes corrente pelo ritmo diario; +3 meses pela
      reta (minimos quadrados) dos 6 ultimos meses FECHADOS. */
function mesesParaGrafico_() {
  const hoje = startOfDay_(new Date());
  const fim = FILTER.end > hoje ? hoje : FILTER.end;
  let ini = new Date(FILTER.start.getFullYear(), FILTER.start.getMonth(), 1);
  const nFiltro = (fim.getFullYear() - ini.getFullYear()) * 12 + fim.getMonth() - ini.getMonth() + 1;
  if (nFiltro < 4) ini = new Date(fim.getFullYear(), fim.getMonth() - (JANELA_MESES_), 1);
  const out = [];
  for (let d = new Date(ini); d <= fim; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    out.push({ ini: new Date(d), fim: endOfDay_(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
               chave: ymdLocal_(d).slice(0, 7) });
  }
  return out;
}

function desenharGraficosGisele_() {
  const c1 = document.getElementById('chartGisele1');
  const c2 = document.getElementById('chartGisele2');
  if (!c1 || !c2) return;
  const meses = mesesParaGrafico_();
  const hojeG = startOfDay_(new Date());
  const ultimo = meses[meses.length - 1].fim;
  const deIni = ymdLocal_(meses[0].ini), deFim = ymdLocal_(ultimo > hojeG ? hojeG : ultimo);
  const chave = chaveQueCobre_(deIni, deFim);
  const rowsBase = chave ? FLUXO_CACHE[chave] : FLUXO_ROWS;
  /* Tracejada comparavel ao realizado (DRE, 29/10/2026): o cadastro tem o
     Financiamento (cf15, R$ 3.462), que na DRE cai em Resultado Financeiro e
     nao em Pessoal/Adm/Comerciais - com ele, o realizado parecia ~R$ 3,5 mil
     de "economia" que nao existe. E o cadastro nao tem encargo de folha
     (FGTS + DAS MEI, ~R$ 305/mes) que o realizado tem: as duas linhas
     divergem por motivos opostos, nenhum e desempenho. */
  const fixasCad = (precifDespesasFixas || []).filter(d => d.vigente !== false)
    .filter(d => !/financ/i.test(String(d.descricao || d.nome || '')))
    .reduce((t, d) => t + (Number(d.valorMensal || d.valor || 0)), 0);
  /* Realizado so com conta PAGA (situacao 2): provisao em aberto clona o
     valor de um mes real e contaria o mes duas vezes. */
  const rowsPagos = (rowsBase || []).filter(r => r.paga);
  const linhas = meses.map(function (m) {
    const pg = agregadoDre_(m.ini, m.fim, rowsBase);
    const pgPago = agregadoDre_(m.ini, m.fim, rowsPagos) || {};
    const gp = (n) => pgPago[n] || 0;
    if (!pg) return { m, ok: false };
    const g = (n) => pg[n] || 0;
    const semFonte = (pg.__mesesSemFonte || []).length > 0;
    const receita = g('Receita Bruta');
    const ded = -(g('Deduções da Receita') + g(GRUPO_IMPOSTO));
    return { m, ok: !semFonte && receita > 0,
      receita: receita,
      imposto: -g(GRUPO_IMPOSTO),
      fixoReal: -(gp('Despesas com Pessoal') + gp('Despesas Administrativas') + gp('Despesas Comerciais')),
      mc: receita - ded + 0 - (-g('CMV')) - (-g('Despesas Variáveis de Venda')) };
  });
  const aviso = document.getElementById('avisoGisele1');
  if (aviso) {
    const sem = linhas.filter(l => !l.ok).map(l => monthLabel(l.m.chave));
    aviso.innerHTML = (!chave ? '<div class="alerta warn">Parte dos meses ainda não carregou — o gráfico completa quando os últimos meses chegarem.</div>' : '')
      + (sem.length ? '<div class="alerta info">Sem receita agregada: ' + sem.join(', ') + ' — esses meses ficam sem barra (não é zero).</div>' : '');
  }
  const v = (l, k) => l.ok ? l[k] : null;
  new Chart(c1, {
    data: {
      labels: meses.map(m => monthLabel(m.chave)),
      datasets: [
        { type: 'bar', label: 'Faturamento (receita bruta)', data: linhas.map(l => v(l, 'receita')), backgroundColor: PALETTE.sageSoft, borderRadius: 3, order: 5 },
        { type: 'line', label: 'Imposto (Simples)', data: linhas.map(l => v(l, 'imposto')), borderColor: '#C0392B', backgroundColor: '#C0392B', borderWidth: 2.5, pointRadius: 3, tension: .2, order: 1 },
        { type: 'line', label: 'Realizado: Pessoal + Administrativas + Comerciais', data: linhas.map(l => v(l, 'fixoReal')), borderColor: PALETTE.amber, backgroundColor: PALETTE.amber, borderWidth: 2, pointRadius: 3, tension: .2, order: 2 },
        { type: 'line', label: 'Custo fixo cadastrado (sem financiamento)', data: linhas.map(() => fixasCad || null), borderColor: PALETTE.amber, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0, order: 3 },
        { type: 'line', label: 'Margem de contribuição', data: linhas.map(l => v(l, 'mc')), borderColor: PALETTE.entrada, backgroundColor: PALETTE.entrada, borderWidth: 2.5, pointRadius: 3, tension: .2, order: 0 }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + (c.raw == null ? '—' : fmtBRL(c.raw)) } } },
      scales: { y: { ticks: { callback: (x) => fmtBRL(x) }, grid: { color: '#EFE7DB' } }, x: { grid: { display: false } } } }
  });

  /* --- tendencia --- */
  const hoje = startOfDay_(new Date());
  const doMes = (ini, fim) => {
    const todas = (VENDAS_ROWS || []).filter(x => x.date >= ini && x.date <= fim);
    const ok = todas.filter(x => x.contaReceita);
    const tot = ok.reduce((t, x) => t + x.total, 0);
    return { pedidos: ok.length, ticket: ok.length ? tot / ok.length : null, cancel: todas.filter(ehCancelado_).length };
  };
  const hist = [];
  for (let k = 6; k >= 1; k--) {
    const ini = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1);
    hist.push(Object.assign({ chave: ymdLocal_(ini).slice(0, 7) }, doMes(ini, endOfDay_(new Date(ini.getFullYear(), ini.getMonth() + 1, 0)))));
  }
  const iniAtual = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const diasMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const atualParcial = doMes(iniAtual, endOfDay_(hoje));
  const f = diasMes / hoje.getDate();
  const atualProj = { pedidos: atualParcial.pedidos * f, ticket: atualParcial.ticket, cancel: atualParcial.cancel * f };
  const reta = (ys) => {   // minimos quadrados em x = 0..n-1
    const pts = ys.map((y, i) => [i, y]).filter(p => p[1] != null);
    const n = pts.length; if (n < 2) return () => null;
    const sx = pts.reduce((t, p) => t + p[0], 0), sy = pts.reduce((t, p) => t + p[1], 0);
    const sxx = pts.reduce((t, p) => t + p[0] * p[0], 0), sxy = pts.reduce((t, p) => t + p[0] * p[1], 0);
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n;
    return (x) => Math.max(0, a + b * x);
  };
  const rP = reta(hist.map(h => h.pedidos)), rT = reta(hist.map(h => h.ticket)), rC = reta(hist.map(h => h.cancel));
  const futuros = [1, 2, 3].map(k => ymdLocal_(new Date(hoje.getFullYear(), hoje.getMonth() + k, 1)).slice(0, 7));
  const labels = hist.map(h => monthLabel(h.chave)).concat([monthLabel(ymdLocal_(iniAtual).slice(0, 7)) + '*'], futuros.map(c => monthLabel(c) + '*'));
  const nH = hist.length;
  const real = (k) => hist.map(h => h[k]).concat([null, null, null, null]);
  const proj = (k, r) => hist.map((h, i) => i === nH - 1 ? h[k] : null).concat([atualProj[k]], [nH + 1, nH + 2, nH + 3].map(x => r(x)));
  new Chart(c2, {
    data: { labels: labels, datasets: [
      { type: 'bar', label: 'Pedidos', data: real('pedidos'), backgroundColor: PALETTE.sageSoft, borderRadius: 3, yAxisID: 'y', order: 5 },
      { type: 'bar', label: 'Pedidos (projeção)', data: hist.map(() => null).concat([atualProj.pedidos], [nH + 1, nH + 2, nH + 3].map(x => rP(x))), backgroundColor: 'rgba(157,184,181,.35)', borderColor: PALETTE.sageSoft, borderWidth: 1, borderDash: [4, 3], borderRadius: 3, yAxisID: 'y', order: 6 },
      { type: 'line', label: 'Cancelados', data: real('cancel'), borderColor: '#C0392B', backgroundColor: '#C0392B', borderWidth: 2, pointRadius: 3, yAxisID: 'y', order: 1 },
      { type: 'line', label: 'Cancelados (projeção)', data: proj('cancel', rC), borderColor: '#C0392B', borderDash: [5, 4], borderWidth: 1.5, pointRadius: 2, yAxisID: 'y', order: 2 },
      { type: 'line', label: 'Ticket médio', data: real('ticket'), borderColor: PALETTE.terracottaDark, backgroundColor: PALETTE.terracottaDark, borderWidth: 2.5, pointRadius: 3, yAxisID: 'y2', order: 0 },
      { type: 'line', label: 'Ticket médio (projeção)', data: proj('ticket', rT), borderColor: PALETTE.terracottaDark, borderDash: [5, 4], borderWidth: 1.5, pointRadius: 2, yAxisID: 'y2', order: 3 }
    ] },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
        tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + (c.raw == null ? '—'
          : /Ticket/.test(c.dataset.label) ? fmtBRL(c.raw, 2) : Math.round(c.raw)) } } },
      scales: {
        y: { position: 'left', title: { display: true, text: 'pedidos / cancelados' }, grid: { color: '#EFE7DB' } },
        y2: { position: 'right', title: { display: true, text: 'ticket médio' }, ticks: { callback: (x) => fmtBRL(x) }, grid: { display: false } },
        x: { grid: { display: false } } } }
  });
}

let KPI_DRILL = null;
let KPI_CANAIS = null;

/* O canal mes a mes. A taxa de cada mes usa o MESMO pct e a mesma taxa fixa
   por pedido que a linha da tabela (margemPorCanal_), entao os meses somam
   exatamente a linha clicada. */
function abrirGavetaCanal_(canal) {
  const c = (KPI_CANAIS || []).find(x => x.canal === canal);
  if (!c) return;
  const F = (v) => fmtBRL(v, 2);
  const vendas = (VENDAS_ROWS || []).filter(v => v.canal === canal && v.contaReceita
    && v.date >= FILTER.start && v.date <= FILTER.end);
  const chaveDe = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const meses = mesesDoPeriodo_(FILTER.start, FILTER.end);
  const linhas = meses.map(function (m) {
    const doMes = vendas.filter(v => chaveDe(v.date) === m.chave);
    const receita = doMes.reduce((s, v) => s + v.total, 0);
    const pedidos = doMes.length;
    const taxa = c.semTaxa ? 0 : receita * c.pct + pedidos * c.fixaUnit;
    return { label: m.label, receita: receita, pedidos: pedidos, taxa: taxa, mc: receita - taxa };
  });
  let corpo = '';
  if (meses.length > 1) {
    corpo += `<h4>Mês a mês</h4><table class="simple gv-tab">
      <tr><th>Mês</th><th class="num">Pedidos</th><th class="num">Receita</th><th class="num">Taxa</th><th class="num">Margem</th></tr>`
      + linhas.map(l => `<tr><td>${escapeHtml_(l.label)}</td><td class="num">${l.pedidos}</td>
          <td class="num">${F(l.receita)}</td><td class="num val-out">${l.taxa ? '−' + F(l.taxa) : '—'}</td>
          <td class="num">${F(l.mc)}<small>${l.receita ? fmtPctSimples_(l.mc / l.receita) : ''}</small></td></tr>`).join('')
      + '</table>';
  }
  const maiores = vendas.slice().sort((a, b) => b.total - a.total).slice(0, 15);
  corpo += `<h4>Os maiores pedidos <small>${vendas.length} no período</small></h4>
    <table class="simple gv-tab gv-lanc">`
    + maiores.map(v => `<tr><td>${fmtDataBR(v.date)}</td>
        <td>${v.numero ? 'pedido ' + escapeHtml_(v.numero) : '—'}${v.cliente ? '<small>' + escapeHtml_(v.cliente) + '</small>' : ''}</td>
        <td class="num">${F(v.total)}</td></tr>`).join('')
    + '</table>'
    + (vendas.length > 15 ? `<p class="gv-nota">Mostrando os 15 maiores de ${vendas.length}. A aba <b>Vendas</b> tem todos.</p>` : '')
    + `<p class="gv-nota">Taxa do canal: ${c.semTaxa ? '<b>sem taxa cadastrada</b> — a margem mostrada é a receita inteira'
        : fmtPctSimples_(c.pct) + (c.fixaUnit ? ' + ' + F(c.fixaUnit) + ' por pedido' : '')
          + (c.medido ? '' : ' (<b>estimada</b>, ainda não medida)')}. Custo das peças: ${c.cp.custo > 0 ? F(c.cp.custo) + (c.cp.semCusto.length ? ' (sem custo apurado em ' + c.cp.semCusto.map(monthLabel).join(', ') + ')' : '') : 'ainda não apurado'}.</p>`;
  const nota = `${c.pedidos} pedido(s) · ticket ${F(c.ticket)} · margem de contrib. ` + (c.custoOk ? `${F(c.mc)} (${fmtPctSimples_(c.mcPct)})` : '— (falta o custo de parte das vendas)');
  mostrarGaveta_(canal, 'data da venda', { corpo: corpo, total: c.receita }, null, function () { return nota; });
}

/* Cada coluna dos KPIs e uma pergunta diferente, e a gaveta abre cada uma pelo
   mesmo filtro que a calculou (renderCruzamento_ e totais_) - senao a gaveta
   nao bate com a celula clicada. */
const KPI_TIPOS_ = {
  vendi:          { t: 'Vendi', sub: 'data da venda', porQue: 'canal' },
  recebi:         { t: 'Recebi', sub: 'data do dinheiro', porQue: 'categoria' },
  resultado:      { t: 'Resultado', sub: 'competência', porQue: 'grupo da DRE' },
  resultadoCaixa: { t: 'Resultado líquido', sub: 'caixa', porQue: 'grupo da DRE' },
  caixa:          { t: 'Caixa — variação', sub: 'caixa, sem transferências', porQue: 'grupo da DRE' }
};
function kpiEntraNoResultado_(r) {
  return r.grupoDRE !== '(sem mapear)' && (r.grupoDRE.indexOf('ignorar') < 0 || ehRecebimento_(r.grupoDRE));
}
function kpiBase_(tipo) {
  const D = KPI_DRILL || { rows: [], todasComp: [] };
  if (tipo === 'vendi') return (VENDAS_ROWS || []).filter(v => v.contaReceita && v.date >= FILTER.start && v.date <= FILTER.end);
  if (tipo === 'recebi') return D.rows.filter(r => ehRecebimento_(r.grupoDRE));
  if (tipo === 'caixa') return D.rows.filter(r => !/transfer/i.test(r.categoria || ''));
  if (tipo === 'resultado') return D.todasComp.filter(kpiEntraNoResultado_);
  return D.rows.filter(kpiEntraNoResultado_);   // resultadoCaixa
}
function corpoKpi_(tipo, lista) {
  const F = (v) => fmtBRL(v, 2);
  const vendas = tipo === 'vendi';
  const val = vendas ? (v) => v.total : (r) => (r.tipo === 'entrada' ? 1 : -1) * r.valor;
  const grupo = vendas ? (v) => v.canal : tipo === 'recebi' ? (r) => r.categoria : (r) => r.grupoDRE;
  const data = tipo === 'resultado' ? (r) => r.dateComp : (r) => r.date;
  const total = lista.reduce((s, x) => s + val(x), 0);
  const por = {};
  lista.forEach(function (x) { const g = grupo(x) || '—'; por[g] = (por[g] || 0) + val(x); });
  const gs = Object.keys(por).sort((a, b) => Math.abs(por[b]) - Math.abs(por[a]));
  const maiores = lista.slice().sort((a, b) => Math.abs(val(b)) - Math.abs(val(a))).slice(0, 15);
  const corpo = `<h4>Por ${KPI_TIPOS_[tipo].porQue} <small>${gs.length}</small></h4><table class="simple gv-tab">`
    + catLinhasExpansiveis_(gs, por, total, (g) => lista.filter(x => String(grupo(x) || '—') === g), data, val,
        vendas ? (x) => [x.numero ? 'pedido ' + x.numero : '—', x.cliente] : null)
    + `</table><h4>${vendas ? 'Os maiores pedidos' : 'Os maiores lançamentos'} <small>${lista.length} no total</small></h4>
    <table class="simple gv-tab gv-lanc">`
    + maiores.map(x => `<tr><td>${fmtDataBR(data(x))}</td>
        <td>${vendas ? escapeHtml_(x.canal) + (x.numero ? ' <small>pedido ' + escapeHtml_(x.numero) + (x.cliente ? ' · ' + escapeHtml_(x.cliente) : '') + '</small>' : '')
                     : escapeHtml_(x.contato || x.categoria) + (x.descricao ? '<small>' + escapeHtml_(String(x.descricao).slice(0, 70)) + '</small>' : '')}</td>
        <td class="num">${F(val(x))}</td></tr>`).join('')
    + '</table>'
    + (lista.length > 15 ? `<p class="gv-nota">Mostrando os 15 maiores de ${lista.length}.</p>` : '')
    + (!lista.length ? '<p class="gv-nota">Nada neste recorte.</p>' : '');
  return { corpo: corpo, total: total };
}
/* mesChave: 'yyyy-MM' da linha clicada na tabela; listaMes: as linhas de uma
   barra do grafico (ja recortadas pelo bucket). Sem nenhum dos dois, abre so
   o periodo. */
function abrirGavetaKpi_(tipo, mesChave, rotulo, listaMes) {
  const base = kpiBase_(tipo);
  const tudo = corpoKpi_(tipo, base);
  let mes = null;
  if (listaMes) {
    const set = new Set(base);
    mes = corpoKpi_(tipo, listaMes.filter(x => set.has(x)));
  } else if (mesChave) {
    const chaveDe = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const data = tipo === 'resultado' ? (r) => r.dateComp : (r) => r.date;
    mes = corpoKpi_(tipo, base.filter(x => chaveDe(data(x)) === mesChave));
  }
  if (mes) mes.label = rotulo;
  mostrarGaveta_(KPI_TIPOS_[tipo].t, KPI_TIPOS_[tipo].sub, tudo, mes, null);
}

/* ---------------- Fluxo de Caixa ---------------- */

/* Estado dos filtros da tabela do Fluxo de Caixa (independente do periodo). */
const FLUXO_F = { busca: '', categoria: '', contato: '', tipo: '', situacao: '' };

function renderFluxoCaixa(el, rows) {
  const categorias = [...new Set(rows.map(r => r.categoria))].sort();
  const contatos = [...new Set(rows.map(r => r.contato).filter(Boolean))].sort();

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Fluxo de Caixa</h2>
      <div class="section-desc">Contas a pagar e a receber do Bling no período. Mostra o que já foi pago <b>e</b> o que ainda está em aberto — use o filtro Situação pra separar.</div>
    </div>
    ${renderFiltroBar_()}
    ${avisoJanela_()}
    ${blocoSaldos_()}
    ${!rows.length ? '<div class="state-msg">Sem lançamentos nesse período.</div>' : `
    <div class="grid-2">
      <div class="panel">
        <h3>Entradas x Saídas</h3>
        <div class="chart-box" style="height:290px;"><canvas id="chartCaixaMensal"></canvas></div>
      </div>
      <div class="panel">
        <h3>Maiores categorias de saída</h3>
        <div class="chart-box" style="height:290px;"><canvas id="chartCaixaCategorias"></canvas></div>
      </div>
    </div>
    <div class="panel">
      <h3>Lançamentos</h3>
      <div class="tbl-filtros">
        <input type="text" id="fxBusca" placeholder="Buscar por nome, categoria, conta..." value="${escapeHtml_(FLUXO_F.busca)}">
        <select id="fxCategoria"><option value="">Todas as categorias</option>
          ${categorias.map(c => `<option value="${escapeHtml_(c)}" ${FLUXO_F.categoria === c ? 'selected' : ''}>${escapeHtml_(c)}</option>`).join('')}
        </select>
        <select id="fxContato"><option value="">Todos os contatos</option>
          ${contatos.map(c => `<option value="${escapeHtml_(c)}" ${FLUXO_F.contato === c ? 'selected' : ''}>${escapeHtml_(c)}</option>`).join('')}
        </select>
        <select id="fxTipo"><option value="">Entradas e saídas</option>
          <option value="entrada" ${FLUXO_F.tipo === 'entrada' ? 'selected' : ''}>Só entradas</option>
          <option value="saida" ${FLUXO_F.tipo === 'saida' ? 'selected' : ''}>Só saídas</option>
        </select>
        <select id="fxSituacao"><option value="">Pagas e em aberto</option>
          <option value="paga" ${FLUXO_F.situacao === 'paga' ? 'selected' : ''}>Só pagas</option>
          <option value="aberta" ${FLUXO_F.situacao === 'aberta' ? 'selected' : ''}>Só em aberto</option>
        </select>
        <button type="button" id="fxLimpar" class="link-btn">Limpar</button>
      </div>
      <div id="fxResumo" class="tbl-resumo"></div>
      <div style="overflow-x:auto;"><table class="simple" id="tblFluxo"></table></div>
    </div>
    `}
  `;
  ligarFiltroBar_(el);
  if (!rows.length) return;

  const serie = serieTemporal_(rows, FILTER.start, FILTER.end);
  const entradas = serie.map(b => b.rows.filter(r => r.tipo === 'entrada').reduce((s, r) => s + r.valor, 0));
  const saidas = serie.map(b => b.rows.filter(r => r.tipo === 'saida').reduce((s, r) => s + r.valor, 0));

  const porCategoria = {};
  rows.filter(r => r.tipo === 'saida').forEach(r => { porCategoria[r.categoria] = (porCategoria[r.categoria] || 0) + r.valor; });
  const topCategorias = Object.entries(porCategoria).sort((a, b) => b[1] - a[1]).slice(0, 10);

  /* GAVETA NOS GRAFICOS (07/10/2026), como na DRE e na DFC: a barra de um mes
     abre aquele mes (entradas ou saidas, por categoria e maiores lancamentos)
     e o acumulado embaixo; a barra de uma categoria abre a categoria. */
  fecharGaveta_();
  FX_DRILL = { serie: serie, rows: rows };
  const maozinha = (ev, els) => { if (ev.native && ev.native.target) ev.native.target.style.cursor = els.length ? 'pointer' : 'default'; };

  new Chart(document.getElementById('chartCaixaMensal'), {
    type: 'bar',
    data: { labels: serie.map(b => b.label), datasets: [
      { label: 'Entradas', data: entradas, backgroundColor: PALETTE.entrada },
      { label: 'Saídas', data: saidas, backgroundColor: PALETTE.saida }
    ] },
    options: { onHover: maozinha,
      onClick: (ev, els) => { if (els.length) abrirGavetaFluxo_(els[0].datasetIndex === 0 ? 'entrada' : 'saida', null, els[0].index); },
      responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => c.dataset.label + ': ' + fmtBRL(c.raw) } } }, scales: { y: { ticks: { callback: (v) => fmtBRL(v) } } } }
  });

  new Chart(document.getElementById('chartCaixaCategorias'), {
    type: 'bar',
    data: { labels: topCategorias.map(c => c[0]), datasets: [{ label: 'Total', data: topCategorias.map(c => c[1]), backgroundColor: PALETTE.saida, borderRadius: 3 }] },
    options: { onHover: maozinha,
      onClick: (ev, els) => { if (els.length) abrirGavetaFluxo_('saida', topCategorias[els[0].index][0], null); },
      indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => fmtBRL(c.raw) } } }, scales: { x: { ticks: { callback: (v) => fmtBRL(v) } } } }
  });

  const redesenhar = () => desenharTabelaFluxo_(rows);
  const liga = (id, campo) => document.getElementById(id).addEventListener('change', (e) => { FLUXO_F[campo] = e.target.value; redesenhar(); });
  liga('fxCategoria', 'categoria');
  liga('fxContato', 'contato');
  liga('fxTipo', 'tipo');
  liga('fxSituacao', 'situacao');
  document.getElementById('fxBusca').addEventListener('input', (e) => { FLUXO_F.busca = e.target.value; redesenhar(); });
  document.getElementById('fxLimpar').addEventListener('click', () => {
    FLUXO_F.busca = ''; FLUXO_F.categoria = ''; FLUXO_F.contato = ''; FLUXO_F.tipo = ''; FLUXO_F.situacao = '';
    renderFluxoCaixa(el, rows);
  });
  redesenhar();
}

let FX_DRILL = null;

/* Corpo da gaveta do Fluxo de Caixa para um conjunto de lancamentos ja
   filtrado (tipo e, se houver, categoria). Soma pagas E em aberto, igual aos
   graficos - a gaveta tem que bater com a barra clicada. */
function corpoFluxo_(linhas, porCategoria) {
  const F = (v) => fmtBRL(v, 2);
  const val = (r) => (r.tipo === 'entrada' ? 1 : -1) * r.valor;
  const total = linhas.reduce((s, r) => s + val(r), 0);
  const abertas = linhas.filter(r => r.aberta);
  let corpo = '';
  if (porCategoria) {
    const porCat = {};
    linhas.forEach(function (r) { porCat[r.categoria] = (porCat[r.categoria] || 0) + val(r); });
    const cats = Object.keys(porCat).sort((x, y) => Math.abs(porCat[y]) - Math.abs(porCat[x]));
    corpo += `<h4>Por categoria <small>${cats.length} categoria(s)</small></h4><table class="simple gv-tab">`
      + catLinhasExpansiveis_(cats, porCat, total, (c) => linhas.filter(r => String(r.categoria) === c),
          (r) => r.date, val)
      + '</table>';
  }
  const maiores = linhas.slice().sort((x, y) => y.valor - x.valor).slice(0, 15);
  corpo += `<h4>Os maiores lançamentos <small>${linhas.length} no total</small></h4>
    <table class="simple gv-tab gv-lanc">`
    + maiores.map(r => `<tr>
        <td>${fmtDataBR(r.date)}${r.aberta ? '<small>em aberto</small>' : ''}</td>
        <td>${escapeHtml_(r.contato || r.categoria)}
          ${r.descricao ? '<small>' + escapeHtml_(String(r.descricao).slice(0, 70)) + '</small>' : ''}</td>
        <td class="num">${F(val(r))}</td></tr>`).join('')
    + '</table>'
    + (abertas.length ? `<p class="gv-nota">Inclui ${abertas.length} lançamento(s) <b>em aberto</b>
        (${F(abertas.reduce((s, r) => s + val(r), 0))}), como o gráfico. Para ver só o que já
        mexeu no banco, use o filtro Situação da lista abaixo.</p>` : '')
    + (linhas.length > 15 ? `<p class="gv-nota">Mostrando os 15 maiores de ${linhas.length}.
        A lista de lançamentos abaixo tem todos, com busca.</p>` : '')
    + (!linhas.length ? '<p class="gv-nota">Nenhum lançamento.</p>' : '');
  return { corpo: corpo, total: total };
}

function abrirGavetaFluxo_(tipo, categoria, col) {
  if (!FX_DRILL) return;
  const filtra = (rows) => rows.filter(r => r.tipo === tipo && (!categoria || r.categoria === categoria));
  const tudo = corpoFluxo_(filtra(FX_DRILL.rows), !categoria);
  let mes = null;
  if (col != null && FX_DRILL.serie.length > 1 && FX_DRILL.serie[col]) {
    const b = FX_DRILL.serie[col];
    mes = corpoFluxo_(filtra(b.rows), !categoria);
    mes.label = b.label;
  }
  const titulo = categoria || (tipo === 'entrada' ? 'Entradas' : 'Saídas');
  mostrarGaveta_(titulo, 'caixa', tudo, mes, null);
}

const LIMITE_LINHAS_FLUXO = 300;

function desenharTabelaFluxo_(rows) {
  const busca = FLUXO_F.busca.trim().toLowerCase();
  const filtradas = rows.filter(r => {
    if (FLUXO_F.categoria && r.categoria !== FLUXO_F.categoria) return false;
    if (FLUXO_F.contato && r.contato !== FLUXO_F.contato) return false;
    if (FLUXO_F.tipo && r.tipo !== FLUXO_F.tipo) return false;
    if (FLUXO_F.situacao === 'paga' && !r.paga) return false;
    if (FLUXO_F.situacao === 'aberta' && !r.aberta) return false;
    if (busca) {
      const alvo = (r.contato + ' ' + r.categoria + ' ' + r.banco + ' ' + r.grupoDRE).toLowerCase();
      if (alvo.indexOf(busca) < 0) return false;
    }
    return true;
  });

  const totEnt = filtradas.filter(r => r.tipo === 'entrada').reduce((s, r) => s + r.valor, 0);
  const totSai = filtradas.filter(r => r.tipo === 'saida').reduce((s, r) => s + r.valor, 0);
  document.getElementById('fxResumo').innerHTML =
    '<span>' + filtradas.length + ' lançamento(s)</span>'
    + '<span class="val-in">entradas ' + fmtBRL(totEnt, 2) + '</span>'
    + '<span class="val-out">saídas ' + fmtBRL(totSai, 2) + '</span>'
    + '<span class="' + (totEnt - totSai >= 0 ? 'val-in' : 'val-out') + '">saldo ' + fmtBRL(totEnt - totSai, 2) + '</span>';

  const ordenadas = filtradas.slice().sort((a, b) => b.date - a.date);
  let html = '<tr><th>Data</th><th>Situação</th><th>Quem</th><th>Categoria</th><th>Grupo DRE</th><th>Conta</th><th>Valor</th></tr>';
  ordenadas.slice(0, LIMITE_LINHAS_FLUXO).forEach(r => {
    html += '<tr class="' + (r.aberta ? 'linha-aberta' : '') + '">'
      + '<td>' + fmtDataBR(r.date) + '</td>'
      + '<td>' + (r.aberta
          ? '<span class="pill pill-aberta">em aberto</span>'
          : '<span class="pill pill-paga">' + (r.tipo === 'entrada' ? 'recebida' : 'paga') + '</span>') + '</td>'
      + '<td>' + escapeHtml_(r.contato || '—') + '</td>'
      + '<td>' + escapeHtml_(r.categoria) + '</td>'
      + '<td>' + escapeHtml_(r.grupoDRE) + '</td>'
      + '<td>' + escapeHtml_(r.banco || '—') + '</td>'
      + '<td class="num ' + (r.tipo === 'entrada' ? 'val-in' : 'val-out') + '">'
        + (r.tipo === 'entrada' ? '' : '\u2212') + fmtBRL(r.valor, 2) + '</td>'
      + '</tr>';
  });
  if (ordenadas.length > LIMITE_LINHAS_FLUXO) {
    html += '<tr><td colspan="7" class="state-msg">Mostrando os ' + LIMITE_LINHAS_FLUXO
      + ' mais recentes de ' + ordenadas.length + '. Use os filtros pra reduzir.</td></tr>';
  }
  document.getElementById('tblFluxo').innerHTML = html;
}

/* ---------------- DRE ---------------- */

/*
 * FATURA DE CARTAO AINDA NAO RATEADA.
 *
 * A fatura de cartao entra no Bling como UM lancamento generico ("Cartao de
 * Credito") no vencimento, e o rateio por categoria e feito a mao depois - por
 * volta do dia 18, porque a fatura fechada e o extrato so existem depois do
 * vencimento. Nao e erro: e o calendario.
 *
 * O efeito na DRE e que, entre o vencimento e o rateio, o valor inteiro fica
 * numa categoria so (hoje "Compra de insumos e materia prima", que o mapa manda
 * para Estoque). Nesse intervalo a DRE do mes corrente mostra administrativo,
 * comercial e taxas MENORES do que sao, e o estoque maior. Em setembro/2026 sao
 * R$ 10.216,10 nessa situacao.
 *
 * O painel nao tem como ratear sozinho - so quem viu a fatura sabe o que e o
 * que. Mas pode dizer que esta assim, em vez de mostrar um numero calado.
 */
const RE_FATURA_CRUA = /cart[ãa]o de cr[ée]dito/i;

function faturaNaoRateada_(rows) {
  const linhas = (rows || []).filter(function (r) {
    // duas formas de reconhecer: o grupo proprio (jeito certo, desde 10/09/2026)
    // ou o texto do lancamento (jeito antigo, para o que ja esta gravado)
    return chaveGrupo_(r.grupoDRE) === chaveGrupo_('Cartão a ratear (ignorar na DRE)')
        || RE_FATURA_CRUA.test(String(r.descricao || ''));
  });
  if (!linhas.length) return null;
  const total = linhas.reduce(function (s, r) {
    return s + (r.tipo === 'entrada' ? r.valor : -r.valor);
  }, 0);
  const datas = linhas.map(function (r) { return r.date; }).sort(function (a, b) { return a - b; });
  return { n: linhas.length, total: total,
           de: datas[0], ate: datas[datas.length - 1] };
}


/* =========================== BALANCO PATRIMONIAL ===========================
 *
 * A DRE diz se o mes deu lucro. A DFC diz para onde o dinheiro foi. O balanco
 * diz o que a empresa E - e era o unico dos tres que nao existia aqui.
 *
 * POR QUE OS NUMEROS SAO DIGITADOS E NAO CALCULADOS: balanco e FOTOGRAFIA de
 * uma data, e as posicoes nao estao no Fluxo de Caixa. Saldo de conta vem do
 * extrato do banco (o Bling nao tem saldo, tem lancamento); saldo devedor de
 * emprestimo vem da ficha do Sicoob; imobilizado vem de nota de compra. Somar
 * lancamento nao produz saldo - foi exatamente por tentar isso que a carteira
 * Shopee aparecia com R$ 27.878 no Bling quando o extrato dizia R$ 977,01.
 *
 * PARA ATUALIZAR: troque os numeros de BALANCO_ e a data em BALANCO_.data.
 * Cada linha tem a fonte escrita ao lado de proposito: numero de balanco sem
 * fonte nao se confere depois.
 */
const BALANCO_ = {
  data: '31/08/2026',
  ativo: {
    'Caixa e equivalentes': [
      ['Sicoob conta corrente', 4748.28, 'extrato — sem os 2.000 de cheque especial, que é limite e não ativo'],
      ['Nubank',                1846.15, 'OFX, saldo datado (LEDGERBAL)'],
      ['Carteira Shopee',        977.01, 'extrato da Shopee, coluna saldo_depois — no Bling aparece 27.878, errado'],
      ['Mercado Pago',             0.00, 'extrato, 373 movimentos reconstruídos — no Bling aparece +21 mil, errado'],
      ['Pagar.me',                 0.00, 'a Pagar.me esvazia a conta a cada repasse, não acumula']
    ],
    'Estoque': [
      ['Peça acabada',         13851.97, '839 peças pela ficha técnica'],
      ['Em produção',           7130.43, '1.358 peças, tecido e corte já gastos'],
      /* CORRIGIDO em 22/09/2026, de R$ 5.032,80 para R$ 2.152,80.
         Estava a R$ 6,99/m, e o cetim comum custa R$ 2,99/m - confirmado pela
         nota 16993 do Bras (1.016 m a 2,99) e pela Karolyne.
         A prova de que os R$ 6,99 eram o erro, e nao o preco: peca acabada e em
         producao sao valorizadas PELA FICHA TECNICA, que ja usa 2,99. Só esta
         linha discordava do resto do proprio estoque.
         Estoque se carrega a CUSTO, e o custo e 2,99. */
      ['Tecido em rolo',        2152.80, '720 m de cetim comum a R$ 2,99/m (nota 16993)'],
      ['Linhas e aviamentos',   2864.55, '333 unidades contadas em 12/09'],
      ['Fechos Carmóvel',        645.86, '80 unidades da NF 3986']
    ],
    'Imobilizado': [
      ['Máquinas e equipamentos', 12143.09, 'costura, corte, prensas — custo 23.980, já depreciado. Inclui duas aquisições novas, ainda sem depreciação acumulada: bordadeira Janome Memory Craft 500 (R$ 5.340,00, em 22/10/2026) e máquina de corte Zoje ZJ100 4" 110V 250W (R$ 690,00, em 21/10/2026). NÃO inclui a bordadeira Brother, a reta Singer, a overlock, a Cameo 1 nem o filtro: foram ganhadas, custo zero'],
      ['Informática',             4004.00, 'notebooks e impressoras — custo 10.400, já depreciado'],
      ['(depreciação acumulada)',     0.0, 'custo total 34.380, sendo 18.233 já depreciados — os valores acima já são líquidos']
    ],
    /* PISO, nao saldo exato - e a diferenca importa. O Bling guarda a situacao
       de HOJE: conta que estava aberta em 31/08 e foi recebida em setembro
       aparece baixada agora e NAO entra aqui. O exato exigiria a data de cada
       baixa, que mora no bordero. Entao isto e "venceu ate 31/08 e continua em
       aberto", que e um minimo. */
    'Contas a receber': [
      ['Vencido e não recebido', 1296.28, '2 contas em aberto com vencimento até 31/08 — PISO: o que foi recebido em setembro não aparece mais como aberto'],
      ['(ficha da CLA)', 0.00, 'FALTA — a última ficha do private label ainda não foi cobrada']
    ]
  },
  passivo: {
    'Empréstimos bancários': [
      ['Sicoob 4376284', 67701.11, 'SAC, 1,75% a.m., até 07/2030 — saldo da ficha em 08/09'],
      ['Sicoob 3397194',  5111.79, 'Price, 2,10% a.m., até 12/2027 — saldo da ficha em 08/09']
    ],
    'Dívida tributária': [
      ['Parcelamento do Simples', 27076.56, '56 de 60 parcelas de R$ 483,51 — adesão 04/05/2026'],
      ['Parcelamento do ICMS',      521.27, 'última das 6 parcelas, vence 30/09'],
      ['DAS de julho em aberto',   4580.21, 'guia 07.20.26239.9819789-5, venceu 31/08']
    ],
    'Contas a pagar e cartões': [
      /* As 3 faturas de setembro. Vencem em setembro, mas a COMPRA e de agosto:
         obrigacao existente em 31/08. Estao em "Cartao a ratear", nao entram em
         nenhuma outra linha deste balanco - sem risco de dobra. */
      ['Faturas de cartão (compra de agosto)', 10216.10, 'Nubank 1.409,25 + 4.953,38 + Sicoob 3.853,47 — vencem em setembro, compra de agosto'],
      /* CONFERIDO em 14/09/2026, e a conferencia cortou o numero pela metade.
         A medicao bruta deu R$ 34.782,74 em 47 contas vencidas e abertas. Pedi
         a quebra por categoria antes de usar, e duas coisas sairam:

           -17.707,59  21 contas em "Transferencias": saque Shopee -> Nubank,
                       o par EM ABERTO que o script antigo (SAQPAG-) deixou
                       enquanto o espelho v2 ja lancou e baixou o saque de
                       verdade. Transferencia entre contas proprias nao e
                       passivo em nenhuma hipotese, e estas nem existem.
            -4.580,21  DAS de julho, que ja esta em Divida tributaria acima.
           =12.494,94  passivo real

         Conferido tambem o que eu temia e nao aconteceu: NENHUMA parcela do
         Sicoob esta entre as 47, entao nao ha dobra com os R$ 72.812,90 lidos
         da ficha grafica; e os dois parcelamentos tributarios ficaram fora,
         porque vencem depois de 31/08.

         A licao: passivo medido por "conta em aberto" carrega lixo de
         integracao. Sem a quebra por categoria eu teria posto R$ 17,7 mil de
         transferencia fantasma no balanco - e escrito na tela que a empresa
         devia isso. */
      ['Vencido e não pago', 12494.94, '47 contas vencidas e abertas (34.782,74) menos 17.707,59 de saque Shopee→Nubank em aberto (transferência, não dívida) e menos o DAS de julho já contado acima']
    ]
  }
};

/*
 * O RAZONETE DO BALANCO: ativo de um lado, passivo e patrimonio do outro.
 *
 * POR QUE desenhar isso alem da tabela de contas: a tabela responde "quanto
 * tem de cada coisa" e esconde a identidade que da nome ao demonstrativo -
 * ATIVO = PASSIVO + PATRIMONIO LIQUIDO. No formato de T a identidade fica
 * visivel, e com ela o fato desconfortavel: os dois lados so fecham porque o
 * patrimonio liquido e NEGATIVO. Quem le a tabela ve um numero ruim; quem le o
 * T entende que o numero ruim e o que sustenta a conta.
 *
 * E o formato em que contador brasileiro le balanco, entao serve tambem para
 * mostrar a terceiro sem traducao.
 */
function razonete_(ativoGrupos, passivoGrupos, ativo, passivo, pl) {
  const F = (v) => fmtBRL(v, 2);
  const soma = (g) => g.reduce((s, x) => s + x[1], 0);
  const lado = (grupos) => Object.keys(grupos)
    .map((g) => ({ nome: g, valor: soma(grupos[g]) }))
    .filter((x) => x.valor !== 0);

  const esq = lado(ativoGrupos);
  const dir = lado(passivoGrupos);
  /* O patrimonio liquido e uma linha do lado DIREITO, nao um resultado no pe da
     pagina. E ai que ele pertence: capital proprio financia ativo do mesmo jeito
     que divida financia. Negativo, ele aparece subtraindo - que e exatamente o
     que significa. */
  dir.push({ nome: 'Patrimônio líquido', valor: pl, pl: true });

  const linhas = Math.max(esq.length, dir.length);
  let corpo = '';
  for (let i = 0; i < linhas; i++) {
    const e = esq[i], d = dir[i];
    corpo += '<tr>'
      + '<td>' + (e ? escapeHtml_(e.nome) : '') + '</td>'
      + '<td class="num">' + (e ? F(e.valor) : '') + '</td>'
      + '<td class="rz-meio">' + (d ? escapeHtml_(d.nome) : '') + '</td>'
      + '<td class="num' + (d && d.pl ? (d.valor < 0 ? ' val-out' : ' val-in') : '') + '">'
      + (d ? F(d.valor) : '') + '</td></tr>';
  }

  return `<div class="panel">
    <h3>O balanço em razonete</h3>
    <div class="sub">O mesmo balanço no formato de T, que é como contador lê. Serve
      para uma coisa que a tabela acima não mostra: <b>os dois lados fecham no mesmo
      número</b>. E só fecham porque o patrimônio líquido é negativo — ou seja, a
      dívida financia não só o ativo, mas também o prejuízo acumulado.</div>
    <div style="overflow-x:auto;"><table class="simple razonete">
      <thead><tr>
        <th colspan="2">ATIVO <small>o que a empresa tem</small></th>
        <th colspan="2" class="rz-meio">PASSIVO + PATRIMÔNIO <small>de quem é</small></th>
      </tr></thead>
      <tbody>${corpo}</tbody>
      <tfoot><tr>
        <th>TOTAL</th><th class="num">${F(ativo)}</th>
        <th class="rz-meio">TOTAL</th><th class="num">${F(passivo + pl)}</th>
      </tr></tfoot>
    </table></div>
    <div class="sub" style="margin-top:.7rem;">Leitura em uma linha: de cada
      <b>R$ 1,00</b> de ativo, <b>${F(passivo / ativo)}</b> é
      de terceiros. O que passa de R$ 1,00 é o que a empresa deve além de tudo o que
      possui.</div>
  </div>`;
}

function renderBalanco(el) {
  const F = (v) => fmtBRL(v, 2);
  let ativo = 0, passivo = 0;
  const bloco_ = (titulo, grupos, acumula) => {
    let h = '<tr class="dre-secao"><th colspan="3">' + titulo + '</th></tr>';
    Object.keys(grupos).forEach((g) => {
      let sub = 0;
      let linhas = '';
      grupos[g].forEach(([rot, v, fonte]) => {
        sub += v;
        const falta = /^\(/.test(rot);
        linhas += '<tr><th>&nbsp;&nbsp;' + escapeHtml_(rot) + '</th>'
          + '<td class="num">' + (falta && !v ? '&mdash;' : F(v)) + '</td>'
          + '<td class="bal-fonte' + (falta ? ' bal-falta' : '') + '">'
          + escapeHtml_(fonte) + '</td></tr>';
      });
      acumula(sub);
      h += '<tr class="dre-subtotal"><th>' + escapeHtml_(g) + '</th>'
        + '<td class="num">' + F(sub) + '</td><td></td></tr>' + linhas;
    });
    return h;
  };
  const corpoAtivo = bloco_('ATIVO', BALANCO_.ativo, (v) => { ativo += v; });
  const corpoPassivo = bloco_('PASSIVO', BALANCO_.passivo, (v) => { passivo += v; });
  const pl = ativo - passivo;
  const razao = passivo / ativo;
  const trib = 27076.56 + 521.27 + 4580.21;

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Balanço Patrimonial</h2>
      <div class="section-desc">O que a empresa <b>é</b> em <b>${BALANCO_.data}</b> — de um lado o que ela tem, do outro o que ela deve. A DRE diz se o mês rendeu; a DFC, para onde o dinheiro foi; este diz se sobra patrimônio.</div>
    </div>
    <p class="dre-nota">Posições de <b>${BALANCO_.data}</b>, lidas de extrato, ficha de
      empréstimo e nota de compra — não somadas de lançamento. O Bling não guarda
      saldo, guarda movimento: as carteiras da Shopee e do Mercado Pago aparecem
      lá com <b>R$ 27,9 mil e R$ 21 mil acima do real</b>, e aqui está o extrato.
      Para atualizar, troque <code>BALANCO_</code> no app.js.</p>
    <p class="dre-nota" style="color:var(--brick);"><b>Contas a pagar e a receber são
      PISO, não saldo exato.</b> O Bling guarda a situação de hoje: conta que estava
      aberta em 31/08 e foi quitada em setembro já aparece baixada e não entra na soma.
      O saldo exato da data exige a data de cada baixa, que fica no borderô. Os dois
      lados estão subestimados, e o de pagar mais que o de receber.</p>

    <div class="kpi-grid" style="margin-bottom:18px;">
      <div class="kpi"><div class="kpi-label">Ativo</div>
        <div class="kpi-value">${F(ativo)}</div>
        <div class="kpi-foot">caixa, estoque e imobilizado</div></div>
      <div class="kpi"><div class="kpi-label">Passivo</div>
        <div class="kpi-value val-out">${F(passivo)}</div>
        <div class="kpi-foot">${Math.round(100 * trib / passivo)}% é dívida tributária</div></div>
      <div class="kpi"><div class="kpi-label">Patrimônio líquido</div>
        <div class="kpi-value ${pl < 0 ? 'val-out' : 'val-in'}">${F(pl)}</div>
        <div class="kpi-foot">dívida ÷ ativo = ${razao.toFixed(1)}x</div></div>
    </div>

    <table class="dre simple">
      <thead><tr><th>conta</th><th class="num">valor</th><th>de onde vem</th></tr></thead>
      <tbody>
        ${corpoAtivo}
        <tr class="dre-subtotal"><th>TOTAL DO ATIVO</th><td class="num">${F(ativo)}</td><td></td></tr>
        ${corpoPassivo}
        <tr class="dre-subtotal"><th>TOTAL DO PASSIVO</th><td class="num">${F(passivo)}</td><td></td></tr>
        <tr class="dre-resultado"><th>PATRIMÔNIO LÍQUIDO</th>
          <td class="num ${pl < 0 ? 'val-out' : 'val-in'}">${F(pl)}</td>
          <td class="bal-fonte">${pl < 0 ? 'a empresa deve mais do que tem' : 'sobra patrimônio'}</td></tr>
      </tbody>
    </table>

    ${razonete_(BALANCO_.ativo, BALANCO_.passivo, ativo, passivo, pl)}

    <div class="bal-leitura">
      <h3>A conta que junta os três demonstrativos</h3>
      <p>O EBITDA de jan a ago é <b>+R$ 12.482</b>, ou <b>R$ 1.560 por mês</b> — a
        operação se paga. O serviço da dívida é <b>R$ 4.677 por mês</b>: três vezes
        isso. A dívida de ${F(passivo)} levaria <b>${Math.round(passivo / 1560)} meses
        de EBITDA</b> para ser quitada, e isso supondo que o resultado financeiro não
        existisse — que é justamente o problema.</p>
      <p>Por isso a estratégia começa aqui e não na DRE: <b>prazo e taxa da dívida</b>,
        e decidir o que fazer com os ${F(BALANCO_.ativo['Estoque'].reduce((s, x) => s + x[1], 0))}
        de estoque, que é o maior ativo da empresa e não paga parcela.</p>
      <p><b>E não conte com o maquinário.</b> São
        ${F(BALANCO_.ativo['Imobilizado'].reduce((s, x) => s + x[1], 0))} de valor
        contábil, e a empresa produz com <b>sete equipamentos que valem zero aqui</b>
        porque foram ganhados — a bordadeira Brother inclusive. O parque de máquinas
        é maior do que esta linha, mas o que se poderia vender é menor do que a
        operação sugere.</p>
      <p class="bal-falta"><b>As duas linhas que faltavam não se cancelaram.</b> Eu
        esperava que contas a receber e contas a pagar tivessem tamanho parecido e o
        patrimônio líquido ficasse onde estava. Medido em 14/09/2026: a receber
        <b>R$ 1.296</b>, a pagar <b>R$ 22.711</b> — 17 para 1. O patrimônio líquido
        saiu de <b>−R$ 56.558</b> para <b>−R$ 79.192</b>.</p>
      <p class="bal-falta">E o formato dessa dívida é diferente do resto: dos
        R$ 22.711, <b>R$ 12.495 são conta que já venceu e não foi paga</b> e
        R$ 10.216 são fatura de cartão de compra de agosto. Não é financiamento com
        prazo e taxa, como o Sicoob; é fornecedor esperando. Não se renegocia em
        planilha, se renegocia por telefone, e vence antes de qualquer plano.</p>
      <p class="bal-falta">A primeira medição desse passivo deu <b>R$ 34.782,74</b>, e
        conferir a composição cortou <b>R$ 17.707,59</b>: eram 21 saques
        Shopee→Nubank em aberto, transferência entre contas próprias que a
        integração antiga deixou pendurada. Passivo medido por "conta em aberto"
        carrega lixo de integração — sem a quebra por categoria, este balanço estaria
        afirmando uma dívida que não existe.</p>
    </div>
  `;
}

function renderDre(el, rows) {
  const temVendas = (VENDAS_ROWS || []).length > 0;
  const competencia = true;   // ver o comentario em DRE_REGIME

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">DRE</h2>
      <div class="section-desc">Tudo pela <b>data do fato</b> — receita e despesa entram no mês em que aconteceram, mesmo que o dinheiro tenha andado em outro. É o regime que responde <b>quanto o mês rendeu</b>.</div>
    </div>
    ${renderFiltroBar_()}
    ${avisoJanela_()}
    <p class="dre-nota">Sempre por <b>competência</b>: cada valor entra no mês em
      que o fato aconteceu, não no mês em que o dinheiro andou. Quanto o caixa
      mexeu está na <b>DFC</b>, logo abaixo.</p>
    <div id="avisoFatura"></div>
    <div id="dreCorpo"></div>
  `;
  ligarFiltroBar_(el);

  /* ver faturaNaoRateada_: entre o vencimento e o rateio manual (~dia 18) a
     fatura inteira fica numa categoria so, e a DRE do mes corrente subestima
     administrativo, comercial e taxas. */
  const fatura = faturaNaoRateada_(rows);
  if (fatura) {
    el.querySelector('#avisoFatura').innerHTML =
      '<div class="alerta warn"><b>Fatura de cartão ainda não rateada.</b> '
      + fatura.n + ' lançamento(s) de <b>' + fmtBRL(Math.abs(fatura.total), 2)
      + '</b> entraram como "Cartão de Crédito" em uma única categoria, vencendo entre '
      + fmtDataBR(fatura.de) + ' e ' + fmtDataBR(fatura.ate) + '. '
      + 'O rateio por categoria é feito à mão depois do vencimento, quando a fatura fecha. '
      + 'Até lá, este valor está todo em compra de insumos: as linhas de '
      + 'administrativo, comercial e taxas deste período estão menores do que serão, '
      + 'e o estoque maior.</div>';
  }

  const corpo = el.querySelector('#dreCorpo');

  /*
   * COMPETÊNCIA vs CAIXA (07/09/2026).
   *
   * Até aqui o botão "Competência" trocava só a RECEITA (pela data do pedido)
   * e deixava despesa e CMV pelo caixa - meio termo que confunde mais do que
   * ajuda: o mês mostrava a venda de julho contra a despesa paga em julho,
   * que é de junho.
   *
   * Agora o regime vale para a DRE inteira, usando a coluna `competencia` que
   * o sync já gravava e o painel ignorava. Refiltra do conjunto completo
   * (FLUXO_ROWS), porque `rows` chegou aqui filtrado pela data de CAIXA - usar
   * ele deixaria de fora justamente a conta cuja competência é deste mês mas
   * o pagamento é de outro.
   *
   * A DFC continua sempre por caixa: ela existe para dizer quanto dinheiro
   * entrou e saiu, e isso não tem versão por competência.
   */
  if (competencia) {
    /* Competência inclui o que AINDA NÃO FOI PAGO — é o ponto inteiro do
       regime. Exigir `r.paga` aqui deixava de fora, em agosto/2026, os
       R$ 4.580,21 de imposto sobre vendas que estavam em aberto: a linha de
       deduções aparecia como R$ 2.937 quando o fato gerador do mês era
       R$ 7.518. Cancelada continua fora, essa não aconteceu mesmo. */
    const rowsComp = (FLUXO_ROWS || [])
      .filter(r => !r.cancelada && r.dateComp >= FILTER.start && r.dateComp <= FILTER.end);
    renderDreCaixa_(corpo, rowsComp, true);
    renderDreCompetenciaVendas_(corpo);
  } else {
    renderDreCaixa_(corpo, rows, false);
  }

  const caixa = document.createElement('div');
  corpo.appendChild(caixa);
  renderDfc_(caixa, rows);
}

/*
 * DFC - para onde o dinheiro foi (07/09/2026).
 *
 * A DRE responde "o negócio deu lucro?". A DFC responde "por que o saldo
 * mexeu isso?" - e as duas quase nunca dão o mesmo número, porque o caixa
 * carrega coisas que a DRE ignora de propósito: retirada de sócio,
 * empréstimo, compra de máquina, transferência entre contas.
 *
 * A separação dentro do "Não Operacional" é feita pela CATEGORIA, porque o
 * grupo joga tudo num balde só. Transferência entre contas próprias fica
 * numa linha à parte e NÃO entra na variação: o dinheiro sai de um portador
 * e entra em outro, o caixa total não muda. Se ela aparecer com valor
 * diferente de zero, é sinal de que só uma perna da transferência está
 * lançada - vale investigar, e por isso a linha aparece mesmo zerada.
 */
/*
 * De que linha da DFC cada grupo da DRE faz parte.
 *
 * "(ignorar na DRE)" e instrucao para a DRE, NAO para a DFC. A DRE ignora
 * essas linhas por bons motivos - a receita passou a vir de _Receita_Pedidos,
 * pela data do pedido, e contar tambem o lancamento do Bling duplicaria a
 * venda. Mas o dinheiro entrou no banco de verdade, e a DFC existe justamente
 * para dizer o que mexeu no caixa.
 *
 * Sem este mapa, tres coisas grandes caiam caladas em "Outros" ou sumiam:
 *   - a receita recebida (o grupo virou "Venda ja contada pelo pedido
 *     (ignorar na DRE)"), que fez "Recebi no periodo (caixa)" mostrar R$ 0 num mes com
 *     R$ 56.860 de venda, e deixou a DFC sem linha de recebimento;
 *   - "Despesas Variaveis de Venda", que nem estava previsto aqui - R$ 14.676
 *     de taxa de marketplace e frete em agosto/2026;
 *   - a compra de tecido e aviamento ("Estoque"), R$ 16.815 no mesmo mes.
 *
 * Compra de estoque fica em OPERACIONAL, nao em investimento: materia prima
 * nao e imobilizado, o dinheiro dela e giro.
 */
const DFC_POR_GRUPO = {
  'Receita Bruta':                          'receb',
  'Venda já contada pelo pedido (ignorar na DRE)':   'receb',
  'Deduções da Receita':                    'deducoes',
  'Desconto de vitrine (ignorar na DRE)':   'desconto',
  'CMV':                                    'fornec',
  'Estoque (ignorar na DRE)':               'estoque',
  'Despesas Variáveis de Venda':            'variaveis',
  'Despesas com Pessoal':                   'pessoal',
  'Despesas Administrativas':               'admin',
  'Despesas Comerciais':                    'comercial',
  'Impostos sobre o Lucro':                 'impostos',
  'Resultado Financeiro':                   'financeiro',
  // divisao de lucro com o dono da marca dos fechos. No CAIXA e saida
  // operacional como qualquer outra - o tratamento especial dela e so na DRE,
  // onde fica abaixo do EBITDA.
  'Participação de Parceiros':              'admin',
  // amortização é saída de financiamento: paga dívida, não custeia a operação
  'Amortização de Dívida (ignorar na DRE)': 'financeiro',
  // imposto pago é saída operacional no caixa, mesmo estando fora da DRE
  'Imposto pago (ignorar na DRE)':          'impostos'
};

/* Grupos que sao dinheiro de VENDA entrando no caixa. Usado tambem pelo
   comparativo Caixa x Competencia, que sem isso responde sempre R$ 0. */
const GRUPOS_RECEBIMENTO_ = ['Receita Bruta', 'Venda já contada pelo pedido (ignorar na DRE)'];

let DFC_POR_GRUPO_CANON = null;   // lazy: comparacao sem acento e sem caixa
function dfcChaveDoGrupo_(g) {
  if (!DFC_POR_GRUPO_CANON) {
    DFC_POR_GRUPO_CANON = {};
    Object.keys(DFC_POR_GRUPO).forEach(k => { DFC_POR_GRUPO_CANON[chaveGrupo_(k)] = DFC_POR_GRUPO[k]; });
  }
  return DFC_POR_GRUPO_CANON[chaveGrupo_(g)] || null;
}

const DFC_REGRAS = [
  { chave: 'transf',      teste: /transfer/i },
  { chave: 'emprestimo',  teste: /empr[ée]stimo|financiamento/i },
  { chave: 'retirada',    teste: /retirada|pr[óo]-?labore|s[óo]cio|compra pessoal/i },
  { chave: 'investimento',teste: /m[áa]quina|equipamento|imobilizado|m[óo]vel/i },
  // Antecipacao de recebivel e operação de FINANCIAMENTO no caixa: entra
  // dinheiro hoje contra recebivel de amanha, igual amortizacao de divida (que
  // ja cai em 'financeiro' pelo grupo). Sem esta regra a categoria
  // "Antecipação Shopee a compensar" cai no fallback 'outros', porque o grupo
  // dela ("Não Operacional (ignorar na DRE)") NAO tem entrada em
  // DFC_POR_GRUPO - e R$ 5.330,28 de setembro apareceriam como "outros" sem
  // nome no DFC, que e o balde que ninguem investiga.
  { chave: 'financeiro',  teste: /antecipa/i }
];

function renderDfc_(el, rows) {
  if (!rows.length) { el.innerHTML = ''; return; }

  const serie = serieTemporal_(rows, FILTER.start, FILTER.end);
  const val = (r) => (r.tipo === 'entrada' ? 1 : -1) * r.valor;

  // classifica cada lançamento numa atividade da DFC
  const classificar = (r) => {
    const porGrupo = dfcChaveDoGrupo_(r.grupoDRE);
    if (porGrupo) return porGrupo;
    // sem grupo conhecido, decide pela categoria (transferencia, socio, etc.)
    const cat = r.categoria || '';
    for (const regra of DFC_REGRAS) if (regra.teste.test(cat)) return regra.chave;
    return 'outros';
  };

  const somaPorColuna = (chave) => serie.map(b =>
    b.rows.reduce((s, r) => s + (classificar(r) === chave ? val(r) : 0), 0));
  const tot = (v) => v.reduce((a, b) => a + b, 0);

  const LINHAS = [
    { s: 'ATIVIDADES OPERACIONAIS' },
    { k: 'receb',     n: 'Recebimento de vendas' },
    { k: 'deducoes',  n: 'Impostos sobre vendas, devoluções e descontos' },
    { k: 'desconto',  n: 'Descontos de vitrine' },
    { k: 'variaveis', n: 'Taxas de marketplace e frete' },
    { k: 'fornec',    n: 'Fornecedores, tecido e facção' },
    { k: 'estoque',   n: 'Compra de estoque (tecido e aviamento)' },
    { k: 'pessoal',   n: 'Pessoal' },
    { k: 'admin',     n: 'Administrativas' },
    { k: 'comercial', n: 'Comerciais' },
    { k: 'impostos',  n: 'Impostos' },
    { k: 'outros',    n: 'Outros' },
    { sub: 'Caixa gerado pela operação',
      soma: ['receb','deducoes','desconto','variaveis','fornec','estoque','pessoal','admin','comercial','impostos','outros'] },

    { s: 'INVESTIMENTO' },
    { k: 'investimento', n: 'Máquinas e equipamentos' },

    { s: 'FINANCIAMENTO' },
    { k: 'financeiro',  n: 'Juros, tarifas e antecipação' },
    { k: 'emprestimo',  n: 'Empréstimos' },
    { k: 'retirada',    n: 'Retiradas dos sócios' },
    { sub: 'Caixa de investimento e financiamento',
      soma: ['investimento','financeiro','emprestimo','retirada'] },

    { res: 'VARIAÇÃO DE CAIXA NO PERÍODO',
      soma: ['receb','deducoes','desconto','variaveis','fornec','estoque','pessoal','admin','comercial','impostos','outros',
             'investimento','financeiro','emprestimo','retirada'] }
  ];

  let html = '<tr><th>Movimento</th>' + serie.map(b => `<th>${b.label}</th>`).join('') + '<th>Total</th></tr>';
  LINHAS.forEach(l => {
    if (l.s) { html += `<tr class="dre-secao"><th colspan="${serie.length + 2}">${l.s}</th></tr>`; return; }
    const vals = l.k ? somaPorColuna(l.k)
                     : serie.map((_, i) => l.soma.reduce((s, k) => s + somaPorColuna(k)[i], 0));
    const total = tot(vals);
    if (l.k && total === 0 && !vals.some(v => v !== 0)) return;
    const cls = (l.res ? 'dre-resultado' : l.sub ? 'dre-subtotal' : '') + ' dre-abre';
    const nome = l.k ? `<td>${l.n}</td>` : `<th>${l.sub || l.res}</th>`;
    const cel = l.k ? `<td class="num"><b>${fmtBRL(total, 2)}</b></td>`
                    : `<th class="num ${total < 0 ? 'val-out' : 'val-in'}">${fmtBRL(total, 2)}</th>`;
    html += `<tr class="${cls}" data-linha="${LINHAS.indexOf(l)}" title="Clique para ver o que tem dentro">${nome}`
      + vals.map(v => `<td class="num">${fmtBRL(v, 2)}</td>`).join('') + cel + '</tr>';
  });

  const transf = somaPorColuna('transf');
  const totTransf = tot(transf);
  const variacao = tot(serie.map((_, i) =>
    ['receb','deducoes','desconto','variaveis','fornec','estoque','pessoal','admin','comercial','impostos','outros',
     'investimento','financeiro','emprestimo','retirada'].reduce((s, k) => s + somaPorColuna(k)[i], 0)));

  const nota = Math.abs(totTransf) < 0.01
    ? 'Transferências entre contas somam zero no período, como esperado — cada saída teve sua entrada.'
    : `<b>Atenção:</b> transferências entre contas somam ${fmtBRL(totTransf, 2)} em vez de zero.
       Isso significa que alguma transferência está com só uma perna lançada.`;

  /* "Outros" e o balde de quem nao casou com nenhum grupo nem com nenhuma
     regra de categoria. Balde grande nao e categoria residual, e classificacao
     faltando - foi assim que a receita recebida ficou escondida ali por dois
     dias sem ninguem ver. Acima de 10% do movimento, a tela avisa. */
  const movimento = tot(somaPorColuna('receb').map(Math.abs))
    + ['deducoes','desconto','variaveis','fornec','estoque','pessoal','admin','comercial',
       'impostos','outros','investimento','financeiro','emprestimo','retirada']
      .reduce((soma, k) => soma + tot(somaPorColuna(k).map(Math.abs)), 0);
  const emOutros = Math.abs(tot(somaPorColuna('outros')));
  const notaOutros = (movimento > 0 && emOutros / movimento > 0.10)
    ? `<br><b>Olho aqui:</b> ${fmtBRL(emOutros, 2)} caíram em "Outros"
       (${fmtPctSimples_(emOutros / movimento)} do movimento do período). Isso é grupo
       ou categoria faltando no <code>_DRE_Mapa</code>, não uma sobra natural — enquanto
       estiver ali, o dinheiro aparece no total mas não se explica.`
    : '';

  el.innerHTML = `<div class="panel"><h3>DFC — para onde o dinheiro foi</h3>
    <div class="sub">A DRE diz se o negócio deu lucro. A DFC diz por que o saldo mexeu:
    ela inclui o que a DRE ignora de propósito (retirada, empréstimo, compra de máquina).</div>
    <div style="overflow-x:auto;"><table class="simple dre" id="tblDfc"></table></div>
    <div class="sub" style="margin-top:.6rem;">
      No período o caixa ${variacao >= 0 ? 'cresceu' : 'encolheu'}
      <b>${fmtBRL(Math.abs(variacao), 2)}</b>. ${nota}${notaOutros}</div></div>`;
  document.getElementById('tblDfc').innerHTML = html;

  /* GAVETA DA DFC (07/10/2026), igual a da DRE: celula de mes abre aquele mes
     em cima e o acumulado embaixo; nome e Total abrem o periodo. */
  fecharGaveta_();
  DFC_DRILL = { serie: serie, rows: rows, classificar: classificar, val: val, LINHAS: LINHAS };
  document.querySelectorAll('#tblDfc tr.dre-abre').forEach(function (tr) {
    tr.addEventListener('click', function (ev) {
      const cel = ev.target.closest('td, th');
      const idx = cel ? cel.cellIndex : 0;
      const col = (idx >= 1 && idx <= serie.length) ? idx - 1 : null;
      abrirGavetaDfc_(LINHAS[Number(tr.dataset.linha)], col);
    });
  });
}

let DFC_DRILL = null;

/* O que tem dentro de uma linha da DFC, num conjunto de lancamentos (o mes ou
   o periodo). Linha simples: categorias e maiores lancamentos. Subtotal e
   variacao: as linhas que somam nele. */
function corpoDfc_(linha, rows) {
  const F = (v) => fmtBRL(v, 2);
  const D = DFC_DRILL;
  const nomeDe = (k) => { const l = D.LINHAS.find(x => x.k === k); return l ? l.n : k; };
  if (linha.k) {
    const linhas = rows.filter(r => D.classificar(r) === linha.k);
    const total = linhas.reduce((s, r) => s + D.val(r), 0);
    const porCat = {};
    linhas.forEach(function (r) { porCat[r.categoria] = (porCat[r.categoria] || 0) + D.val(r); });
    const cats = Object.keys(porCat).sort((x, y) => Math.abs(porCat[y]) - Math.abs(porCat[x]));
    const maiores = linhas.slice().sort((x, y) => y.valor - x.valor).slice(0, 15);
    const corpo = `<h4>Por categoria <small>${cats.length} categoria(s)</small></h4>
      <table class="simple gv-tab">`
      + catLinhasExpansiveis_(cats, porCat, total, (c) => linhas.filter(r => String(r.categoria) === c),
          (r) => r.date, D.val)
      + `</table>
      <h4>Os maiores lançamentos <small>${linhas.length} no total</small></h4>
      <table class="simple gv-tab gv-lanc">`
      + maiores.map(r => `<tr>
          <td>${fmtDataBR(r.date)}</td>
          <td>${escapeHtml_(r.contato || r.categoria)}
            ${r.descricao ? '<small>' + escapeHtml_(String(r.descricao).slice(0, 70)) + '</small>' : ''}</td>
          <td class="num">${F(D.val(r))}</td></tr>`).join('')
      + '</table>'
      + (linhas.length > 15 ? `<p class="gv-nota">Mostrando os 15 maiores de ${linhas.length}.
          A aba <b>Fluxo de Caixa</b> tem todos, com busca.</p>` : '')
      + (!linhas.length ? '<p class="gv-nota">Nenhum lançamento nesta linha.</p>' : '');
    return { corpo: corpo, total: total };
  }
  const partes = linha.soma.map(k => ({ k: k,
    v: rows.reduce((s, r) => s + (D.classificar(r) === k ? D.val(r) : 0), 0) }));
  const total = partes.reduce((s, x) => s + x.v, 0);
  const corpo = `<p class="gv-nota">Não é uma conta, é uma <b>soma</b>. Estas são as linhas
    que entram nela — clique em qualquer uma delas na tabela para abrir por dentro.</p>
    <table class="simple gv-tab">`
    + partes.filter(x => x.v !== 0).map(x => `<tr><td>${escapeHtml_(nomeDe(x.k))}</td>
        <td class="num">${F(x.v)}</td></tr>`).join('')
    + `</table>`;
  return { corpo: corpo, total: total };
}

function abrirGavetaDfc_(linha, col) {
  if (!DFC_DRILL || !linha) return;
  const tudo = corpoDfc_(linha, DFC_DRILL.rows);
  let mes = null;
  if (col != null && DFC_DRILL.serie.length > 1 && DFC_DRILL.serie[col]) {
    const b = DFC_DRILL.serie[col];
    mes = corpoDfc_(linha, b.rows);
    mes.label = b.label;
  }
  mostrarGaveta_(linha.n || linha.sub || linha.res, 'caixa', tudo, mes, null);
}

/*
 * ESTRUTURA DA DRE (reescrita em 07/09/2026).
 *
 * Antes isto era `[...new Set(rows.map(r => r.grupoDRE))]`: a tela listava os
 * grupos na ordem em que apareciam nos dados e parava aí. Sem subtotal, sem
 * resultado, e com "Não Operacional (ignorar na DRE)" somado no meio como se
 * fosse despesa - o próprio nome mandava ignorar. Para saber se o mês deu
 * lucro, era preciso somar de cabeça.
 *
 * Agora a ordem é contábil e fixa, com os subtotais que fazem a DRE ser
 * legível: Receita Líquida, Lucro Bruto, Resultado Operacional e o Resultado
 * Líquido no fim.
 *
 * SINAL: no fluxo, entrada é positiva e saída é negativa, então cada subtotal
 * é uma SOMA simples dos grupos que o compõem - não subtrair de novo, senão o
 * sinal inverte.
 */
/*
 * Estrutura revisada em 08/09/2026. Duas mudanças, as duas para o mesmo fim:
 * fazer a MARGEM DE CONTRIBUIÇÃO existir.
 *
 * 1. "Despesas Variáveis de Venda" é grupo novo. Taxa de marketplace e frete
 *    saíram das deduções da receita, onde não são dedução nenhuma: taxa de
 *    canal é custo de vender, some abaixo do lucro bruto. Em agosto/2026 a
 *    linha de deduções chegava a 64% da receita por causa disso somado ao
 *    desconto de vitrine — número que não existe em varejo nenhum.
 *
 * 2. "Resultado Operacional" virou EBITDA, que é o nome do que ele calcula.
 *
 * A margem de contribuição é o número que decide preço, desconto e mix de
 * canal; sem ela a DRE respondia "deu lucro?" e nunca "quanto sobra de cada
 * venda para pagar a estrutura?".
 */
const CUSTO_FIXO_GRUPOS = ['Despesas Comerciais', 'Despesas Administrativas', 'Despesas com Pessoal'];
/* A provisão de imposto sobre venda sem nota entra em LINHA PRÓPRIA, logo
   abaixo das Deduções, e não somada dentro delas: ela é estimativa, e
   estimativa misturada com número de guia deixa de ser auditável. Em linha
   separada dá para ver as duas e discordar de uma. A medição do gap entre a
   receita do painel e a declarada está em GRUPO_PROVISAO_IMPOSTO_, no
   BlingSync.gs. */
const GRUPO_PROVISAO = 'Provisão de Imposto (venda sem nota)';
/* O imposto do Simples vem da GUIA, por competência, e não das contas pagas —
   ver DAS_POR_COMPETENCIA_ em BlingSync.gs. Fica em linha própria, separado das
   Deduções (que são devolução e desconto) e da provisão do site (que é
   estimativa sobre venda sem nota). Três naturezas, três linhas. */
const GRUPO_IMPOSTO = 'Imposto do Simples (competência)';
/* A PROVISAO SAIU DO RESULTADO em 15/09/2026, por decisao da Karolyne: "nao faz
   sentido ter ele no momento, sabemos do risco mas tira".
   E decisao dela e e defensavel: provisao e estimativa de um risco que ainda nao
   virou obrigacao - nao ha guia, nao ha autuacao, nao ha data. Manter no
   resultado piora o mes por um evento que pode nao acontecer.
   MAS NAO FOI APAGADA. Foi para "Fora do resultado", com o motivo escrito e o
   valor visivel mes a mes. Risco conhecido que sai da tela deixa de ser
   conhecido, e a unica coisa pior que provisionar errado e esquecer. */
const DEDUZ = ['Deduções da Receita', GRUPO_IMPOSTO];
const ATE_MC = ['Receita Bruta'].concat(DEDUZ, ['CMV', 'Despesas Variáveis de Venda']);
/*
 * DEPRECIACAO DO IMOBILIZADO: R$ 393,75/mes.
 *
 * POR QUE A LINHA EXISTE: a DRE ia do EBITDA direto para o Resultado
 * Financeiro, e a ultima linha se chamava "Resultado Liquido" sem ser - ela
 * pulava o desgaste de R$ 36.850 de maquina e computador. EBITDA exclui
 * depreciacao por definicao e esta certo; o RESULTADO nao pode.
 *
 *     maquinas e equipamentos   R$ 17.950 x 10% a.a. / 12  =  R$ 149,58
 *     informatica               R$ 10.400 x 20% a.a. / 12  =  R$ 173,33
 *                                                             ----------
 *                                                             R$ 322,92
 *
 * Taxas da Receita: maquinas e moveis 10 anos, informatica e veiculos 5 anos.
 *
 * NAO E UM TETO - e o valor exato, e isso foi CONFERIDO item por item em
 * 14/09/2026. A duvida era se algum bem ja tinha completado a vida util (bem
 * quitado nao deprecia mais), e a resposta e que nenhum completou:
 *
 *   maquinas, 10 anos: as mais velhas sao de 2020 (Janome, Cameo 4 e as duas
 *     prensas) e terminam em 2030.
 *   informatica, 5 anos: Lenovo IdeaPad 2022 (termina 2027), Epson L805 2023,
 *     Elgin L42Pro 2024, Acer Aspire 5 2025. A mais velha ainda tem prazo.
 *
 * VALIDACAO: reconstruindo item por item, a depreciacao acumulada fechou com a
 * do balanco por 0,4% de diferenca (R$ 25.625 contra R$ 25.514,58), explicada
 * por eu ter assumido janeiro nos itens em que so se sabe o ano. Duas fontes
 * independentes chegando no mesmo lugar e o que autorizou tirar a ressalva de
 * "estimativa". Os dois numeros mudaram depois que a bordadeira saiu (abaixo),
 * mas a conferencia foi feita antes e vale para o metodo.
 *
 * NAO ENTRAM, e os motivos sao diferentes:
 *   GANHADA - custo zero, nao ha o que depreciar: bordadeira Brother BP2150L,
 *     reta industrial Singer, overlock, Cameo 1, impressora Brother, notebook
 *     LG, filtro Electrolux. A bordadeira saiu em 14/09/2026, quando a Karolyne
 *     esclareceu que foi ganhada USADA - os R$ 8.500 que ela havia citado eram
 *     quanto a maquina VALE, nao quanto custou. Bem doado nao gera despesa
 *     porque nao houve desembolso: o que se desgasta ali nunca foi dinheiro da
 *     empresa. Era o maior item do imobilizado, 32% do custo das maquinas.
 *   BEM DE SOCIO, nao da PJ: o Lenovo mais antigo e da casa da Karolyne.
 *
 * Consumivel tambem nao entra: da impressora Brother a empresa so compra toner,
 * que e despesa do mes e nao imobilizado.
 *
 * CUIDADO AO LER ESTA LINHA EM DECISAO: a empresa OPERA com mais maquina do que
 * tem no balanco - sete equipamentos produzem e valem zero aqui. Esta certo em
 * contabilidade e e armadilha em conversa de divida: nao da para contar com
 * "vender o imobilizado" olhando este numero.
 *
 * QUANDO REVISAR: 2027, quando o Lenovo IdeaPad termina - e a cada compra de
 * maquina ou computador.
 *
 * Nao vem do Fluxo de Caixa porque nao E lancamento: depreciacao nao move
 * dinheiro. Por isso tambem nao aparece na DFC.
 */
/* DEPRECIACAO POR MES, e nao uma constante - a diferenca importa.
 *
 * Ate 23/10/2026 isto era um numero fixo multiplicado por todos os meses da
 * serie. Funcionava enquanto o parque nao mudava. Quando a Karol comprou a
 * bordadeira Janome (22/10) e a maquina de corte (21/10), so' aumentar a
 * constante faria a DRE de JANEIRO DE 2025 mostrar depreciacao de maquina que
 * ainda nao existia - erro silencioso, e para tras, que e o pior tipo.
 *
 * Entao cada bem tem a data em que entrou. Bem comprado dia 22 deprecia o mes
 * inteiro (convencao: mes da aquisicao conta inteiro; o pro-rata por dia nao
 * muda decisao nenhuma e complica a leitura).
 *
 * Taxas da Receita: maquinas e moveis 10 anos (10% a.a.), informatica e
 * veiculos 5 anos (20% a.a.).
 */
const IMOBILIZADO_ = [
  { grupo: 'Máquinas e equipamentos', custo: 17950.00, taxaAno: 0.10, desde: '2020-01',
    nota: 'parque antigo: costura, corte, prensas, Janome e Cameo 4 de 2020' },
  { grupo: 'Máquinas e equipamentos', custo:  5340.00, taxaAno: 0.10, desde: '2026-10',
    nota: 'bordadeira Janome Memory Craft 500, comprada 22/10/2026' },
  { grupo: 'Máquinas e equipamentos', custo:   690.00, taxaAno: 0.10, desde: '2026-10',
    nota: 'máquina de corte de tecido Zoje ZJ100 4" 110V 250W, 21/10/2026' },
  { grupo: 'Informática',             custo: 10400.00, taxaAno: 0.20, desde: '2022-01',
    nota: 'notebooks e impressoras' }
];

/** Depreciacao de um mes (AAAA-MM): so' o que ja existia naquele mes. */
function depreciacaoDoMes_(mes) {
  var t = 0;
  IMOBILIZADO_.forEach(function (b) {
    if (String(mes) >= b.desde) t += b.custo * b.taxaAno / 12;
  });
  return t;
}

/** Por grupo, pro detalhe da DRE somar certo no periodo exibido. */
function depreciacaoPorGrupo_(meses) {
  var out = {};
  (meses || []).forEach(function (m) {
    IMOBILIZADO_.forEach(function (b) {
      if (String(m) >= b.desde) {
        out[b.grupo] = (out[b.grupo] || 0) + b.custo * b.taxaAno / 12;
      }
    });
  });
  return out;
}
const GRUPO_DEPRECIACAO = 'Depreciação';

const DRE_ESTRUTURA = [
  { tipo: 'grupo',    nome: 'Receita Bruta' },
  { tipo: 'grupo',    nome: 'Deduções da Receita' },
  { tipo: 'grupo',    nome: GRUPO_IMPOSTO },
  { tipo: 'subtotal', nome: 'Receita Líquida',
    soma: ['Receita Bruta'].concat(DEDUZ) },
  { tipo: 'grupo',    nome: 'CMV' },
  { tipo: 'subtotal', nome: 'Lucro Bruto',
    soma: ['Receita Bruta'].concat(DEDUZ, ['CMV']) },
  { tipo: 'grupo',    nome: 'Despesas Variáveis de Venda' },
  { tipo: 'subtotal', nome: 'Margem de Contribuição', soma: ATE_MC },
  { tipo: 'grupo',    nome: 'Despesas Comerciais' },
  { tipo: 'grupo',    nome: 'Despesas Administrativas' },
  { tipo: 'grupo',    nome: 'Despesas com Pessoal' },
  { tipo: 'subtotal', nome: 'EBITDA', soma: ATE_MC.concat(CUSTO_FIXO_GRUPOS) },
  // ABAIXO do EBITDA porque o "DA" do EBITDA e exatamente isto. Acima dele a
  // sigla deixaria de significar o que significa.
  { tipo: 'grupo',    nome: GRUPO_DEPRECIACAO },
  { tipo: 'grupo',    nome: 'Resultado Financeiro' },
  { tipo: 'grupo',    nome: 'Impostos sobre o Lucro' },
  // Abaixo do EBITDA de proposito: so existe porque houve lucro. Se subisse
  // para o custo fixo, o ponto de equilibrio exigiria volume para cobrir uma
  // conta que so nasce depois de o volume existir.
  { tipo: 'grupo',    nome: 'Participação de Parceiros' },
  { tipo: 'resultado', nome: 'Resultado Líquido',
    soma: ATE_MC.concat(CUSTO_FIXO_GRUPOS,
      [GRUPO_DEPRECIACAO, 'Resultado Financeiro', 'Impostos sobre o Lucro',
       'Participação de Parceiros']) }
];

/* Ficam FORA do resultado, mostrados à parte para não sumirem calados. */
/*
 * Ficam FORA do resultado, mas aparecem numa tabela à parte — nunca somem
 * calados. Os três grupos novos (08/09/2026) saíram da DRE por motivos
 * diferentes, e cada um vale ser visto:
 *   Estoque              compra de tecido e facção. Não é custo do mês; é ativo
 *                        até a peça sair. O custo entra pelo CMV por consumo.
 *   Venda ja contada     a conta a receber deixou de ser fonte de receita; a
 *   pelo pedido          receita vem da aba _Receita_Pedidos, pelo pedido.
 *   Desconto de vitrine  o preço de lista da Shopee é inflado para a plataforma
 *                        exibir o "de/por" (37,3% contra 0,1% no ML). Como a
 *                        receita já entra a preço praticado, o desconto não é
 *                        dedução de nada.
 */
/* Grupos que NAO entram no lucro. "Cartao a ratear" e o mais novo, e existe por
   um motivo de processo: a fatura de cartao entra no Bling como um lancamento
   generico no vencimento, e o rateio por categoria e feito a mao por volta do
   dia 18, quando a fatura fecha e o extrato existe. Antes disso o valor caia em
   "Compra de insumos e materia prima" - a maior categoria do cartao, 71% do
   gasto anual - e a DRE do mes corrente ficava ERRADA em silencio. Numa
   categoria propria, fora do resultado, ela fica INCOMPLETA e visivel: o valor
   aparece aqui cobrando o rateio. */
const DRE_FORA = ['Não Operacional (ignorar na DRE)', 'Estoque (ignorar na DRE)',
                  'Venda já contada pelo pedido (ignorar na DRE)',
                  'Desconto de vitrine (ignorar na DRE)',
                  'Cartão a ratear (ignorar na DRE)',
                  /* A parte da parcela do Sicoob que abate a dívida. Sai do
                     resultado porque não é despesa (é troca de patrimônio),
                     mas aparece aqui porque É saída de caixa: em agosto/2026
                     foram R$ 1.734,24, mais da metade da parcela. Quem olha só
                     a DRE não vê esse dinheiro sair. Ver Emprestimos.gs. */
                  'Amortização de Dívida (ignorar na DRE)',
                  /* O DAS e as parcelas de parcelamento efetivamente PAGOS. Saem
                     do resultado porque o imposto do mês já entra pela guia, na
                     competência — contar os dois seria contar duas vezes. Mas
                     aparecem aqui porque É saída de caixa. */
                  'Imposto pago (ignorar na DRE)',
                  /* Ver o comentario em DEDUZ: saiu do resultado em
                     15/09/2026 e ficou aqui, visivel. */
                  GRUPO_PROVISAO,
                  '(sem mapear)'];

/*
 * POR QUE CADA GRUPO FICA FORA DO RESULTADO.
 *
 * A tela mostrava "Fora do resultado" com oito linhas e uma explicacao unica no
 * topo. Quem olha nao tem como saber por que a VENDA aparece fora do resultado,
 * e se isso e ou nao receita escondida. Cada linha passa a carregar o proprio
 * motivo, escrito para quem nao montou a planilha.
 *
 * A chave e o nome do grupo sem acento e em minuscula (chaveGrupo_), porque o
 * nome e digitado a mao na aba _DRE_Mapa e ja apareceu escrito das duas formas.
 * Grupo que chegar aqui sem motivo aparece em vermelho na tela: e pendencia de
 * mapeamento, nao decisao contabil, e tem de incomodar.
 */
const MOTIVO_FORA = {};
[
  ['Venda já contada pelo pedido (ignorar na DRE)',
   'A receita da DRE vem da aba <code>_Receita_Pedidos</code>, pela data do pedido e pelo preço '
   + 'praticado. A conta a receber que a integração cria para a MESMA venda fica aqui para a '
   + 'venda não ser contada duas vezes.'],
  ['Desconto de vitrine (ignorar na DRE)',
   'A receita já entra líquida de desconto. Deduzir o desconto outra vez seria contar o mesmo '
   + 'abatimento duas vezes.'],
  ['Estoque (ignorar na DRE)',
   'Compra de tecido e de aviamento é ESTOQUE: vira ativo e só se torna custo quando a peça é '
   + 'vendida — aí entra como CMV, pela ficha técnica. Enquanto isto ficava no resultado, julho '
   + 'fechou com R$ 186 de CMV e agosto com R$ 16.815, sem nada mudar no negócio.'],
  ['Imposto pago (ignorar na DRE)',
   'O DAS e as parcelas do parcelamento efetivamente PAGOS. O imposto do resultado vem da GUIA, '
   + 'na competência da apuração — contar os dois seria contar duas vezes. Fica listado aqui '
   + 'porque É saída de caixa.'],
  ['Amortização de Dívida (ignorar na DRE)',
   'A parte da parcela do Sicoob que abate a dívida. Não é despesa, é troca de patrimônio: sai '
   + 'dinheiro e cai o passivo — só o juro é despesa. Em agosto/2026 foram R$ 1.734,24 de '
   + 'amortização. Fica listado aqui porque É saída de caixa.'],
  ['Cartão a ratear (ignorar na DRE)',
   'Fatura de cartão que entrou no Bling como um lançamento só e ainda não foi rateada por '
   + 'categoria. Antes desta categoria ela caía inteira em insumos e a DRE do mês ficava errada '
   + 'calada. O valor aqui está COBRANDO o rateio — feito o rateio, sai desta linha.'],
  ['Não Operacional (ignorar na DRE)',
   'Transferência entre contas próprias, aporte e retirada de sócio, empréstimo e compra de '
   + 'máquina. Mexe no caixa e no balanço, não no resultado da operação. Se as transferências '
   + 'não somarem perto de zero, alguma está lançada com uma perna só.'],
  ['Provisão de Imposto (venda sem nota)',
   'O painel fatura mais do que as notas fiscais, e a diferença é venda do site sem NF. '
   + 'A alíquota de 7,72% sobre essa diferença é o imposto que <b>seria</b> devido se ela '
   + 'fosse declarada. Saiu do resultado em 15/09/2026 por decisão da Karolyne: provisão é '
   + 'estimativa de um risco que ainda não virou obrigação — não há guia, não há autuação, '
   + 'não há data. Fica aqui, e não apagada, porque risco conhecido que sai da tela deixa '
   + 'de ser conhecido. Nos 8 primeiros meses de 2026 soma <b>R$ 6.418,32</b>.'],
  ['(sem mapear)',
   'Categoria sem grupo na aba <code>_DRE_Mapa</code> — a que aponta para cá é '
   + '"A Classificar (revisar)". NÃO é decisão, é PENDÊNCIA: rode <code>listarSemMapear</code> '
   + 'no Apps Script para ver quais lançamentos são e classifique-os no Bling. Enquanto '
   + 'estiverem aqui, esse dinheiro não aparece em nenhuma linha da DRE.']
].forEach(function (par) { MOTIVO_FORA[chaveGrupo_(par[0])] = par[1]; });

/*
 * A tabela da DRE. `porCompetencia` só muda a data usada para distribuir nas
 * colunas — a estrutura contábil é a mesma nos dois regimes.
 */

/**
 * SERVIÇOS / PRIVATE LABEL (SEM NOTA) — gaveta da DRE.
 *
 * FORA da Receita Bruta DE PROPÓSITO, e isso não é escolha de layout:
 *  1. Receita Bruta é a BASE DO SIMPLES, e estes serviços saem SEM NOTA.
 *     Somar ali criaria base de imposto que não existe.
 *  2. A MC da casa é PÓS-IMPOSTO por definição. Esta receita não paga
 *     imposto, então a MC dela não é comparável com a do produto próprio.
 *
 * CARREGAMENTO PREGUIÇOSO, a pedido do Jobs (14/12), que é o dono da
 * velocidade e do cache do Painel: NÃO entra no carregamento inicial. Só
 * busca quando a gaveta abre, e só na PRIMEIRA vez.
 *
 * Os rótulos são obrigatórios, não decoração: "a confirmar" onde a margem é
 * estimada (Data Sports: duas passadas do parser deram contagens diferentes,
 * 728 e 1.274, então a quantidade NÃO foi publicada) e "recorte por conta em
 * revisão" onde a linha ainda vem da população PRESTAÇÃO. Decidimos em 14/12
 * que o bloco é POR CONTA; enquanto essas linhas não forem refeitas, elas não
 * entram em recorte de mês e o total do período não é comparável com a DRE.
 */
/**
 * PRIVATE LABEL NA TABELA POR CANAL (21/12, pedido da Karol; regras do DRE 21/12).
 * Linha À PARTE, abaixo do total e fora da participação: é receita reconhecida
 * em evento (entrega), não em fluxo, e somada ao total faria a fatia de cada
 * marketplace subir e descer por motivo que não é deles. Margem fica "—":
 * o custo do private label mora numa categoria compartilhada com o produto
 * próprio e ainda não foi separado; taxa 0 daria ~100%, que é desinformação.
 * Só entra receita de linha COM mês (porMes); o que não tem mês vai em nota.
 * Busca uma vez por sessão e não segura o desenho da tabela.
 */
let SERVICOS_CACHE_ = null;
async function linhaPrivateLabel_(tbl) {
  try {
    if (!SERVICOS_CACHE_) {
      const d = await apiFetch_('servicos', idToken, 1);
      if (!d || !d.servicos || !d.servicos.porMes) {          // backend antigo: avisa, nao inventa
        if (!tbl.isConnected) return;
        const ta = document.createElement('tr');
        ta.className = 'linha-pl';
        ta.innerHTML = '<td>Private label / serviços</td><td colspan="9" class="sub">'
          + 'aguardando o DRE republicar o backend (a versão no ar ainda não entrega os serviços por mês)</td>';
        tbl.appendChild(ta);
        return;
      }
      SERVICOS_CACHE_ = d.servicos;
    }
    if (!tbl.isConnected) return;
    const s = SERVICOS_CACHE_;
    const ini = FILTER.start.getFullYear() * 12 + FILTER.start.getMonth();
    const fim = FILTER.end.getFullYear() * 12 + FILTER.end.getMonth();
    let receita = 0;
    Object.keys(s.porMes).forEach(function (k) {
      const m = /^(\d{4})-(\d{2})$/.exec(k); if (!m) return;
      const n = (+m[1]) * 12 + (+m[2] - 1);
      if (n >= ini && n <= fim) receita += s.porMes[k].receita || 0;
    });
    const semMes = (s.semData && s.semData.receita) || 0;
    const tr = document.createElement('tr');
    tr.className = 'linha-pl';
    tr.title = 'Fora do total e da participação: private label entra na entrega, em evento, não em fluxo.';
    tr.innerHTML = '<td>Private label / serviços <small>sem nota, fora do total</small></td>'
      + '<td class="num">—</td><td class="num">—</td>'
      + '<td class="num val-in">' + fmtBRL(receita, 2) + '</td>'
      + '<td class="num">fora</td><td class="num">—</td><td class="num">—</td><td class="num">—</td>'
      + '<td class="num">—<small>custo ainda não separado do produto próprio</small></td><td class="num">—</td>';
    tbl.appendChild(tr);
    if (semMes) {
      const tn = document.createElement('tr');
      tn.innerHTML = '<td colspan="10" class="sub">Mais ' + fmtBRL(semMes, 2)
        + ' de private label sem mês definido (lotes ainda não fatiados): não entram em período nenhum. Detalhe na gaveta Serviços, na aba DRE.</td>';
      tbl.appendChild(tn);
    }
  } catch (e) { /* falha aqui não pode derrubar a tabela dos canais */ }
}

function montarServicosSemNota_(corpo) {
  const det = document.createElement('details');
  det.className = 'panel';
  det.id = 'servicosSemNota';
  det.innerHTML = '<summary><b>Serviços / private label (sem nota)</b>'
    + ' <span class="sub">— fora da Receita Bruta; abre para carregar</span></summary>'
    + '<div class="sub" id="servicosCorpo" style="margin-top:.6rem;">…</div>';
  corpo.appendChild(det);

  let jaBuscou = false;
  det.addEventListener('toggle', async function () {
    if (!det.open || jaBuscou) return;
    jaBuscou = true;                 // trava antes do await: dois toggles rápidos não disparam dois fetch
    const alvo = document.getElementById('servicosCorpo');
    alvo.textContent = 'carregando…';
    let d;
    try {
      d = await apiFetch_('servicos', idToken, 1);
    } catch (e) {
      jaBuscou = false;              // deixa tentar de novo: falha de rede não é resposta
      alvo.innerHTML = '<b>não carregou.</b> ' + escapeHtml_(String(e));
      return;
    }
    const s = d && d.servicos;
    if (!s || !s.linhas) {
      jaBuscou = false;
      alvo.innerHTML = '<b>o backend respondeu sem o bloco.</b> Provável implantação antiga: '
        + 'o <code>?view=servicos</code> existe no código, mas a versão publicada do Web App '
        + 'pode ser anterior. Republicar resolve.';
      return;
    }
    const linha = (l) => {
      const rot = [];
      if (l.qualidade === 'estimado') rot.push('<b>a confirmar</b>');
      if (l.emRevisao) rot.push('recorte por conta em revisão');
      return '<tr><td>' + escapeHtml_(l.cliente) + '</td>'
        + '<td>' + escapeHtml_(l.produto) + '</td>'
        + '<td>' + (l.mes ? escapeHtml_(l.mes) : '<span class="sub">sem recorte</span>') + '</td>'
        + '<td style="text-align:right;">' + fmtBRL(l.receita, 2) + '</td>'
        + '<td style="text-align:right;">' + (l.mc === null ? '—' : fmtBRL(l.mc, 2)) + '</td>'
        + '<td style="text-align:right;">' + (l.mcPct === null ? '—' : fmtPctSimples_(l.mcPct, 1)) + '</td>'
        + '<td class="sub">' + rot.join(' · ') + '</td></tr>';
    };
    const divs = (s.divergencias || []);
    alvo.innerHTML =
      '<p>Receita de serviço que sai <b>sem nota fiscal</b>, por isso fora da Receita Bruta '
      + '(que é a base do Simples) e com a MC <b>não comparável</b> à do produto próprio, '
      + 'que é pós-imposto. Medido em <b>' + escapeHtml_(s.medidoEm || '?') + '</b>.</p>'
      + '<div style="overflow-x:auto;"><table class="simple"><thead><tr>'
      + '<th>cliente</th><th>produto</th><th>mês</th><th style="text-align:right;">receita</th>'
      + '<th style="text-align:right;">MC</th><th style="text-align:right;">%</th><th>rótulo</th>'
      + '</tr></thead><tbody>' + s.linhas.map(linha).join('') + '</tbody></table></div>'
      + '<p style="margin-top:.6rem;"><b>Medido:</b> receita ' + fmtBRL(s.total.receita, 2)
      + ' · MC ' + fmtBRL(s.total.mc, 2) + ' = ' + fmtPctSimples_(s.total.mcPct, 1) + '.'
      + (s.estimado && s.estimado.receita
          ? ' <b>Estimado (a confirmar):</b> receita ' + fmtBRL(s.estimado.receita, 2)
            + ' · MC ~' + fmtBRL(s.estimado.mc, 2) + '.'
          : '')
      + (s.semRecorte && s.semRecorte.receita
          ? ' <b>Sem recorte de mês:</b> ' + fmtBRL(s.semRecorte.receita, 2)
            + ' — vem da população <i>prestação</i> e por isso não entra em total de período.'
          : '')
      + '</p>'
      + (divs.length
          ? '<p class="dre-nota"><b>' + divs.length + ' divergência(s) contra o Fluxo de Caixa.</b> '
            + 'A tabela deste bloco é <b>declarada</b> (o custo de facção mora numa categoria '
            + 'compartilhada com produto próprio, então virar a categoria duplicaria a facção do '
            + 'produto próprio todo mês). Tabela declarada derrapa calada, então cada linha com conta '
            + 'é conferida a cada chamada e a diferença <b>aparece aqui</b> em vez de sumir:<br>'
            + divs.map((x) => '· ' + escapeHtml_(x.msg)).join('<br>') + '</p>'
          : '<p class="sub">Conferência contra o Fluxo de Caixa: nenhuma divergência.</p>');
  });
}

function renderDreCaixa_(corpo, rows, porCompetencia) {
  if (!rows.length) { corpo.innerHTML = '<div class="state-msg">Sem lançamentos nesse período.</div>'; return; }

  /* Receita e CMV vêm das abas _Receita_Pedidos e _CMV_Consumo quando elas
     existem, e não mais das contas a receber/pagar. Motivo medido em
     agosto/2026: a conta a receber só nasce quando o marketplace LIBERA o
     dinheiro, e cada espelho grava numa base diferente (Shopee a preço de
     lista, ML a preço praticado), com a integração do Bling lançando por cima
     — as contas somavam R$ 64.929 para uma venda real de R$ 56.860. E compra
     de tecido é ESTOQUE, não custo do que foi vendido: enquanto ela fazia o
     CMV, julho fechou com R$ 186 e agosto com R$ 16.815, uma oscilação de
     R$ 57 mil de resultado sem nada ter mudado no negócio.
     As categorias correspondentes viraram "(ignorar na DRE)" no _DRE_Mapa,
     então não há risco de contar duas vezes. */
  /* As DUAS fontes precisam ter dado. Exigir só a receita deixa um buraco
     real: se _Receita_Pedidos estiver preenchida e _CMV_Consumo vazia, a
     receita vem da fonte nova e o CMV é sobrescrito por ZERO — lucro bruto
     inflado, pior do que a versão antiga. Aconteceu em 09/09/2026, quando o
     script de carga falhou no meio e escreveu só a primeira aba. */
  /* Receita e CMV continuam sendo os dois obrigatórios: sem eles a fonte
     externa não vale. Imposto e provisão podem vir vazios sem invalidar nada -
     um mês sem guia lançada simplesmente não tem imposto ainda. */
  const fontes = (DRE_FONTES && (DRE_FONTES.receita || []).length
                              && (DRE_FONTES.cmv || []).length) ? DRE_FONTES : null;
  const serie = serieTemporal_(rows, FILTER.start, FILTER.end,
                               porCompetencia ? 'dateComp' : 'date', !!fontes);
  const porColuna = serie.map(b => agregarPorGrupo_(b.rows));
  if (fontes) {
    const soma = (lista, mes) => (lista || [])
      .filter(r => r.mes === mes)
      .reduce((s, r) => s + Math.abs(Number(r.valor) || 0), 0);
    serie.forEach((b, i) => {
      porColuna[i]['Receita Bruta'] = soma(fontes.receita, b.chave);
      porColuna[i]['CMV'] = -soma(fontes.cmv, b.chave);
      /* Imposto e provisão também vêm de fora, pelo mesmo motivo da receita:
         a categoria "Impostos sobre vendas" saiu da DRE (ver GRUPO_CANONICO_)
         porque misturava DAS de outro mês, parcela de parcelamento e uma
         provisão sem guia. O imposto certo vem da GUIA, por competência.
         Sem estas duas linhas a tela mostra Deduções só com devolução e
         esquece o imposto inteiro. */
      porColuna[i][GRUPO_IMPOSTO] = -soma(fontes.imposto, b.chave);
      porColuna[i][GRUPO_PROVISAO] = -soma(fontes.provisao, b.chave);
    });
  }
  /* DEPRECIACAO fora do `if (fontes)`: ela nao depende de aba nem do Web App,
     e por isso NAO desaparece quando a implantacao esta velha. Foi de proposito
     - a linha que dependia do backend e a que sumiu calada hoje.
     So entra em coluna MENSAL: numa coluna de um dia, um mes de depreciacao
     daria um resultado diario absurdo. */
  if (serie.length && /^\d{4}-\d{2}$/.test(String(serie[0].chave))) {
    serie.forEach((b, i) => { porColuna[i][GRUPO_DEPRECIACAO] = -depreciacaoDoMes_(b.chave); });
  }
  const nCols = serie.length;

  const valoresDe = (nome) => porColuna.map(pg => pg[nome] || 0);
  const somaDe = (nomes) => porColuna.map(pg => nomes.reduce((s, n) => s + (pg[n] || 0), 0));
  const totalDe = (vals) => vals.reduce((a, b) => a + b, 0);

  // receita bruta por coluna: base do percentual de análise vertical
  const receita = valoresDe('Receita Bruta');
  const receitaTotal = totalDe(receita);
  const pct = (v) => receitaTotal ? (v / receitaTotal) : 0;

  let html = '<tr><th>Grupo</th>' + serie.map(b => `<th>${b.label}</th>`).join('')
           + '<th>Total</th><th>% receita</th></tr>';

  DRE_ESTRUTURA.forEach((item, i) => {
    const vals = item.tipo === 'grupo' ? valoresDe(item.nome) : somaDe(item.soma);
    const total = totalDe(vals);
    // grupo que não existe no período não polui a tela; subtotal sempre aparece
    if (item.tipo === 'grupo' && total === 0 && !vals.some(v => v !== 0)) return;

    const cls = item.tipo === 'resultado' ? 'dre-resultado'
              : item.tipo === 'subtotal' ? 'dre-subtotal' : '';
    const sinal = total < 0 ? 'val-out' : 'val-in';
    const celTotal = item.tipo === 'grupo'
      ? `<td class="num"><b>${fmtBRL(total, 2)}</b></td>`
      : `<th class="num ${sinal}">${fmtBRL(total, 2)}</th>`;
    const nome = item.tipo === 'grupo' ? `<td>${item.nome}</td>` : `<th>${item.nome}</th>`;

    /* Na linha do RESULTADO cada mês ganha cor própria: prejuízo em vermelho,
       lucro em verde. Antes só a célula do total era colorida, e a pergunta "que
       mês deu prejuízo?" obrigava a ler oito números procurando o sinal de menos.
       Só na linha do resultado: colorir subtotal e grupo também tiraria o
       significado da cor. O CSS já existe (table.dre tr.dre-resultado .val-out,
       em style.css) - o que faltava era a classe chegar na célula do mês. */
    const corMes = (v) => item.tipo === 'resultado'
      ? (v < 0 ? ' val-out' : v > 0 ? ' val-in' : '')
      : '';
    html += `<tr class="${cls} dre-abre" data-item="${i}" title="Clique para ver o que tem dentro">${nome}`
          + vals.map(v => `<td class="num${corMes(v)}">${fmtBRL(v, 2)}</td>`).join('')
          + celTotal
          + `<td class="num">${fmtPctSimples_(pct(total))}</td></tr>`;
  });

  // grupos que existem nos dados mas não estão na estrutura: mostrar, nunca sumir
  const conhecidos = new Set(DRE_ESTRUTURA.filter(i => i.tipo === 'grupo').map(i => i.nome));
  const extras = [...new Set(rows.map(r => r.grupoDRE))]
    .filter(g => !conhecidos.has(g) && !DRE_FORA.includes(g));

  const fora = DRE_FORA.concat(extras).filter(g => {
    const v = valoresDe(g);
    return v.some(x => x !== 0);
  });

  let htmlFora = '';
  if (fora.length) {
    htmlFora = '<tr><th>Fora do resultado</th>' + serie.map(b => `<th>${b.label}</th>`).join('')
             + '<th>Total</th><th>por que não entra</th></tr>';
    fora.forEach(g => {
      const vals = valoresDe(g);
      const motivo = MOTIVO_FORA[chaveGrupo_(g)];
      htmlFora += `<tr><td>${g}</td>`
               + vals.map(v => `<td class="num">${fmtBRL(v, 2)}</td>`).join('')
               + `<td class="num"><b>${fmtBRL(totalDe(vals), 2)}</b></td>`
               + `<td class="fora-motivo${motivo ? '' : ' fora-semmotivo'}">`
               + (motivo || 'Grupo novo, sem motivo cadastrado — decida se entra na DRE_ESTRUTURA '
                          + 'ou cadastre o motivo em MOTIVO_FORA.')
               + '</td></tr>';
    });
  }

  /* QUANTO DESTE PERIODO E PROVISAO, e nao fato.
   *
   * A DRE por competencia inclui conta EM ABERTO de proposito - e o ponto do
   * regime: o fato aconteceu, o dinheiro nao andou. Mas parcela provisionada no
   * Bling costuma ser o valor de UM MES REAL CLONADO para frente, e isso a tela
   * lia como medicao.
   *
   * Medido em 24/09/2026 no frete dos Correios (categoria 14639321667): as 36
   * contas baixadas de set/2023 a set/2026 tem 36 valores DISTINTOS - nenhum se
   * repete, de R$ 51,31 a R$ 823,52, media R$ 423,38. As 11 em aberto sao todas
   * exatamente R$ 344,06, que e o valor real de maio/2026 clonado como
   * recorrencia ate ago/2027. Eu apresentei "R$ 344,06/mes, R$ 4.128/ano" a
   * Karolyne como se fosse fato; o realizado de jul+ago+set foi R$ 818,61.
   *
   * Mesmo padrao do DAS de R$ 4.867,34 que aparecia 13 vezes ate 08/2027.
   *
   * Nao da para distinguir provisao de conta a vencer legitima olhando a linha -
   * as duas estao em aberto. Entao a tela nao adivinha: ela DIZ o quanto do
   * periodo esta em aberto e deixa a leitura para quem sabe. Mes fechado da
   * zero e o aviso nao aparece. */
  const emAberto = rows.filter(r => r.aberta)
    .reduce((s, r) => s + Math.abs(r.valor), 0);
  const movimento = rows.reduce((s, r) => s + Math.abs(r.valor), 0);
  const pctAberto = movimento ? emAberto / movimento : 0;
  const avisoProvisao = emAberto > 0
    ? `<p class="dre-nota" style="color:var(--brick);"><b>${fmtBRL(emAberto, 2)}
       deste período (${fmtPctSimples_(pctAberto)} do movimento) vem de conta
       EM ABERTO</b> — fato reconhecido cujo dinheiro ainda não andou. Parte disso
       pode ser <b>provisão</b>: parcela futura lançada no Bling é, com frequência, o
       valor de um mês real copiado para frente. O frete dos Correios, por exemplo,
       está provisionado em R$ 344,06 até ago/2027, e os valores reais dos últimos
       três anos variaram de R$ 51,31 a R$ 823,52. Para mês fechado este aviso não
       aparece.</p>`
    : '';

  const resultado = totalDe(somaDe(DRE_ESTRUTURA[DRE_ESTRUTURA.length - 1].soma));
  const veredito = resultado >= 0
    ? `Sobrou <b>${fmtBRL(resultado, 2)}</b> no período — ${fmtPctSimples_(pct(resultado))} do faturamento.`
    : `Faltou <b>${fmtBRL(Math.abs(resultado), 2)}</b> no período — as saídas passaram as entradas.`;

  /* AVISO DE IMPLANTACAO VELHA. O imposto da DRE nao e lancamento: vem do
     getDreFontes_, pelo Web App. Se a implantacao for anterior a 14/09/2026 o
     campo chega vazio, a linha soma zero e a DRE ESCONDE o grupo - foi assim
     que o ano apareceu com -R$ 104,82 de imposto em vez de -R$ 24.933.
     Zero escondido parece tela certa; este aviso torna o defeito visivel. */
  /* O aviso NAO chuta mais a causa. A primeira versao dizia "republique" e
     estava errada: o carimbo chegou certo na tela, provando que a implantacao
     estava boa. Acusar a causa errada custa mais tempo que nao acusar nenhuma -
     a pessoa vai republicar de novo e voltar ao mesmo lugar. Agora o aviso diz
     o FATO (o imposto nao chegou), mostra a medicao do backend e deixa a
     interpretacao para quem sabe ler `das=` e `imp=`. */
  const semImposto = !(fontes && (fontes.imposto || []).length);
  const avisoBackend = semImposto
    ? `<p class="dre-nota" style="color:var(--brick);"><b>O imposto não está
       chegando nesta tela</b> — o resultado abaixo está <b>melhor que o real</b>
       em cerca de R$ 4,4 mil por mês. Medição do backend:
       <code>${escapeHtml_(BACKEND_VERSAO)}</code>. Leia assim:
       <code>das=UNDEF</code> a tabela de guias não existe no projeto implantado;
       <code>das=13 imp=0</code> ela existe e o valor não sai do
       <code>getDreFontes_</code>; <code>imp=13</code> o problema está nesta
       tela, não no backend. Tela <code>${PAINEL_VERSAO}</code>.</p>`
    /* Tudo certo: o carimbo fica recolhido (07/10/2026, a Karol perguntou se
       "isso precisa aparecer"). Continua a um clique para conferir implantacao;
       o aviso vermelho acima segue aberto quando o imposto nao chega. */
    : `<details class="dre-carimbo"><summary>versão do painel</summary>
       <p class="dre-nota" style="font-size:11px;">backend
       <code>${escapeHtml_(BACKEND_VERSAO)}</code> · tela
       <code>${PAINEL_VERSAO}</code></p></details>`;

  corpo.innerHTML = `<div class="panel"><h3>DRE do período</h3>
    ${avisoBackend}
    ${avisoProvisao}
    <div style="overflow-x:auto;"><table class="simple dre" id="tblDre"></table></div>
    <div class="sub" style="margin-top:.6rem;">${veredito}</div></div>`
    + (htmlFora ? `<div class="panel"><h3>Fora do resultado</h3>
    <div class="sub">Mexem no caixa mas não no resultado, e cada linha diz por quê.
    Quase todas estão fora <b>de propósito</b> — evitam contar a mesma coisa duas vezes
    ou separam caixa de resultado. A exceção é <b>(sem mapear)</b>, que é pendência e
    não decisão: o que estiver ali não aparece em nenhuma linha da DRE.</div>
    <div style="overflow-x:auto;"><table class="simple" id="tblDreFora"></table></div></div>` : '');

  document.getElementById('tblDre').innerHTML = html;
  montarServicosSemNota_(corpo);
  if (htmlFora) document.getElementById('tblDreFora').innerHTML = htmlFora;

  /* CONTEXTO DA GAVETA. Guardado num objeto de modulo e nao passado por
     parametro porque o clique acontece depois do render, quando `rows`,
     `serie` e `fontes` ja sairam de escopo. Redesenhar a DRE troca o contexto
     inteiro, entao a gaveta nunca mostra numero de um periodo com rotulo de
     outro - foi esse o acidente de 09/09/2026 com a corrida de renderizacao. */
  /* Fecha antes de trocar o contexto: gaveta aberta de um render anterior
     mostraria numero de um periodo com rotulo de outro. */
  fecharGaveta_();
  DRILL = { rows: rows, fontes: fontes, porCompetencia: !!porCompetencia,
            porColuna: porColuna, serie: serie };
  const tbl = document.getElementById('tblDre');
  tbl.querySelectorAll('tr.dre-abre').forEach(function (tr) {
    tr.addEventListener('click', function (ev) {
      /* Celula de MES clicada: a gaveta abre aquele mes primeiro e o acumulado
         embaixo (07/10/2026 - somado direto confundia: clicar em jun/26 de
         -R$ 320,69 mostrava -R$ 5.745,68 do periodo). Nome, Total e % abrem o
         periodo inteiro, como antes. */
      const cel = ev.target.closest('td, th');
      const idx = cel ? cel.cellIndex : 0;
      const col = (idx >= 1 && idx <= DRILL.serie.length) ? idx - 1 : null;
      abrirGaveta_(DRE_ESTRUTURA[Number(tr.dataset.item)], col);
    });
  });
}

let DRILL = null;

/*
 * A GAVETA: clicar numa linha da DRE mostra o que tem dentro dela.
 *
 * POR QUE: a DRE responde "quanto" e nunca "o que". A Karolyne perguntou o que
 * era o Resultado Financeiro de -R$ 6.256,15, e a unica resposta possivel era
 * eu abrir a planilha e contar. Numero que nao se abre obriga a confiar, e
 * confiar e o que este painel passou o dia perdendo o direito de pedir.
 *
 * TRES TIPOS DE LINHA, tres respostas diferentes:
 *   grupo alimentado por LANCAMENTO -> as categorias dentro dele, e os maiores
 *     lancamentos com data, quem e descricao.
 *   grupo alimentado por FONTE EXTERNA (receita, CMV, imposto, provisao) ->
 *     quebra por canal ou por competencia, porque nao existe lancamento.
 *   subtotal e resultado -> a COMPOSICAO: quais linhas entram e com quanto.
 *     Sem isso "EBITDA" e uma palavra; com isso e uma conta.
 */
/*
 * O CMV ABERTO POR COMPONENTE - quando o dado permite.
 *
 * A Karolyne pediu para clicar no CMV e ver "os valores de faccao etc, tudo
 * abertinho". O calculo por ficha tecnica sabe disso (tecido + corte + costura
 * + aviamentos), mas quem preenche a aba _CMV_Consumo grava so o TOTAL por mes
 * e canal. A tela nao tem como abrir o que nao recebeu.
 *
 * Duas respostas, e a diferenca entre elas e honestidade:
 *
 *   COM as colunas tecido/corte/costura/aviamentos preenchidas: mostra a
 *     quebra de verdade, somada no periodo.
 *
 *   SEM elas: mostra o que existe e E real - pecas vendidas, custo medio por
 *     peca e quantas pecas nao tinham ficha - e diz de onde a quebra viria.
 *     NAO estima a composicao aplicando a ficha media: isso daria quatro
 *     numeros com cara de medidos que ninguem mediu, e hoje foi exatamente o
 *     tipo de precisao falsa que custou o dia.
 *
 * pecasSemFicha e o aviso que importa: peca vendida sem ficha entra no CMV com
 * custo ZERO, entao onde ele e alto a margem do canal esta otimista por falta
 * de custo, nao por sobra de margem.
 */
function cmvPorDentro_(linhas) {
  const F = (v) => fmtBRL(v, 2);
  const soma = (campo) => linhas.reduce((s, r) => s + (Number(r[campo]) || 0), 0);
  const total = soma('valor');
  const pecas = soma('qtd');
  const semFicha = soma('alerta');

  const comps = [['tecido', 'Tecido'], ['corte', 'Corte'],
                 ['costura', 'Costura (facção)'], ['aviamentos', 'Aviamentos']];
  const temQuebra = comps.some(c => linhas.some(r => r[c[0]] !== undefined));
  const somaComp = comps.reduce((s, c) => s + soma(c[0]), 0);

  let h = '';
  if (temQuebra && somaComp > 0) {
    h += '<h4>Por componente</h4><table class="simple gv-tab">'
      + comps.map(function (c) {
        const v = soma(c[0]);
        if (!v) return '';
        return '<tr><td>' + c[1] + '</td><td class="num">' + F(-v) + '</td>'
          + '<td class="num gv-pct">' + fmtPctSimples_(v / somaComp) + '</td></tr>';
      }).join('')
      + '</table>';
    const resto = total - somaComp;
    if (Math.abs(resto) > 0.5) {
      h += '<p class="gv-nota">Os componentes somam ' + F(somaComp)
        + ' contra ' + F(total) + ' de CMV — diferença de <b>' + F(Math.abs(resto))
        + '</b>. Quem preenche a aba não fechou a quebra com o total.</p>';
    }
  }

  h += '<h4>Peças e custo médio</h4><table class="simple gv-tab">'
    + '<tr><td>Peças vendidas</td><td class="num">' + pecas + '</td></tr>'
    + (pecas ? '<tr><td>Custo médio por peça</td><td class="num">' + F(total / pecas)
       + '</td></tr>' : '')
    + '<tr><td>Peças sem ficha técnica</td><td class="num'
      + (semFicha ? ' val-out' : '') + '">' + semFicha + '</td></tr>'
    + '</table>';

  if (semFicha) {
    h += '<p class="gv-nota" style="color:var(--brick);"><b>' + semFicha
      + ' peça(s) sem ficha entraram com custo ZERO.</b> Onde isso é alto, a margem '
      + 'do canal está otimista por falta de custo, não por sobra de margem — '
      + 'cadastre a ficha desses modelos.</p>';
  }

  if (!temQuebra || somaComp <= 0) {
    h += '<p class="gv-nota"><b>A quebra por tecido, corte, costura e aviamentos '
      + 'ainda não vem no dado.</b> A aba <code>_CMV_Consumo</code> grava só o total '
      + 'por mês e canal; as colunas <code>tecido</code>, <code>corte</code>, '
      + '<code>costura</code> e <code>aviamentos</code> já existem e estão vazias. '
      + 'Quando o script que calcula o custo de fabricação passar a preenchê-las, '
      + 'esta gaveta abre sozinha. Não estimo pela ficha média de propósito: daria '
      + 'quatro números com cara de medidos que ninguém mediu. '
      + 'A composição de <b>uma</b> peça está na <b>Ficha de Preço</b>, item por item.</p>';
  }
  return h;
}

/* O que a gaveta mostra para um item, num contexto: o periodo inteiro (DRILL)
   ou uma coluna so (rows/porColuna/serie daquele mes). Mesma conta nos dois -
   o mes e o acumulado nunca podem divergir por terem sido calculados de
   jeitos diferentes. */
function corpoGaveta_(item, ctx) {
  const F = (v) => fmtBRL(v, 2);
  const abs = (v) => fmtBRL(Math.abs(v), 2);
  const soma = (lista) => (lista || []).reduce((s, r) => s + Math.abs(Number(r.valor) || 0), 0);

  let corpo = '';
  let total = 0;

  if (item.tipo === 'grupo') {
    total = ctx.porColuna.reduce((s, pg) => s + (pg[item.nome] || 0), 0);

    if (item.nome === GRUPO_DEPRECIACAO) {
      corpo = `<p class="gv-nota">Não é lançamento: é cálculo. Nenhum dinheiro sai
        do caixa por esta linha — a máquina foi paga quando foi comprada, e aqui
        ela perde valor com o uso.</p>
        <table class="simple gv-tab">
          ${Object.entries(depreciacaoPorGrupo_(ctx.serie.map(b => b.chave)))
             .map(([g, v]) => `<tr><td>${g}</td><td class="num">${F(-v)}</td></tr>`).join('')}
        </table>
        <p class="gv-nota">${ctx.serie.length} mês(es) no período. Cada bem só
        deprecia a partir do mês em que entrou — a bordadeira Janome e a máquina
        de corte entraram em outubro/2026, então não pesam nos meses anteriores.</p>`;

    } else if (ctx.fontes && (item.nome === 'Receita Bruta' || item.nome === 'CMV'
               || item.nome === GRUPO_IMPOSTO || item.nome === GRUPO_PROVISAO)) {
      /* Fonte externa: nao ha lancamento para listar. A quebra util e por CANAL
         na receita e no CMV, e por COMPETENCIA no imposto - que e o que a guia
         tem. */
      const lista = item.nome === 'Receita Bruta' ? ctx.fontes.receita
        : item.nome === 'CMV' ? ctx.fontes.cmv
          : item.nome === GRUPO_IMPOSTO ? ctx.fontes.imposto : ctx.fontes.provisao;
      const meses = ctx.serie.map(b => b.chave);
      const dentro = (lista || []).filter(r => meses.indexOf(r.mes) >= 0);
      const porChave = {};
      dentro.forEach(function (r) {
        const k = (item.nome === GRUPO_IMPOSTO) ? r.mes : (r.canal || '—');
        porChave[k] = (porChave[k] || 0) + Math.abs(Number(r.valor) || 0);
      });
      const chaves = Object.keys(porChave).sort((x, y) => porChave[y] - porChave[x]);
      corpo = `<p class="gv-nota">Vem da aba
        <code>${item.nome === 'CMV' ? '_CMV_Consumo' : item.nome === 'Receita Bruta' ? '_Receita_Pedidos' : 'das guias do Simples'}</code>,
        não de lançamento do caixa — por isso a quebra é
        ${item.nome === GRUPO_IMPOSTO ? 'por competência' : 'por canal'} e não por conta.</p>
        <table class="simple gv-tab">`
        + chaves.map(k => `<tr><td>${escapeHtml_(k)}</td><td class="num">${abs(porChave[k])}</td>
            <td class="num gv-pct">${fmtPctSimples_(porChave[k] / (soma(dentro) || 1))}</td></tr>`).join('')
        + '</table>'
        + (item.nome === 'CMV' ? cmvPorDentro_(dentro) : '');

    } else {
      /* Grupo de lancamento: categorias primeiro (e ali que se decide), depois
         as maiores linhas (e ali que se confere). */
      const chave = chaveGrupo_(item.nome);
      const linhas = ctx.rows.filter(r => chaveGrupo_(canonizarGrupo_(r.grupoDRE)) === chave);
      const porCat = {};
      linhas.forEach(function (r) {
        const v = (r.tipo === 'entrada' ? 1 : -1) * r.valor;
        porCat[r.categoria] = (porCat[r.categoria] || 0) + v;
      });
      const cats = Object.keys(porCat).sort((x, y) => Math.abs(porCat[y]) - Math.abs(porCat[x]));
      const maiores = linhas.slice().sort((x, y) => y.valor - x.valor).slice(0, 15);

      corpo = `<h4>Por categoria <small>${cats.length} categoria(s)</small></h4>
        <table class="simple gv-tab">`
        + catLinhasExpansiveis_(cats, porCat, total, (c) => linhas.filter(r => String(r.categoria) === c),
            (r) => ctx.porCompetencia ? r.dateComp : r.date, (r) => (r.tipo === 'entrada' ? 1 : -1) * r.valor)
        + `</table>
        <h4>Os maiores lançamentos <small>${linhas.length} no período</small></h4>
        <table class="simple gv-tab gv-lanc">`
        + maiores.map(r => `<tr>
            <td>${fmtDataBR(ctx.porCompetencia ? r.dateComp : r.date)}</td>
            <td>${escapeHtml_(r.contato || r.categoria)}
              ${r.descricao ? '<small>' + escapeHtml_(String(r.descricao).slice(0, 70)) + '</small>' : ''}</td>
            <td class="num">${F((r.tipo === 'entrada' ? 1 : -1) * r.valor)}</td></tr>`).join('')
        + '</table>'
        + (linhas.length > 15 ? `<p class="gv-nota">Mostrando os 15 maiores de
            ${linhas.length}. A aba <b>Fluxo de Caixa</b> tem todos, com busca.</p>` : '')
        + (!linhas.length ? '<p class="gv-nota">Nenhum lançamento neste grupo no período.</p>' : '');
    }

  } else {
    /* Subtotal ou resultado: a conta que o forma. */
    total = (item.soma || []).reduce((s, n) =>
      s + ctx.porColuna.reduce((t, pg) => t + (pg[n] || 0), 0), 0);
    corpo = `<p class="gv-nota">Não é uma conta, é uma <b>soma</b>. Estas são as linhas
      que entram nela — clique em qualquer uma delas na tabela para abrir por dentro.</p>
      <table class="simple gv-tab">`
      + (item.soma || []).map(function (n) {
        const v = ctx.porColuna.reduce((t, pg) => t + (pg[n] || 0), 0);
        return `<tr><td>${escapeHtml_(n)}</td><td class="num">${F(v)}</td></tr>`;
      }).join('')
      + `</table><table class="simple gv-tab"><tr class="gv-total">
        <td><b>${escapeHtml_(item.nome)}</b></td><td class="num"><b>${F(total)}</b></td></tr></table>`;
  }

  const receita = ctx.porColuna.reduce((s, pg) => s + (pg['Receita Bruta'] || 0), 0);
  return { corpo: corpo, total: total, receita: receita };
}

function abrirGaveta_(item, col) {
  if (!DRILL || !item) return;
  const tudo = corpoGaveta_(item, DRILL);
  let mes = null;
  if (col != null && DRILL.serie.length > 1 && DRILL.serie[col]) {
    const b = DRILL.serie[col];
    mes = corpoGaveta_(item, Object.assign({}, DRILL,
      { rows: b.rows, porColuna: [DRILL.porColuna[col]], serie: [b] }));
    mes.label = b.label;
  }
  const pctRec = (t) => t.receita ? fmtPctSimples_(Math.abs(t.total) / Math.abs(t.receita)) + ' da receita' : '';
  mostrarGaveta_(item.nome, DRILL.porCompetencia ? 'competência' : 'caixa', tudo, mes, pctRec);
}

/* CATEGORIA QUE ABRE (15/10/2026). A Karol clicou em "Salarios" dentro de
   Despesas com Pessoal querendo ver os lancamentos. Cada linha da tabela "Por
   categoria" leva, logo abaixo e escondida, a lista completa daquela categoria
   NO MESMO recorte da gaveta (mes ou periodo) - entao a lista soma exatamente o
   valor da linha. O clique so mostra/esconde (ver mostrarGaveta_). */
function catLinhasExpansiveis_(chaves, soma, total, membrosFn, dataFn, valFn, quemFn) {
  const F = (v) => fmtBRL(v, 2);
  const LIM = 200;
  const quem = quemFn || function (r) { return [r.contato || r.categoria, r.descricao ? String(r.descricao).slice(0, 70) : '']; };
  return chaves.map(function (c) {
    const itens = membrosFn(c).slice().sort((a, b) => dataFn(b) - dataFn(a));
    const lista = itens.slice(0, LIM).map(function (x) {
      const q = quem(x);
      return `<tr><td>${fmtDataBR(dataFn(x))}${x.aberta ? '<small>em aberto</small>' : ''}</td>
        <td>${escapeHtml_(q[0] || '—')}${q[1] ? '<small>' + escapeHtml_(q[1]) + '</small>' : ''}</td>
        <td class="num">${F(valFn(x))}</td></tr>`;
    }).join('');
    return `<tr class="gv-cat" title="Clique para ver os lançamentos"><td><span class="gv-seta">▸</span> ${escapeHtml_(c === 'undefined' || !c ? '(sem categoria)' : c)}
        <small>${itens.length} lançamento(s)</small></td><td class="num">${F(soma[c])}</td>
        <td class="num gv-pct">${fmtPctSimples_(Math.abs(soma[c]) / (Math.abs(total) || 1))}</td></tr>
      <tr class="gv-cat-lanc" hidden><td colspan="3"><table class="simple gv-tab gv-lanc">${lista}</table>`
      + (itens.length > LIM ? `<p class="gv-nota">Mostrando os ${LIM} mais recentes de ${itens.length}.</p>` : '')
      + `</td></tr>`;
  }).join('');
}

/* Desenha a gaveta: o mes clicado em cima (se houver) e o acumulado do
   periodo embaixo. Serve a DRE e a DFC - as duas abrem igual. */
function mostrarGaveta_(titulo, regime, tudo, mes, pctFn) {
  const F = (v) => fmtBRL(v, 2);
  const pct = pctFn || function () { return ''; };
  const topo = mes || tudo;
  const periodo = fmtDataBR(FILTER.start) + ' a ' + fmtDataBR(FILTER.end);
  const gv = document.getElementById('gaveta');
  gv.innerHTML = `<div class="gv-head">
      <div><div class="gv-tit">${escapeHtml_(titulo)}</div>
        <div class="gv-sub">${mes ? escapeHtml_(mes.label) : periodo} · ${regime}</div></div>
      <button type="button" class="gv-x" id="gvFechar" aria-label="Fechar">✕</button>
    </div>
    <div class="gv-valor ${topo.total < 0 ? 'val-out' : 'val-in'}">${F(topo.total)}
      <small>${pct(topo)}</small></div>
    <div class="gv-corpo">${topo.corpo}`
    + (mes ? `<div class="gv-acum">
        <div class="gv-acum-tit">Acumulado do período <small>${periodo}</small></div>
        <div class="gv-acum-valor ${tudo.total < 0 ? 'val-out' : 'val-in'}">${F(tudo.total)}
          <small>${pct(tudo)}</small></div>
        ${tudo.corpo}</div>` : '')
    + `</div>`;
  /* Mexe no display INLINE alem do atributo. O atributo sozinho nao venceu o
     `display:flex` do CSS (regra de autor ganha da do navegador), e o painel
     ficou visivel para sempre. Inline ganha dos dois. */
  gv.hidden = false;
  gv.style.display = 'flex';
  const fundo = document.getElementById('gvFundo');
  fundo.hidden = false;
  fundo.style.display = 'block';
  document.getElementById('gvFechar').addEventListener('click', fecharGaveta_);
  gv.querySelectorAll('tr.gv-cat').forEach(function (tr) {
    tr.addEventListener('click', function () {
      const prox = tr.nextElementSibling;
      if (!prox || !prox.classList.contains('gv-cat-lanc')) return;
      prox.hidden = !prox.hidden;
      tr.classList.toggle('aberta', !prox.hidden);
    });
  });
  /* Esc fecha. Painel que cobre a tela precisa de uma saida que nao dependa de
     acertar um botao pequeno. */
  document.addEventListener('keydown', escFechaGaveta_);
}

function escFechaGaveta_(e) {
  if (e.key === 'Escape') fecharGaveta_();
}

function fecharGaveta_() {
  document.removeEventListener('keydown', escFechaGaveta_);
  ['gaveta', 'gvFundo'].forEach(function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    el.style.display = 'none';
  });
}

/* Fecha ao clicar fora, no fundo escuro. Ligado uma vez, no carregamento: o
   fundo nao e recriado a cada abertura, entao nao acumula handler. */
document.addEventListener('DOMContentLoaded', function () {
  const f = document.getElementById('gvFundo');
  if (f) f.addEventListener('click', fecharGaveta_);
});

/*
 * ABA VENDAS — o relatório de vendas do Bling, dentro do painel.
 *
 * Pedida em 07/09/2026 depois de a DRE do Bling (R$ 107.094,63 em julho) não
 * bater com o relatório de vendas dele (R$ 88.641,55). Não havia erro: um conta
 * pela data do RECEBIMENTO e o outro pela data da VENDA. Ter as duas coisas na
 * mesma ferramenta é o que evita a dúvida voltar todo mês.
 *
 * Serve também de conferência: "vendi no período" aqui deve bater com a
 * Receita Bruta da DRE por competência. Divergência = venda sem conta lançada,
 * ou conta de receita sem venda correspondente.
 */
function renderVendas(el, rowsPagas) {
  const todas = (VENDAS_ROWS || []).filter(v => v.date >= FILTER.start && v.date <= FILTER.end);
  const vendas = todas.filter(v => v.contaReceita);
  const canceladas = todas.filter(ehCancelado_);

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Vendas</h2>
      <div class="section-desc">Pedidos pela <b>data da venda</b>, como no relatório de vendas do Bling.
      Diferente da DRE em caixa, que conta pela data em que o dinheiro entrou.</div>
    </div>
    ${renderFiltroBar_()}
    <div id="vendasCorpo"></div>`;
  ligarFiltroBar_(el);
  const corpo = el.querySelector('#vendasCorpo');

  if (!todas.length) {
    corpo.innerHTML = '<div class="state-msg">Sem vendas nesse período.</div>';
    return;
  }

  const bruto = vendas.reduce((s, v) => s + v.total, 0);
  const ticket = vendas.length ? bruto / vendas.length : 0;
  const perdido = canceladas.reduce((s, v) => s + v.total, 0);

  // recebido no período, pela DRE em caixa — a outra ponta da ponte.
  // Mesmo motivo do comparativo da DRE: comparar com 'Receita Bruta' cru parou
  // de casar quando a receita do Fluxo de Caixa virou "Venda ja contada pelo
  // pedido (ignorar na DRE)", e esta ponta da ponte passou a responder zero.
  const recebido = rowsPagas
    .filter(r => ehRecebimento_(r.grupoDRE))
    .reduce((s, r) => s + (r.tipo === 'entrada' ? r.valor : -r.valor), 0);

  const serie = serieTemporal_(vendas, FILTER.start, FILTER.end);
  const canais = [...new Set(vendas.map(v => v.canal))].sort();
  const porCanalColuna = serie.map(b => {
    const m = {};
    b.rows.forEach(v => { m[v.canal] = (m[v.canal] || 0) + v.total; });
    return m;
  });

  let tab = '<tr><th>Canal</th>' + serie.map(b => `<th>${b.label}</th>`).join('')
          + '<th>Total</th><th>% do mix</th></tr>';
  canais.forEach(c => {
    const vals = porCanalColuna.map(m => m[c] || 0);
    const tot = vals.reduce((a, b) => a + b, 0);
    tab += `<tr><td>${c}</td>` + vals.map(v => `<td class="num">${fmtBRL(v, 2)}</td>`).join('')
         + `<td class="num"><b>${fmtBRL(tot, 2)}</b></td>`
         + `<td class="num">${fmtPctSimples_(bruto ? tot / bruto : 0)}</td></tr>`;
  });
  const totCol = serie.map((_, i) => canais.reduce((s, c) => s + (porCanalColuna[i][c] || 0), 0));
  tab += `<tr class="dre-subtotal"><th>Total</th>`
       + totCol.map(v => `<td class="num">${fmtBRL(v, 2)}</td>`).join('')
       + `<th class="num val-in">${fmtBRL(bruto, 2)}</th><th></th></tr>`;

  const dif = recebido - bruto;
  corpo.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi ok"><div class="kpi-label">Vendido no período</div>
        <div class="kpi-value">${fmtBRL(bruto, 0)}</div>
        <div class="kpi-foot">${vendas.length} pedido(s) faturado(s)</div></div>
      <div class="kpi"><div class="kpi-label">Ticket médio</div>
        <div class="kpi-value">${fmtBRL(ticket, 0)}</div>
        <div class="kpi-foot">por pedido</div></div>
      <div class="kpi ${canceladas.length ? 'alerta' : ''}"><div class="kpi-label">Cancelados</div>
        <div class="kpi-value">${canceladas.length}</div>
        <div class="kpi-foot">${fmtBRL(perdido, 0)} fora da receita</div></div>
    </div>
    <div class="panel"><h3>Receita por canal</h3>
      <div style="overflow-x:auto;"><table class="simple dre" id="tblVendasCanal"></table></div></div>
    <div class="panel"><h3>Vendi × Recebi</h3>
      <div class="sub">A diferença não é erro: é o descasamento entre vender e receber.
      A Shopee libera dias depois, então parte do que entrou neste mês é venda do mês passado.</div>
      <table class="simple">
        <tr><td>Vendi no período <small>(data da venda)</small></td>
            <td class="num"><b>${fmtBRL(bruto, 2)}</b></td></tr>
        <tr><td>Recebi no período <small>(data do dinheiro)</small></td>
            <td class="num"><b>${fmtBRL(recebido, 2)}</b></td></tr>
        <tr class="dre-subtotal"><th>Diferença</th>
            <th class="num ${dif >= 0 ? 'val-in' : 'val-out'}">${fmtBRL(dif, 2)}</th></tr>
      </table>
      <div class="sub" style="margin-top:.6rem;">${dif >= 0
        ? `Entrou <b>${fmtBRL(dif, 2)}</b> a mais do que se vendeu — sobra de vendas anteriores caindo agora.`
        : `Entrou <b>${fmtBRL(Math.abs(dif), 2)}</b> a menos do que se vendeu — esse valor ainda está para liberar.`}</div>
    </div>`;
  document.getElementById('tblVendasCanal').innerHTML = tab;
}

/*
 * Painel de VENDAS por competência: receita bruta pela data do pedido, por
 * canal, e a ponte caixa × competência. Vem ABAIXO da DRE por competência,
 * como conferência: o "vendi no período" daqui deve bater com a Receita Bruta
 * da tabela de cima. Se não bater, há venda sem conta lançada (ou o contrário).
 *
 * Cancelado nao entra (contaReceita = false na aba Vendas).
 */
function renderDreCompetenciaVendas_(corpoPai) {
  const corpo = document.createElement('div');
  corpoPai.appendChild(corpo);
  const todas = (VENDAS_ROWS || []).filter(v => v.date >= FILTER.start && v.date <= FILTER.end);
  const vendas = todas.filter(v => v.contaReceita);
  if (!todas.length) { corpo.innerHTML = ''; return; }

  const canceladas = todas.filter(ehCancelado_);
  const totalBruto = vendas.reduce((s, v) => s + v.total, 0);
  const ticket = vendas.length ? totalBruto / vendas.length : 0;

  corpo.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi ok">
        <div class="kpi-label">Receita bruta (competência)</div>
        <div class="kpi-value">${fmtBRL(totalBruto)}</div>
        <div class="kpi-foot">${vendas.length} pedido(s) no período</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Ticket médio</div>
        <div class="kpi-value">${fmtBRL(ticket)}</div>
        <div class="kpi-foot">Por pedido faturado</div>
      </div>
      <div class="kpi ${canceladas.length ? 'bad' : ''}">
        <div class="kpi-label">Cancelados no período</div>
        <div class="kpi-value">${canceladas.length}</div>
        <div class="kpi-foot">${fmtBRL(canceladas.reduce((s, v) => s + v.total, 0))} fora da receita</div>
      </div>
    </div>
    <div class="panel"><h3>Receita por canal</h3>
      <div style="overflow-x:auto;"><table class="simple" id="tblCanal"></table></div></div>
    <div class="panel"><h3>Caixa × Competência</h3>
      <div id="dreComparativo"></div></div>
  `;

  const serie = serieTemporal_(vendas, FILTER.start, FILTER.end);
  const canais = [...new Set(vendas.map(v => v.canal))].sort();
  const porCanalColuna = serie.map(b => {
    const acc = {};
    b.rows.forEach(v => { acc[v.canal] = (acc[v.canal] || 0) + v.total; });
    return acc;
  });

  let html = '<tr><th>Canal</th>' + serie.map(b => `<th class="num">${b.label}</th>`).join('') + '<th class="num">Total</th></tr>';
  canais.forEach(c => {
    const valores = porCanalColuna.map(pc => pc[c] || 0);
    const total = valores.reduce((a, b) => a + b, 0);
    html += `<tr><td>${c}</td>` + valores.map(v => `<td class="num">${fmtBRL(v, 2)}</td>`).join('') + `<td class="num"><b>${fmtBRL(total, 2)}</b></td></tr>`;
  });
  const totColuna = porCanalColuna.map(pc => Object.values(pc).reduce((a, b) => a + b, 0));
  html += '<tr><td><b>Total</b></td>' + totColuna.map(v => `<td class="num"><b>${fmtBRL(v, 2)}</b></td>`).join('')
        + `<td class="num"><b>${fmtBRL(totalBruto, 2)}</b></td></tr>`;
  /* ERA id="tblDre" AQUI, e era o mesmo id da tabela da DRE.
     getElementById devolve o PRIMEIRO elemento do documento com aquele id,
     que e a tabela da DRE - entao a tabela de canais era escrita EM CIMA da
     DRE, e o painel "Receita por canal" ficava vazio. A aba DRE mostrava
     receita por canal no lugar de Receita, Deducoes, CMV, Lucro Bruto, Margem
     de Contribuicao, EBITDA e Resultado.
     Id duplicado nao da erro nenhum: o navegador escolhe um e segue. */
  document.getElementById('tblCanal').innerHTML = html;

  /* comparativo com o regime de caixa, que e a duvida que gera essa tela.
     `r.paga` FALTAVA aqui (achado pela sessao Caixa em 02/10/2026): sem ele a
     linha "Recebi no periodo" contava conta EM ABERTO (situacao 1) e
     CANCELADA (situacao 5) como dinheiro que entrou. O bug e de setembro, mas
     so passou a mentir agora: enquanto a linha respondia R$ 0 por causa do
     nome do grupo, o filtro que faltava nao tinha efeito visivel. Conserto que
     destrava um numero precisa de uma segunda olhada no resto do calculo. */
  const rowsCaixa = (FLUXO_ROWS || [])
    .filter(r => r.paga && r.date >= FILTER.start && r.date <= FILTER.end);
  /* Antes era indexOf('Receita Bruta'), que parou de casar quando a receita do
     Fluxo de Caixa foi remapeada para "Venda já contada pelo pedido (ignorar na DRE)" -
     e a linha passou a responder R$ 0 em todo mes, dizendo que nada tinha sido
     recebido. Ver ehRecebimento_.
     LIQUIDO, nao bruto: estorno de venda chega como saida no mesmo grupo, e
     dinheiro devolvido ao cliente nao e dinheiro recebido. Era a terceira
     definicao de "recebido" na mesma base - as outras duas (totais_ e o
     `recebido` de renderVendas) ja eram liquidas. */
  const receitaCaixa = rowsCaixa
    .filter(r => ehRecebimento_(r.grupoDRE))
    .reduce((s, r) => s + (r.tipo === 'entrada' ? r.valor : -r.valor), 0);
  const dif = totalBruto - receitaCaixa;
  document.getElementById('dreComparativo').innerHTML = `
    <table class="simple">
      <tr><td>Vendi no período (competência)</td><td style="text-align:right;"><b>${fmtBRL(totalBruto)}</b></td></tr>
      <tr><td>Recebi no período (caixa)</td><td style="text-align:right;"><b>${fmtBRL(receitaCaixa)}</b></td></tr>
      <tr><td>${dif >= 0 ? 'Vendido e ainda não recebido' : 'Recebido de vendas anteriores'}</td>
          <td style="text-align:right;"><b>${fmtBRL(Math.abs(dif))}</b></td></tr>
    </table>
    <p class="section-desc" style="margin-top:10px;">A diferença é normal: marketplace libera o dinheiro dias depois da venda. Ela vira problema só se crescer mês a mês sem parar.</p>
  `;
}

/* ---------------- Precificação ---------------- */

/* ============================================================
   FICHA DE PREÇO

   Substitui o catálogo de produtos salvos. A pergunta que ela
   responde é "quanto custa fazer ESTA peça e o que sobra em cada
   canal", que é a decisão real — o catálogo respondia "quais
   produtos eu já cadastrei", que ninguém precisava.

   Tudo vem das abas da planilha, nada é fixo aqui:
     _Precificacao_Rendimento          metros por modelo+tamanho
     _Precificacao_Materiais           preço por metro
     _Precificacao_Producao            tecido e costura por canal
     _Precificacao_Aviamentos_Tamanho  vivo/elástico por tamanho
     _Precificacao_Corte               corte por tipo de peça
     _Precificacao_Config              taxas de cada canal
   ============================================================ */

const ORDEM_TAM = ['PP', 'P', 'M', 'G', 'GG', 'G1', 'G2', 'G3', '2', '4', '6', '8', '10', '12', '14', '-'];
const PADRAO_CANAL = 'padrão do canal';
const MARGEM_QUEIMA = 0.15;

/* Acabamentos são opcionais e COMBINÁVEIS — cada um marcado soma seu
   custo. A quantidade é por aplicação, não por material: a mesma guipir
   tem três linhas no catálogo porque o que muda é onde ela vai (manga e
   barra 5m, com revel 9m, larga 3m). Tratar "guipir" como uma quantidade
   só erraria o custo em qualquer um dos três casos.

   `substituiTecido` marca quem sai do tecido principal em vez de somar.
   Só o tule: a manga é de tule e não se corta manga de cetim. */

/* Aviamentos que toda peça leva, independente de tamanho. */
/* Antes daqui saia uma constante AVIAMENTOS_FIXOS e um tipoPecaDe_ que
   adivinhava o tipo pelo NOME do modelo, com "Robe" de padrao. Pantufa de
   Cetim e Moletom caiam em robe calados, e a lista de aviamentos vivia no
   codigo, fora do alcance da planilha. Agora as duas coisas vem de
   _Precificacao_Modelos e _Precificacao_Ficha. */

function tipoPecaDe_(modelo) {
  const reg = (precifModelos || []).find(m => m.modelo === modelo);
  if (!reg) return '';
  const t = String(reg.tipoPeca || '').trim();
  return (!t || t === '(confirmar)') ? '' : t;
}

/* Preco unitario de uma linha da ficha. `material` puxa do catalogo de
   tecidos e `maodeobra` da tabela das costureiras, entao renegociar preco
   com fornecedor ou costureira reflete em toda peca que usa aquele item,
   sem reeditar ficha nenhuma. */
function unitDaFicha_(linha, mats, avisos) {
  if (linha.fonte === 'material') {
    const m = mats[linha.refNome];
    if (!m) {
      avisos.push('"' + linha.item + '" usa o material "' + linha.refNome + '", que não está no catálogo.');
      return { unit: 0, nota: linha.refNome };
    }
    return { unit: m.valorPorMetro, nota: linha.refNome };
  }
  if (linha.fonte === 'maodeobra') {
    const cands = (precifMaoDeObraPecas || []).filter(x => x.tipoPeca === linha.refNome);
    if (!cands.length) {
      avisos.push('"' + linha.item + '" busca "' + linha.refNome + '" na tabela de mão de obra, que não tem essa linha.');
      return { unit: 0, nota: linha.refNome };
    }
    const menor = cands.reduce((a, b) => (b.valor < a.valor ? b : a));
    return { unit: menor.valor, nota: menor.funcionario };
  }
  return { unit: linha.valorUnit, nota: '' };
}

/* Resolve a heranca: o modelo comeca com a ficha do TIPO dele e as linhas
   com o nome do modelo substituem as de mesmo `item`. Quantidade 0 tira o
   item — e como voce diz "este modelo nao leva isso". */
function fichaDoModelo_(modelo, tipoPeca, mats, avisos) {
  const porItem = {};
  (precifFicha || []).forEach(l => { if (l.aplicaA === tipoPeca) porItem[l.item] = l; });
  (precifFicha || []).forEach(l => { if (l.aplicaA === modelo) porItem[l.item] = l; });

  return Object.keys(porItem).map(k => porItem[k])
    .filter(l => l.quantidade > 0)
    .map(l => {
      const u = unitDaFicha_(l, mats, avisos);
      return {
        grupo: l.grupo || 'Aviamento',
        item: l.item,
        qtd: l.quantidade,
        unit: u.unit,
        nota: u.nota,
        valor: l.quantidade * u.unit,
        doModelo: l.aplicaA === modelo
      };
    });
}

function grupoDoCanal_(canal) {
  return String(canal || '').indexOf('NuvemShop') === 0 ? 'Nuvemshop' : 'Marketplace';
}

function rendimentoMapa_() {
  const mapa = {};
  (precifRendimento || []).forEach(r => {
    if (!mapa[r.tipoProduto]) mapa[r.tipoProduto] = {};
    mapa[r.tipoProduto][r.tamanho] = r.metros;
  });
  return mapa;
}

/* O catalogo tem material repetido de fornecedor diferente: "Moletom 3
   cabos" e Copat R$ 49,90 E Metatex R$ 48,39; "Moletom 2 cabos" e Metatex
   R$ 48,39 E All Free R$ 35,00. Indexar so pelo nome fazia o ultimo
   sobrescrever o primeiro sem aviso - passou despercebido enquanto
   moletom nao era precificado. Agora o mapa guarda as duas chaves, "nome"
   e "Fornecedor · nome", e marca o nome cru como ambiguo pra ficha poder
   avisar em vez de escolher por voce. */
function materialPorNome_() {
  const m = {};
  const vistos = {};
  (precifMateriais || []).forEach(x => {
    const qualificado = x.fornecedor ? (x.fornecedor + ' · ' + x.material) : x.material;
    m[qualificado] = x;
    if (vistos[x.material]) {
      m[x.material] = Object.assign({}, m[x.material], { ambiguo: true });
    } else {
      m[x.material] = x;
      vistos[x.material] = true;
    }
  });
  return m;
}

/* Nomes pro seletor de tecido: qualifica com o fornecedor so quando o
   nome se repete, pra lista nao ficar poluida a toa. */
function nomesDeMaterial_() {
  const conta = {};
  (precifMateriais || []).forEach(x => { conta[x.material] = (conta[x.material] || 0) + 1; });
  return (precifMateriais || []).map(x =>
    (conta[x.material] > 1 && x.fornecedor) ? (x.fornecedor + ' · ' + x.material) : x.material);
}

/**
 * Taxa do canal PARA UM PREÇO. A Shopee cobra por faixa do preço do item
 * (20%+R$4 até R$ 79,99; 14%+R$16/20/26 acima), então a taxa só existe
 * depois que o preço é conhecido. Canal sem faixas devolve o de sempre.
 */
function taxaNoPreco_(canalObj, preco) {
  const f = canalObj.faixas;
  if (!f || f.length <= 1) {
    return {
      imp: canalObj.imp, com: canalObj.com, ex: canalObj.ex,
      fixa: canalObj.fixa, faixa: null
    };
  }
  const p = Number(preco) || 0;
  const ord = faixasOrdenadas_(f);
  /* Sem preço, a primeira faixa: é o que a pessoa vê antes de digitar. */
  let alvo = p ? null : ord[0];
  for (let i = 0; i < ord.length && !alvo; i++) {
    if (dentroDaFaixa_(ord[i], p)) alvo = ord[i];
  }
  /* PREÇO FORA DE TODA FAIXA NÃO HERDA TAXA DE NINGUÉM (aviso do DRE,
     20/11/2026). Antes, preço acima do teto da última faixa saía com a taxa
     dela em silêncio: um kit de R$ 180 na Shopee levaria a taxa medida para
     100–149,99 como se fosse medição. Número plausível e inventado é o pior
     erro, então aqui a função devolve "não sei" e a tela mostra o travessão. */
  if (!alvo) {
    const ult = ord[ord.length - 1];
    const tetoUlt = Number(ult.precoMax) || 0;
    const minPri = Number(ord[0].precoMin) || 0;
    return {
      imp: 0, com: 0, ex: [], fixa: 0, faixa: null, foraDeFaixa: true,
      faixaFalta: (p < minPri)
        ? 'abaixo de R$ ' + fmtNum_(minPri)
        : 'acima de R$ ' + fmtNum_(tetoUlt)
    };
  }
  const ex = [];
  if (alvo.extra1Nome && alvo.extra1Pct) ex.push([alvo.extra1Nome, Number(alvo.extra1Pct) || 0]);
  if (alvo.extra2Nome && alvo.extra2Pct) ex.push([alvo.extra2Nome, Number(alvo.extra2Pct) || 0]);
  const max = Number(alvo.precoMax) || 0;
  return {
    imp: Number(alvo.impostosPct) || 0,
    com: Number(alvo.comissaoPct) || 0,
    ex: ex,
    fixa: Number(alvo.taxaFixaReais) || 0,
    faixa: (max ? 'R$ ' + fmtNum_(alvo.precoMin) + ' a ' + fmtNum_(max)
                : 'acima de R$ ' + fmtNum_(alvo.precoMin))
  };
}

/* Faixas em ordem de preço mínimo: a planilha pode vir em qualquer ordem e
   o piso de queima depende de percorrer de baixo para cima. */
function faixasOrdenadas_(f) {
  return f.slice().sort((a, b) => (Number(a.precoMin) || 0) - (Number(b.precoMin) || 0));
}
/* Teto inclusivo com meio centavo de folga: 79,99 e 80,00 são faixas
   vizinhas e conta em ponto flutuante não pode cair no vão entre elas. */
function dentroDaFaixa_(fx, p) {
  const min = Number(fx.precoMin) || 0;
  const max = Number(fx.precoMax) || 0;   // 0 = sem teto
  return p >= min - 0.005 && (max === 0 || p <= max + 0.005);
}

function canaisDaConfig_() {
  const cfg = (precifConfig && precifConfig.canais) || {};
  return Object.keys(cfg).filter(k => k !== '_GLOBAL').map(k => {
    const c = cfg[k] || {};
    const extras = [];
    if (c.extra1Nome && c.extra1Pct) extras.push([c.extra1Nome, Number(c.extra1Pct) || 0]);
    if (c.extra2Nome && c.extra2Pct) extras.push([c.extra2Nome, Number(c.extra2Pct) || 0]);
    return {
      canal: k,
      grupo: grupoDoCanal_(k),
      imp: Number(c.impostosPct) || 0,
      com: Number(c.comissaoPct) || 0,
      ex: extras,
      fixa: Number(c.taxaFixaReais) || 0,
      faixas: c.faixas || null,
      ok: c.confirmado === true || String(c.confirmado).toUpperCase() === 'TRUE'
    };
  });
}

function calcularFicha_(modelo, tamanho, tecido, escolhidos, canalObj, preco) {
  const rend = rendimentoMapa_();
  const mats = materialPorNome_();
  const avisos = [];
  const tipoPeca = tipoPecaDe_(modelo);
  if (!tipoPeca) {
    avisos.push('O modelo "' + modelo + '" ainda não tem tipo de peça definido na aba _Precificacao_Modelos. '
      + 'Sem isso não dá pra saber o corte, a costura nem os aviamentos dele.');
  }
  const prod = (precifProducao || []).find(x => x.canalGrupo === canalObj.grupo && x.tipoPeca === tipoPeca);

  const totalMetros = (rend[modelo] || {})[tamanho] || 0;
  if (!totalMetros) avisos.push('Não há rendimento cadastrado para ' + modelo + ' no tamanho ' + tamanho + '.');

  /* tecido vazio = "padrão do canal": marketplace e Nuvemshop não usam o
     mesmo tecido na mesma peça. Sem isso, trocar de canal mudava a costura
     mas mantinha o tecido, e a comparação entre canais saía errada. */
  const nomeTecido = tecido || (prod ? prod.material : '');
  const padraoDoCanal = !tecido;
  const mat = mats[nomeTecido];
  if (!nomeTecido) {
    avisos.push('Não há tecido padrão cadastrado para ' + (tipoPeca || 'esta peça') + ' em '
      + canalObj.grupo + '. Escolha o tecido no campo acima, ou defina o padrão na aba _Precificacao_Producao — '
      + 'sem isso o tecido entra como R$ 0,00.');
  } else if (!mat) {
    avisos.push('Tecido "' + nomeTecido + '" não está no catálogo de materiais.');
  } else if (mat.ambiguo) {
    avisos.push('Existe mais de um "' + nomeTecido + '" no catálogo, de fornecedores diferentes. '
      + 'Estou usando R$ ' + fmtNum_(mat.valorPorMetro) + '/m. Escolha pelo nome com fornecedor para não ficar no acaso.');
  }

  const detAcab = [];
  let custoAcab = 0, metrosSubstituidos = 0;
  (precifAcabamentos || []).forEach(a => {
    const metros = escolhidos[a.acabamento];
    if (metros === undefined) return;
    const m = mats[a.material];
    if (!m) {
      avisos.push('Acabamento "' + a.acabamento + '" usa "' + a.material + '", que não está no catálogo.');
      return;
    }
    const q = Math.max(0, Number(metros) || 0);
    const valor = q * m.valorPorMetro;
    custoAcab += valor;
    if (a.substituiTecido) metrosSubstituidos += q;
    detAcab.push({ nome: a.acabamento, metros: q, unit: m.valorPorMetro, valor, substitui: a.substituiTecido });
  });
  if (metrosSubstituidos > totalMetros) {
    avisos.push('Os acabamentos que substituem tecido (' + fmtNum_(metrosSubstituidos)
      + ' m) não cabem no total do modelo (' + fmtNum_(totalMetros) + ' m).');
  }
  const metrosPrinc = Math.max(0, Math.round((totalMetros - metrosSubstituidos) * 100) / 100);

  const custoTecido = metrosPrinc * (mat ? mat.valorPorMetro : 0);

  const corteReg = (precifCorte || []).find(x => x.tipoPeca === tipoPeca);
  const custoCorte = corteReg ? corteReg.valor : 0;
  const custoCostura = prod ? prod.costuraValor : 0;
  if (!prod) avisos.push('Não há produção cadastrada para ' + tipoPeca + ' em ' + canalObj.grupo + '.');

  const itensFicha = tipoPeca ? fichaDoModelo_(modelo, tipoPeca, mats, avisos) : [];
  const somaGrupo = (g) => itensFicha.filter(x => x.grupo === g).reduce((s, x) => s + x.valor, 0);
  const custoAviamento = somaGrupo('Aviamento');
  const custoMaoObraExtra = somaGrupo('Mão de obra');
  const custoEmbalagem = somaGrupo('Embalagem');

  const porTam = (precifAviamentos || []).filter(a => a.tipoProduto === modelo && a.tamanho === tamanho);
  const detTam = porTam.map(a => {
    const m = mats[a.aviamento];
    const unit = m ? m.valorPorMetro : 0;
    return { nome: a.aviamento, qtd: a.quantidade, unit: unit, valor: a.quantidade * unit };
  });
  const custoTam = detTam.reduce((s, a) => s + a.valor, 0);

  /* Fabricacao e o que sai da sua costura: tecido, aviamento, corte,
     costura. Embalagem entra depois - nao e custo de fabricar, mas tem
     que estar no preco. Separar os dois deixa ver o custo real da peca
     sem o frete de correio embutido. */
  /* CUSTO MANUAL POR CANAL vence a formula, quando existe.
   *
   * Acessorio (touca, fronha, xuxinha, saquinho) nao tem rendimento de tecido
   * cadastrado, entao a formula devolveria custo quase zero e a peca pareceria
   * de graca. Pior: o custo dele MUDA DE CANAL por um motivo que a formula nao
   * sabe ver - a Karolyne explicou em 26/09/2026 que acessorio vendido em
   * MARKETPLACE e feito de RETALHO de robe, e so a encomenda pelo site usa
   * tecido comprado.
   *
   * Tecido de retalho ja foi pago dentro do robe. Cobrar de novo no acessorio
   * conta a mesma compra duas vezes - o mesmo defeito da faccao, que estava em
   * Despesas Administrativas e dentro do CMV ao mesmo tempo.
   *
   * O tamanho disso nao e decorativo: a fronha custa R$ 13,96 com tecido e
   * R$ 1,73 de retalho. Na Shopee, onde canal e custo fixo comem ~84% do preco,
   * isso e a diferenca entre um piso de R$ 88,80 e um de R$ 10,99 - entre
   * "impossivel de vender" e "vende bem".
   *
   * Vem de _Precificacao_Producao, a mesma tabela que ja diz o que muda por
   * canal (material e costura). Coluna vazia ou zero = calcula pela formula. */
  const custoFabricacao = (prod && prod.custoManual > 0)
    ? prod.custoManual
    : custoTecido + custoAcab + custoCorte + custoCostura
      + custoAviamento + custoMaoObraExtra + custoTam;
  if (prod && prod.custoManual > 0) {
    avisos.push('Custo de ' + fmtBRL(prod.custoManual, 2) + ' vem do cadastro manual de '
      + escapeHtml_(canalObj.grupo) + ', não da ficha de tecido — é como acessório é '
      + 'medido. Em marketplace ele é feito de retalho de robe, cujo tecido já foi pago '
      + 'dentro do robe.');
  }
  const custo = custoFabricacao + custoEmbalagem;
  /* A taxa depende do preço quando o canal cobra por faixa (Shopee).
     Sem preço informado, cai na primeira faixa — que é o que a pessoa vê
     antes de digitar qualquer coisa. */
  const t = taxaNoPreco_(canalObj, preco);
  const taxaPct = t.imp + t.com + t.ex.reduce((s, e) => s + e[1], 0);
  const semTaxa = !!t.foraDeFaixa;
  if (semTaxa) {
    avisos.push('Não há taxa medida de ' + canalObj.canal + ' para R$ ' + fmtNum_(preco)
      + ': falta a faixa ' + t.faixaFalta + ' na _Precificacao_Config. '
      + 'Sem a medição, a ficha não mostra taxa nem margem. Não é defeito da tela: '
      + 'peça ao DRE para medir essa faixa.');
  }

  return {
    semTaxa,
    canal: canalObj, tipoPeca, totalMetros, metrosPrinc, metrosSubstituidos, detAcab, custoAcab,
    mat, nomeTecido, padraoDoCanal, custoTecido, custoCorte, custoCostura,
    itensFicha, custoAviamento, custoMaoObraExtra, custoEmbalagem,
    detTam, custoTam, custoFabricacao, custo, taxaPct, avisos,
    taxa: t, faixa: t.faixa, fixa: t.fixa
  };
}

/* Menor preco que PERTENCE a cada faixa. A coluna `precoMin` existe na
   _Precificacao_Config desde 08/12/2026 (0 / 80 / 100 na Shopee), mas o
   comeco da faixa tambem se deduz do teto da faixa de baixo - e deduzir
   sai mais barato que confiar: enquanto a coluna nao existia, TODA faixa
   nascia com precoMin 0 e as tres voltas do piso usavam a tarifa da
   faixa 1. Com as duas fontes, apagar a coluna de novo derruba o rotulo,
   nao a conta. */
function minDaFaixa_(ord, i) {
  const declarado = Number(ord[i].precoMin) || 0;
  if (i === 0) return declarado;
  const tetoAbaixo = Number(ord[i - 1].precoMax) || 0;
  const derivado = tetoAbaixo ? Math.round((tetoAbaixo + 0.01) * 100) / 100 : 0;
  return Math.max(declarado, derivado);
}

/**
 * PISO QUE PERCORRE A ESCADA DE FAIXAS - o unico lugar onde se resolve
 * "qual preco deixa a margem X", para os DOIS pisos da Ficha.
 *
 * Com taxa por faixa o problema e circular: a taxa depende do preco e o
 * preco e justamente o que se procura. Resolve testando cada faixa e
 * ficando com a que fecha dentro de si mesma - se a conta da faixa
 * "ate R$ 79,99" der R$ 92, essa faixa nao vale e a resposta esta na de
 * cima, onde a comissao e 14% e o fixo R$ 16,49, nao 20% e R$ 4,99.
 *
 * `margemAlvo` e o que sobra depois da taxa e do custo: 15% para queima,
 * e o rateio de custo fixo (29,96%) para o piso que zera o LUCRO. Sao a
 * mesma conta com alvo diferente, e por isso moram na mesma funcao - ate
 * 08/12/2026 o piso cheio tinha copia propria, dentro de `tabelaPisos_`,
 * que nao percorria faixa nenhuma: dividia uma vez com a tarifa da faixa
 * 1 e devolvia o resultado mesmo quando ele caia na faixa 2 ou 3. Piso
 * mais BAIXO que o real, em toda peca de custo acima de ~R$ 28,18.
 *
 * Devolve objeto, nao numero, porque "sem piso" tem duas causas que nao
 * podem virar a mesma palavra na tela:
 *   - `denominador`: taxa + custo fixo passam de 100% do preco. Nao
 *     existe preco que feche, em faixa nenhuma. E decisao de canal.
 *   - `acimaDaMedicao`: a conta fecharia, mas acima da ultima faixa
 *     medida (R$ 149,99 na Shopee). Ai o certo e travessao: inventar o
 *     numero herdando a tarifa da ultima faixa e o erro que o aviso de
 *     20/11/2026 mandou parar de cometer.
 */
function pisoNaEscada_(custo, canalObj, margemAlvo, taxaPctBase, fixaBase) {
  const resolve = (pct, fixa) => {
    const den = 1 - pct - margemAlvo;
    return den > 0 ? (custo + fixa) / den : null;
  };

  const f = canalObj && canalObj.faixas;
  if (!f || f.length <= 1) {
    const p = resolve(taxaPctBase, fixaBase);
    return { preco: p, motivo: p === null ? 'denominador' : '', teto: 0, faixa: null };
  }

  const ord = faixasOrdenadas_(f);
  const teto = Number(ord[ord.length - 1].precoMax) || 0;
  let algumaFecha = false;
  for (let i = 0; i < ord.length; i++) {
    const min = minDaFaixa_(ord, i);
    const t = taxaNoPreco_(canalObj, min);
    if (t.foraDeFaixa) continue;
    const pct = t.imp + t.com + t.ex.reduce((s, e) => s + e[1], 0);
    const p = resolve(pct, t.fixa);
    if (p === null) continue;                 // nenhum preco desta faixa fecha
    algumaFecha = true;
    if (dentroDaFaixa_(ord[i], p)) return { preco: p, motivo: '', teto: teto, faixa: ord[i] };
    /* Conta abaixo do comeco da faixa = ZONA MORTA: a faixa de baixo nao
       fechou (pediu preco acima do teto dela) e nesta ja sobra margem no
       primeiro centavo. O piso e o comeco desta faixa. Antes devolvia o
       numero da conta, que fica abaixo do minimo e e preco que nao existe
       com essa taxa. */
    if (p < min) return { preco: min, motivo: '', teto: teto, faixa: ord[i] };
  }
  /* Nenhuma faixa fecha dentro de si mesma. */
  return { preco: null, motivo: algumaFecha ? 'acimaDaMedicao' : 'denominador', teto: teto, faixa: null };
}

/* Piso de queima: a margem minima para liquidar estoque, 15%. Assinatura
   antiga mantida de proposito (numero ou null), porque tres telas ja a
   chamam esperando isso. */
function pisoQueima_(custo, taxaPct, taxaFixa, canalObj) {
  return pisoNaEscada_(custo, canalObj, MARGEM_QUEIMA, taxaPct, taxaFixa).preco;
}
function fmtNum_(v) {
  return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* O fmtPct global poe "+" em valor positivo, porque foi feito pra
   variacao ("+12,3% vs mes anterior"). Taxa e margem nao levam sinal:
   "imposto +7,4%" nao faz sentido. Este aqui e o plano. */
function fmtPctPlano_(v, dec) {
  const d = dec === undefined ? 2 : dec;
  return (Number(v || 0) * 100).toLocaleString('pt-BR',
    { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
}

/**
 * Refaz SO os blocos que dependem do preço e dos acabamentos, sem tocar no
 * formulário. É o que permite digitar um preço inteiro sem o campo ser
 * destruído e recriado a cada tecla.
 */
function atualizarSaida_(el) {
  const canais = canaisDaConfig_();
  const canalObj = canais.find(c => c.canal === FICHA.canal) || canais[0];
  if (!canalObj) return;
  const r = calcularFicha_(FICHA.modelo, FICHA.tamanho, FICHA.tecido, FICHA.acabamentos, canalObj, Number(FICHA.preco) || 0);
  const preco = Number(FICHA.preco) || 0;
  const taxaRs = preco * r.taxaPct;
  const sobra = preco - taxaRs - r.fixa - r.custo;
  const mcPct = preco ? sobra / preco : 0;
  const p15 = pisoQueima_(r.custo, r.taxaPct, r.fixa, canalObj);
  const dfx = (precifConfig && precifConfig.despesasFixasPctPadrao) || 0;
  const fixasRs = preco * dfx;
  const lucro = sobra - fixasRs;

  const põe = (id, html) => { const e = document.getElementById(id); if (e) e.innerHTML = html; };
  põe('fpCusto', linhasCusto_(r));
  põe('fpVenda', linhasVenda_(r, preco, taxaRs, sobra, p15, dfx, fixasRs, lucro));
  põe('fpAvisos', avisosFicha_(r, preco, p15));
  põe('fpCanais', linhasCanais_(canais, preco));
  põe('fpAntecipa', linhasAntecipacao_(canais, preco));

  const hero = document.getElementById('fpHero');
  if (hero) {
    const calc = preco && !r.semTaxa;
    hero.className = 'fp-hero ' + (!calc ? '' : mcPct >= 0.30 ? 'ok' : mcPct >= MARGEM_QUEIMA ? 'warn' : 'crit');
    hero.innerHTML = '<span class="k">Margem de contribuição</span>'
      + '<span class="v">' + (calc ? fmtPctPlano_(mcPct) : '—') + '</span>'
      + '<span class="n">' + heroNota_(r, preco, sobra) + '</span>';
  }
}

function heroNota_(r, preco, sobra) {
  if (!preco) return 'Informe um preço de venda para ver.';
  if (r.semTaxa) return 'Sem taxa medida para R$ ' + fmtNum_(preco) + ' (falta a faixa ' + escapeHtml_(r.taxa.faixaFalta) + ').';
  return 'R$ ' + fmtNum_(sobra) + ' por peça vendida a R$ ' + fmtNum_(preco);
}

function renderPrecificacao(el) {
  const rend = rendimentoMapa_();
  const modelos = Object.keys(rend).sort();
  const canais = canaisDaConfig_();
  const mats = nomesDeMaterial_()
    .filter(n => ['Vivo', 'Elástico', 'Botão'].indexOf(n) < 0);

  if (!modelos.length || !canais.length) {
    /* Aqui a planilha RESPONDEU e veio vazia de verdade - falha de
       comunicacao ja foi barrada antes de chegar neste ponto. */
    el.innerHTML = '<div class="section-head"><h2 class="section-title">Ficha de Preço</h2></div>'
      + '<div class="state-msg">A planilha respondeu, mas veio vazio: '
      + [!modelos.length ? 'rendimento por tamanho (aba _Precificacao_Rendimento; confira se a linha 1 tem exatamente tipoProduto, tamanho, metros e metros2)' : '',
         !canais.length ? 'taxas por canal (aba _Precificacao_Config)' : ''].filter(Boolean).join(' e ')
      + '. Avise o chat DRE. <b>Não rode setupWorkbook</b>: ele regrava as abas com dados de exemplo e apaga o que foi preenchido à mão.</div>';
    return;
  }

  if (!FICHA.modelo || modelos.indexOf(FICHA.modelo) < 0) FICHA.modelo = modelos[0];
  const tamanhos = Object.keys(rend[FICHA.modelo] || {}).sort((a, b) => ORDEM_TAM.indexOf(a) - ORDEM_TAM.indexOf(b));
  if (!FICHA.tamanho || tamanhos.indexOf(FICHA.tamanho) < 0) FICHA.tamanho = tamanhos.indexOf('M') > -1 ? 'M' : (tamanhos[0] || '');
  if (!FICHA.canal || !canais.find(c => c.canal === FICHA.canal)) FICHA.canal = canais[0].canal;

  const canalObj = canais.find(c => c.canal === FICHA.canal);
  const r = calcularFicha_(FICHA.modelo, FICHA.tamanho, FICHA.tecido, FICHA.acabamentos, canalObj, Number(FICHA.preco) || 0);
  const preco = Number(FICHA.preco) || 0;

  const taxaRs = preco * r.taxaPct;
  const sobra = preco - taxaRs - r.fixa - r.custo;
  const mcPct = preco ? sobra / preco : 0;
  const p15 = pisoQueima_(r.custo, r.taxaPct, r.fixa, canalObj);
  const dfx = (precifConfig && precifConfig.despesasFixasPctPadrao) || 0;
  const fixasRs = preco * dfx;
  const lucro = sobra - fixasRs;

  const opt = (lista, sel) => lista.map((v, i) =>
    '<option value="' + i + '"' + (v === sel ? ' selected' : '') + '>' + escapeHtml_(v) + '</option>').join('');

  const calcHero = preco && !r.semTaxa;
  const heroCls = !calcHero ? '' : mcPct >= 0.30 ? 'ok' : mcPct >= MARGEM_QUEIMA ? 'warn' : 'crit';

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Ficha de Preço</h2>
      <div class="section-desc">Escolha o modelo, o tamanho e o tecido, e veja o custo real de produzir — e quanto sobra depois que cada canal cobra a parte dele.</div>
    </div>

    <div class="fp-controles">
      <div class="fp-campo"><label for="fpModelo">Modelo</label><select id="fpModelo">${opt(modelos, FICHA.modelo)}</select></div>
      <div class="fp-campo"><label for="fpTamanho">Tamanho</label><select id="fpTamanho">${opt(tamanhos, FICHA.tamanho)}</select></div>
      <div class="fp-campo"><label for="fpTecido">Tecido principal</label><select id="fpTecido">${opt([PADRAO_CANAL].concat(mats), FICHA.tecido || PADRAO_CANAL)}</select></div>
      <div class="fp-campo"><label for="fpCanal">Canal</label><select id="fpCanal">${opt(canais.map(c => c.canal), FICHA.canal)}</select></div>
      <div class="fp-campo"><label for="fpPreco">Preço de venda</label><input type="number" id="fpPreco" step="0.10" min="0" value="${FICHA.preco}"></div>
    </div>

    <div class="fp-card fp-acabamentos">
      <h3>Acabamentos — marque os que a peça leva</h3>
      <div class="fp-acab-lista">${listaAcabamentos_()}</div>
    </div>

    <div class="fp-painel">
      <div class="fp-card">
        <h3>Custo da peça</h3>
        <div class="fp-linhas" id="fpCusto">${linhasCusto_(r)}</div>
      </div>
      <div class="fp-card">
        <h3>O que sobra nesse canal</h3>
        <div class="fp-hero ${heroCls}" id="fpHero">
          <span class="k">Margem de contribuição</span>
          <span class="v">${calcHero ? fmtPctPlano_(mcPct) : '—'}</span>
          <span class="n">${heroNota_(r, preco, sobra)}</span>
        </div>
        <div class="fp-linhas" id="fpVenda">${linhasVenda_(r, preco, taxaRs, sobra, p15, dfx, fixasRs, lucro)}</div>
        <div id="fpAvisos">${avisosFicha_(r, preco, p15)}</div>
      </div>
    </div>

    <div class="panel">
      <h3>O mesmo produto em cada canal</h3>
      <div class="sub">Mesmo preço de venda, taxas diferentes — e o custo também muda, porque marketplace e Nuvemshop não usam o mesmo tecido nem a mesma costureira. <b>Piso</b> é o menor preço que ainda deixa 15% de margem de contribuição.</div>
      <div style="overflow-x:auto;"><table class="simple fp-tabela">
        <thead><tr>
          <th>Canal</th><th class="num">Custo</th><th class="num">Taxa %</th><th class="num">Taxa R$</th>
          <th class="num">Fixa</th><th class="num">Sobra</th><th class="num">MC</th><th class="num">Piso 15%</th><th>Situação</th>
        </tr></thead>
        <tbody id="fpCanais">${linhasCanais_(canais, preco)}</tbody>
      </table></div>
    </div>

    ${tabelaPisos_(modelos, canais, dfx)}

    <div class="alerta info">
      <b>Margem de contribuição</b> é o que sobra depois do custo de produzir e das taxas do canal — antes das despesas fixas da empresa (hoje ${fmtPctPlano_(dfx)} do faturamento). É a régua certa para decidir preço e promoção, porque o custo fixo já está pago de qualquer jeito.
      O <b>piso de 15%</b> é a margem mínima para queima de estoque.
      <b>Acabamentos</b> podem ser combinados — cada um marcado soma seu custo, e a quantidade vem preenchida com o padrão da peça. Só o <b>tule</b> desconta metros do tecido principal, porque a manga é de tule e não se corta manga de cetim; guipir, chantily e vivo são aplicados por cima e só somam.
      A <b>taxa fixa</b> da Shopee entra como taxa de canal, não como custo da peça — nas fichas antigas ela estava somada ao custo, o que fazia a peça parecer cara também na Nuvemshop, onde essa cobrança não existe.
    </div>

    <div class="panel">
      <h3>Simulação: e se eu antecipar?</h3>
      <div class="sub">Só para ter noção do real. A antecipação é <b>custo financeiro</b>: não entra na taxa do canal nem na margem acima, e só existe se você antecipar. Ela é cobrada sobre o que o canal <b>libera</b> (preço − taxa − fixa). A taxa vem do DRE, com a data da medição.</div>
      <div style="overflow-x:auto;"><table class="simple fp-tabela">
        <thead><tr>
          <th>Canal</th><th>Antecipação</th><th class="num">Liberado</th><th class="num">Custo antecipar</th>
          <th class="num">Sobra sem</th><th class="num">Sobra com</th><th>Situação com</th>
        </tr></thead>
        <tbody id="fpAntecipa">${linhasAntecipacao_(canais, preco)}</tbody>
      </table></div>
    </div>
  `;

  const liga = (id, campo) => {
    const e = document.getElementById(id);
    if (!e) return;
    const ev = e.tagName === 'SELECT' ? 'change' : 'input';
    e.addEventListener(ev, (evt) => {
      if (e.tagName === 'SELECT') {
        const lista = id === 'fpModelo' ? modelos
          : id === 'fpTamanho' ? tamanhos
            : id === 'fpTecido' ? [PADRAO_CANAL].concat(mats)
              : canais.map(c => c.canal);
        let v = lista[Number(evt.target.value)] || lista[0];
        if (v === PADRAO_CANAL) v = '';
        FICHA[campo] = v;
        if (id === 'fpModelo') FICHA.tamanho = '';
      } else {
        FICHA[campo] = evt.target.value;
        /* Redesenhar tudo a cada tecla destruia o proprio campo em que a
           pessoa digita: o cursor voltava pro inicio e "129" virava "921".
           Numero so mexe na saida, entao atualiza so ela e o input fica
           intacto - nem foco nem cursor se perdem. */
        atualizarSaida_(el);
        return;
      }
      renderPrecificacao(el);
    });
  };
  liga('fpModelo', 'modelo'); liga('fpTamanho', 'tamanho'); liga('fpTecido', 'tecido');
  liga('fpCanal', 'canal'); liga('fpPreco', 'preco');

  (precifAcabamentos || []).forEach((a, i) => {
    const cb = document.getElementById('fpAc' + i);
    const qt = document.getElementById('fpAcM' + i);
    if (!cb || !qt) return;
    cb.addEventListener('change', () => {
      if (cb.checked) FICHA.acabamentos[a.acabamento] = Number(qt.value) || a.metros;
      else delete FICHA.acabamentos[a.acabamento];
      renderPrecificacao(el);
    });
    qt.addEventListener('input', () => {
      if (!cb.checked) return;
      FICHA.acabamentos[a.acabamento] = Number(qt.value) || 0;
      atualizarSaida_(el);   // mesmo motivo do preço: nao recriar o campo
    });
  });

}

/* Lista de acabamentos com checkbox e quantidade editável. A quantidade
   nasce com o padrão do catálogo e só fica ativa quando marcado. */
function listaAcabamentos_() {
  const acabs = precifAcabamentos || [];
  if (!acabs.length) return '<div class="state-msg">Nenhum acabamento cadastrado em _Precificacao_Acabamentos.</div>';
  const mats = materialPorNome_();
  return acabs.map((a, i) => {
    const marcado = FICHA.acabamentos[a.acabamento] !== undefined;
    const metros = marcado ? FICHA.acabamentos[a.acabamento] : a.metros;
    const m = mats[a.material];
    return '<div class="fp-acab' + (marcado ? '' : ' off') + '">'
      + '<input type="checkbox" id="fpAc' + i + '"' + (marcado ? ' checked' : '') + '>'
      + '<label for="fpAc' + i + '">' + escapeHtml_(a.acabamento)
      + (a.substituiTecido ? ' <span class="pill md">substitui tecido</span>' : '')
      + '<small>' + escapeHtml_(a.material) + ' · R$ ' + fmtNum_(m ? m.valorPorMetro : 0) + '/m</small></label>'
      + '<input type="number" id="fpAcM' + i + '" step="0.05" min="0" value="' + metros + '"'
      + (marcado ? '' : ' disabled') + '>'
      + '<span class="un">m</span></div>';
  }).join('');
}

function linhasCusto_(r) {
  const L = [];
  const li = (rot, sub, val, cls) =>
    L.push('<div class="fp-l ' + (cls || '') + '"><span class="rot">' + rot
      + (sub ? '<small>' + escapeHtml_(sub) + '</small>' : '')
      + '</span><span class="val">R$ ' + fmtNum_(val) + '</span></div>');

  li(escapeHtml_(r.nomeTecido || 'Tecido') + (r.padraoDoCanal ? ' <span class="pill md">padrão ' + escapeHtml_(r.canal.grupo) + '</span>' : ''),
    fmtNum_(r.metrosPrinc) + ' m × R$ ' + fmtNum_(r.mat ? r.mat.valorPorMetro : 0) + '/m', r.custoTecido);
  r.detAcab.forEach(a => {
    li(escapeHtml_(a.nome) + (a.substitui ? ' <span class="pill md">no lugar do tecido</span>' : ''),
      fmtNum_(a.metros) + ' m × R$ ' + fmtNum_(a.unit) + '/m', a.valor);
  });
  r.detTam.forEach(a => li(escapeHtml_(a.nome), fmtNum_(a.qtd) + ' m × R$ ' + fmtNum_(a.unit) + '/m', a.valor, 'sub'));

  /* Cada item da ficha aparece com a conta na frente. Item que veio de
     excecao do modelo ganha selo, pra voce enxergar de relance o que
     aquele modelo tem de diferente do tipo dele. */
  const doGrupo = (g) => r.itensFicha.filter(x => x.grupo === g);
  const linhaItem = (a) => li(
    escapeHtml_(a.item) + (a.doModelo ? ' <span class="pill md">só neste modelo</span>' : ''),
    fmtNum_(a.qtd) + ' × R$ ' + fmtNum_(a.unit) + (a.nota ? ' · ' + escapeHtml_(a.nota) : ''),
    a.valor, 'sub');

  doGrupo('Aviamento').forEach(linhaItem);
  li('Corte', escapeHtml_(r.tipoPeca || '—') + ' · por peça', r.custoCorte);
  li('Costura', escapeHtml_(r.tipoPeca || '—') + ' em ' + escapeHtml_(r.canal.grupo), r.custoCostura);
  doGrupo('Mão de obra').forEach(linhaItem);
  li('Custo de fabricação', 'tecido, aviamento, corte e costura', r.custoFabricacao, 'tot');

  const emb = doGrupo('Embalagem');
  if (emb.length) {
    emb.forEach(linhaItem);
    li('Custo até a porta', 'com embalagem e envio', r.custo, 'tot destaque');
  } else {
    li('Custo até a porta', '', r.custo, 'tot destaque');
  }
  return L.join('');
}

/* Imposto, comissao e cada extra saem em linha propria. Antes vinham
   somados num "Taxas do canal (28,62%)" com o detalhe em letra miuda, e a
   pergunta "onde esta o imposto?" e a prova de que nao dava pra achar. */
function linhasVenda_(r, preco, taxaRs, sobra, p15, dfx, fixasRs, lucro) {
  const V = [];
  const vi = (rot, sub, val, cls) =>
    V.push('<div class="fp-l ' + (cls || '') + '"><span class="rot">' + rot
      + (sub ? '<small>' + escapeHtml_(sub) + '</small>' : '')
      + '</span><span class="val">' + val + '</span></div>');

  /* SEM PRECO, as linhas de taxa mostram travessao e nao "- R$ 0,00".
     Em 14/09/2026 a Karolyne perguntou "nao entendi essas taxas 0.00": a ficha
     estava com preco vazio, e todas as taxas sao percentual SOBRE o preco, logo
     zero. Mas "- R$ 0,00" nao le como "ainda nao calculado" - le como "este
     canal nao cobra nada", que e o oposto do que a ficha existe para dizer. E o
     Lucro aparecia em VERMELHO com o custo inteiro, como se a peca desse
     prejuizo, quando era so custo sem receita do outro lado.

     Mesma regra do hero, que ja fazia certo ("Informe um preco de venda para
     ver"): numero que depende do preco so aparece quando existe preco. */
  /* Preço fora das faixas medidas: mesma regra, travessão em tudo que
     depende da taxa (ver taxaNoPreco_). */
  const calc = preco && !r.semTaxa;
  const q = (v) => calc ? '− R$ ' + fmtNum_(v) : '—';

  vi('Preço de venda', preco ? '' : 'digite acima para calcular as taxas',
    preco ? 'R$ ' + fmtNum_(preco) : '—');
  vi('Custo até a porta', 'fabricação + embalagem', '− R$ ' + fmtNum_(r.custo));

  vi('Imposto (' + fmtPctPlano_(r.taxa.imp) + ')', '', q(preco * r.taxa.imp), 'sub');
  vi('Comissão (' + fmtPctPlano_(r.taxa.com) + ')',
    escapeHtml_(r.canal.canal) + (r.faixa ? ' · faixa ' + escapeHtml_(r.faixa) : ''),
    q(preco * r.taxa.com), 'sub');
  r.taxa.ex.forEach(e => vi(escapeHtml_(e[0]) + ' (' + fmtPctPlano_(e[1]) + ')', '',
    q(preco * e[1]), 'sub'));
  if (r.fixa) vi('Taxa fixa por item', escapeHtml_(r.canal.canal)
    + (r.faixa ? ' cobra nesta faixa' : ' cobra por item vendido'),
    '− R$ ' + fmtNum_(r.fixa), 'sub');
  if (preco && r.semTaxa) vi('Taxa do canal', 'sem medição: falta a faixa ' + r.taxa.faixaFalta, '—', 'sub');

  vi('Margem de contribuição', 'antes das despesas fixas',
    calc ? 'R$ ' + fmtNum_(sobra) : '—',
    'tot' + (calc && sobra < 0 ? ' neg' : ''));

  /* Rateio das despesas fixas: aluguel, salarios, energia. Vem da aba
     _Despesas_Fixas dividida pela receita media dos ultimos meses da DRE,
     entao acompanha o faturamento sozinho. Sem ele a ficha parava na
     margem de contribuicao e nao dava pra saber se a peca da lucro. */
  vi('Despesas fixas (' + fmtPctPlano_(dfx) + ')', 'rateio sobre o faturamento',
    q(fixasRs), 'sub');
  vi('Lucro',
    calc ? fmtPctPlano_(lucro / preco) + ' do preço'
         : preco ? 'sem taxa medida para este preço, não há lucro a calcular'
         : 'sem preço não há lucro a calcular — o piso abaixo é a resposta útil',
    calc ? 'R$ ' + fmtNum_(lucro) : '—',
    'tot destaque' + (calc && lucro < 0 ? ' neg' : ''));

  vi('Piso para 15% de margem', 'só para queima — ignora as despesas fixas de propósito',
    p15 ? 'R$ ' + fmtNum_(p15) : '—');
  return V.join('');
}

function avisosFicha_(r, preco, p15) {
  const a = r.avisos.slice();
  /* Custo fixo 0% nao e "sem custo fixo": e config que veio vazio (o
     fallback de precifConfig poe 0). Sem este aviso o lucro sai plausivel e
     nao paga aluguel nem salario - e no app so de Precificacao (06/10/2026)
     ninguem esta a uma aba do Custo Fixo para estranhar. */
  if (!(precifConfig && precifConfig.despesasFixasPctPadrao > 0)) {
    a.unshift('ATENÇÃO: o custo fixo veio 0% da planilha, então o lucro abaixo NÃO desconta aluguel, '
      + 'salários e demais despesas fixas. Não decida preço com esta tela até isso aparecer preenchido.');
  }
  if (preco && p15 && preco < p15) a.push('A R$ ' + fmtNum_(preco) + ' este produto está abaixo do piso de queima (R$ ' + fmtNum_(p15) + ').');
  return a.length ? '<div class="fp-aviso">' + a.map(escapeHtml_).join(' ') + '</div>' : '';
}

/*
 * QUANTO CADA PECA PRECISA CUSTAR PARA PAGAR O CUSTO FIXO.
 *
 * DE ONDE VEIO: em 14/09/2026 o custo fixo por peca estava sendo aplicado pela
 * METADE (19,4% em vez de ~38,8%, por receita dobrada na conta - ver
 * getDreRows_). Corrigido, a Karolyne perguntou quais fichas "mudam de lado".
 *
 * A regra e exata: muda de lado a ficha cuja MARGEM DE CONTRIBUICAO esta entre
 * a % antiga e a nova. Acima da nova ja dava lucro e continua; abaixo da antiga
 * ja dava prejuizo e continua. Quem vira e quem esta na faixa do meio.
 *
 * Mas nao existe LISTA de fichas para varrer - a rota `precificacao` devolveu
 * 0 itens no testarRotas de hoje, porque a Ficha de Preco e calculadora, uma
 * peca por vez, e nao cadastro de precos. Entao a pergunta certa nao e "qual
 * muda", e "quanto cada peca precisa custar para se pagar". Esta tabela.
 *
 * A CONTA, e ela e brutal quando escrita:
 *
 *     preco x (1 - carga do canal - custo fixo %) = custo + taxa fixa
 *
 * Quanto sobra do preco depende da faixa e sai da Config, nunca deste
 * comentario: ate 08/12/2026 estava escrito aqui "carga ~50,8%, custo fixo
 * ~38,8%, piso de DEZ VEZES o custo", numeros de uma medicao antiga que
 * ninguem reviu. Com as 3 faixas medidas em 08/12 a carga da Shopee e cerca
 * de 30% na faixa 1 e 24% nas faixas 2 e 3, e o piso da entre 2 e 2,5 vezes
 * o custo. Por isso o rodape agora e `explicacaoPisos_`, que LE a Config.
 *
 * Quando o denominador fica <= 0, nao existe preco que feche - e a tabela diz
 * isso com palavra, nao com um numero gigante que pareceria meta de preco.
 *
 * O tamanho usado e o M quando o modelo tem, senao o do meio da grade: e a
 * peca representativa. Tamanho maior gasta mais tecido e piora; menor melhora.
 */
function tabelaPisos_(modelos, canais, dfx) {
  const rend = rendimentoMapa_();
  const tamDe = (m) => {
    const t = Object.keys(rend[m] || {}).sort((x, y) => ORDEM_TAM.indexOf(x) - ORDEM_TAM.indexOf(y));
    if (!t.length) return '';
    return t.indexOf('M') >= 0 ? 'M' : t[Math.floor(t.length / 2)];
  };

  /* O preco que zera o LUCRO (ja com o rateio do custo fixo) sai da MESMA
     escada de faixas do piso de queima - `pisoNaEscada_`, com alvo `dfx` em
     vez de 15%. Ate 08/12/2026 havia aqui uma copia de uma linha so, que
     dividia com a tarifa da faixa 1 e nao testava se o preco que saiu cabe
     nela: toda peca de custo acima de ~R$ 28,18 aparecia com piso baixo. */

  /* `linhas` voltou a ser declarada em 08/12/2026. O commit 917dd9a, do mesmo
     dia, apagou o `let linhas = ''` junto com a copia do piso que ele removia.
     Sem a declaracao, o `linhas +=` do laco e o ${linhas} do template LEEM uma
     variavel que nao existe, e ReferenceError derruba o painel inteiro - a
     tabela de pisos sumiu da tela e nao avisou. Declaracao apagada por engano
     nao da erro de sintaxe: da erro so quando roda. */
  let linhas = '';
  let impossiveis = 0, semMedicao = 0, total = 0;

  /* O CUSTO SAI DA CELULA E VIRA COLUNA quando e o mesmo em todos os canais.
     Ate 08/12/2026 cada celula repetia "custo 13,85 · carga ... · queima ...",
     cinco vezes o MESMO custo na mesma linha. Isso empurrava a tabela para
     fora da tela (a Karol tinha de arrastar para o lado para ver a SHEIN) e
     ainda escondia o que de fato muda entre canais, que e a carga. O custo so
     difere por canal quando o tecido ou a costureira diferem; quando difere,
     ele volta para dentro da celula, onde a comparacao precisa dele. */
  modelos.forEach((m) => {
    const tam = tamDe(m);
    if (!tam) return;

    const col = canais.map((c) => {
      const r = calcularFicha_(m, tam, '', [], c, 0);
      return {
        custo: r.custo,
        piso: pisoNaEscada_(r.custo, c, dfx, r.taxaPct, r.fixa),
        queima: pisoQueima_(r.custo, r.taxaPct, r.fixa, c),
        carga: r.taxaPct
      };
    });
    const custoIgual = col.every((x) => Math.abs(x.custo - col[0].custo) < 0.005);

    let celulas = '';
    col.forEach((x) => {
      total++;
      if (x.piso.preco === null && x.piso.motivo === 'acimaDaMedicao') semMedicao++;
      else if (x.piso.preco === null) impossiveis++;

      const valor = x.piso.preco !== null
        ? 'R$ ' + fmtNum_(x.piso.preco)
        : (x.piso.motivo === 'acimaDaMedicao'
            ? '<span title="A ultima faixa de taxa medida vai ate R$ ' + fmtNum_(x.piso.teto)
              + '. Acima dela o piso sairia de uma taxa que ninguem mediu.">sem medição</span>'
            : 'não fecha');

      const detalhe = (custoIgual ? '' : 'custo ' + fmtNum_(x.custo) + ' · ')
        + 'carga ' + fmtPctPlano_(x.carga)
        + (x.queima ? ' · queima ' + fmtNum_(x.queima) : '');

      celulas += '<td class="num' + (x.piso.preco === null ? ' val-out' : '') + '">'
        + valor + '<small>' + detalhe + '</small></td>';
    });

    linhas += '<tr><th scope="row">' + escapeHtml_(m)
      + '<small>tam ' + escapeHtml_(tam) + '</small></th>'
      + (custoIgual ? '<td class="num custo">' + fmtNum_(col[0].custo) + '</td>'
                    : '<td class="num custo">—</td>')
      + celulas + '</tr>';
  });

  return `<div class="panel">
    <h3>Quanto cada peça precisa custar para pagar o custo fixo</h3>
    <div class="sub">Preço que <b>zera o lucro</b> — já com o rateio de
      <b>${fmtPctPlano_(dfx)}</b> de custo fixo. Abaixo dele a peça vende e a empresa
      perde. É diferente do <b>piso de queima</b> (embaixo, em cinza), que ignora o
      custo fixo de propósito e serve só para liquidar estoque.
      O tamanho de cada linha é o representativo do modelo (M quando existe); tamanho
      maior gasta mais tecido e piora o piso.</div>
    <div style="overflow-x:auto;"><table class="simple pisos">
      <thead><tr><th>Modelo</th><th class="num custo">Custo</th>${canais.map(c => '<th class="num">' + escapeHtml_(String(c.canal).replace(/_/g, ' ')) + '</th>').join('')}</tr></thead>
      <tbody>${linhas}</tbody>
    </table></div>
    ${impossiveis ? `<div class="alerta warn"><b>${impossiveis} de ${total} combinações
      não fecham a nenhum preço.</b> Quando a carga do canal somada ao custo fixo passa
      de 100% do preço, não existe preço que pague a peça — aumentar o preço aumenta a
      comissão na mesma proporção. Nesses casos a decisão não é de preço: é sair do
      canal, cortar custo fixo, ou tratar aquele produto como isca e ganhar em
      outro.</div>` : ''}
    ${semMedicao ? `<div class="alerta warn"><b>${semMedicao} de ${total} combinações
      pedem preço acima da última faixa de taxa medida.</b> A conta fecha, mas só a um
      preço que a medição não cobre — na Shopee a última faixa vai até R$ 149,99. Preço
      acima disso não herda a taxa da faixa de baixo: número plausível e inventado é
      pior que travessão. Para ter piso aqui, o DRE precisa medir a faixa que falta.</div>` : ''}
    ${explicacaoPisos_(canais, dfx)}
  </div>`;
}

/* O RODAPE DA FICHA DE PRECO LE A CONFIG, NAO UM TEXTO MEU.
 *
 * Ate 08/12/2026 havia aqui prosa fixa: "na Shopee a carga e ~50,8%" e
 * "custo fixo R$ 21.116,59 por mes". Os dois numeros vieram de uma medicao
 * de setembro e ninguem os reviu quando a medicao mudou - a carga real da
 * Shopee, medida em 08/12, e cerca de 30% na faixa 1 e 24% nas faixas 2 e 3,
 * ou seja o texto estava ~21 a ~27 pontos acima, e dizia que o piso era de
 * DEZ VEZES o custo quando sao 2 a 2,5 vezes. Numero fixo escrito a mao sobre
 * grandeza que muda nao fica desatualizado: fica errado, e com a autoridade
 * de quem esta na tela.
 *
 * Entao agora cada numero sai de `canais` (a _Precificacao_Config) e a data
 * sai do NOME da tarifa, onde a medicao ja a escreve. O texto envelhece junto
 * com a medicao, que e a unica forma de ele nao mentir sozinho de novo. */
function cargasDeCanal_(c) {
  const somaEx = (ex) => ex.reduce((t, e) => t + e[1], 0);
  const f = c.faixas;
  if (!f || f.length <= 1) {
    return [{ rotulo: '', pct: c.imp + c.com + somaEx(c.ex), fixa: c.fixa }];
  }
  return faixasOrdenadas_(f).map((fx) => {
    const ex = [];
    if (fx.extra1Nome && fx.extra1Pct) ex.push([fx.extra1Nome, Number(fx.extra1Pct) || 0]);
    if (fx.extra2Nome && fx.extra2Pct) ex.push([fx.extra2Nome, Number(fx.extra2Pct) || 0]);
    const max = Number(fx.precoMax) || 0;
    const min = Number(fx.precoMin) || 0;
    return {
      rotulo: max ? 'até R$ ' + fmtNum_(max) : 'acima de R$ ' + fmtNum_(min),
      pct: (Number(fx.impostosPct) || 0) + (Number(fx.comissaoPct) || 0) + somaEx(ex),
      fixa: Number(fx.taxaFixaReais) || 0
    };
  });
}

/* A data da medicao mora no NOME da tarifa ("20% + 4,50/peca ... medidos
   08/12/2026"), que e onde quem mede a escreve. Ler dali em vez de manter uma
   data a parte evita o par classico: numero novo com data velha. */
function dataDaMedicao_(c) {
  const alvos = (c.faixas && c.faixas.length) ? c.faixas : [c];
  const nomes = [];
  alvos.forEach((x) => {
    if (x.extra1Nome) nomes.push(String(x.extra1Nome));
    if (x.extra2Nome) nomes.push(String(x.extra2Nome));
  });
  const m = nomes.join(' ').match(/(\d{2}\/\d{2}\/\d{4})/);
  return m ? m[1] : '';
}

function explicacaoPisos_(canais, dfx) {
  const shopee = (canais || []).find((c) => /shopee/i.test(c.canal));
  const site = (canais || []).find((c) => /nuvem|site/i.test(c.canal));
  if (!shopee) return '';

  const fs = cargasDeCanal_(shopee);
  const dt = dataDaMedicao_(shopee);
  const lista = fs.map((f) => '<b>' + fmtPctPlano_(f.pct) + '</b>'
    + (f.rotulo ? ' ' + f.rotulo : '')
    + (f.fixa ? ' (mais R$ ' + fmtNum_(f.fixa) + ' fixos)' : '')).join(' · ');

  /* O multiplicador e CALCULADO, nunca afirmado: e 1 / (o que sobra). Faixa
     que nao fecha aparece com palavra, igual ao resto da tela. */
  const sobra1 = 1 - fs[0].pct - dfx;
  const mult = sobra1 > 0
    ? '<b>' + fmtNum_(1 / sobra1) + ' vezes</b> o custo de fabricação'
    : '<b>nenhum preço fecha</b> nessa faixa';

  const fraseSite = site
    ? ' O <b>canal</b> muda isso: o site cobra ' + fmtPctPlano_(cargasDeCanal_(site)[0].pct)
      + ' contra os ' + fmtPctPlano_(fs[0].pct) + ' da primeira faixa da Shopee.'
    : '';

  return `<div class="alerta info"><b>De onde vem o tamanho desses números.</b> A conta é
      <code>preço × (1 − carga do canal − custo fixo %) = custo da peça</code>.
      Na Shopee a carga cobra por faixa de preço: ${lista}${dt ? ', medida em ' + dt : ''}.
      Com o custo fixo rateado de <b>${fmtPctPlano_(dfx)}</b> do faturamento, sobram
      <b>${fmtPctPlano_(sobra1 > 0 ? sobra1 : 0)}</b> do preço na primeira faixa para pagar
      a peça — por isso o piso fica em torno de ${mult}.${fraseSite}
      <small>Os números desta caixa são lidos da configuração de tarifas, não escritos
      à mão: quando o DRE remedir, eles mudam sozinhos.</small></div>`;
}


/* SIMULACAO COM ANTECIPACAO (pedido da Karol, 19/10/2026). Antecipacao e
   custo FINANCEIRO (regra 2 do CLAUDE.md): nao muda a taxa do canal nem a MC
   oficial - e uma linha a parte, "pra ter nocao do real" se ela antecipar.
   Incide sobre o que o canal LIBERA (preco - taxa - fixa), nao sobre o preco.
   A taxa vem do DRE, fonte unica, sempre com a data da medicao: o campo
   antecipacaoPct/antecipacaoMedidoEm do canal no Precificacao_Config. Enquanto
   o DRE nao gravar la, vale a medicao dele de 28/09 do Acelera (5,06%) - e o
   ML/MP aparece "nao medido", nunca um numero chutado. */
/* ML medido pelo DRE em 19/10/2026 (593 pagamentos jul-set): no periodo a
   loja NAO antecipou recebivel; o unico custo do vendedor e o
   mp_financing_1x_fee, 0,03% a 0,07% do liberado (o juro do parcelamento e
   pago pelo comprador - financing_fee = financing_transfer ao centavo). Se ela
   ligar a antecipacao de recebiveis do MP, o custo aparece nas LIBERACOES e
   nao esta neste numero. Acelera: 5,06% de 28/09 segue provisorio ate o DRE
   remedir a taxa CONDICIONAL (de quem antecipa aquela venda), que e a que esta
   simulacao precisa - o percentual medio diluido subestimaria. */
const ANTECIPACAO_PROVISORIA_ = {
  shopee: { pct: 0.0506, medidoEm: '2026-09-28', nome: 'Acelera (Shopee)',
            nota: 'provisório: o DRE vai remedir a taxa de quem antecipa' },
  ml: { pct: 0.0007, medidoEm: '2026-10-19', nome: 'Mercado Pago',
        nota: 'sem antecipação de recebíveis no período medido (jul–set/2026): o custo é só a tarifa do parcelamento 1x. Se ligar a antecipação do Mercado Pago, o custo real será maior' }
};
function antecipacaoDoCanal_(c) {
  const cfg = ((precifConfig && precifConfig.canais) || {})[c.canal] || {};
  const tipo = /shopee/i.test(c.canal) ? 'shopee' : /mercado/i.test(c.canal) ? 'ml' : null;
  if (!tipo) return null;
  if (cfg.antecipacaoPct !== undefined && cfg.antecipacaoPct !== '') {
    return { tipo: tipo, pct: Number(cfg.antecipacaoPct) || 0, medidoEm: cfg.antecipacaoMedidoEm || '', nome: tipo === 'shopee' ? 'Acelera (Shopee)' : 'Antecipação Mercado Pago', provisoria: false };
  }
  const prov = ANTECIPACAO_PROVISORIA_[tipo];
  return prov ? Object.assign({ tipo: tipo, provisoria: true }, prov)
    : { tipo: tipo, pct: null, medidoEm: '', nome: 'Antecipação Mercado Pago', provisoria: true };
}
function linhasAntecipacao_(canais, preco) {
  const alvo = canais.filter(c => antecipacaoDoCanal_(c));
  if (!alvo.length) return '<tr><td colspan="7" style="color:var(--muted);">Nenhum canal Shopee ou Mercado Livre na configuração.</td></tr>';
  return alvo.map(function (c) {
    const a = antecipacaoDoCanal_(c);
    const rc = calcularFicha_(FICHA.modelo, FICHA.tamanho, FICHA.tecido, FICHA.acabamentos, c, preco);
    const t = preco * rc.taxaPct;
    const s = preco - t - rc.fixa - rc.custo;
    const liberado = Math.max(0, preco - t - rc.fixa);
    const data = a.medidoEm ? fmtDataBR(new Date(String(a.medidoEm).slice(0, 10) + 'T00:00:00')) : '';
    if (preco && rc.semTaxa) {
      return '<tr><td>' + escapeHtml_(c.canal) + '</td><td>' + a.nome + '</td>'
        + '<td class="num" colspan="5" style="color:var(--muted);">sem taxa do canal medida para este preço (falta a faixa '
        + escapeHtml_(rc.taxa.faixaFalta) + ')</td></tr>';
    }
    if (a.pct === null) {
      return '<tr><td>' + escapeHtml_(c.canal) + '</td><td>' + a.nome + '</td>'
        + '<td class="num" colspan="5" style="color:var(--muted);">taxa ainda não medida pelo DRE — sem número até medir</td></tr>';
    }
    const custoAnt = liberado * a.pct;
    const sCom = s - custoAnt;
    const mpSem = preco ? s / preco : 0, mpCom = preco ? sCom / preco : 0;
    return '<tr><td>' + escapeHtml_(c.canal) + '</td>'
      + '<td>' + a.nome + '<small>' + fmtPctPlano_(a.pct) + ' sobre o liberado' + (data ? ' · medido ' + data : '')
      + (a.nota ? ' · ' + escapeHtml_(a.nota) : (a.provisoria ? ' · provisório' : '')) + '</small></td>'
      + '<td class="num">R$ ' + fmtNum_(liberado) + '</td>'
      + '<td class="num val-out">' + (preco ? '−R$ ' + fmtNum_(custoAnt) : '—') + '</td>'
      + '<td class="num">' + (preco ? 'R$ ' + fmtNum_(s) + '<small>' + fmtPctPlano_(mpSem) + '</small>' : '—') + '</td>'
      + '<td class="num"><b>' + (preco ? 'R$ ' + fmtNum_(sCom) : '—') + '</b><small>' + (preco ? fmtPctPlano_(mpCom) : '') + '</small></td>'
      + '<td>' + (!preco ? '' : mpCom >= 0.30 ? '<span class="pill ok">saudável</span>'
          : mpCom >= MARGEM_QUEIMA ? '<span class="pill md">só para queima</span>'
          : mpCom > 0 ? '<span class="pill no">abaixo do piso</span>' : '<span class="pill no">no prejuízo</span>') + '</td></tr>';
  }).join('');
}

function linhasCanais_(canais, preco) {
  return canais.map(c => {
    const rc = calcularFicha_(FICHA.modelo, FICHA.tamanho, FICHA.tecido, FICHA.acabamentos, c, preco);
    const t = preco * rc.taxaPct;
    const s = preco - t - rc.fixa - rc.custo;
    const mp = preco ? s / preco : 0;
    const pc = pisoQueima_(rc.custo, rc.taxaPct, rc.fixa, c);
    if (preco && rc.semTaxa) {
      return '<tr class="' + (c.canal === FICHA.canal ? 'fp-atual' : '') + '">'
        + '<td>' + escapeHtml_(c.canal) + '</td>'
        + '<td class="num">R$ ' + fmtNum_(rc.custo) + '</td>'
        + '<td class="num" colspan="5" style="color:var(--muted);">sem taxa medida para este preço (falta a faixa '
        + escapeHtml_(rc.taxa.faixaFalta) + ')</td>'
        + '<td class="num fp-piso">' + (pc ? 'R$ ' + fmtNum_(pc) : '—') + '</td>'
        + '<td><span class="pill md">sem medição</span></td></tr>';
    }
    /* Quatro faixas, não três: margem positiva mas abaixo do piso não é
       prejuízo — é venda que não paga a parte dela do custo fixo. */
    const sit = !preco ? '<span class="pill md">sem preço</span>'
      : mp >= 0.30 ? '<span class="pill ok">saudável</span>'
        : mp >= MARGEM_QUEIMA ? '<span class="pill md">só para queima</span>'
          : mp > 0 ? '<span class="pill no">abaixo do piso</span>'
            : '<span class="pill no">no prejuízo</span>';
    return '<tr class="' + (c.canal === FICHA.canal ? 'fp-atual' : '') + '">'
      + '<td>' + escapeHtml_(c.canal) + (c.ok ? '' : ' <span class="pill md">a confirmar</span>') + '</td>'
      + '<td class="num">R$ ' + fmtNum_(rc.custo) + '</td>'
      + '<td class="num">' + fmtPctPlano_(rc.taxaPct) + '</td>'
      + '<td class="num">R$ ' + fmtNum_(t) + '</td>'
      + '<td class="num">' + (rc.fixa ? 'R$ ' + fmtNum_(rc.fixa) : '—') + '</td>'
      + '<td class="num">R$ ' + fmtNum_(s) + '</td>'
      + '<td class="num">' + (preco ? fmtPctPlano_(mp) : '—') + '</td>'
      + '<td class="num fp-piso">' + (pc ? 'R$ ' + fmtNum_(pc) : '—') + '</td>'
      + '<td>' + sit + '</td></tr>';
  }).join('');
}


function renderPrecificacaoTabela_() {
  const tbl = document.getElementById('precifTabela');
  if (!tbl) return;
  const produtos = precifProdutos || [];
  const filtrados = produtos.filter(p => {
    if (precifFiltroCanal && p.canal !== precifFiltroCanal) return false;
    if (precifBusca && p.nome.toLowerCase().indexOf(precifBusca.toLowerCase()) < 0) return false;
    return true;
  });

  let html = '<tr><th>Nome</th><th>Canal</th><th>Preço</th><th>Custo</th><th>Margem</th><th>Markup</th><th></th></tr>';

  if (precifExpandidoId === '__novo__') {
    html += linhaEditavelHtml_(precifDraftOrigem, '__novo__');
  }
  if (!filtrados.length && precifExpandidoId !== '__novo__') {
    html += '<tr><td colspan="7" style="padding:24px; text-align:center; color:var(--muted);">Nenhum produto ainda. Clique em "+ Novo produto" pra começar.</td></tr>';
  }
  filtrados.forEach(p => {
    html += precifExpandidoId === p.id ? linhaEditavelHtml_(p, p.id) : linhaResumoHtml_(p);
  });

  tbl.innerHTML = html;
  ligarEventosPrecifTabela_(tbl);
}

function linhaResumoHtml_(p) {
  const canalCfg = (precifConfig.canais || {})[p.canal];
  const tagCls = 'precif-canal-tag' + (canalCfg && !canalCfg.confirmado ? ' nao-confirmado' : '');
  return `<tr>
    <td>${escapeHtml_(p.nome)}</td>
    <td><span class="${tagCls}">${CANAL_LABELS[p.canal] || p.canal}</span></td>
    <td>${fmtBRL(p.precoVenda, 2)}</td>
    <td>${fmtBRL(p.custoProdutoSnapshot, 2)}</td>
    <td>${fmtPct(p.lucroPctSnapshot)}</td>
    <td>${p.markupSnapshot ? p.markupSnapshot.toFixed(2) + '×' : '—'}</td>
    <td><div class="precif-row-acoes">
      <button type="button" class="editar" data-id="${p.id}">Editar</button>
      <button type="button" class="duplicar" data-id="${p.id}">Duplicar</button>
      <button type="button" class="excluir" data-id="${p.id}">Excluir</button>
    </div></td>
  </tr>`;
}

function materialCatalogoOptions_() {
  return (precifMateriais || []).map((m, i) =>
    `<option value="${i}">${escapeHtml_((m.fornecedor ? m.fornecedor + ' - ' : '') + m.material)} (R$${m.valor.toFixed(2)}/m)</option>`
  ).join('');
}
function funcionarioCatalogoOptions_() {
  return (precifFuncionarios || []).map((f, i) =>
    `<option value="${i}">${escapeHtml_(f.nome)}</option>`
  ).join('');
}

function materialLinhaTds_(m) {
  return `<td><select class="m-catalogo"><option value="">— catálogo —</option>${materialCatalogoOptions_()}</select></td>
    <td><input type="text" class="m-descricao" placeholder="ex: Cetim" value="${escapeHtml_(m.descricao || '')}"></td>
    <td><input type="number" step="0.01" class="m-valorUnitario" value="${m.valorUnitario || ''}"></td>
    <td><input type="number" step="0.01" class="m-qtdUtilizada" value="${m.qtdUtilizada || ''}"></td>
    <td><input type="number" step="0.01" class="m-valorManual" value="${m.valorManual || ''}"></td>
    <td><button type="button" class="del-linha">✕</button></td>`;
}
function maoDeObraLinhaTds_(f) {
  return `<td><select class="f-catalogo"><option value="">— catálogo —</option>${funcionarioCatalogoOptions_()}</select></td>
    <td><input type="text" class="f-descricao" placeholder="ex: Costureira" value="${escapeHtml_(f.descricao || '')}"></td>
    <td><input type="number" step="0.01" class="f-salarioMensal" value="${f.salarioMensal || ''}"></td>
    <td><input type="number" step="0.01" class="f-horasMes" value="${f.horasMes || ''}"></td>
    <td><input type="number" step="0.01" class="f-tempoExecucaoMinutos" value="${f.tempoExecucaoMinutos || ''}"></td>
    <td><button type="button" class="del-linha">✕</button></td>`;
}
function outrosCatalogoOptions_() {
  const mdo = (precifMaoDeObraPecas || []).map((m, i) =>
    `<option value="mdo:${i}">${escapeHtml_(m.funcionario + ' - ' + m.tipoPeca)} (R$${m.valor.toFixed(2)}${m.unidade ? ' ' + escapeHtml_(m.unidade) : ''})</option>`
  ).join('');
  const corte = (precifCorte || []).map((c, i) =>
    `<option value="corte:${i}">${escapeHtml_('Corte - ' + c.tipoPeca)} (R$${c.valor.toFixed(2)})</option>`
  ).join('');
  return mdo + corte;
}

function outrosLinhaTds_(o) {
  return `<td><select class="o-catalogo"><option value="">— catálogo —</option>${outrosCatalogoOptions_()}</select></td>
    <td><input type="text" class="o-descricao" placeholder="ex: Embalagem" value="${escapeHtml_(o.descricao || '')}"></td>
    <td><input type="number" step="0.01" class="o-valor" value="${o.valor || ''}"></td>
    <td><button type="button" class="del-linha">✕</button></td>`;
}

function linhaEditavelHtml_(produto, chave) {
  produto = produto || { nome: '', canal: '', materiais: [], maoDeObra: [], outros: [], tarifas: {}, despesasFixasPct: 0, precoVenda: 0 };
  const canais = Object.keys(CANAL_LABELS);
  const materiaisRows = (produto.materiais && produto.materiais.length ? produto.materiais : [{}]).map(m => '<tr>' + materialLinhaTds_(m) + '</tr>').join('');
  const maoDeObraRows = (produto.maoDeObra && produto.maoDeObra.length ? produto.maoDeObra : [{}]).map(f => '<tr>' + maoDeObraLinhaTds_(f) + '</tr>').join('');
  const outrosRows = (produto.outros && produto.outros.length ? produto.outros : [{}]).map(o => '<tr>' + outrosLinhaTds_(o) + '</tr>').join('');
  const tarifas = produto.tarifas || {};

  return `<tr><td colspan="7">
    <div class="precif-subrow" data-id="${produto.id || ''}">
      <div class="precif-field-row">
        <label>Nome<input type="text" class="nome" value="${escapeHtml_(produto.nome || '')}"></label>
        <label>Canal<select class="canal">
          ${canais.map(c => {
            const cfg = canaisConfigOuVazio_()[c];
            const aviso = cfg && !cfg.confirmado ? ' ⚠ não confirmado' : '';
            return `<option value="${c}" ${produto.canal === c ? 'selected' : ''}>${CANAL_LABELS[c]}${aviso}</option>`;
          }).join('')}
        </select></label>
        <label>Preço de venda (R$)<input type="number" step="0.01" class="precoVenda" value="${produto.precoVenda || ''}"></label>
        <label>Despesas fixas %<input type="number" step="0.01" class="despesasFixasPct" value="${((produto.despesasFixasPct || 0) * 100).toFixed(2)}"></label>
      </div>

      <div class="precif-field-row">
        <label>Tipo de produto (opcional)<input type="text" class="tipoProduto" list="precifTiposList" placeholder="ex: Robe manga curta"></label>
        <label>Tamanho<input type="text" class="tamanho" list="precifTamanhosList" placeholder="ex: M"></label>
        <span class="out-sugestaoRendimento"></span>
      </div>

      <div class="precif-linegroup" data-grupo="materiais">
        <h4>Matéria-prima</h4>
        <table><thead><tr><th>Material do catálogo</th><th>Descrição</th><th>Valor unitário</th><th>Qtd utilizada</th><th>ou valor manual</th><th></th></tr></thead>
        <tbody>${materiaisRows}</tbody></table>
        <button type="button" class="add-linha" data-grupo="materiais">+ material</button>
      </div>

      <div class="precif-linegroup" data-grupo="maoDeObra">
        <h4>Mão de obra</h4>
        <table><thead><tr><th>Funcionário</th><th>Descrição</th><th>Salário mensal</th><th>Horas/mês</th><th>Tempo execução (min)</th><th></th></tr></thead>
        <tbody>${maoDeObraRows}</tbody></table>
        <button type="button" class="add-linha" data-grupo="maoDeObra">+ funcionário</button>
      </div>

      <div class="precif-linegroup" data-grupo="outros">
        <h4>Outros materiais/serviços</h4>
        <table><thead><tr><th>Catálogo (mão de obra/corte)</th><th>Descrição</th><th>Valor</th><th></th></tr></thead>
        <tbody>${outrosRows}</tbody></table>
        <button type="button" class="add-linha" data-grupo="outros">+ item</button>
      </div>

      <div class="precif-linegroup" data-grupo="tarifas">
        <h4>Tarifas do canal</h4>
        <div class="precif-field-row">
          <label>Impostos %<input type="number" step="0.01" class="tarifa-impostosPct" value="${((tarifas.impostosPct || 0) * 100).toFixed(2)}"></label>
          <label>Comissão %<input type="number" step="0.01" class="tarifa-comissaoPct" value="${((tarifas.comissaoPct || 0) * 100).toFixed(2)}"></label>
          <label><span class="extra1-label">${escapeHtml_(tarifas.extra1Nome || 'Taxa extra 1')} %</span><input type="number" step="0.01" class="tarifa-extra1Pct" value="${((tarifas.extra1Pct || 0) * 100).toFixed(2)}"></label>
          <label><span class="extra2-label">${escapeHtml_(tarifas.extra2Nome || 'Taxa extra 2')} %</span><input type="number" step="0.01" class="tarifa-extra2Pct" value="${((tarifas.extra2Pct || 0) * 100).toFixed(2)}"></label>
        </div>
      </div>

      <div class="precif-breakdown">
        <div class="tile"><div class="l">Custo do produto</div><div class="v out-custo">—</div></div>
        <div class="tile"><div class="l">Despesas fixas</div><div class="v out-despesasFixas">—</div></div>
        <div class="tile"><div class="l">Custo variável</div><div class="v out-custoVariavel">—</div></div>
        <div class="tile out-lucro-tile"><div class="l">Lucro</div><div class="v out-lucro">—</div></div>
        <div class="tile"><div class="l">Markup</div><div class="v out-markup">—</div></div>
        <div class="tile"><div class="l">Margem de contribuição</div><div class="v out-margemContrib">—</div></div>
      </div>

      <div class="precif-ladder out-ladder"></div>

      <div class="precif-save-bar">
        <button type="button" class="cancelar">Cancelar</button>
        <button type="button" class="salvar">Salvar</button>
      </div>

      <datalist id="precifTiposList">
        ${[...new Set((precifRendimento || []).map(r => r.tipoProduto))].map(t => `<option value="${escapeHtml_(t)}">`).join('')}
      </datalist>
      <datalist id="precifTamanhosList">
        ${[...new Set((precifRendimento || []).map(r => r.tamanho))].map(t => `<option value="${escapeHtml_(t)}">`).join('')}
      </datalist>
    </div>
  </td></tr>`;
}

function canaisConfigOuVazio_() { return (precifConfig && precifConfig.canais) || {}; }

function buscarRendimento_(tipoProduto, tamanho) {
  return (precifRendimento || []).find(r =>
    r.tipoProduto.toLowerCase() === String(tipoProduto || '').trim().toLowerCase() &&
    r.tamanho.toLowerCase() === String(tamanho || '').trim().toLowerCase()
  ) || null;
}

function atualizarSugestaoRendimento_(subrow) {
  const tipoProduto = subrow.querySelector('.tipoProduto').value;
  const tamanho = subrow.querySelector('.tamanho').value;
  const el = subrow.querySelector('.out-sugestaoRendimento');
  const r = buscarRendimento_(tipoProduto, tamanho);
  if (!r) { el.innerHTML = ''; return; }
  const texto = r.metros2
    ? `Rendimento: ${r.metros} m (+ ${r.metros2} m acabamento)`
    : `Rendimento: ${r.metros} m`;
  el.innerHTML = `<span class="precif-canal-tag">${texto}</span> <button type="button" class="usar-rendimento" data-metros="${r.metros}" data-metros2="${r.metros2 || ''}">aplicar na 1ª matéria-prima</button>`;
}

function aplicarMaterialCatalogo_(select) {
  const idx = parseInt(select.value, 10);
  const m = isNaN(idx) ? null : (precifMateriais || [])[idx];
  if (!m) return;
  const tr = select.closest('tr');
  tr.querySelector('.m-descricao').value = (m.fornecedor ? m.fornecedor + ' - ' : '') + m.material;
  tr.querySelector('.m-valorUnitario').value = m.valor;
}

function aplicarFuncionarioCatalogo_(select) {
  const idx = parseInt(select.value, 10);
  const f = isNaN(idx) ? null : (precifFuncionarios || [])[idx];
  if (!f) return;
  const tr = select.closest('tr');
  tr.querySelector('.f-descricao').value = f.nome;
  tr.querySelector('.f-salarioMensal').value = f.salarioMensal;
  tr.querySelector('.f-horasMes').value = f.horasMes;
}

function aplicarOutrosCatalogo_(select) {
  const [tipo, idxStr] = String(select.value || '').split(':');
  const idx = parseInt(idxStr, 10);
  if (isNaN(idx)) return;
  const tr = select.closest('tr');
  if (tipo === 'mdo') {
    const m = (precifMaoDeObraPecas || [])[idx];
    if (!m) return;
    tr.querySelector('.o-descricao').value = m.funcionario + ' - ' + m.tipoPeca;
    tr.querySelector('.o-valor').value = m.valor;
  } else if (tipo === 'corte') {
    const c = (precifCorte || [])[idx];
    if (!c) return;
    tr.querySelector('.o-descricao').value = 'Corte - ' + c.tipoPeca;
    tr.querySelector('.o-valor').value = c.valor;
  }
}

function ligarEventosPrecifTabela_(tbl) {
  tbl.querySelectorAll('.editar').forEach(btn => btn.addEventListener('click', () => abrirEdicaoProduto_(btn.dataset.id)));
  tbl.querySelectorAll('.duplicar').forEach(btn => btn.addEventListener('click', () => duplicarProduto_(btn.dataset.id)));
  tbl.querySelectorAll('.excluir').forEach(btn => btn.addEventListener('click', () => excluirProdutoUi_(btn.dataset.id)));

  const subrow = tbl.querySelector('.precif-subrow');
  if (!subrow) return;

  subrow.addEventListener('input', (e) => {
    if (e.target.classList.contains('tipoProduto') || e.target.classList.contains('tamanho')) atualizarSugestaoRendimento_(subrow);
    if (e.target.matches('input')) recalcularSubrow_(subrow);
  });

  subrow.addEventListener('change', (e) => {
    if (e.target.classList.contains('canal')) { aplicarPresetCanal_(subrow, e.target.value); return; }
    if (e.target.classList.contains('m-catalogo')) { aplicarMaterialCatalogo_(e.target); recalcularSubrow_(subrow); return; }
    if (e.target.classList.contains('f-catalogo')) { aplicarFuncionarioCatalogo_(e.target); recalcularSubrow_(subrow); return; }
    if (e.target.classList.contains('o-catalogo')) { aplicarOutrosCatalogo_(e.target); recalcularSubrow_(subrow); return; }
  });

  subrow.addEventListener('click', (e) => {
    const usarRendBtn = e.target.closest('.usar-rendimento');
    if (usarRendBtn) {
      const materiaisBody = subrow.querySelector('[data-grupo="materiais"] tbody');
      const linhas = materiaisBody.querySelectorAll('tr');
      if (linhas[0]) linhas[0].querySelector('.m-qtdUtilizada').value = usarRendBtn.dataset.metros;
      if (usarRendBtn.dataset.metros2) {
        let segunda = linhas[1];
        if (!segunda) {
          segunda = document.createElement('tr');
          segunda.innerHTML = materialLinhaTds_({});
          materiaisBody.appendChild(segunda);
        }
        segunda.querySelector('.m-qtdUtilizada').value = usarRendBtn.dataset.metros2;
      }
      recalcularSubrow_(subrow);
      return;
    }
    const addBtn = e.target.closest('.add-linha');
    if (addBtn) {
      const grupo = addBtn.dataset.grupo;
      const tbody = addBtn.closest('.precif-linegroup').querySelector('tbody');
      const tr = document.createElement('tr');
      tr.innerHTML = grupo === 'materiais' ? materialLinhaTds_({}) : grupo === 'maoDeObra' ? maoDeObraLinhaTds_({}) : outrosLinhaTds_({});
      tbody.appendChild(tr);
      return;
    }
    const delBtn = e.target.closest('.del-linha');
    if (delBtn) { delBtn.closest('tr').remove(); recalcularSubrow_(subrow); return; }
    const usarBtn = e.target.closest('.usar-preco');
    if (usarBtn) { subrow.querySelector('.precoVenda').value = usarBtn.dataset.preco; recalcularSubrow_(subrow); return; }
    if (e.target.classList.contains('cancelar')) { precifExpandidoId = null; precifDraftOrigem = null; renderPrecificacaoTabela_(); return; }
    if (e.target.classList.contains('salvar')) { salvarProdutoUi_(subrow); return; }
  });

  recalcularSubrow_(subrow);
}

function aplicarPresetCanal_(subrow, canal) {
  const preset = canaisConfigOuVazio_()[canal];
  if (!preset) return;
  subrow.querySelector('.tarifa-impostosPct').value = (preset.impostosPct * 100).toFixed(2);
  subrow.querySelector('.tarifa-comissaoPct').value = (preset.comissaoPct * 100).toFixed(2);
  subrow.querySelector('.tarifa-extra1Pct').value = (preset.extra1Pct * 100).toFixed(2);
  subrow.querySelector('.tarifa-extra2Pct').value = (preset.extra2Pct * 100).toFixed(2);
  subrow.querySelector('.extra1-label').textContent = (preset.extra1Nome || 'Taxa extra 1') + ' %';
  subrow.querySelector('.extra2-label').textContent = (preset.extra2Nome || 'Taxa extra 2') + ' %';
  recalcularSubrow_(subrow);
}

function lerProdutoDoSubrow_(subrow) {
  const materiais = Array.from(subrow.querySelectorAll('[data-grupo="materiais"] tbody tr')).map(tr => ({
    descricao: tr.querySelector('.m-descricao').value,
    valorUnitario: parseFloat(tr.querySelector('.m-valorUnitario').value) || 0,
    qtdUtilizada: parseFloat(tr.querySelector('.m-qtdUtilizada').value) || 0,
    valorManual: parseFloat(tr.querySelector('.m-valorManual').value) || 0
  })).filter(m => m.descricao || m.valorUnitario || m.valorManual);

  const maoDeObra = Array.from(subrow.querySelectorAll('[data-grupo="maoDeObra"] tbody tr')).map(tr => ({
    descricao: tr.querySelector('.f-descricao').value,
    salarioMensal: parseFloat(tr.querySelector('.f-salarioMensal').value) || 0,
    horasMes: parseFloat(tr.querySelector('.f-horasMes').value) || 0,
    tempoExecucaoMinutos: parseFloat(tr.querySelector('.f-tempoExecucaoMinutos').value) || 0
  })).filter(f => f.descricao || f.salarioMensal);

  const outros = Array.from(subrow.querySelectorAll('[data-grupo="outros"] tbody tr')).map(tr => ({
    descricao: tr.querySelector('.o-descricao').value,
    valor: parseFloat(tr.querySelector('.o-valor').value) || 0
  })).filter(o => o.descricao || o.valor);

  const tarifas = {
    impostosPct: (parseFloat(subrow.querySelector('.tarifa-impostosPct').value) || 0) / 100,
    comissaoPct: (parseFloat(subrow.querySelector('.tarifa-comissaoPct').value) || 0) / 100,
    extra1Nome: subrow.querySelector('.extra1-label').textContent.replace(/\s*%$/, ''),
    extra1Pct: (parseFloat(subrow.querySelector('.tarifa-extra1Pct').value) || 0) / 100,
    extra2Nome: subrow.querySelector('.extra2-label').textContent.replace(/\s*%$/, ''),
    extra2Pct: (parseFloat(subrow.querySelector('.tarifa-extra2Pct').value) || 0) / 100
  };

  return {
    id: subrow.dataset.id || '',
    nome: subrow.querySelector('.nome').value.trim(),
    canal: subrow.querySelector('.canal').value,
    materiais, maoDeObra, outros, tarifas,
    despesasFixasPct: (parseFloat(subrow.querySelector('.despesasFixasPct').value) || 0) / 100,
    precoVenda: parseFloat(subrow.querySelector('.precoVenda').value) || 0
  };
}

function recalcularSubrow_(subrow) {
  const p = lerProdutoDoSubrow_(subrow);
  const custo = PrecifCalc.custoProduto_(p.materiais, p.maoDeObra, p.outros);
  const custoVariavelPct = PrecifCalc.custoVariavelPct_(p.tarifas);

  /* A TAXA FIXA EM REAIS NAO TEM CAMPO NESTA LINHA (consertado em 08/12/2026).
     A linha so carrega os quatro percentuais, entao ate hoje esta tela
     ignorava os R$ 4,99/peca da Shopee e sugeria preco ABAIXO do piso: para
     o robe liso de custo 12,83 ela dizia 30,95 enquanto a Ficha de Preco
     dizia 42,98 -- e vender a 30,95 perdia 4,99 por peca.
     O fixo vem do cadastro do canal pela MESMA funcao que a Ficha usa
     (taxaNoPreco_). E isso que faz as duas telas concordarem por construcao,
     e nao por coincidencia: se a faixa mudar na planilha, as duas mudam juntas.
     Canal acima da ultima faixa medida devolve foraDeFaixa, e ali a escada sai
     em TRAVESSAO em vez de numero inventado. */
  const canalObj = (canaisDaConfig_() || []).find(c => c.canal === p.canal) || null;
  const txAqui = canalObj ? taxaNoPreco_(canalObj, p.precoVenda) : null;
  const fixaUnit = (txAqui && !txAqui.foraDeFaixa) ? (Number(txAqui.fixa) || 0) : 0;
  const resolveFixa = canalObj
    ? (preco) => { const t = taxaNoPreco_(canalObj, preco); return t.foraDeFaixa ? null : t.fixa; }
    : 0;

  const bd = PrecifCalc.breakdown_(p.precoVenda, custo, custoVariavelPct, p.despesasFixasPct, fixaUnit);

  subrow.querySelector('.out-custo').textContent = fmtBRL(bd.custoProduto, 2);
  subrow.querySelector('.out-despesasFixas').textContent = fmtBRL(bd.despesasFixasReais, 2);
  /* percentual EFETIVO: os reais agora incluem a taxa fixa, entao mostrar o
     percentual puro ao lado deixaria reais e % se contradizendo na mesma linha. */
  subrow.querySelector('.out-custoVariavel').textContent = fmtBRL(bd.custoVariavelReais, 2) + ' (' + fmtPctSimples_(bd.custoVariavelPctEfetivo) + ')';
  subrow.querySelector('.out-lucro').textContent = fmtBRL(bd.lucroReais, 2) + ' (' + fmtPct(bd.lucroPct) + ')';
  const tileLucro = subrow.querySelector('.out-lucro-tile');
  tileLucro.classList.toggle('lucro-pos', bd.lucroReais >= 0);
  tileLucro.classList.toggle('lucro-neg', bd.lucroReais < 0);
  subrow.querySelector('.out-markup').textContent = bd.markup ? bd.markup.toFixed(2) + '×' : '—';
  subrow.querySelector('.out-margemContrib').textContent = fmtBRL(bd.margemContribReais, 2) + ' (' + fmtPct(bd.margemContribPct) + ')';

  const ladder = PrecifCalc.ladderSugerido_(custo, p.despesasFixasPct, custoVariavelPct, resolveFixa);
  subrow.querySelector('.out-ladder').innerHTML = ladder.map(l => l.precoSugerido == null ? `
    <span class="usar-preco sem-faixa" title="Acima da ultima faixa de preco medida deste canal. Sem medicao nao ha taxa, e um preco inventado seria pior que nenhum.">
      <span class="l">Lucro ${Math.round(l.margemAlvoPct * 100)}%</span>
      <span class="v">&mdash;</span>
    </span>` : `
    <button type="button" class="usar-preco" data-preco="${l.precoSugerido.toFixed(2)}">
      <span class="l">Lucro ${Math.round(l.margemAlvoPct * 100)}%</span>
      <span class="v">${fmtBRL(l.precoSugerido, 2)}</span>
    </button>`).join('');
}

function abrirNovoProduto_() {
  const canais = Object.keys(canaisConfigOuVazio_());
  const primeiroCanal = canais[0] || '';
  const preset = canaisConfigOuVazio_()[primeiroCanal] || {};
  precifDraftOrigem = {
    id: '', nome: '', canal: primeiroCanal,
    materiais: [], maoDeObra: [], outros: [],
    tarifas: {
      impostosPct: preset.impostosPct || 0, comissaoPct: preset.comissaoPct || 0,
      extra1Nome: preset.extra1Nome || '', extra1Pct: preset.extra1Pct || 0,
      extra2Nome: preset.extra2Nome || '', extra2Pct: preset.extra2Pct || 0
    },
    despesasFixasPct: (precifConfig && precifConfig.despesasFixasPctPadrao) || 0,
    precoVenda: 0
  };
  precifExpandidoId = '__novo__';
  renderPrecificacaoTabela_();
}

function abrirEdicaoProduto_(id) {
  const p = (precifProdutos || []).find(x => x.id === id);
  if (!p) return;
  precifDraftOrigem = JSON.parse(JSON.stringify(p));
  precifExpandidoId = id;
  renderPrecificacaoTabela_();
}

function duplicarProduto_(id) {
  const p = (precifProdutos || []).find(x => x.id === id);
  if (!p) return;
  precifDraftOrigem = Object.assign(JSON.parse(JSON.stringify(p)), { id: '', nome: p.nome + ' (cópia)' });
  precifExpandidoId = '__novo__';
  renderPrecificacaoTabela_();
}

async function excluirProdutoUi_(id) {
  const p = (precifProdutos || []).find(x => x.id === id);
  if (!p) return;
  if (!confirm('Excluir "' + p.nome + '"? Ele some da lista, mas fica marcado como inativo na planilha (não é apagado de verdade).')) return;
  const resp = await apiPost_('excluirProduto', { id: id });
  if (!resp || !resp.ok) { alert('Não deu pra excluir: ' + ((resp && resp.error) || 'erro desconhecido')); return; }
  precifProdutos = precifProdutos.filter(x => x.id !== id);
  if (precifExpandidoId === id) precifExpandidoId = null;
  renderPrecificacaoTabela_();
}

async function salvarProdutoUi_(subrow) {
  const p = lerProdutoDoSubrow_(subrow);
  if (!p.nome) { alert('Dá um nome pro produto antes de salvar.'); return; }
  if (!(p.precoVenda > 0)) { alert('Preenche o preço de venda antes de salvar.'); return; }
  const btn = subrow.querySelector('.salvar');
  btn.disabled = true; btn.textContent = 'Salvando...';
  const resp = await apiPost_('salvarProduto', { produto: p });
  if (!resp || !resp.ok) {
    btn.disabled = false; btn.textContent = 'Salvar';
    alert('Não deu pra salvar: ' + ((resp && resp.error) || 'erro desconhecido'));
    return;
  }
  const dataProdutos = await apiFetch_('precificacao', idToken);
  precifProdutos = (dataProdutos && dataProdutos.produtos) || [];
  precifExpandidoId = null;
  precifDraftOrigem = null;
  renderPrecificacaoTabela_();
}

/* ---------------- Configurações (despesas fixas / salários) ---------------- */

function renderConfiguracoes(el) {
  const despesas = precifDespesasFixas || [];
  /* VIGENTE e o numero que importa, nao o total do cadastro. Despesa encerrada
     continua na lista de proposito - e historico, e a % de meses passados
     depende dela - mas somar tudo dava R$ 21.116,59 num mes em que o custo real
     era R$ 18.282, e essa diferenca ia inteira para o preco de cada peca. */
  const vigentes = despesas.filter(d => d.vigente !== false);
  const total = vigentes.reduce((s, d) => s + d.valorMensal, 0);
  const totalCadastro = despesas.reduce((s, d) => s + d.valorMensal, 0);
  const encerradas = despesas.length - vigentes.length;
  const pctAtual = (precifConfig && precifConfig.despesasFixasPctPadrao) || 0;

  el.innerHTML = `
    <div class="section-head">
      <h2 class="section-title">Custo Fixo</h2>
      <div class="section-desc">O que sai todo mês independente de vender: aluguel, salários fixos, pró-labore, energia, softwares. A % aplicada em cada peça na Ficha de Preço sai daqui ÷ a receita dos últimos meses fechados — ela se ajusta sozinha conforme o faturamento.</div>
    </div>
    <div class="precif-summary">
      <div class="tile"><div class="l">Custo fixo vigente</div><div class="v">${fmtBRL(total, 2)}</div></div>
      <div class="tile"><div class="l">% aplicada em cada peça</div><div class="v">${fmtPctSimples_(pctAtual)}</div></div>
      <div class="tile"><div class="l">Itens vigentes</div><div class="v">${vigentes.length}${encerradas ? ' <small style="font-size:13px;color:var(--muted);">+' + encerradas + ' encerrada(s)</small>' : ''}</div></div>
    </div>
    ${encerradas ? `<p class="dre-nota">O cadastro soma <b>${fmtBRL(totalCadastro, 2)}</b> no
      total, mas ${encerradas} despesa(s) já foi(ram) encerrada(s) — o vigente é
      <b>${fmtBRL(total, 2)}</b>. As encerradas ficam na lista de propósito: a % de um
      mês passado tem de ser calculada com o custo que existia naquele mês.</p>` : ''}
    <div class="panel">
      <h3>Custo fixo mensal <small class="sub">Uma linha por item. Salário e pró-labore entram aqui — mas só de quem você paga todo mês. Quem é pago por peça (costureira, caseado) já está na ficha da peça; repetir aqui conta duas vezes.</small></h3>
      <div style="overflow-x:auto;"><table class="simple" id="despesasTabela"></table></div>
    </div>
  `;
  renderDespesasTabela_();
}

function renderDespesasTabela_() {
  const tbl = document.getElementById('despesasTabela');
  if (!tbl) return;
  const despesas = precifDespesasFixas || [];
  /* VIGENCIA: de quando ate quando a despesa vale. Vazio significa aberto - sem
     inicio vale desde sempre, sem fim ainda esta valendo. Despesa que nao mudou
     fica com os dois vazios e se comporta como antes.
     `type="month"` de proposito: ele entrega exatamente 'yyyy-MM', que e o que o
     backend valida. Campo de texto livre aqui deixaria a pessoa escrever
     "junho" e a vigencia sumiria calada. */
  let html = '<tr><th>Descrição</th><th>Valor mensal (R$)</th>'
           + '<th>Vale a partir de</th><th>Até</th><th></th></tr>';
  despesas.forEach(d => {
    const fim = d.fim || '';
    const encerrada = d.vigente === false;
    html += `<tr data-id="${d.id}" class="${encerrada ? 'desp-encerrada' : ''}">
      <td><input type="text" class="d-descricao" value="${escapeHtml_(d.descricao)}">
        ${encerrada ? '<span class="pill md">encerrada</span>' : ''}</td>
      <td><input type="number" step="0.01" class="d-valor" value="${d.valorMensal}"></td>
      <td><input type="month" class="d-inicio" value="${escapeHtml_(d.inicio || '')}"></td>
      <td><input type="month" class="d-fim" value="${escapeHtml_(fim)}"></td>
      <td><div class="precif-row-acoes">
        <button type="button" class="salvar-despesa">Salvar</button>
        <button type="button" class="excluir excluir-despesa">Excluir</button>
      </div></td>
    </tr>`;
  });
  html += `<tr data-id="">
    <td><input type="text" class="d-descricao" placeholder="ex: Aluguel, Salário Margarida..."></td>
    <td><input type="number" step="0.01" class="d-valor" placeholder="0,00"></td>
    <td><input type="month" class="d-inicio"></td>
    <td><input type="month" class="d-fim"></td>
    <td><div class="precif-row-acoes"><button type="button" class="salvar-despesa">+ adicionar</button></div></td>
  </tr>`;
  tbl.innerHTML = html;

  tbl.querySelectorAll('.salvar-despesa').forEach(btn => btn.addEventListener('click', () => salvarDespesaUi_(btn)));
  tbl.querySelectorAll('.excluir-despesa').forEach(btn => btn.addEventListener('click', () => excluirDespesaUi_(btn)));
}

async function salvarDespesaUi_(btn) {
  const tr = btn.closest('tr');
  const id = tr.dataset.id || '';
  const descricao = tr.querySelector('.d-descricao').value.trim();
  const valorMensal = parseFloat(tr.querySelector('.d-valor').value) || 0;
  const inicio = (tr.querySelector('.d-inicio') || {}).value || '';
  const fim = (tr.querySelector('.d-fim') || {}).value || '';
  if (!descricao) { alert('Preenche a descrição antes de salvar.'); return; }
  if (inicio && fim && fim < inicio) { alert('O mês final é antes do inicial.'); return; }
  btn.disabled = true;
  const resp = await apiPost_('salvarDespesaFixa', { despesa: {
    id: id, descricao: descricao, valorMensal: valorMensal, inicio: inicio, fim: fim } });
  btn.disabled = false;
  if (!resp || !resp.ok) { alert('Não deu pra salvar: ' + ((resp && resp.error) || 'erro desconhecido')); return; }
  await recarregarConfiguracoes_();
  renderConfiguracoes(document.getElementById('tab-configuracoes'));
}

async function excluirDespesaUi_(btn) {
  const tr = btn.closest('tr');
  const id = tr.dataset.id;
  if (!id) return;
  if (!confirm('Excluir essa despesa fixa?')) return;
  const resp = await apiPost_('excluirDespesaFixa', { id: id });
  if (!resp || !resp.ok) { alert('Não deu pra excluir: ' + ((resp && resp.error) || 'erro desconhecido')); return; }
  await recarregarConfiguracoes_();
  renderConfiguracoes(document.getElementById('tab-configuracoes'));
}

async function recarregarConfiguracoes_() {
  const [dataDespesas, dataConfig] = await Promise.all([
    apiFetch_('despesasFixas', idToken),
    apiFetch_('precificacaoConfig', idToken)
  ]);
  precifDespesasFixas = (dataDespesas && dataDespesas.despesas) || [];
  precifConfig = (dataConfig && dataConfig.config) || precifConfig;
}

/* ---------------- Boot ---------------- */
/* Comeca ja, e nao no 'load': o load espera Chart.js e as fontes, e o botao
   de login aparecia so em 2,2s (medido em 04/10/2026). O app.js roda no fim
   do body, entao o DOM ja existe aqui. */
const checkGoogle_ = setInterval(() => {
  if (window.google && google.accounts) { clearInterval(checkGoogle_); initGoogle(); }
}, 50);

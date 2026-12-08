/**
 * Precificacao.gs — catálogo de produtos precificados (editável de verdade,
 * substitui os espelhos IMPORTRANGE antigos). Mesma fórmula confirmada nas
 * 5 planilhas FPV reais, portada aqui pra recalcular os valores no
 * servidor (nunca confia em número de saída vindo do cliente — só nos
 * inputs, que são dados, não cálculo).
 */

function num_(v) { const n = Number(v); return isNaN(n) ? 0 : n; }

function custoProdutoServer_(materiais, maoDeObra, outros) {
  const custoMateriaPrima = (materiais || []).reduce((soma, m) => {
    const manual = num_(m.valorManual);
    if (manual > 0) return soma + manual;
    return soma + num_(m.valorUnitario) * num_(m.qtdUtilizada);
  }, 0);
  const custoMaoDeObra = (maoDeObra || []).reduce((soma, f) => {
    const horas = num_(f.horasMes);
    if (!horas) return soma;
    const valorHora = num_(f.salarioMensal) / horas;
    return soma + valorHora * (num_(f.tempoExecucaoMinutos) / 60);
  }, 0);
  const custoOutros = (outros || []).reduce((soma, o) => soma + num_(o.valor), 0);
  return custoMateriaPrima + custoMaoDeObra + custoOutros;
}

/**
 * Leitura DEFENSIVA de precoMin/precoMax.
 *
 * Medido em 03/12/2026: a coluna `precoMax` da _Precificacao_Config tem
 * hoje um checkbox TRUE em TODA linha de canal - sobra de uma gravacao
 * POSICIONAL antiga, de quando `precoMax` entrou no cabecalho e o
 * `confirmado` passou a cair na coluna ao lado. E `num_(true)` devolve 1,
 * o que daria a todo canal um teto de R$ 1,00 e jogaria todo preco real
 * para "fora de faixa".
 *
 * Entao: o que nao for numero >= 0 vale como "sem limite", que e o
 * comportamento de canal de faixa unica.
 */
function numFaixa_(v) {
  if (typeof v === 'boolean') return 0;
  const n = Number(v);
  return (isNaN(n) || !isFinite(n) || n < 0) ? 0 : n;
}

function custoVariavelPctServer_(tarifas) {
  if (!tarifas) return 0;
  return num_(tarifas.impostosPct) + num_(tarifas.comissaoPct) + num_(tarifas.extra1Pct) + num_(tarifas.extra2Pct);
}

/* ------------------------------------------------------------------------
 * FAIXA DE PRECO POR CANAL, escolhida na hora do calculo.
 *
 * A Shopee nao cobra "uma taxa": cobra uma ESTRUTURA por faixa de preco
 * UNITARIO, medida no espelho de repasse em 02/12/2026:
 *
 *   ate  R$  79,99  ->  20,00% do preco pago + R$  4,50 por peca
 *   R$  80 a  99,99 ->  14,00%               + R$ 16,00 por peca
 *   R$ 100 a 149,99 ->  14,00%               + R$ 20,00 por peca
 *   acima de R$ 150 ->  SEM MEDICAO (nenhuma venda nessa faixa ainda)
 *
 * Mais R$ 0,49 por PEDIDO de protecao de frete. A faixa se escolhe pelo
 * preco UNITARIO da peca, nao pelo total do pedido.
 *
 * Canal de faixa unica (Mercado Livre, site, SHEIN, TikTok) tem
 * precoMin/precoMax em branco e cai na primeira faixa: comportamento
 * identico ao de antes, sem migracao a fazer.
 *
 * Preco acima de toda faixa medida nao e erro nem silencio: devolve a
 * faixa mais alta e marca foraDeFaixa, para a tela poder dizer
 * "sem medicao" em vez de inventar numero com cara de medido.
 * ---------------------------------------------------------------------- */
function faixaDoPreco_(canalCfg, preco) {
  if (!canalCfg) return { faixa: null, foraDeFaixa: false };
  const faixas = (canalCfg.faixas && canalCfg.faixas.length) ? canalCfg.faixas : [canalCfg];
  const p = num_(preco);
  for (let i = 0; i < faixas.length; i++) {
    const f = faixas[i];
    const min = num_(f.precoMin), max = num_(f.precoMax);
    if (!min && !max) return { faixa: f, foraDeFaixa: false };          // faixa unica
    if (p >= min && (!max || p <= max)) return { faixa: f, foraDeFaixa: false };
  }
  return { faixa: faixas[faixas.length - 1], foraDeFaixa: true };
}

/**
 * Tarifas que valem para ESTE canal NESTE preco: percentuais e taxa fixa
 * em reais saem da MESMA linha de faixa, nunca de linhas diferentes -
 * misturar o percentual de uma faixa com o fixo de outra e o jeito mais
 * silencioso de errar preco.
 *
 * canalConhecido = false quando o canal nao esta na _Precificacao_Config.
 * Nesse caso quem chama deve manter as tarifas que recebeu, e nao zerar
 * tudo: canal sem linha de config nao e canal sem taxa.
 */
function tarifasEfetivasServer_(canal, preco, config) {
  const cfg = config || getPrecificacaoConfig_();
  const canalCfg = (cfg && cfg.canais) ? cfg.canais[canal] : null;
  const esc = faixaDoPreco_(canalCfg, preco);
  const f = esc.faixa || {};
  return {
    canalConhecido: !!canalCfg,
    tarifas: {
      impostosPct: num_(f.impostosPct), comissaoPct: num_(f.comissaoPct),
      extra1Nome: f.extra1Nome || '', extra1Pct: num_(f.extra1Pct),
      extra2Nome: f.extra2Nome || '', extra2Pct: num_(f.extra2Pct)
    },
    taxaFixaReais: num_(f.taxaFixaReais),
    faixaAplicada: esc.faixa ? { precoMin: num_(f.precoMin), precoMax: num_(f.precoMax) } : null,
    foraDeFaixa: esc.foraDeFaixa
  };
}

/**
 * Recalcula os snapshots (lucro%, margem de contribuição%, markup).
 *
 * `taxaFixaReais` entra em REAIS, nao em percentual, e e por isso que ele
 * existe: a Shopee cobra R$ 4,50 por peca mais R$ 0,49 por pedido, e
 * cobranca em reais pesa MAIS na peca barata, ao contrario de percentual.
 * Enquanto esta parcela ficou de fora, o painel dizia que um robe de
 * R$ 29,90 na Shopee tinha ~17 pontos de margem que ele nao tem.
 *
 * O parametro e opcional: chamada com 4 argumentos se comporta como antes.
 */
function breakdownServer_(precoVenda, custoProduto, custoVariavelPct, despesasFixasPct, taxaFixaReais) {
  const preco = num_(precoVenda);
  const custo = num_(custoProduto);
  const fixaReais = num_(taxaFixaReais);
  const despesasFixasReais = preco * num_(despesasFixasPct);
  const custoVariavelReais = preco * num_(custoVariavelPct) + fixaReais;
  const lucroReais = preco - custo - despesasFixasReais - custoVariavelReais;
  const margemContribReais = preco - custo - custoVariavelReais;
  return {
    lucroPct: preco ? lucroReais / preco : 0,
    markup: custo ? preco / custo : 0,
    margemContribuicaoPct: preco ? margemContribReais / preco : 0,
    taxaFixaReais: fixaReais,
    custoVariavelReais: custoVariavelReais
  };
}

function getPrecificacaoCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO);
  const idx = (n) => headers.indexOf(n);
  const iId = idx('id'), iNome = idx('nome'), iCanal = idx('canal'), iAtivo = idx('ativo'),
    iSku = idx('sku'), iTipoProduto = idx('tipoProduto'), iTamanho = idx('tamanho'),
    iMateriais = idx('materiaisJson'), iMaoDeObra = idx('maoDeObraJson'), iOutros = idx('outrosJson'),
    iTarifas = idx('tarifasJson'), iDespesasFixas = idx('despesasFixasPct'), iPreco = idx('precoVenda'),
    iCustoSnap = idx('custoProdutoSnapshot'), iLucroSnap = idx('lucroPctSnapshot'),
    iMargemSnap = idx('margemContribuicaoPctSnapshot'), iMarkupSnap = idx('markupSnapshot'),
    iCriadoEm = idx('criadoEm'), iCriadoPor = idx('criadoPor'), iAtualizadoEm = idx('atualizadoEm'),
    iAtualizadoPor = idx('atualizadoPor');
  const parseJson_ = (v, fallback) => { try { return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } };

  return rows
    .filter(r => r[iAtivo] === true || String(r[iAtivo]).toUpperCase() === 'TRUE')
    .map(r => ({
      id: r[iId],
      nome: r[iNome],
      canal: r[iCanal],
      sku: iSku >= 0 ? (r[iSku] || '') : '',
      tipoProduto: iTipoProduto >= 0 ? (r[iTipoProduto] || '') : '',
      tamanho: iTamanho >= 0 ? String(r[iTamanho] || '') : '',
      materiais: parseJson_(r[iMateriais], []),
      maoDeObra: parseJson_(r[iMaoDeObra], []),
      outros: parseJson_(r[iOutros], []),
      tarifas: parseJson_(r[iTarifas], {}),
      despesasFixasPct: num_(r[iDespesasFixas]),
      precoVenda: num_(r[iPreco]),
      custoProdutoSnapshot: num_(r[iCustoSnap]),
      lucroPctSnapshot: num_(r[iLucroSnap]),
      margemContribuicaoPctSnapshot: num_(r[iMargemSnap]),
      markupSnapshot: num_(r[iMarkupSnap]),
      criadoEm: r[iCriadoEm] instanceof Date ? Utilities.formatDate(r[iCriadoEm], 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm') : r[iCriadoEm],
      criadoPor: r[iCriadoPor],
      atualizadoEm: r[iAtualizadoEm] instanceof Date ? Utilities.formatDate(r[iAtualizadoEm], 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm') : r[iAtualizadoEm],
      atualizadoPor: r[iAtualizadoPor]
    }));
}

function getPrecificacaoConfig_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_CONFIG);
  const idx = (n) => headers.indexOf(n);
  const iCanal = idx('canal'), iImpostos = idx('impostosPct'), iComissao = idx('comissaoPct'),
    iExtra1Nome = idx('extra1Nome'), iExtra1Pct = idx('extra1Pct'), iExtra2Nome = idx('extra2Nome'),
    iExtra2Pct = idx('extra2Pct'), iTaxaFixa = idx('taxaFixaReais'),
    iDespesasFixas = idx('despesasFixasPct'), iConfirmado = idx('confirmado'),
    iMin = idx('precoMin'), iMax = idx('precoMax');

  let despesasFixasPctManual = 0;
  const canais = {};
  rows.forEach(r => {
    const canal = r[iCanal];
    if (canal === '_GLOBAL') { despesasFixasPctManual = num_(r[iDespesasFixas]); return; }
    /* Um canal pode ter VÁRIAS linhas, uma por faixa de preço — a Shopee
       cobra 20%+R$4 até R$ 79,99 e 14%+R$16/20/26 acima, por item. Canal
       de faixa única vem com precoMin/precoMax em branco e se comporta
       como antes. A faixa certa é escolhida na hora do cálculo, quando o
       preço é conhecido. */
    const faixa = {
      impostosPct: num_(r[iImpostos]), comissaoPct: num_(r[iComissao]),
      extra1Nome: r[iExtra1Nome] || '', extra1Pct: num_(r[iExtra1Pct]),
      extra2Nome: r[iExtra2Nome] || '', extra2Pct: num_(r[iExtra2Pct]),
      taxaFixaReais: iTaxaFixa >= 0 ? num_(r[iTaxaFixa]) : 0,
      precoMin: iMin >= 0 ? numFaixa_(r[iMin]) : 0,
      precoMax: iMax >= 0 ? numFaixa_(r[iMax]) : 0,
      confirmado: r[iConfirmado] === true || String(r[iConfirmado]).toUpperCase() === 'TRUE'
    };
    if (!canais[canal]) canais[canal] = Object.assign({}, faixa, { faixas: [] });
    canais[canal].faixas.push(faixa);
    // a faixa de menor preço fica no topo, que é o padrão de quem lê
    canais[canal].faixas.sort(function (a, b) { return a.precoMin - b.precoMin; });
  });
  return { despesasFixasPctPadrao: getDespesasFixasPct_(despesasFixasPctManual), canais };
}

/**
 * % de despesas fixas usada como padrão na calculadora: soma da aba
 * _Despesas_Fixas ÷ média da Receita Bruta dos últimos meses já
 * sincronizados na DRE. Sem despesas cadastradas, ou sem meses
 * suficientes na DRE ainda, cai no valor manual da aba
 * _Precificacao_Config (linha _GLOBAL) como reserva.
 */
/**
 * A coluna `mes` da DRE pode voltar como Date (o Sheets converte "2026-08"
 * sozinho) ou como texto. Normaliza pra "AAAA-MM" nos dois casos, senao
 * a ordenacao vira ordem alfabetica de "Wed Aug 01 2026...".
 */
function mesTexto_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Sao_Paulo', 'yyyy-MM');
  return String(v || '').trim().slice(0, 7);
}

/* ------------------------------------------------------------------------
 * VIGENCIA DA DESPESA FIXA.
 *
 * O cadastro tinha valor UNICO por despesa, e o custo fixo da Leve Sonho mudou
 * durante o ano: o PJ do Eduardo saiu em junho/2026. Com valor unico, ou a
 * media dos meses antigos fica baixa ou a dos novos fica alta - nao existe um
 * numero certo. Em 14/09/2026 isso dava R$ 21.116,59 de cadastro contra
 * R$ 18.282 de custo fixo real na DRE de agosto: 5 pontos percentuais de
 * diferenca em cima do preco de CADA peca.
 *
 * O conserto nao e trocar o numero por outro numero unico - seria trocar de
 * erro. E dizer DE QUANDO ATE QUANDO cada despesa vale.
 *
 * 'inicio' e 'fim' sao 'yyyy-MM'. Vazio significa aberto: sem inicio vale desde
 * sempre, sem fim vale ate hoje. A despesa normal, que nao mudou, fica com os
 * dois vazios e se comporta exatamente como antes - por isso nao ha migracao a
 * fazer, e planilha sem as colunas continua funcionando.
 * ---------------------------------------------------------------------- */

/** 'yyyy-MM' de um valor que pode vir como texto ou como Date da planilha. */
function mes7_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'America/Sao_Paulo', 'yyyy-MM');
  return String(v || '').trim().slice(0, 7);
}

/** A despesa estava valendo no mes 'yyyy-MM'? */
function vigenteNoMes_(inicio, fim, mes) {
  if (inicio && mes < inicio) return false;
  if (fim && mes > fim) return false;
  return true;
}

/**
 * Soma das despesas fixas vigentes num mes 'yyyy-MM'.
 * Coluna de vigencia ausente = tudo vigente, que e o comportamento antigo.
 */
function custoFixoNoMes_(mes) {
  const { headers, rows } = sheetData_(ABA_DESPESAS_FIXAS);
  const iValor = headers.indexOf('valorMensal');
  const iIni = headers.indexOf('inicio');
  const iFim = headers.indexOf('fim');
  if (iValor < 0) return 0;
  return rows.reduce(function (soma, r) {
    const ini = iIni >= 0 ? mes7_(r[iIni]) : '';
    const fim = iFim >= 0 ? mes7_(r[iFim]) : '';
    if (!vigenteNoMes_(ini, fim, mes)) return soma;
    return soma + num_(r[iValor]);
  }, 0);
}

function getDespesasFixasPct_(fallbackManual) {
  const { headers, rows: despesas } = sheetData_(ABA_DESPESAS_FIXAS);
  const iValor = headers.indexOf('valorMensal');
  const totalCadastrado = despesas.reduce((soma, r) => soma + num_(r[iValor]), 0);
  if (totalCadastrado <= 0) return fallbackManual;

  /* COMPETENCIA, nao realizado. Dois motivos, e o primeiro e conceitual:
     custo fixo do mes se compara com a receita GANHA no mes, nao com o dinheiro
     que entrou nele - senao a % oscila com o prazo de repasse do marketplace,
     que nao tem nada a ver com o custo da peca.
     O segundo e que o 'realizado' desta aba nunca foi caixa: ele data pelo
     VENCIMENTO, nao pelo pagamento, e o proprio getDreRows_ documenta que
     chegava a ficar MAIOR que a competencia, o que e impossivel.
     Em 14/09/2026 ele estava, alem disso, DOBRADO por linha de regime vazio, e
     esta funcao devolvia 19,4% onde o certo era ~38,8%. Ver getDreRows_. */
  const { rows: dreRows } = getDreRows_('competencia');
  const receitaPorMes = {};
  dreRows.forEach(r => {
    const mes = mesTexto_(r[0]), grupo = r[1], valor = r[2];
    if (grupo !== 'Receita Bruta' || !mes) return;
    receitaPorMes[mes] = (receitaPorMes[mes] || 0) + num_(valor);
  });

  /* So meses FECHADOS. O mes corrente entra pela metade e derruba a media;
     e a DRE ainda tem meses FUTUROS, das contas a receber com vencimento
     la na frente (out/2026 com R$ 401,75, dez/2026 com R$ 90,79 em
     24/08/2026). Sem esse corte, "os 3 ultimos" seriam justamente esses
     trocados e o custo fixo por peca dispararia. */
  const mesAtual = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM');
  const meses = Object.keys(receitaPorMes).filter(m => m < mesAtual).sort().slice(-3);
  if (!meses.length) return fallbackManual;
  /* CUSTO VIGENTE DE CADA MES, nao o total do cadastro.
     Somar custo e receita dos mesmos meses e dividir no fim da a media
     PONDERADA - mes de faturamento maior pesa mais, que e o certo, porque e
     nele que mais peca foi vendida e mais rateio foi aplicado. Dividir mes a
     mes e tirar a media das razoes daria peso igual a um mes fraco. */
  const somaReceita = meses.reduce((soma, m) => soma + receitaPorMes[m], 0);
  const somaCusto = meses.reduce((soma, m) => soma + custoFixoNoMes_(m), 0);
  if (!somaReceita || !somaCusto) return fallbackManual;
  return somaCusto / somaReceita;
}

function getDespesasFixasList_() {
  const { headers, rows } = sheetData_(ABA_DESPESAS_FIXAS);
  const idx = (n) => headers.indexOf(n);
  const iId = idx('id'), iDescricao = idx('descricao'), iValor = idx('valorMensal');
  const iIni = idx('inicio'), iFim = idx('fim');
  const mesAtual = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM');
  return rows.filter(r => r[iDescricao]).map(function (r) {
    const inicio = iIni >= 0 ? mes7_(r[iIni]) : '';
    const fim = iFim >= 0 ? mes7_(r[iFim]) : '';
    return {
      id: r[iId], descricao: r[iDescricao], valorMensal: num_(r[iValor]),
      inicio: inicio, fim: fim,
      /* Calculado aqui e nao na tela: quem sabe que mes e hoje no fuso de
         Sao Paulo e o servidor. O navegador da pessoa pode estar em outro. */
      vigente: vigenteNoMes_(inicio, fim, mesAtual)
    };
  });
}

/** Grava (cria ou atualiza) uma despesa fixa. */
/**
 * Garante as colunas de vigencia na aba, criando-as se faltarem.
 *
 * Fica aqui e nao so no setupWorkbook de proposito: a Karolyne nao precisa
 * rodar migracao para usar a vigencia. A leitura ja tolera a ausencia das
 * colunas (trata como "sempre vigente"), e o primeiro salvamento as cria.
 */
function garantirColunasVigencia_(sheet) {
  const ultima = Math.max(sheet.getLastColumn(), 1);
  const atuais = sheet.getRange(1, 1, 1, ultima).getValues()[0]
    .map(function (h) { return String(h).trim(); });
  const faltam = ['inicio', 'fim'].filter(function (n) { return atuais.indexOf(n) < 0; });
  if (!faltam.length) return atuais;
  const maxCols = sheet.getMaxColumns();
  if (maxCols < ultima + faltam.length) {
    sheet.insertColumnsAfter(maxCols, ultima + faltam.length - maxCols);
  }
  sheet.getRange(1, ultima + 1, 1, faltam.length).setValues([faltam])
    .setFontWeight('bold').setBackground('#8E2A44').setFontColor('#FFFFFF');
  return atuais.concat(faltam);
}

/** Aceita 'yyyy-MM' ou vazio. Data solta viraria vigencia silenciosamente errada. */
function validarMes7_(v, campo) {
  const t = String(v || '').trim();
  if (!t) return '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(t)) {
    throw new Error('O campo "' + campo + '" precisa ser no formato AAAA-MM (ex.: 2026-06) ou ficar vazio.');
  }
  return t;
}

function salvarDespesaFixa_(despesa, email) {
  if (!despesa || !despesa.descricao || !(Number(despesa.valorMensal) >= 0)) {
    throw new Error('Despesa inválida: descrição e valor mensal são obrigatórios.');
  }
  const inicio = validarMes7_(despesa.inicio, 'início');
  const fim = validarMes7_(despesa.fim, 'fim');
  if (inicio && fim && fim < inicio) {
    throw new Error('O fim (' + fim + ') é antes do início (' + inicio + ').');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_DESPESAS_FIXAS);
    const headers = garantirColunasVigencia_(sheet);
    const { rows } = sheetData_(ABA_DESPESAS_FIXAS);
    const idx = (n) => headers.indexOf(n);
    const iId = idx('id');

    let id = despesa.id;
    let linhaExistente = -1;
    if (id) {
      for (let i = 0; i < rows.length; i++) {
        if (rows[i][iId] === id) { linhaExistente = i + 2; break; }
      }
    }
    if (!id || linhaExistente === -1) { id = Utilities.getUuid(); linhaExistente = -1; }

    /* Grava POR NOME DE COLUNA, nao por posicao. A aba tinha 3 colunas e passou
       a ter 5; escrever um array fixo quebraria em qualquer reordenacao futura,
       e do pior jeito - valor caindo na coluna errada, sem erro. */
    const linha = new Array(headers.length).fill('');
    const pos = { id: id, descricao: despesa.descricao,
                  valorMensal: num_(despesa.valorMensal), inicio: inicio, fim: fim };
    Object.keys(pos).forEach(function (k) {
      const j = headers.indexOf(k);
      if (j >= 0) linha[j] = pos[k];
    });
    if (linhaExistente === -1) sheet.appendRow(linha);
    else sheet.getRange(linhaExistente, 1, 1, linha.length).setValues([linha]);

    return { id: id, descricao: despesa.descricao, valorMensal: num_(despesa.valorMensal),
             inicio: inicio, fim: fim };
  } finally {
    lock.releaseLock();
  }
}

/** Exclui uma despesa fixa de verdade (é só uma linha de configuração, não histórico financeiro). */
function excluirDespesaFixa_(id, email) {
  if (!id) throw new Error('id é obrigatório.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_DESPESAS_FIXAS);
    const { headers, rows } = sheetData_(ABA_DESPESAS_FIXAS);
    const idx = (n) => headers.indexOf(n);
    const iId = idx('id');
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][iId] === id) {
        sheet.deleteRow(i + 2);
        return id;
      }
    }
    throw new Error('Despesa não encontrada.');
  } finally {
    lock.releaseLock();
  }
}

/**
 * Catálogo de tecidos e aviamentos. `valor` é o preço na unidade de COMPRA,
 * que não é a mesma para todo mundo: cetim vem por metro, malha por quilo,
 * vivo e elástico em rolo, botão em cartela. `unidade` diz qual é, e
 * `rendimento` diz quanto aquela unidade rende — 2,25 m no quilo de malha,
 * 50 m no rolo de vivo, 50 unidades na cartela de botão.
 *
 * Quem calcula custo deve usar SEMPRE `valorPorMetro`, nunca `valor`: ler o
 * valor cru tratava os R$ 46,50 do quilo de malha como se fossem R$ 46,50 do
 * metro, mais que dobrando o custo da peça.
 */
function getPrecificacaoMateriaisCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_MATERIAIS);
  const idx = (n) => headers.indexOf(n);
  const iFornecedor = idx('fornecedor'), iMaterial = idx('material'), iLargura = idx('largura'),
    iRendimento = idx('rendimento'), iValor = idx('valor'), iUnidade = idx('unidade');
  return rows.filter(r => r[iMaterial]).map(r => {
    const valor = num_(r[iValor]);
    const rendimento = num_(r[iRendimento]);
    const unidade = String((iUnidade >= 0 ? r[iUnidade] : '') || 'm').trim().toLowerCase();
    // 'm' já é o preço por metro; qualquer outra unidade de compra (kg, rolo,
    // peça, cartela) divide pelo que ela rende.
    const porMetro = (unidade !== 'm' && rendimento > 0) ? valor / rendimento : valor;
    return {
      fornecedor: r[iFornecedor] || '', material: r[iMaterial],
      largura: num_(r[iLargura]), rendimento: rendimento,
      unidade: unidade, valor: valor, valorPorMetro: porMetro
    };
  });
}

function getPrecificacaoRendimentoCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_RENDIMENTO);
  const idx = (n) => headers.indexOf(n);
  const iTipo = idx('tipoProduto'), iTamanho = idx('tamanho'), iMetros = idx('metros'), iMetros2 = idx('metros2');
  return rows.filter(r => r[iTipo]).map(r => ({
    tipoProduto: r[iTipo], tamanho: String(r[iTamanho]), metros: num_(r[iMetros]), metros2: num_(r[iMetros2])
  }));
}

function getPrecificacaoFuncionariosCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_FUNCIONARIOS);
  const idx = (n) => headers.indexOf(n);
  const iNome = idx('nome'), iSalario = idx('salarioMensal'), iHoras = idx('horasMes'), iAtivo = idx('ativo');
  return rows
    .filter(r => r[iNome] && (r[iAtivo] === true || String(r[iAtivo]).toUpperCase() === 'TRUE' || r[iAtivo] === ''))
    .map(r => ({ nome: r[iNome], salarioMensal: num_(r[iSalario]), horasMes: num_(r[iHoras]) }));
}

function getPrecificacaoMaoDeObraPecasCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_MAODEOBRA_PECAS);
  const idx = (n) => headers.indexOf(n);
  const iFuncionario = idx('funcionario'), iTipoPeca = idx('tipoPeca'), iValor = idx('valor'), iUnidade = idx('unidade');
  return rows.filter(r => r[iFuncionario] && r[iTipoPeca]).map(r => ({
    funcionario: r[iFuncionario], tipoPeca: r[iTipoPeca], valor: num_(r[iValor]), unidade: r[iUnidade] || ''
  }));
}

/**
 * Aviamentos cujo consumo muda com o tamanho (vivo e elástico do pijama).
 * A quantidade multiplica o `valorPorMetro` do material de mesmo nome no
 * catálogo de tecidos.
 */
function getPrecificacaoAviamentosTamanhoCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_AVIAMENTOS_TAMANHO);
  const idx = (n) => headers.indexOf(n);
  const iTipo = idx('tipoProduto'), iTamanho = idx('tamanho'),
    iAviamento = idx('aviamento'), iQtd = idx('quantidade');
  return rows.filter(r => r[iTipo] && r[iAviamento]).map(r => ({
    tipoProduto: String(r[iTipo]).trim(), tamanho: String(r[iTamanho]).trim(),
    aviamento: String(r[iAviamento]).trim(), quantidade: num_(r[iQtd])
  }));
}

/**
 * Acabamentos opcionais e combináveis (renda, guipir, vivo). A quantidade é
 * por aplicação — a mesma guipir aparece três vezes porque o que muda é onde
 * ela vai. `substituiTecido` marca quem desconta metros do tecido principal
 * em vez de somar; hoje só o tule.
 */
function getPrecificacaoAcabamentosCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_ACABAMENTOS);
  const idx = (n) => headers.indexOf(n);
  const iNome = idx('acabamento'), iMaterial = idx('material'), iMetros = idx('metros'),
    iSubstitui = idx('substituiTecido'), iAtivo = idx('ativo');
  return rows
    .filter(r => r[iNome] && (r[iAtivo] === true || String(r[iAtivo]).toUpperCase() === 'TRUE' || r[iAtivo] === ''))
    .map(r => ({
      acabamento: String(r[iNome]).trim(), material: String(r[iMaterial] || '').trim(),
      metros: num_(r[iMetros]),
      substituiTecido: r[iSubstitui] === true || String(r[iSubstitui]).toUpperCase() === 'TRUE'
    }));
}

function getPrecificacaoCorteCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_CORTE);
  const idx = (n) => headers.indexOf(n);
  const iTipoPeca = idx('tipoPeca'), iValor = idx('valor');
  return rows.filter(r => r[iTipoPeca]).map(r => ({ tipoPeca: r[iTipoPeca], valor: num_(r[iValor]) }));
}

/**
 * modelo -> tipoPeca. Substitui o chute por nome que existia no front.
 * Modelo sem linha aqui, ou com tipo "(confirmar)", nao e precificado:
 * a ficha mostra o aviso em vez de um numero errado.
 */
function getPrecificacaoModelosCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_MODELOS);
  const idx = (n) => headers.indexOf(n);
  const iModelo = idx('modelo'), iTipo = idx('tipoPeca'), iAtivo = idx('ativo');
  return rows
    .filter(r => r[iModelo] && String(r[iAtivo]).toLowerCase() !== 'false')
    .map(r => ({ modelo: String(r[iModelo]).trim(), tipoPeca: String(r[iTipo] || '').trim() }));
}

/**
 * Ficha tecnica (aviamento, embalagem, mao de obra extra) por tipo de
 * peca, com excecao por modelo. Devolve cru; quem resolve a heranca e
 * calcula o valor unitario e o front, que ja tem os catalogos de
 * materiais e de mao de obra carregados.
 */
function getPrecificacaoFichaCatalogo_() {
  const { headers, rows } = sheetData_(ABA_PRECIFICACAO_FICHA);
  const idx = (n) => headers.indexOf(n);
  const iAplica = idx('aplicaA'), iGrupo = idx('grupo'), iItem = idx('item'),
        iFonte = idx('fonte'), iRef = idx('refNome'), iQtd = idx('quantidade'),
        iVal = idx('valorUnit'), iAtivo = idx('ativo');
  return rows
    .filter(r => r[iAplica] && r[iItem] && String(r[iAtivo]).toLowerCase() !== 'false')
    .map(r => ({
      aplicaA: String(r[iAplica]).trim(),
      grupo: String(r[iGrupo] || 'Aviamento').trim(),
      item: String(r[iItem]).trim(),
      fonte: String(r[iFonte] || 'fixo').trim().toLowerCase(),
      refNome: String(r[iRef] || '').trim(),
      quantidade: num_(r[iQtd]),
      valorUnit: num_(r[iVal])
    }));
}

/** Grava (cria ou atualiza) um produto. Retorna o produto salvo, já com id/snapshots/timestamps. */
function salvarPrecificacaoProduto_(produto, email) {
  if (!produto || !produto.nome || !produto.canal || !(Number(produto.precoVenda) > 0)) {
    throw new Error('Produto inválido: nome, canal e preço de venda são obrigatórios.');
  }

  /* A ALÍQUOTA DO MÊS É PRÉ-REQUISITO PARA GRAVAR PREÇO, não um parâmetro.
   *
   * Duas coisas acontecem aqui, e as duas fecham buracos reais:
   *
   *  1. mês sem alíquota informada LEVANTA ERRO. Preço se publica com a
   *     alíquota do mês ou não se publica — usar a de outro mês calada é
   *     justamente o que fazia o painel calcular piso e margem com um
   *     número velho sem ninguém ver. Ver ALIQUOTA_SIMPLES_VIGENCIA_ no
   *     BlingSync.gs.
   *
   *  2. a alíquota que vem do cliente é SUBSTITUÍDA pela da tabela. Não é
   *     desconfiança do front: é a mesma regra do resto deste arquivo —
   *     "nunca confia em número de saída vindo do cliente, só nos inputs".
   *     A alíquota não é input do produto, é um fato da empresa. Sobrescrever
   *     aqui elimina de uma vez a divergência que em 29/10 deixou o MESMO
   *     fato guardado em seis valores diferentes: se a _Precificacao_Config
   *     estiver atrasada, o produto gravado sai certo de qualquer forma, e o
   *     que falta é só rodar rodarAliquotaSimplesDoMes para a TELA concordar.
   */
  const mesPreco = mesCorrente_();
  const aliquotaMes = aliquotaSimplesObrigatoria_(mesPreco);

  /* A FAIXA VEM ANTES DA ALIQUOTA, e as duas vem da casa, nao do cliente.
   *
   * comissao, extras e taxa fixa saem da faixa que o PRECO escolhe; o
   * imposto vem sempre da tabela de vigencia e sobrescreve o que a faixa
   * disser. Canal sem linha de config mantem as tarifas que recebeu -
   * canal sem config nao e canal sem taxa, e zerar aqui faria preco nascer
   * com margem inventada. */
  const efetivas = tarifasEfetivasServer_(produto.canal, produto.precoVenda);
  produto.tarifas = Object.assign({}, produto.tarifas || {});
  if (efetivas.canalConhecido) produto.tarifas = Object.assign(produto.tarifas, efetivas.tarifas);
  produto.tarifas.impostosPct = aliquotaMes;
  const taxaFixaReais = efetivas.canalConhecido
    ? efetivas.taxaFixaReais
    : num_(produto.tarifas.taxaFixaReais);

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(ABA_PRECIFICACAO);
    const { headers, rows } = sheetData_(ABA_PRECIFICACAO);
    const idx = (n) => headers.indexOf(n);
    const iId = idx('id');

    const custoProduto = custoProdutoServer_(produto.materiais, produto.maoDeObra, produto.outros);
    const custoVariavelPct = custoVariavelPctServer_(produto.tarifas);
    const despesasFixasPct = num_(produto.despesasFixasPct);
    const snap = breakdownServer_(produto.precoVenda, custoProduto, custoVariavelPct, despesasFixasPct, taxaFixaReais);
    const agora = new Date();

    let id = produto.id;
    let linhaExistente = -1;
    if (id) {
      for (let i = 0; i < rows.length; i++) {
        if (rows[i][iId] === id) { linhaExistente = i + 2; break; } // +2: header + 1-index
      }
    }
    if (!id || linhaExistente === -1) {
      id = Utilities.getUuid();
      linhaExistente = -1;
    }

    /* Monta a linha POR NOME de coluna, não por posição. Colunas novas
       entram no fim do cabeçalho (ver ensureHeader_), então a ordem física
       varia de planilha pra planilha — gravar posicionalmente escreveria o
       sku em cima do materiaisJson em quem já tinha a aba antiga. */
    const valores = {
      id: id,
      nome: produto.nome,
      canal: produto.canal,
      ativo: true,
      sku: produto.sku || '',
      tipoProduto: produto.tipoProduto || '',
      tamanho: produto.tamanho || '',
      materiaisJson: JSON.stringify(produto.materiais || []),
      maoDeObraJson: JSON.stringify(produto.maoDeObra || []),
      outrosJson: JSON.stringify(produto.outros || []),
      tarifasJson: JSON.stringify(produto.tarifas || {}),
      despesasFixasPct: despesasFixasPct,
      precoVenda: num_(produto.precoVenda),
      custoProdutoSnapshot: custoProduto,
      lucroPctSnapshot: snap.lucroPct,
      margemContribuicaoPctSnapshot: snap.margemContribuicaoPct,
      markupSnapshot: snap.markup,
      criadoEm: linhaExistente === -1 ? agora : rows[linhaExistente - 2][idx('criadoEm')],
      criadoPor: linhaExistente === -1 ? email : rows[linhaExistente - 2][idx('criadoPor')],
      atualizadoEm: agora,
      atualizadoPor: email
    };
    const linha = headers.map(function (h) {
      const nome = String(h).trim();
      return Object.prototype.hasOwnProperty.call(valores, nome) ? valores[nome] : '';
    });

    const alvo = linhaExistente === -1 ? sheet.getLastRow() + 1 : linhaExistente;
    sheet.getRange(alvo, 1, 1, linha.length).setValues([linha]);

    return {
      id, nome: produto.nome, canal: produto.canal,
      sku: produto.sku || '', tipoProduto: produto.tipoProduto || '', tamanho: produto.tamanho || '',
      materiais: produto.materiais || [], maoDeObra: produto.maoDeObra || [], outros: produto.outros || [],
      tarifas: produto.tarifas || {}, despesasFixasPct, precoVenda: num_(produto.precoVenda),
      custoProdutoSnapshot: custoProduto, lucroPctSnapshot: snap.lucroPct,
      margemContribuicaoPctSnapshot: snap.margemContribuicaoPct, markupSnapshot: snap.markup,
      taxaFixaReais: taxaFixaReais, faixaAplicada: efetivas.faixaAplicada,
      foraDeFaixa: efetivas.foraDeFaixa,
      atualizadoEm: Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd HH:mm'), atualizadoPor: email
    };
  } finally {
    lock.releaseLock();
  }
}

/** Soft delete — nunca apaga a linha, só marca ativo=false. */
function excluirPrecificacaoProduto_(id, email) {
  if (!id) throw new Error('id é obrigatório.');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_PRECIFICACAO);
    const { headers, rows } = sheetData_(ABA_PRECIFICACAO);
    const idx = (n) => headers.indexOf(n);
    const iId = idx('id');
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][iId] === id) {
        const linha = i + 2;
        sheet.getRange(linha, idx('ativo') + 1).setValue(false);
        sheet.getRange(linha, idx('atualizadoEm') + 1).setValue(new Date());
        sheet.getRange(linha, idx('atualizadoPor') + 1).setValue(email);
        return id;
      }
    }
    throw new Error('Produto não encontrado.');
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * gravarTecidosDoSite() - os tres tecidos que faltavam preco por metro.
 *
 * Valores passados pela Karolyne em 06/10/2026:
 *   Crepe Amanda   R$  9,90/m
 *   Seda Mista     R$ 49,90/m
 *   Viscolinho     R$ 10,50/m
 *
 * POR QUE IMPORTA: 6 dos 29 robes do site usam esses tecidos e saiam do CMV
 * com custo ZERO - nao por falta de SKU, mas porque a formula nao tinha preco
 * por metro pra multiplicar. Nenhum esquema de codigo resolveria isso.
 *
 * ATENCAO NA SEDA MISTA: R$ 49,90/m e 16x o Cetim Poliester (2,99) e 7x o
 * Cetim Elastano (6,99). Nao parece erro de digitacao - e tecido de outra
 * faixa, e o Robe Bela vende a R$ 689,90. Mas o custo de tecido dele sozinho
 * passa dos R$ 70, entao desconto nesse produto come margem muito mais rapido
 * que nos de cetim.
 *
 * Unidade 'm' de proposito: o getter divide pelo rendimento quando a unidade
 * NAO e metro - foi assim que o moletom comprado por quilo apareceu a
 * R$ 0,33/m. Com 'm', o valor entra direto.
 *
 * NAO SOBRESCREVE material existente. Preco de material move o custo de todo
 * produto que o usa; trocar um por engano desloca a margem do catalogo
 * inteiro sem aparecer em lugar nenhum.
 * ========================================================================== */
function gravarTecidosDoSite() {
  const NOVOS = [
    { material: 'Crepe Amanda', valor: 9.90 },
    { material: 'Seda Mista', valor: 49.90 },
    { material: 'Viscolinho', valor: 10.50 }
  ];
  const L = [];
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_PRECIFICACAO_MATERIAIS);
  if (!sheet) { mostrarRelatorio_('Tecidos', ['aba ' + ABA_PRECIFICACAO_MATERIAIS + ' nao existe']); return; }

  const cab = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const iMat = cab.indexOf('material'), iValor = cab.indexOf('valor'), iUnid = cab.indexOf('unidade');
  if (iMat < 0 || iValor < 0) {
    mostrarRelatorio_('Tecidos', ['cabecalho inesperado: ' + cab.join(' | ')]);
    return;
  }

  const existentes = {};
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues()
      .forEach(function (l) {
        const nome = String(l[iMat] || '').trim();
        if (nome) existentes[semAcento_(nome)] = Number(l[iValor]) || 0;
      });
  }

  L.push('TECIDOS DO SITE - preco por metro');
  L.push('');
  const linhas = [];
  NOVOS.forEach(function (t) {
    const ja = existentes[semAcento_(t.material)];
    if (ja !== undefined) {
      L.push('  JA EXISTE  ' + t.material + ' a R$ ' + ja.toFixed(2) + ' - nao mexi.');
      return;
    }
    const linha = [];
    for (let i = 0; i < cab.length; i++) linha.push('');
    linha[iMat] = t.material;
    linha[iValor] = t.valor;
    if (iUnid >= 0) linha[iUnid] = 'm';
    linhas.push(linha);
    L.push('  GRAVANDO   ' + t.material + ' a R$ ' + t.valor.toFixed(2) + '/m');
  });

  if (linhas.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, linhas.length, cab.length).setValues(linhas);
    limparCachePrecificacao_();
  }

  L.push('');
  L.push('Gravados: ' + linhas.length + ' de ' + NOVOS.length);
  L.push('');
  L.push('REFERENCIA: Cetim Poliester 2,99 - Cetim Elastano 6,99.');
  L.push('A Seda Mista a 49,90 e 16x o cetim comum. Nao e erro, e outra faixa');
  L.push('de tecido - mas o Robe Bela passa de R$ 70 so de tecido, e desconto');
  L.push('nele come margem muito mais rapido. Vale conferir o preco dele.');
  L.push('');
  L.push('ISSO NAO BASTA pro CMV do site: falta o RENDIMENTO - quantos metros');
  L.push('cada modelo consome, por tamanho. Preco por metro sem metragem nao');
  L.push('calcula custo nenhum.');
  mostrarRelatorio_('Tecidos do site', L);
}

/**
 * Alíquota do Simples: grava a mesma alíquota em TODAS as linhas de canal de
 * `_Precificacao_Config`.
 *
 * Desde 29/10/2026 a contabilidade informa a alíquota todo mês e a Karolyne
 * repassa. Antes disso o número era re-derivado das guias (ver
 * `conferirImposto()`), e o resultado de nunca ter sido atualizado junto é que
 * em 29/10 o MESMO fato estava guardado em seis valores diferentes:
 *
 *   Shopee 7,74% (o único confirmado) · NuvemShop Cartão e Pix 7,42%
 *   Mercado Livre, SHEIN e TikTok 7,00%
 *
 * 0,74 ponto de amplitude. Simples incide sobre RECEITA, não sobre canal —
 * a diferença entre as linhas nunca foi real, era idade. Por isso esta função
 * escreve em todas e não aceita exceção por canal: a alíquota é um fato só.
 *
 * `_GLOBAL` fica FORA de propósito: aquela linha só carrega
 * `despesasFixasPct`, e dar impostosPct a ela criaria um segundo lugar de onde
 * a alíquota poderia vir.
 *
 * Varre por LINHA, não pelos seis canais conhecidos, porque um canal pode ter
 * várias linhas — uma por faixa de preço (ver o comentário em
 * `getPrecificacaoConfig_`). Faixa nova entra sozinha na próxima chamada.
 *
 * Idempotente: linha que já está no valor não é reescrita e aparece como
 * "já estava". Rodar duas vezes não faz diferença.
 */
function definirAliquotaSimples_(mes) {
  /* ASSINATURA MUDOU EM 20/11/2026: era (aliquota, competencia), com o número
     digitado na chamada. Agora recebe só o MÊS e lê a alíquota da
     ALIQUOTA_SIMPLES_VIGENCIA_ (BlingSync.gs). Não é estilo: um número
     digitado aqui era um segundo lugar de onde a alíquota podia vir, e dois
     lugares foi exatamente o que produziu seis valores do mesmo fato em
     29/10. Esta função agora SÓ COPIA a tabela para a aba — quem informa a
     alíquota é a contabilidade, e ela entra na tabela com fonte e data. */
  const competencia = String(mes || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(competencia)) {
    throw new Error('Informe a competência como "YYYY-MM", ex: "2026-11". Recebi: ' + mes);
  }
  const aliquota = aliquotaSimplesObrigatoria_(competencia);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(ABA_PRECIFICACAO_CONFIG);
  if (!sheet) throw new Error('Aba ' + ABA_PRECIFICACAO_CONFIG + ' não existe.');

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
    .map(h => String(h).trim());
  const colCanal = headers.indexOf('canal') + 1;
  const colImposto = headers.indexOf('impostosPct') + 1;
  if (!colCanal || !colImposto) {
    throw new Error('Não achei as colunas "canal" e "impostosPct" no cabeçalho: ' + headers.join(', '));
  }

  const ult = sheet.getLastRow();
  const canais = sheet.getRange(2, colCanal, ult - 1, 1).getValues();
  const atuais = sheet.getRange(2, colImposto, ult - 1, 1).getValues();

  const L = ['Alíquota do Simples -> ' + (aliquota * 100).toFixed(2) + '%  (competência '
             + competencia + ')',
             'fonte: ' + aliquotaSimplesFonte_(competencia), ''];
  let mudou = 0, iguais = 0;

  for (let i = 0; i < canais.length; i++) {
    const canal = String(canais[i][0]).trim();
    if (!canal || canal === '_GLOBAL') continue;
    const antes = Number(atuais[i][0]) || 0;
    if (Math.abs(antes - aliquota) < 1e-9) {
      L.push('  ja estava  ' + canal + ': ' + (antes * 100).toFixed(2) + '%');
      iguais++;
      continue;
    }
    atuais[i][0] = aliquota;
    L.push('  ALTERADO   ' + canal + ': ' + (antes * 100).toFixed(2)
           + '% -> ' + (aliquota * 100).toFixed(2) + '%');
    mudou++;
  }

  if (mudou) sheet.getRange(2, colImposto, atuais.length, 1).setValues(atuais);

  L.push('');
  L.push(mudou + ' linha(s) alterada(s), ' + iguais + ' ja estava(m) no valor.');
  L.push('');
  L.push('ISSO NAO MUDA PRECO NENHUM nos canais - nao sobe o preco de nada na');
  L.push('Shopee, no ML nem no site. Muda o PISO e a MARGEM que o painel calcula,');
  L.push('ou seja, o conselho. Repricing continua sendo decisao canal por canal.');
  L.push('');
  L.push('E nao remexe mes fechado: a DRE le o DAS da GUIA por competencia, nao');
  L.push('pela aliquota. O fecho de outubro (PE R$ 55.673,96) nao se move.');

  try { limparCachePrecificacao_(); } catch (e) { L.push('(cache de precificacao nao limpo: ' + e + ')'); }

  return { mudou: mudou, iguais: iguais, linhas: L };
}

/**
 * Copia para a _Precificacao_Config a alíquota do MÊS CORRENTE, lida da
 * ALIQUOTA_SIMPLES_VIGENCIA_ (BlingSync.gs).
 *
 * ERA UMA FUNÇÃO POR MÊS: `_rodarAliquotaSimplesNovembro2026()`, com 0.0781
 * digitado dentro. O comentário dela mesma já dizia o que fazer — "trocar as
 * duas por uma tabela com vigência por mês" — e é isto. Autorizado pela
 * Karolyne em 20/11/2026 ("Tabela de alíquota com vigência").
 *
 * Mês sem alíquota informada levanta erro em vez de copiar a do mês passado:
 * é o requisito, não efeito colateral. Rodar duas vezes não faz diferença —
 * linha que já está no valor aparece como "já estava".
 */
function rodarAliquotaSimplesDoMes() {
  const mes = mesCorrente_();
  const r = definirAliquotaSimples_(mes);
  mostrarRelatorio_('Alíquota do Simples: ' + mes, r.linhas);
  return r.linhas.join('\n');
}

/* ==========================================================================
 * OS TRES DE 17/11/2026 — autorizados pela Karol ("pode os tres")
 *
 * 1. Thayssa sai do custo fixo: fim = 2026-12 em cf20 e cf21. Ela pediu
 *    demissao em 16/11 e cumpre aviso ate 16/12, entao NOVEMBRO E DEZEMBRO
 *    AINDA CONTAM - o alivio comeca em janeiro/2027. A rescisao e evento de
 *    dezembro e e o Contas que provisiona; nao entra em custo fixo.
 * 2. Material do bordado no catalogo: linha de bordado e entretela, as duas
 *    AUSENTES ate hoje (conferido na planilha viva, 23 materiais, nenhum
 *    deles). Sem elas o acrescimo do custoDoSku_ so gera aviso.
 * 3. Rendimento do robe infantil 12 e 14, medidos por ela no corte de hoje.
 *
 * ESCREVE POR NOME DE COLUNA, nunca por posicao - foi assim que o TRUE quase
 * caiu em custoManual na linha da pantufa. E e IDEMPOTENTE: rodar de novo
 * nao duplica material nem reescreve o que ja esta certo, so relata.
 * ========================================================================== */
function aplicarTresDe17Nov() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const L = ['OS TRES DE 17/11/2026', ''];

  /* ---------------------------------------------------------- 1. Thayssa */
  const FIM_THAYSSA = '2026-12';
  const shDF = ss.getSheetByName(ABA_DESPESAS_FIXAS);
  if (!shDF) {
    L.push('*** 1. a aba ' + ABA_DESPESAS_FIXAS + ' nao existe. NADA FEITO.');
  } else {
    const dDF = sheetData_(ABA_DESPESAS_FIXAS);
    const iId = dDF.headers.indexOf('id');
    const iDesc = dDF.headers.indexOf('descricao');
    const iVal = dDF.headers.indexOf('valorMensal');
    const iFim = dDF.headers.indexOf('fim');
    if (iId < 0 || iFim < 0) {
      L.push('*** 1. falta a coluna id ou fim em ' + ABA_DESPESAS_FIXAS + '. NADA FEITO.');
    } else {
      L.push('1. THAYSSA sai do custo fixo (fim = ' + FIM_THAYSSA + ')');
      var somaThayssa = 0;
      ['cf20', 'cf21'].forEach(function (alvo) {
        var achou = -1;
        for (var i = 0; i < dDF.rows.length; i++) {
          if (String(dDF.rows[i][iId]).trim() === alvo) { achou = i; break; }
        }
        if (achou < 0) {
          L.push('   *** ' + alvo + ' NAO EXISTE na aba. Nao inventei linha.');
          return;
        }
        var linha = achou + 2;                       // +1 cabecalho, +1 base 1
        var desc = String(dDF.rows[achou][iDesc] || '');
        var valor = num_(dDF.rows[achou][iVal]);
        /* TRAVA: so mexo se a descricao disser Thayssa. O id e posicional no
           cadastro dela e um dia pode ser reaproveitado; o nome e o que prova
           que a linha e a pessoa certa. */
        if (desc.toLowerCase().indexOf('thayssa') < 0) {
          L.push('   *** ' + alvo + ' nao e da Thayssa ("' + desc + '"). NAO MEXI.');
          return;
        }
        var jaTem = mes7_(dDF.rows[achou][iFim]);
        if (jaTem === FIM_THAYSSA) {
          L.push('   = ' + alvo + ' ' + desc + ' ja estava com fim ' + FIM_THAYSSA);
          somaThayssa += valor;
          return;
        }
        if (jaTem) {
          L.push('   *** ' + alvo + ' ja tinha fim "' + jaTem + '". NAO sobrescrevi - confira.');
          return;
        }
        /* DATA, nao texto. Eu gravei isto como texto na primeira rodada
           (setNumberFormat('@')) achando que imitava as linhas da Natalia - e
           NAO imitava: as dela sao Date de verdade. O codigo aguentou os dois
           (mes7_ converte Date e String igual), mas o leitor gviz, que e como
           eu confiro a planilha de fora, TIPA A COLUNA e devolve VAZIO para a
           celula que nao casa com o tipo. A gravacao funcionou e a minha
           conferencia disse que nao. Ver normalizarFimComoData, abaixo. */
        var partes = FIM_THAYSSA.split('-');
        var cel = shDF.getRange(linha, iFim + 1);
        cel.setNumberFormat('yyyy-mm');
        cel.setValue(new Date(Number(partes[0]), Number(partes[1]) - 1, 1));
        somaThayssa += valor;
        L.push('   OK ' + alvo + ' ' + desc + ' (R$ ' + valor.toFixed(2) + ') -> fim ' + FIM_THAYSSA);
      });
      L.push('   alivio a partir de JANEIRO/2027: R$ ' + somaThayssa.toFixed(2) + '/mes');
      L.push('   (nov e dez ainda contam: aviso ate 16/12)');
    }
  }
  L.push('');

  /* ------------------------------------------------- 2. material do bordado */
  const MATERIAIS_BORDADO = [
    {
      material: 'Linha de Bordado', fornecedor: '', largura: '', rendimento: 1,
      valor: 0.16, unidade: 'un',
      observacao: 'R$ 0,16 por bordado (bastidor 20x30), medido 27/10/2026. '
        + 'E linha de BORDADO: soma com a Linha 0,03 de costura da ficha, nao substitui.'
    },
    {
      material: 'Entretela Bordado', fornecedor: '', largura: 1.4, rendimento: 1250,
      valor: 770, unidade: 'rolo',
      observacao: 'TNT Zantex, rolo 1,40 x 250 m cortado em 5 faixas de 280 mm = 1.250 m de faixa. '
        + 'R$ 770 / 1.250 = R$ 0,616/m de faixa; o bordado 20x30 usa 0,35 m = R$ 0,22. '
        + 'Rolo rende ~3.571 bordados. Medido pelo fisico em 27/10/2026.'
    }
  ];
  const shMat = ss.getSheetByName(ABA_PRECIFICACAO_MATERIAIS);
  if (!shMat) {
    L.push('*** 2. a aba ' + ABA_PRECIFICACAO_MATERIAIS + ' nao existe. NADA FEITO.');
  } else {
    const dMat = sheetData_(ABA_PRECIFICACAO_MATERIAIS);
    const iMatNome = dMat.headers.indexOf('material');
    if (iMatNome < 0) {
      L.push('*** 2. falta a coluna material. NADA FEITO.');
    } else {
      L.push('2. MATERIAL DO BORDADO no catalogo');
      var existentes = {};
      dMat.rows.forEach(function (r) {
        var n = String(r[iMatNome] || '').trim().toLowerCase();
        if (n) existentes[n] = 1;
      });
      MATERIAIS_BORDADO.forEach(function (m) {
        if (existentes[m.material.toLowerCase()]) {
          L.push('   = "' + m.material + '" ja existia. Nao toquei no valor.');
          return;
        }
        /* Monta a linha PELO CABECALHO: a aba tem 7 colunas hoje e pode ganhar
           outra amanha. Campo que o cabecalho nao tiver simplesmente nao e
           escrito, em vez de empurrar tudo uma casa para o lado. */
        var nova = dMat.headers.map(function (h) {
          var k = String(h).trim();
          return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : '';
        });
        shMat.getRange(shMat.getLastRow() + 1, 1, 1, nova.length).setValues([nova]);
        var porUn = m.unidade !== 'm' && m.rendimento > 0 ? m.valor / m.rendimento : m.valor;
        L.push('   OK "' + m.material + '" criado: R$ ' + m.valor + ' / ' + m.unidade
          + ' rendendo ' + m.rendimento + ' -> R$ ' + porUn.toFixed(4) + ' por unidade');
      });
      L.push('   um bordado = 1 x linha + 0,35 x entretela = R$ '
        + (0.16 + 0.35 * (770 / 1250)).toFixed(4));
    }
  }
  L.push('');

  /* ------------------------------------------------- 3. rendimento RIF 12/14 */
  const RENDIMENTO_NOVO = [
    { tipoProduto: 'Robe infantil', tamanho: '12', metros: 1.13, antes: 1.24 },
    { tipoProduto: 'Robe infantil', tamanho: '14', metros: 1.17, antes: 1.28 }
  ];
  const shRend = ss.getSheetByName(ABA_PRECIFICACAO_RENDIMENTO);
  if (!shRend) {
    L.push('*** 3. a aba ' + ABA_PRECIFICACAO_RENDIMENTO + ' nao existe. NADA FEITO.');
  } else {
    const dR = sheetData_(ABA_PRECIFICACAO_RENDIMENTO);
    const iTipo = dR.headers.indexOf('tipoProduto');
    const iTam = dR.headers.indexOf('tamanho');
    const iMetros = dR.headers.indexOf('metros');
    if (iTipo < 0 || iTam < 0 || iMetros < 0) {
      L.push('*** 3. falta coluna tipoProduto/tamanho/metros. NADA FEITO.');
    } else {
      L.push('3. RENDIMENTO do robe infantil (medido por ela no corte de 17/11)');
      RENDIMENTO_NOVO.forEach(function (alvo) {
        var achou = -1;
        for (var i = 0; i < dR.rows.length; i++) {
          if (String(dR.rows[i][iTipo]).trim().toLowerCase() === alvo.tipoProduto.toLowerCase()
            && normTamanho_(dR.rows[i][iTam]) === alvo.tamanho) { achou = i; break; }
        }
        if (achou < 0) {
          L.push('   *** ' + alvo.tipoProduto + ' ' + alvo.tamanho + ' nao existe. Nao criei linha.');
          return;
        }
        var atual = num_(dR.rows[achou][iMetros]);
        if (Math.abs(atual - alvo.metros) < 0.0001) {
          L.push('   = ' + alvo.tamanho + ' ja estava em ' + alvo.metros + ' m');
          return;
        }
        /* TRAVA: so troco se o valor atual for o que eu medi (1,24 / 1,28).
           Se alguem ja mexeu, o numero de partida nao e o que eu conferi e a
           troca deixaria de ser a que ela autorizou. */
        if (Math.abs(atual - alvo.antes) > 0.0001) {
          L.push('   *** ' + alvo.tamanho + ' esta em ' + atual + ' m, eu conferi '
            + alvo.antes + ' m. ALGUEM MEXEU - nao sobrescrevi.');
          return;
        }
        shRend.getRange(achou + 2, iMetros + 1).setValue(alvo.metros);
        L.push('   OK ' + alvo.tamanho + ': ' + alvo.antes + ' -> ' + alvo.metros
          + ' m (-' + (alvo.antes - alvo.metros).toFixed(2) + ' m)');
      });
      L.push('   efeito por peca: marketplace -R$ 0,33 (poliester 2,99/m),');
      L.push('                    site -R$ 0,77 (elastano 6,99/m)');
      L.push('   ATENCAO: a grade fica com degrau - 10 em 1,10 e 12 em 1,13.');
      L.push('   Medir o 10 no proximo corte do infantil.');
    }
  }

  SpreadsheetApp.flush();
  L.push('');
  L.push('Os dois primeiros mexem em numero que ela ja viu. O CMV e regravavel');
  L.push('por mes: refazer de setembro em diante quando o Bling estiver livre.');
  logSync_('aplicarTresDe17Nov', 'ok', 'thayssa + bordado + rendimento RIF');
  mostrarRelatorio_('Os tres de 17/11', L);
}

/** Diagnostico de 17/11: a gravacao do fim da Thayssa reportou OK e nao
 *  apareceu na planilha pelo leitor de fora. Escreve, LE DE VOLTA na mesma
 *  execucao e conta o que achou - em vez de confiar no "OK" de quem escreveu.
 *  Foi esta funcao que mostrou que o problema era do LEITOR, nao da escrita. */
function conferirThayssaFim() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(ABA_DESPESAS_FIXAS);
  const L = [];
  L.push('aba: "' + sh.getName() + '"  id: ' + ss.getId());
  L.push('abas com nome parecido: ' + ss.getSheets()
    .map(function (s) { return s.getName(); })
    .filter(function (n) { return n.toLowerCase().indexOf('despesa') >= 0; }).join(' | '));
  const dr = sh.getDataRange();
  L.push('getDataRange: ' + dr.getA1Notation() + '  lastRow=' + sh.getLastRow()
    + ' lastCol=' + sh.getLastColumn() + ' maxRows=' + sh.getMaxRows());
  const d = sheetData_(ABA_DESPESAS_FIXAS);
  L.push('headers: ' + JSON.stringify(d.headers));
  const iId = d.headers.indexOf('id'), iFim = d.headers.indexOf('fim');
  L.push('iId=' + iId + ' iFim=' + iFim + ' rows=' + d.rows.length);
  ['cf20', 'cf21', 'cf22'].forEach(function (alvo) {
    let k = -1;
    for (let i = 0; i < d.rows.length; i++) if (String(d.rows[i][iId]).trim() === alvo) { k = i; break; }
    if (k < 0) { L.push(alvo + ': NAO ACHEI'); return; }
    const linha = k + 2;
    const cel = sh.getRange(linha, iFim + 1);
    L.push(alvo + ': indice ' + k + ' -> linha ' + linha + ' celula ' + cel.getA1Notation()
      + ' | id na linha = "' + sh.getRange(linha, iId + 1).getValue()
      + '" | fim atual = "' + cel.getValue() + '"');
  });
  const prots = sh.getProtections(SpreadsheetApp.ProtectionType.RANGE);
  L.push('protecoes de intervalo na aba: ' + prots.length);
  L.push('aba protegida: ' + sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length);
  mostrarRelatorio_('Diagnostico fim Thayssa', L);
}

/**
 * A coluna 'fim' de _Despesas_Fixas guarda DATA, nao texto (a linha da Natalia
 * e um Date de 01/10/2026). Eu gravei o fim da Thayssa como texto achando que
 * estava imitando as linhas dela - e nao estava.
 *
 * O codigo aguenta os dois: mes7_ converte Date e String do mesmo jeito. Mas o
 * LEITOR gviz, que e como eu confiro a planilha de fora, TIPA A COLUNA e
 * devolve VAZIO para a celula que nao casa com o tipo. Resultado: a gravacao
 * funcionou e a minha conferencia disse que nao. Celula de tipo diferente no
 * meio da coluna nao da erro - ela SOME do leitor, que e pior.
 *
 * Por isso a coluna fica homogenea: Date em todas.
 */
function normalizarFimComoData() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(ABA_DESPESAS_FIXAS);
  const d = sheetData_(ABA_DESPESAS_FIXAS);
  const iId = d.headers.indexOf('id'), iFim = d.headers.indexOf('fim');
  const L = ['fim: texto -> data', ''];
  let mexi = 0;
  d.rows.forEach(function (r, k) {
    const v = r[iFim];
    if (!v || v instanceof Date) return;              // vazio ou ja Date: passa
    const s = String(v).trim();
    const mm = s.match(/^(\d{4})-(\d{2})$/);
    if (!mm) { L.push('*** ' + r[iId] + ': "' + s + '" nao e yyyy-MM. NAO MEXI.'); return; }
    const data = new Date(Number(mm[1]), Number(mm[2]) - 1, 1);
    const cel = sh.getRange(k + 2, iFim + 1);
    cel.setNumberFormat('yyyy-mm');
    cel.setValue(data);
    mexi++;
    L.push('OK ' + r[iId] + ' ' + r[d.headers.indexOf('descricao')] + ': texto "' + s
      + '" -> data ' + Utilities.formatDate(data, 'America/Sao_Paulo', 'yyyy-MM-dd'));
  });
  if (!mexi) L.push('nenhuma celula de texto na coluna fim - ja esta homogenea.');
  SpreadsheetApp.flush();
  L.push('');
  const dep = sheetData_(ABA_DESPESAS_FIXAS);
  L.push('RELEITURA:');
  dep.rows.forEach(function (r) {
    if (!r[iFim]) return;
    L.push('  ' + r[iId] + ' ' + r[dep.headers.indexOf('descricao')] + ' -> ' + mes7_(r[iFim])
      + '  (' + (r[iFim] instanceof Date ? 'Date' : typeof r[iFim]) + ')');
  });
  const mesAtual = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM');
  L.push('');
  L.push('custo fixo vigente em ' + mesAtual + ': R$ ' + custoFixoNoMes_(mesAtual).toFixed(2));
  L.push('custo fixo vigente em 2026-12: R$ ' + custoFixoNoMes_('2026-12').toFixed(2));
  L.push('custo fixo vigente em 2027-01: R$ ' + custoFixoNoMes_('2027-01').toFixed(2));
  mostrarRelatorio_('fim como data', L);
}

/* ==========================================================================
 * FICHA DOS KITS: uma familia por tamanho de kit, com custo manual.
 * Karol, 21/11/2026 - tecido dos kits e RETALHO de robe ("a gente nao investe
 * no tecido pra isso"), costura da xuxinha 1,00/un, corte do saquinho 1x por
 * kit ("sempre em lote"). Rastreamento renomeou os 11 codigos no mesmo dia.
 *
 * POR QUE SO O RENAME NAO RESOLVIA. Eu disse ao Claudio que renomear faria o
 * CMV casar. Estava errado, e a regra mostra onde: `familiaDoSku_` corta no
 * primeiro bloco de tamanho, e bloco de tamanho inclui "todo bloco de
 * digitos". Em `KSC-25X35-KIT10-SOR-01` quem corta e o "01" do fim, nao o
 * "KIT10" - entao a familia e `KSC-25X35-KIT10-SOR`. A ficha tinha `KSC`, e o
 * fallback `familiaBaseDoSku_` devolve `KSC-25X35`, que tambem nao existe.
 * Sem estas linhas o custo continuaria ZERO depois do rename.
 *
 * POR QUE custoManual E O CERTO AQUI, e nao a ficha normal: o motor multiplica
 * SO o tecido (pelos metros). Corte, costura e aviamentos sao lookup unico por
 * tipoPeca e NAO escalam com a quantidade - num kit de 100 saquinhos a costura
 * sairia 0,30 em vez de 30,00. custoManual curto-circuita o calculo e devolve o
 * custo do kit fechado, que e o unico jeito de a ficha dizer "lote".
 *
 * As contas, com tecido zero:
 *   saquinho  = 0,30/un (costura) + 1,00 de corte 1x no kit + 0,56 de envelope
 *   xuxinha   = 1,30/un (costura 1,00 + aviamentos 0,30) + 0,56 de envelope
 * O envelope entra porque o kit E o pedido inteiro (regra da touca).
 *
 * Idempotente: familia que ja existe tem o custo atualizado, nao duplicada.
 * ========================================================================== */
var FICHA_KITS_21NOV_ = [
  { familia: 'KSC-25X35-KIT10-SOR',  custo: 4.56,  desc: 'Kit 10 Saquinhos de Cetim 25x35',
    tipoProduto: 'Saquinhos de Cetim', tipoPeca: 'Saquinho' },
  { familia: 'KSC-25X35-KIT30-SOR',  custo: 10.56, desc: 'Kit 30 Saquinhos de Cetim 25x35',
    tipoProduto: 'Saquinhos de Cetim', tipoPeca: 'Saquinho' },
  { familia: 'KSC-25X35-KIT50-SOR',  custo: 16.56, desc: 'Kit 50 Saquinhos de Cetim 25x35',
    tipoProduto: 'Saquinhos de Cetim', tipoPeca: 'Saquinho' },
  { familia: 'KSC-25X35-KIT100-SOR', custo: 31.56, desc: 'Kit 100 Saquinhos de Cetim 25x35',
    tipoProduto: 'Saquinhos de Cetim', tipoPeca: 'Saquinho' },
  { familia: 'SCR-KIT15-SOR',        custo: 20.06, desc: 'Kit 15 Scrunchies de Cetim',
    tipoProduto: 'Scrunchie de Cetim', tipoPeca: 'Scrunchie' },
  { familia: 'SCR-KIT50-SOR',        custo: 65.56, desc: 'Kit 50 Scrunchies de Cetim',
    tipoProduto: 'Scrunchie de Cetim', tipoPeca: 'Scrunchie' },
  { familia: 'SCR-KIT60-SOR',        custo: 78.56, desc: 'Kit 60 Scrunchies de Cetim',
    tipoProduto: 'Scrunchie de Cetim', tipoPeca: 'Scrunchie' }
];

function _rodarFichaKits21Nov() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ABA_PRECIFICACAO_SKU);
  if (!sh) {
    mostrarRelatorio_('Ficha dos kits', ['aba ' + ABA_PRECIFICACAO_SKU + ' nao existe']);
    return;
  }
  var cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
            .map(function (h) { return String(h || '').trim(); });
  var iFam = cab.indexOf('familia'), iDesc = cab.indexOf('descricao');
  var iTP = cab.indexOf('tipoProduto'), iPeca = cab.indexOf('tipoPeca');
  var iManual = cab.indexOf('custoManual'), iAtivo = cab.indexOf('ativo');
  if (iFam < 0 || iManual < 0) {
    mostrarRelatorio_('Ficha dos kits', [
      'RECUSADO: nao achei as colunas "familia" e "custoManual" no cabecalho.',
      'cabecalho lido: ' + cab.join(' | ')]);
    return;
  }

  var n = Math.max(sh.getLastRow() - 1, 0);
  var dados = n ? sh.getRange(2, 1, n, sh.getLastColumn()).getValues() : [];
  var onde = {};
  for (var k = 0; k < dados.length; k++) {
    onde[String(dados[k][iFam] || '').trim().toUpperCase()] = k + 2;
  }

  var L = ['FICHA DOS KITS - custo manual por tamanho de kit', ''];
  var novas = 0, atualizadas = 0, iguais = 0;
  FICHA_KITS_21NOV_.forEach(function (f) {
    var ln = onde[f.familia.toUpperCase()];
    if (ln) {
      var antes = Number(dados[ln - 2][iManual]) || 0;
      if (Math.abs(antes - f.custo) < 0.005) {
        L.push('  = ' + f.familia + ': ja estava R$ ' + f.custo.toFixed(2));
        iguais++;
        return;
      }
      sh.getRange(ln, iManual + 1).setValue(f.custo);
      L.push('  ~ ' + f.familia + ': R$ ' + antes.toFixed(2) + ' -> R$ ' + f.custo.toFixed(2));
      atualizadas++;
      return;
    }
    var linha = new Array(sh.getLastColumn()).fill('');
    linha[iFam] = f.familia;
    if (iDesc >= 0) linha[iDesc] = f.desc;
    if (iTP >= 0) linha[iTP] = f.tipoProduto;
    if (iPeca >= 0) linha[iPeca] = f.tipoPeca;
    linha[iManual] = f.custo;
    if (iAtivo >= 0) linha[iAtivo] = true;
    sh.appendRow(linha);
    L.push('  + ' + f.familia + ': R$ ' + f.custo.toFixed(2) + ' (linha nova)');
    novas++;
  });

  L.push('');
  L.push('novas ' + novas + ' | atualizadas ' + atualizadas + ' | ja certas ' + iguais);
  L.push('');
  L.push('custoManual curto-circuita o calculo: o motor devolve ESTE valor e nao');
  L.push('soma tecido, corte nem costura. E o unico jeito de a ficha dizer "lote".');
  L.push('');
  L.push('O CMV dos kits so para de sair ZERO depois disto - o rename dos codigos');
  L.push('sozinho nao bastava, porque a familia virou KSC-25X35-KIT10-SOR e a');
  L.push('ficha tinha so KSC.');
  try { limparCachePrecificacao_(); } catch (e) { /* pode nao existir */ }
  logSync_('fichaKits', 'ok', novas + ' nova(s), ' + atualizadas + ' atualizada(s)');
  mostrarRelatorio_('Ficha dos kits', L);
}

/* ============================================================================
 * _rodarPrecoTecidoNota12098() - preco de tecido da compra de 02/12/2026.
 *
 * Nota 12098 do Bras, foto mandada pela Karol em 03/12/2026, repassada pelo
 * Claudio. Confere ao centavo: 1.799 x 3,09 = 5.558,91 e 180 x 5,99 = 1.078,20,
 * soma 6.637,11, que e o total da nota - preco por metro exato, nao arredondado.
 *
 *   Cetim Poliester   2,99 -> 3,09   (1.799 m)
 *   Cetim Elastano    5,65 -> 5,99   (  180 m)
 *
 * SEM os 18% de ICMS, e de proposito. A regra do +18% por fora existe porque o
 * preco da NOTA nao inclui o ICMS e a Leve Sonho, no Simples, nao credita -
 * entao o pago e nota + 18%. Compra de balcao do Bras nao tem nota: o preco JA
 * E o pago, nao ha o que somar. Mesmo criterio da linha do Flace Cotele,
 * gravada em 26/11 com 'sem ICMS (balcao, Bras)'.
 *
 * O catalogo passa a misturar duas bases (Litoral com nota + 18%, Bras balcao
 * sem nota) e por isso cada linha diz na observacao de onde veio.
 *
 * A linha e achada por prefixo 'Cetim' em vez do nome com acento: nome com
 * acento viaja mal entre shell, script e planilha, e comparacao que falha em
 * silencio nao altera nada e parece que rodou.
 * ========================================================================== */
function _rodarPrecoTecidoNota12098() {
  var NL = String.fromCharCode(10);
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_PRECIFICACAO_MATERIAIS);
  if (!sh) throw new Error('Aba de materiais nao encontrada.');
  var dados = sh.getDataRange().getValues();
  var cab = dados[0].map(function (h) { return String(h).trim(); });
  var iMat = cab.indexOf('material'), iVal = cab.indexOf('valor'), iObs = cab.indexOf('observacao');
  if (iMat < 0 || iVal < 0) throw new Error('Cabecalho sem material ou valor.');

  var L = ['Preco de tecido - nota 12098 do Bras, compra de 02/12/2026', ''];
  var mexidas = 0;
  for (var r = 1; r < dados.length; r++) {
    var nome = String(dados[r][iMat]).trim();
    if (nome.indexOf('Cetim') !== 0) continue;
    var elastano = nome.indexOf('Elastano') > 0;
    var novo = elastano ? 5.99 : 3.09;
    var metros = elastano ? 180 : 1799;
    var antes = Number(dados[r][iVal]) || 0;
    sh.getRange(r + 1, iVal + 1).setValue(novo);
    if (iObs >= 0) {
      sh.getRange(r + 1, iObs + 1).setValue(
        'Bras, balcao, nota 12098 de 02/12/2026 (' + metros + ' m). SEM ICMS: '
        + 'compra de balcao sem nota fiscal, o preco ja e o pago. Medido 03/12/2026.');
    }
    L.push('  ' + nome + ': R$ ' + antes.toFixed(2) + ' -> R$ ' + novo.toFixed(2)
           + '  (' + (antes ? ((novo / antes - 1) * 100).toFixed(1) : '?') + '%)');
    mexidas++;
  }
  L.push('');
  L.push('linhas alteradas: ' + mexidas + '  (esperado: 2)');
  L.push('');
  L.push('O CMV JA GRAVADO NAO MUDA. O motor usa o catalogo DO DIA em que o mes e');
  L.push('gerado, entao mes refeito depois disto leva o preco novo junto.');
  try { limparCachePrecificacao_(); } catch (e) { /* pode nao existir */ }
  var msg = L.join(NL);
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/* ============================================================================
 * _rodarMaterialGabardine0312() - gabardine do jaleco da SUPER (Diego).
 *
 * Karol em 03/12/2026, repassado pelo Claudio: '10,90 no gabardine do jaleco
 * diego comprei 4mt so pra registrar ai na precificacao'. 4 m = R$ 43,60.
 *
 * SEM os 18% de ICMS porque a origem presumida e balcao (compra de 4 m), e
 * balcao nao tem nota - o preco ja e o pago. ISSO E PRESUNCAO, nao medicao:
 * se a compra teve nota, o custo real e 12,86/m e o jaleco sai 18% barato.
 * Em 4 m a diferenca e R$ 7,85 e nao decide nada; se o jaleco virar producao,
 * confirmar antes de fechar preco. Private label nao leva brinde.
 *
 * Nome generico 'Gabardine' de proposito: e a palavra que ela usou. O card da
 * SUPER fala em 'gabardine two way', que e outro tipo. Se um segundo gabardine
 * entrar no catalogo, RENOMEAR OS DOIS antes - nome generico com irmao
 * especifico e o erro do 'Botao' contra 'Botao regulador', que custou R$ 0,59
 * por touca em silencio.
 * ========================================================================== */
function _rodarMaterialGabardine0312() {
  var NL = String.fromCharCode(10);
  var L = ['Jaleco da SUPER (Diego) - material e rendimento, medidos em 03/12/2026', ''];
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  /* ---------- 1) material: Gabardine a R$ 10,90/m ---------- */
  var sh = ss.getSheetByName(ABA_PRECIFICACAO_MATERIAIS);
  if (!sh) throw new Error('Aba de materiais nao encontrada.');
  var cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
              .map(function (h) { return String(h).trim(); });
  var iMat = cab.indexOf('material'), iVal = cab.indexOf('valor'),
      iUni = cab.indexOf('unidade'), iObs = cab.indexOf('observacao');
  if (iMat < 0 || iVal < 0) throw new Error('Cabecalho de materiais sem material ou valor.');
  var dados = sh.getDataRange().getValues();
  var jaTem = false;
  for (var r = 1; r < dados.length; r++) {
    if (semAcento_(String(dados[r][iMat]).trim()).toLowerCase() === 'gabardine') {
      L.push('  material  JA EXISTE a R$ ' + (Number(dados[r][iVal]) || 0).toFixed(2) + ' - nao mexi.');
      jaTem = true;
    }
  }
  if (!jaTem) {
    var linha = [];
    for (var i = 0; i < cab.length; i++) linha.push('');
    linha[iMat] = 'Gabardine';
    linha[iVal] = 10.90;
    if (iUni >= 0) linha[iUni] = 'm';
    if (iObs >= 0) linha[iObs] = 'Jaleco SUPER Especialidades (Diego), 4 m por R$ 43,60. '
      + 'Karol, 03/12/2026. SEM ICMS: origem PRESUMIDA balcao, nao confirmada - '
      + 'se a compra teve nota, o custo real e 12,86/m. O card da SUPER fala em '
      + 'gabardine two way; confirmar o tipo antes de cadastrar um segundo gabardine.';
    sh.getRange(sh.getLastRow() + 1, 1, 1, cab.length).setValues([linha]);
    L.push('  material  GRAVADO  Gabardine a R$ 10,90/m');
  }

  /* ---------- 2) rendimento: jaleco gola invertida masculino M ---------- */
  var TIPO = 'Jaleco gola invertida masculino';
  var TAM = 'M';
  var METROS = 1.88;
  var shR = ss.getSheetByName(ABA_PRECIFICACAO_RENDIMENTO);
  if (!shR) throw new Error('Aba de rendimento nao encontrada.');
  var cabR = shR.getRange(1, 1, 1, shR.getLastColumn()).getValues()[0]
               .map(function (h) { return String(h).trim(); });
  var jTipo = cabR.indexOf('tipoProduto'), jTam = cabR.indexOf('tamanho'), jMet = cabR.indexOf('metros');
  if (jTipo < 0 || jTam < 0 || jMet < 0) throw new Error('Cabecalho de rendimento inesperado.');
  var dadosR = shR.getDataRange().getValues();
  var achouR = false;
  for (var r2 = 1; r2 < dadosR.length; r2++) {
    if (semAcento_(String(dadosR[r2][jTipo]).trim()).toLowerCase() === semAcento_(TIPO).toLowerCase()
        && String(dadosR[r2][jTam]).trim() === TAM) {
      L.push('  rendimento JA EXISTE: ' + (Number(dadosR[r2][jMet]) || 0) + ' m - nao mexi.');
      achouR = true;
    }
  }
  if (!achouR) {
    var linhaR = [];
    for (var k = 0; k < cabR.length; k++) linhaR.push('');
    linhaR[jTipo] = TIPO;
    linhaR[jTam] = TAM;
    linhaR[jMet] = METROS;
    shR.getRange(shR.getLastRow() + 1, 1, 1, cabR.length).setValues([linhaR]);
    L.push('  rendimento GRAVADO  ' + TIPO + ' ' + TAM + ' = ' + METROS + ' m');
  }

  L.push('');
  L.push('Tecido do jaleco M: 1,88 x 10,90 = R$ 20,49 - SO O TECIDO.');
  L.push('NAO existe tipoPeca Jaleco em _Precificacao_Corte nem em _Precificacao_Producao,');
  L.push('entao corte, costura e aviamentos do jaleco valem ZERO hoje. Preco fechado');
  L.push('em cima dos 20,49 sai muito abaixo do custo. Private label nao leva brinde.');
  L.push('');
  L.push('O 1,88 e de PILOTO, 1 peca, sem encaixe. Em enfesto deve render melhor;');
  L.push('remedir quando houver corte em volume. So o tamanho M foi medido: outro');
  L.push('tamanho de jaleco sai sem tecido ate alguem medir.');
  L.push('');
  try { limparCachePrecificacao_(); } catch (e) { /* pode nao existir */ }
  mostrarRelatorio_('Jaleco SUPER', L);
  return L.join(NL);
}

/* ============================================================================
 * _rodarMapearDancEra0312() - mapeia as duas categorias de private label.
 *
 * AUTORIZADO pela Karol em 03/12/2026, palavras dela: "1 pode", respondendo ao
 * item "Mapear as categorias da DRE, para a DancEra entrar na receita e no
 * CMV". Repasse do Claudio pela regra 3. Vale SO isto:
 *   14751965879 Receita de prestacao de servico -> Receita Bruta
 *   14751965880 Producao de peca de cliente     -> CMV
 * As 7 contas antigas da DancEra (ago a nov, R$ 2.335,20) NAO estao no pode e
 * ficam como estao - e de todo jeito elas nem estao nessas categorias: estao na
 * 14639321645, cujo grupo manda ignorar. Ver a mensagem ao chat Contas.
 *
 * Acha a linha pelo categoriaId, nunca pelo numero da linha: linha muda.
 *
 * Leva junto uma CONFERENCIA so de leitura. O Code.gs monta o resultado lendo
 * os grupos por NOME EXATO (g['Receita Bruta'], g['CMV'], ...). Grupo escrito
 * de um jeito que o Code.gs nao le cai fora do resultado em silencio - foi o
 * que manteve a receita de servico invisivel. A conferencia lista os grupos do
 * mapa que o Code.gs NAO le e que tambem nao dizem "ignorar".
 * ========================================================================== */
function _rodarMapearDancEra0312() {
  var NL = String.fromCharCode(10);
  var L = ['Mapeamento da DancEra - autorizado por Karol em 03/12/2026 ("1 pode")', ''];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ABA_DRE_MAPA);
  if (!sh) throw new Error('Aba _DRE_Mapa nao encontrada.');

  var cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
              .map(function (h) { return String(h).trim(); });
  var iId = cab.indexOf('categoriaId'), iNome = cab.indexOf('categoria'), iGrupo = cab.indexOf('grupoDRE');
  if (iId < 0 || iGrupo < 0) throw new Error('Cabecalho do _DRE_Mapa inesperado.');

  var dados = sh.getDataRange().getValues();
  var querido = { '14751965879': 'Receita Bruta', '14751965880': 'CMV' };

  Object.keys(querido).forEach(function (id) {
    var achou = false;
    for (var r = 1; r < dados.length; r++) {
      if (String(dados[r][iId]).trim() !== id) continue;
      achou = true;
      var antes = String(dados[r][iGrupo]).trim();
      if (antes === querido[id]) {
        L.push('  ' + id + '  JA ESTAVA em "' + querido[id] + '" - nao mexi.');
      } else {
        sh.getRange(r + 1, iGrupo + 1).setValue(querido[id]);
        L.push('  ' + id + '  ' + (iNome >= 0 ? String(dados[r][iNome]).trim() : '')
               + NL + '      de "' + antes + '"  ->  "' + querido[id] + '"  (linha ' + (r + 1) + ')');
      }
    }
    if (!achou) L.push('  ' + id + '  NAO EXISTE no mapa - nada feito.');
  });

  /* ---------- conferencia so de leitura ---------- */
  var LIDOS = ['Receita Bruta', 'CMV', 'Impostos sobre o Lucro'];
  LIDOS.push('Deducoes da Receita'.replace('Deducoes', 'Dedu' + String.fromCharCode(231) + String.fromCharCode(245) + 'es'));
  LIDOS.push('Despesas Vari' + String.fromCharCode(225) + 'veis de Venda');
  LIDOS.push('Despesas Comerciais');
  LIDOS.push('Despesas Administrativas');
  LIDOS.push('Despesas com Pessoal');
  LIDOS.push('Resultado Financeiro');
  LIDOS.push('Particip' + String.fromCharCode(231) + String.fromCharCode(227) + 'o de Parceiros');

  var vistos = {};
  for (var k = 1; k < dados.length; k++) {
    var g = String(dados[k][iGrupo]).trim();
    if (!g) continue;
    vistos[g] = (vistos[g] || 0) + 1;
  }
  var orfaos = Object.keys(vistos).filter(function (g) {
    return LIDOS.indexOf(g) < 0 && g.toLowerCase().indexOf('ignorar') < 0 && g !== '(sem mapear)';
  });

  L.push('');
  L.push('CONFERENCIA (so leitura): grupos do mapa que o Code.gs NAO le e que');
  L.push('tambem nao dizem "ignorar" - estes caem fora do resultado em silencio:');
  if (!orfaos.length) {
    L.push('  nenhum. Todo grupo do mapa ou e lido pelo Code.gs, ou diz ignorar.');
  } else {
    orfaos.forEach(function (g) {
      L.push('  >>> "' + g + '"  em ' + vistos[g] + ' categoria(s)');
    });
    L.push('  Se um destes tiver conta, o valor some do resultado sem erro na tela.');
  }
  L.push('');
  L.push('Lembrete: isto NAO toca nas 7 contas antigas da DancEra (R$ 2.335,20),');
  L.push('que estao na 14639321645 e continuam ignoradas pela DRE.');
  L.push('');
  mostrarRelatorio_('Mapa DancEra', L);
  return L.join(NL);
}

/**
 * _rodarJalecos0712 -- cadastro dos dois jalecos do Diego (SUPER Especialidades)
 * e fecho da vigencia das linhas da Natalia na _Despesas_Fixas.
 *
 * Pode da Karol via Claudio, 07/12/2026, palavras dela:
 *   caseado ... "cobrado a parte, 0,50 por botao"
 *   gabardine ... "foi em balcao de loja, cupom fiscal"  (logo sem ICMS, 10,90/m)
 *   gola padre M ... "1,80"   (medida real, nao teto)
 *   botoes ..... "jaleco foi o gola padre 5 botoes e o gola invertida 4"
 *   vivo ....... "1mt em cada jaleco"
 *   Natalia .... "deve"  (fechar fim 31/10/2026 em cf22 e cf23, so isso)
 *
 * Idempotente: confere antes de escrever. O trecho final e' SO LEITURA e faz o
 * proprio app recalcular custo e piso, para o numero reportado ser o dele.
 * Acentos por String.fromCharCode de proposito: este arquivo viaja por base64
 * ate o editor, e atob() estraga byte multiplo (ver painel-financeiro-apps-script).
 */
function _rodarJalecos0712() {
  var L = [];
  var ss = SpreadsheetApp.getActive();
  var BOTAO = 'Bot' + String.fromCharCode(227) + 'o';   // Botao com til
  var INV = 'Jaleco gola invertida masculino';
  var PAD = 'Jaleco gola padre masculino';

  // ---------- 1. rendimento do gola padre (o invertida ja entrou em 03/12)
  var shR = ss.getSheetByName(ABA_PRECIFICACAO_RENDIMENTO);
  var datR = shR.getDataRange().getValues();
  var cabR = datR[0].map(function (h) { return String(h).trim(); });
  var iRt = cabR.indexOf('tipoProduto'), iRtam = cabR.indexOf('tamanho'), iRm = cabR.indexOf('metros');
  var achouPad = false;
  for (var r = 1; r < datR.length; r++) {
    if (String(datR[r][iRt]).trim() === PAD && String(datR[r][iRtam]).trim() === 'M') {
      achouPad = true;
      L.push('RENDIMENTO: JA ESTAVA -- ' + PAD + ' M = ' + datR[r][iRm]);
    }
  }
  if (!achouPad) {
    var linha = new Array(cabR.length).fill('');
    linha[iRt] = PAD; linha[iRtam] = 'M'; linha[iRm] = 1.80;
    shR.appendRow(linha);
    L.push('RENDIMENTO: criado -- ' + PAD + ' | M | 1,80 m');
  }

  // ---------- 2. aviamentos por tamanho: vivo 1 m nos dois, botao 4 e 5
  var shA = ss.getSheetByName(ABA_PRECIFICACAO_AVIAMENTOS_TAMANHO);
  var datA = shA.getDataRange().getValues();
  var cabA = datA[0].map(function (h) { return String(h).trim(); });
  var iAt = cabA.indexOf('tipoProduto'), iAtam = cabA.indexOf('tamanho'),
      iAav = cabA.indexOf('aviamento'), iAq = cabA.indexOf('quantidade');
  var querer = [
    [INV, 'M', 'Vivo', 1], [INV, 'M', BOTAO, 4],
    [PAD, 'M', 'Vivo', 1], [PAD, 'M', BOTAO, 5]
  ];
  querer.forEach(function (q) {
    for (var r = 1; r < datA.length; r++) {
      if (String(datA[r][iAt]).trim() === q[0] && String(datA[r][iAtam]).trim() === q[1]
          && String(datA[r][iAav]).trim() === q[2]) {
        L.push('AVIAMENTO: JA ESTAVA -- ' + q[0] + ' | ' + q[2] + ' = ' + datA[r][iAq]);
        return;
      }
    }
    var ln = new Array(cabA.length).fill('');
    ln[iAt] = q[0]; ln[iAtam] = q[1]; ln[iAav] = q[2]; ln[iAq] = q[3];
    shA.appendRow(ln);
    L.push('AVIAMENTO: criado -- ' + q[0] + ' | M | ' + q[2] + ' | ' + q[3]);
  });

  // ---------- 3. fim da vigencia da Natalia (saiu 31/10/2026)
  var shF = ss.getSheetByName(ABA_DESPESAS_FIXAS);
  var datF = shF.getDataRange().getValues();
  var cabF = datF[0].map(function (h) { return String(h).trim(); });
  var iFid = cabF.indexOf('id'), iFfim = cabF.indexOf('fim'), iFval = cabF.indexOf('valorMensal');
  ['cf22', 'cf23'].forEach(function (id) {
    for (var r = 1; r < datF.length; r++) {
      if (String(datF[r][iFid]).trim() !== id) continue;
      var antes = mes7_(datF[r][iFfim]);
      if (antes === '2026-10') { L.push('VIGENCIA: JA ESTAVA -- ' + id + ' fim 2026-10'); return; }
      shF.getRange(r + 1, iFfim + 1).setValue('2026-10');
      L.push('VIGENCIA: ' + id + ' (R$ ' + datF[r][iFval] + ') fim vazio -> 2026-10');
      return;
    }
    L.push('VIGENCIA: !! id ' + id + ' NAO ENCONTRADO');
  });

  // ---------- 4. SO LEITURA: o app recalcula custo e piso
  SpreadsheetApp.flush();
  var pct = getDespesasFixasPct_(0.3494);
  var IMP = 0.0781;                       // Simples, _Precificacao_Config
  var mats = getPrecificacaoMateriaisCatalogo_();
  var porM = function (nome) {
    for (var i = 0; i < mats.length; i++) if (String(mats[i].material).trim() === nome) return mats[i].valorPorMetro;
    return null;
  };
  var rend = getPrecificacaoRendimentoCatalogo_();
  var metros = function (tipo) {
    for (var i = 0; i < rend.length; i++)
      if (String(rend[i].tipoProduto).trim() === tipo && String(rend[i].tamanho).trim() === 'M') return rend[i].metros;
    return null;
  };
  var CASEADO = 0.50, COSTURA = 11.00, LINHA = 0.03;
  L.push('');
  L.push('custo fixo recalculado pelo app: ' + (pct * 100).toFixed(2) + '%   (Simples ' + (IMP * 100).toFixed(2) + '%)');
  L.push('gabardine ' + porM('Gabardine').toFixed(4) + '/m | vivo ' + porM('Vivo').toFixed(4) + '/m | botao ' + porM(BOTAO).toFixed(4) + '/un');
  [[INV, 4], [PAD, 5]].forEach(function (p) {
    var mt = metros(p[0]);
    var custo = mt * porM('Gabardine') + 1 * porM('Vivo') + p[1] * porM(BOTAO)
              + LINHA + COSTURA + p[1] * CASEADO;
    L.push('');
    L.push(p[0] + ' M -- ' + mt + ' m, ' + p[1] + ' botoes');
    L.push('   tecido ' + (mt * porM('Gabardine')).toFixed(2) + ' + vivo ' + porM('Vivo').toFixed(2)
         + ' + botao ' + (p[1] * porM(BOTAO)).toFixed(2) + ' + linha ' + LINHA.toFixed(2)
         + ' + costura ' + COSTURA.toFixed(2) + ' + caseado ' + (p[1] * CASEADO).toFixed(2) + ' + corte 0,00');
    L.push('   CUSTO = ' + custo.toFixed(2));
    [0, 0.10, 0.15, 0.20].forEach(function (mg) {
      var div = 1 - pct - IMP - mg;
      L.push('   margem ' + (mg * 100).toFixed(0) + '% -> preco ' + (custo / div).toFixed(2));
    });
  });

  Logger.log(L.join('\n'));
  return L.join('\n');
}

/**
 * _rodarJalecoFicha0712 -- completa o cadastro dos jalecos e grava as datas de
 * admissao documentadas. Roda DEPOIS de _rodarJalecos0712.
 *
 * Karol via Claudio, 07/12/2026: "sim vai fio e linha no jaleco" -> entra o Fio
 * de 0,07, que toda peca do catalogo tem. Datas: Thayssa 2024-09 (TRCT,
 * admissao 16/09/2024) e Andreia 2026-04 (contrato de 06/04/2026).
 *
 * O BOTAO MUDA DE ABA, de proposito. _rodarJalecos0712 o pos na
 * Aviamentos_Tamanho, que funciona mas NAO e' a convencao: toda peca do
 * catalogo tem botao na FICHA como 'fixo' (so vivo e elastico, que variam por
 * tamanho, moram na Aviamentos_Tamanho). Deixar nos dois lugares contaria duas
 * vezes -- o risco que o Claudio apontou. Entao sai de la e entra aqui.
 *
 * Seguro escrever na ficha porque `aplicaA` casa com tipoPeca OU modelo
 * (app.js:4758) e eu uso exatamente o mesmo texto do Rendimento: se o
 * rendimento casa, a ficha casa; se nao casa, o tecido tambem some, que e'
 * erro ALTO, nao silencioso.
 *
 * SEM embalagem de proposito: saquinho e envelope dos Correios sao de peca que
 * vai pelo marketplace. Jaleco de private label vai na mao do cliente. Se for
 * embalar, sao 0,07 + 0,56 a acrescentar -- decisao dela, nao minha.
 * SEM a costura de 11,00 tambem de proposito: no catalogo a costura principal
 * e' escolhida na tela, nao mora na ficha (o Pijama tem caseado na ficha e nao
 * tem os 11,00 da Margarida). Mesma regra aqui.
 */
function _rodarJalecoFicha0712() {
  var L = [];
  var ss = SpreadsheetApp.getActive();
  var BOTAO = 'Bot' + String.fromCharCode(227) + 'o';
  var MAODEOBRA = 'M' + String.fromCharCode(227) + 'o de obra';
  var INV = 'Jaleco gola invertida masculino';
  var PAD = 'Jaleco gola padre masculino';

  // ---------- 1. tira o botao da Aviamentos_Tamanho (de baixo pra cima)
  var shA = ss.getSheetByName(ABA_PRECIFICACAO_AVIAMENTOS_TAMANHO);
  var datA = shA.getDataRange().getValues();
  var cabA = datA[0].map(function (h) { return String(h).trim(); });
  var iAt = cabA.indexOf('tipoProduto'), iAav = cabA.indexOf('aviamento'), iAq = cabA.indexOf('quantidade');
  for (var r = datA.length - 1; r >= 1; r--) {
    var tp = String(datA[r][iAt]).trim();
    if ((tp === INV || tp === PAD) && String(datA[r][iAav]).trim() === BOTAO) {
      L.push('AVIAMENTO: REMOVIDO -- ' + tp + ' | ' + BOTAO + ' | ' + datA[r][iAq] + ' (vai para a ficha)');
      shA.deleteRow(r + 1);
    }
  }

  // ---------- 2. ficha dos dois jalecos
  var shF = ss.getSheetByName(ABA_PRECIFICACAO_FICHA);
  var datF = shF.getDataRange().getValues();
  var cabF = datF[0].map(function (h) { return String(h).trim(); });
  var iAp = cabF.indexOf('aplicaA'), iGr = cabF.indexOf('grupo'), iIt = cabF.indexOf('item'),
      iFo = cabF.indexOf('fonte'), iRe = cabF.indexOf('refNome'), iQt = cabF.indexOf('quantidade'),
      iVa = cabF.indexOf('valorUnit'), iAtv = cabF.indexOf('ativo');
  var querer = [];
  [[INV, 4], [PAD, 5]].forEach(function (p) {
    querer.push([p[0], 'Aviamento', 'Linha', 'fixo', '', 1, 0.03]);
    querer.push([p[0], 'Aviamento', 'Fio', 'fixo', '', 1, 0.07]);
    querer.push([p[0], 'Aviamento', BOTAO, 'fixo', '', p[1], 0.124]);
    querer.push([p[0], MAODEOBRA, 'Caseado', 'maodeobra', 'Caseado', p[1], 0]);
  });
  querer.forEach(function (q) {
    for (var r = 1; r < datF.length; r++) {
      if (String(datF[r][iAp]).trim() === q[0] && String(datF[r][iIt]).trim() === q[2]) {
        L.push('FICHA: JA ESTAVA -- ' + q[0] + ' | ' + q[2] + ' = ' + datF[r][iQt]);
        return;
      }
    }
    var ln = new Array(cabF.length).fill('');
    ln[iAp] = q[0]; ln[iGr] = q[1]; ln[iIt] = q[2]; ln[iFo] = q[3];
    ln[iRe] = q[4]; ln[iQt] = q[5]; ln[iVa] = q[6]; ln[iAtv] = true;
    shF.appendRow(ln);
    L.push('FICHA: criado -- ' + q[0] + ' | ' + q[2] + ' | ' + q[3] + ' | qtd ' + q[5]);
  });

  // ---------- 3. datas de admissao documentadas
  var shD = ss.getSheetByName(ABA_DESPESAS_FIXAS);
  var datD = shD.getDataRange().getValues();
  var cabD = datD[0].map(function (h) { return String(h).trim(); });
  var iDid = cabD.indexOf('id'), iDini = cabD.indexOf('inicio'), iDdes = cabD.indexOf('descricao');
  [['cf20', '2024-09'], ['cf21', '2024-09'], ['cf24', '2026-04'], ['cf25', '2026-04']].forEach(function (par) {
    for (var r = 1; r < datD.length; r++) {
      if (String(datD[r][iDid]).trim() !== par[0]) continue;
      if (mes7_(datD[r][iDini]) === par[1]) { L.push('ADMISSAO: JA ESTAVA -- ' + par[0] + ' ' + par[1]); return; }
      shD.getRange(r + 1, iDini + 1).setValue(par[1]);
      L.push('ADMISSAO: ' + par[0] + ' (' + datD[r][iDdes] + ') inicio -> ' + par[1]);
      return;
    }
    L.push('ADMISSAO: !! id ' + par[0] + ' NAO ENCONTRADO');
  });

  // ---------- 4. SO LEITURA: o app resolve a ficha e o piso
  SpreadsheetApp.flush();
  var pct = getDespesasFixasPct_(0.3494);
  var IMP = 0.0781, COSTURA = 11.00;
  var mats = getPrecificacaoMateriaisCatalogo_();
  var porM = function (n) {
    for (var i = 0; i < mats.length; i++) if (String(mats[i].material).trim() === n) return mats[i].valorPorMetro;
    return null;
  };
  var mdo = getPrecificacaoMaoDeObraPecasCatalogo_();
  var ficha = getPrecificacaoFichaCatalogo_();
  var rend = getPrecificacaoRendimentoCatalogo_();
  var aviam = getPrecificacaoAviamentosTamanhoCatalogo_();
  var unitDe = function (l) {
    if (l.fonte === 'maodeobra') {
      var c = mdo.filter(function (x) { return String(x.tipoPeca).trim() === l.refNome; });
      if (!c.length) return { u: 0, n: 'FALTA mao de obra ' + l.refNome };
      var menor = c.reduce(function (a, b) { return b.valor < a.valor ? b : a; });
      return { u: menor.valor, n: menor.funcionario };
    }
    if (l.fonte === 'material') { var m = porM(l.refNome); return m ? { u: m, n: l.refNome } : { u: 0, n: 'FALTA ' + l.refNome }; }
    return { u: l.valorUnit, n: '' };
  };
  L.push('');
  L.push('custo fixo do app: ' + (pct * 100).toFixed(2) + '%   Simples ' + (IMP * 100).toFixed(2) + '%');
  [INV, PAD].forEach(function (nome) {
    var mt = 0;
    rend.forEach(function (x) { if (String(x.tipoProduto).trim() === nome && String(x.tamanho).trim() === 'M') mt = x.metros; });
    var custo = mt * porM('Gabardine');
    L.push('');
    L.push(nome + ' M');
    L.push('   tecido        ' + mt + ' x ' + porM('Gabardine').toFixed(4) + ' = ' + (mt * porM('Gabardine')).toFixed(2));
    aviam.forEach(function (a) {
      if (String(a.tipoProduto).trim() !== nome || String(a.tamanho).trim() !== 'M') return;
      var u = porM(String(a.aviamento).trim()) || 0;
      custo += a.quantidade * u;
      L.push('   aviam/tam     ' + a.aviamento + ' ' + a.quantidade + ' x ' + u.toFixed(4) + ' = ' + (a.quantidade * u).toFixed(2));
    });
    ficha.forEach(function (l) {
      if (l.aplicaA !== nome || !(l.quantidade > 0)) return;
      var u = unitDe(l);
      custo += l.quantidade * u.u;
      L.push('   ficha         ' + l.item + ' ' + l.quantidade + ' x ' + u.u.toFixed(3) + ' = '
           + (l.quantidade * u.u).toFixed(2) + (u.n ? '  [' + u.n + ']' : ''));
    });
    custo += COSTURA;
    L.push('   costura (tela) ' + COSTURA.toFixed(2));
    L.push('   CUSTO = ' + custo.toFixed(2));
    [0, 0.10, 0.15, 0.20].forEach(function (mg) {
      L.push('   margem ' + (mg * 100).toFixed(0) + '% -> ' + (custo / (1 - pct - IMP - mg)).toFixed(2));
    });
  });
  Logger.log(L.join('\n'));
  return L.join('\n');
}

/**
 * _rodarJalecoFecha0712 -- ultima peca do cadastro dos jalecos.
 *
 * Karol via Claudio, 07/12/2026: "todas fazem, mas esse foi a margarida e sim
 * ai embalado".
 *
 * Cadastro SO a Margarida a 11,00. "Todas fazem" e' verdade, mas o preco de
 * cada costureira e' diferente (a Nair cobra 8 no robe contra 5 das outras, e
 * 12 no pijama contra 11) -- cadastrar as outras a 11,00 seria inventar preco
 * que ninguem disse. Quando souber o de cada uma, acrescento.
 *
 * Embalagem: so o Saquinho Crystal (0,07), sem o Envelope Correio (0,56). O
 * envelope e' item de postagem e a entrega e' em mao. Se for postar, somar.
 *
 * O custo da costura e' LIDO do catalogo, nao fixado no codigo -- e' o que
 * prova que o cadastro da Margarida funciona.
 */
function _rodarJalecoFecha0712() {
  var L = [];
  var ss = SpreadsheetApp.getActive();
  var INV = 'Jaleco gola invertida masculino';
  var PAD = 'Jaleco gola padre masculino';

  // ---------- 1. mao de obra: Margarida, 11,00 em cada jaleco
  var shM = ss.getSheetByName(ABA_PRECIFICACAO_MAODEOBRA_PECAS);
  var datM = shM.getDataRange().getValues();
  var cabM = datM[0].map(function (h) { return String(h).trim(); });
  var iMf = cabM.indexOf('funcionario'), iMt = cabM.indexOf('tipoPeca'),
      iMv = cabM.indexOf('valor'), iMu = cabM.indexOf('unidade');
  [INV, PAD].forEach(function (nome) {
    for (var r = 1; r < datM.length; r++) {
      if (String(datM[r][iMf]).trim() === 'Margarida' && String(datM[r][iMt]).trim() === nome) {
        L.push('MAODEOBRA: JA ESTAVA -- Margarida | ' + nome + ' = ' + datM[r][iMv]);
        return;
      }
    }
    var ln = new Array(cabM.length).fill('');
    ln[iMf] = 'Margarida'; ln[iMt] = nome; ln[iMv] = 11.00; if (iMu >= 0) ln[iMu] = '';
    shM.appendRow(ln);
    L.push('MAODEOBRA: criado -- Margarida | ' + nome + ' | 11,00');
  });

  // ---------- 2. embalagem: so o saquinho
  var shF = ss.getSheetByName(ABA_PRECIFICACAO_FICHA);
  var datF = shF.getDataRange().getValues();
  var cabF = datF[0].map(function (h) { return String(h).trim(); });
  var iAp = cabF.indexOf('aplicaA'), iGr = cabF.indexOf('grupo'), iIt = cabF.indexOf('item'),
      iFo = cabF.indexOf('fonte'), iRe = cabF.indexOf('refNome'), iQt = cabF.indexOf('quantidade'),
      iVa = cabF.indexOf('valorUnit'), iAtv = cabF.indexOf('ativo');
  [INV, PAD].forEach(function (nome) {
    for (var r = 1; r < datF.length; r++) {
      if (String(datF[r][iAp]).trim() === nome && String(datF[r][iIt]).trim() === 'Saquinho Crystal') {
        L.push('FICHA: JA ESTAVA -- ' + nome + ' | Saquinho Crystal = ' + datF[r][iQt]);
        return;
      }
    }
    var ln = new Array(cabF.length).fill('');
    ln[iAp] = nome; ln[iGr] = 'Embalagem'; ln[iIt] = 'Saquinho Crystal'; ln[iFo] = 'fixo';
    ln[iRe] = ''; ln[iQt] = 1; ln[iVa] = 0.07; ln[iAtv] = true;
    shF.appendRow(ln);
    L.push('FICHA: criado -- ' + nome + ' | Embalagem | Saquinho Crystal | 1 x 0,07');
  });

  // ---------- 3. SO LEITURA: custo final, costura LIDA do catalogo
  SpreadsheetApp.flush();
  var pct = getDespesasFixasPct_(0.3494);
  var IMP = 0.0781;
  var mats = getPrecificacaoMateriaisCatalogo_();
  var porM = function (n) {
    for (var i = 0; i < mats.length; i++) if (String(mats[i].material).trim() === n) return mats[i].valorPorMetro;
    return null;
  };
  var mdo = getPrecificacaoMaoDeObraPecasCatalogo_();
  var ficha = getPrecificacaoFichaCatalogo_();
  var rend = getPrecificacaoRendimentoCatalogo_();
  var aviam = getPrecificacaoAviamentosTamanhoCatalogo_();
  L.push('');
  L.push('custo fixo do app: ' + (pct * 100).toFixed(2) + '%   Simples ' + (IMP * 100).toFixed(2) + '%');
  [INV, PAD].forEach(function (nome) {
    var mt = 0;
    rend.forEach(function (x) { if (String(x.tipoProduto).trim() === nome && String(x.tamanho).trim() === 'M') mt = x.metros; });
    var custo = mt * porM('Gabardine'), fab = 0, emb = 0;
    L.push('');
    L.push(nome + ' M');
    L.push('   tecido           ' + mt + ' m = ' + (mt * porM('Gabardine')).toFixed(2));
    aviam.forEach(function (a) {
      if (String(a.tipoProduto).trim() !== nome || String(a.tamanho).trim() !== 'M') return;
      var u = porM(String(a.aviamento).trim()) || 0;
      custo += a.quantidade * u;
      L.push('   aviam/tam        ' + a.aviamento + ' ' + a.quantidade + ' = ' + (a.quantidade * u).toFixed(2));
    });
    ficha.forEach(function (l) {
      if (l.aplicaA !== nome || !(l.quantidade > 0)) return;
      var u = l.valorUnit, nota = '';
      if (l.fonte === 'maodeobra') {
        var c = mdo.filter(function (x) { return String(x.tipoPeca).trim() === l.refNome; });
        if (c.length) { var mn = c.reduce(function (a, b) { return b.valor < a.valor ? b : a; }); u = mn.valor; nota = mn.funcionario; }
        else { u = 0; nota = 'FALTA ' + l.refNome; }
      }
      custo += l.quantidade * u;
      if (l.grupo === 'Embalagem') emb += l.quantidade * u; else fab += l.quantidade * u;
      L.push('   ' + (l.grupo + '        ').slice(0, 12) + '     ' + l.item + ' ' + l.quantidade
           + ' = ' + (l.quantidade * u).toFixed(2) + (nota ? '  [' + nota + ']' : ''));
    });
    var cost = null, quem = '';
    mdo.forEach(function (x) {
      if (String(x.tipoPeca).trim() !== nome) return;
      if (cost === null || x.valor < cost) { cost = x.valor; quem = x.funcionario; }
    });
    if (cost === null) { L.push('   costura          !! NAO CADASTRADA'); cost = 0; }
    else L.push('   costura          ' + cost.toFixed(2) + '  [' + quem + ']');
    custo += cost;
    L.push('   CUSTO = ' + custo.toFixed(2) + '   (embalagem ' + emb.toFixed(2) + ')');
    [0, 0.10, 0.15, 0.20].forEach(function (mg) {
      L.push('   margem ' + (mg * 100).toFixed(0) + '% -> ' + (custo / (1 - pct - IMP - mg)).toFixed(2));
    });
  });
  Logger.log(L.join('\n'));
  return L.join('\n');
}

/**
 * _rodarGreenn0712 -- recategoriza o curso Greenn no painel, depois que o
 * Cartoes trocou no Bling.
 *
 * Karol 07/12/2026 ("green - pode"), via Claudio e confirmada por ela no chat
 * do Cartoes: o curso e da empresa.
 * Conta 27308173175, R$ 49,90, fatura Nubank 18/03, competencia 12/02.
 * De Propaganda e publicidade 14639321669 para Cursos e treinamentos
 * 14743616989 (Despesas Administrativas).
 *
 * Inv0lucro so porque `recategorizarUmaConta` recebe argumentos e o menu do
 * editor so roda funcao sem parametro. Ela ja tem a guarda que importa: RECUSA
 * categoria fora do _DRE_Mapa, que e' o buraco onde a despesa sumiria.
 *
 * Chama o reaplicarMapaDre em seguida de proposito: a recategorizacao escreve
 * SO a coluna da categoria, e a DRE soma pelo grupoDRE da linha. Sem reaplicar,
 * o id muda e o resultado NAO -- ficaria meio feito ate o proximo sync.
 */
function _rodarGreenn0712() {
  var ID = '27308173175', CAT = '14743616989';
  var L = [];
  try { recategorizarUmaConta(ID, CAT); L.push('recategorizarUmaConta: chamou'); }
  catch (e) { L.push('recategorizarUmaConta LANCOU: ' + e); }
  try { _rodarReaplicarMapaDre(); L.push('reaplicarMapaDre: chamou'); }
  catch (e) { L.push('reaplicarMapaDre LANCOU: ' + e); }

  // conferencia propria, so leitura: o que ficou de fato na linha
  SpreadsheetApp.flush();
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_FLUXO_CAIXA);
  var n = sh.getLastRow() - 1;
  var dados = sh.getRange(2, 1, n, 15).getValues();
  var achou = 0;
  L.push('');
  for (var k = 0; k < n; k++) {
    if (String(dados[k][12] || '').trim() !== ID) continue;
    achou++;
    L.push('linha ' + (k + 2));
    L.push('   categoriaId ..: ' + dados[k][3]);
    L.push('   categoria ....: ' + dados[k][4]);
    L.push('   grupoDRE .....: ' + dados[k][5]);
    L.push('   valor ........: ' + dados[k][11]);
    L.push('   competencia ..: ' + dados[k][14]);
  }
  if (!achou) L.push('!! NAO ACHEI o id ' + ID + ' na aba Fluxo de Caixa');
  Logger.log(L.join('\n'));
  return L.join('\n');
}

/**
 * _rodarPmcEShein0712 -- duas coisas do DRE, pedidas pelas duas Auditorias.
 *
 * A) GRAVA a taxa da SHEIN na Config: comissao 18,0% e taxa fixa R$ 4,00.
 *    Medido na fatura 01/09-31/10/2026 (gerada 28/10) pela Auditoria SHEIN e
 *    conferido por mim em 4 precos: 16,18/89,90 - 8,98/49,90 - 7,18/39,90 e
 *    15,26/84,80, e a fatura fecha ao centavo (614,10 - 110,52 - 44,00 =
 *    459,58). Serie: 2025 15,99% - jan-fev/26 15,99 - mar 17,17 (vira em 30/03)
 *    - abr 17,87 - mai-out 18,00.
 *    A data da medicao vai no extra1Nome, que e' rotulo e nao entra na conta
 *    (custoVariavelPct_ soma extra1Pct, que fica 0) -- a Config nao tem coluna
 *    de observacao e a regra 2 pede a data ao lado do numero.
 *    O fixo e' por PACOTE enviado; "por pedido" erra ~5% (858 de 923 pedidos de
 *    2025 tinham 1 item). Na devolucao a comissao estorna, o R$ 4,00 NAO.
 *
 * B) MEDE o custo de ficha do pijama americano manga curta e short, por tamanho
 *    e para cada cetim, com a data de hoje. So leitura.
 *    Monta como o piso do app: tecido + aviamento por tamanho + ficha do tipo
 *    + costura (a mais barata do catalogo) + CORTE. O corte entra aqui porque
 *    e' piso de PRECO, nao CMV (ver corte-fora-do-cmv-decidido).
 */
function _rodarPmcEShein0712() {
  var L = [];
  var ss = SpreadsheetApp.getActive();

  // ---------- A. Config da SHEIN
  var shC = ss.getSheetByName(ABA_PRECIFICACAO_CONFIG);
  var datC = shC.getDataRange().getValues();
  var cabC = datC[0].map(function (h) { return String(h).trim(); });
  var iCan = cabC.indexOf('canal'), iCom = cabC.indexOf('comissaoPct'),
      iFix = cabC.indexOf('taxaFixaReais'), iE1n = cabC.indexOf('extra1Nome'),
      iE1p = cabC.indexOf('extra1Pct');
  var achou = false;
  for (var r = 1; r < datC.length; r++) {
    if (String(datC[r][iCan]).trim() !== 'SHEIN') continue;
    achou = true;
    L.push('SHEIN ANTES: comissao ' + datC[r][iCom] + ' | fixo ' + datC[r][iFix]);
    shC.getRange(r + 1, iCom + 1).setValue(0.18);
    shC.getRange(r + 1, iFix + 1).setValue(4.00);
    shC.getRange(r + 1, iE1n + 1).setValue('comissao 18 pct + fixo 4,00 medidos 28/10/2026');
    shC.getRange(r + 1, iE1p + 1).setValue(0);
    L.push('SHEIN DEPOIS: comissao 0,18 | fixo 4,00 | data no extra1Nome');
  }
  if (!achou) L.push('!! linha SHEIN NAO ENCONTRADA na Config');

  // ---------- B. custo do PMC, so leitura
  SpreadsheetApp.flush();
  var ALVO = 'Pijama Americano Manga Curta e Short';
  var TIPO = 'Pijama';
  var mats = getPrecificacaoMateriaisCatalogo_();
  var porM = function (n) {
    for (var i = 0; i < mats.length; i++) if (String(mats[i].material).trim() === n) return mats[i].valorPorMetro;
    return null;
  };
  var cetins = mats.filter(function (m) { return String(m.material).indexOf('Cetim') === 0; });
  var mdo = getPrecificacaoMaoDeObraPecasCatalogo_();
  var ficha = getPrecificacaoFichaCatalogo_();
  var rend = getPrecificacaoRendimentoCatalogo_();
  var aviam = getPrecificacaoAviamentosTamanhoCatalogo_();
  var corteCat = getPrecificacaoCorteCatalogo_();

  var costura = null, quemCostura = '';
  mdo.forEach(function (x) {
    if (String(x.tipoPeca).trim() !== TIPO) return;
    if (costura === null || x.valor < costura) { costura = x.valor; quemCostura = x.funcionario; }
  });
  var corte = 0;
  corteCat.forEach(function (c) { if (String(c.tipoPeca).trim() === TIPO) corte = num_(c.valor); });

  // ficha do tipo, resolvida uma vez (nao depende do tamanho)
  var fichaTotal = 0, fichaDet = [];
  ficha.forEach(function (l) {
    if (l.aplicaA !== TIPO || !(l.quantidade > 0)) return;
    var u = l.valorUnit, nota = '';
    if (l.fonte === 'maodeobra') {
      var c = mdo.filter(function (x) { return String(x.tipoPeca).trim() === l.refNome; });
      if (c.length) { var mn = c.reduce(function (a, b) { return b.valor < a.valor ? b : a; }); u = mn.valor; nota = mn.funcionario; }
      else { u = 0; nota = 'FALTA ' + l.refNome; }
    }
    fichaTotal += l.quantidade * u;
    fichaDet.push(l.item + ' ' + l.quantidade + 'x' + u.toFixed(3) + '=' + (l.quantidade * u).toFixed(2) + (nota ? '[' + nota + ']' : ''));
  });

  L.push('');
  L.push('=== ' + ALVO + ' -- medido hoje ===');
  L.push('ficha do tipo "' + TIPO + '": ' + fichaDet.join(' | '));
  L.push('   soma da ficha ... ' + fichaTotal.toFixed(2));
  L.push('costura ........... ' + (costura === null ? '!! NAO CADASTRADA' : costura.toFixed(2) + ' [' + quemCostura + ']'));
  L.push('corte ............. ' + corte.toFixed(2) + '  (entra no PISO, nao no CMV)');
  if (costura === null) costura = 0;

  cetins.forEach(function (cet) {
    L.push('');
    L.push('--- ' + cet.material + ' a ' + cet.valorPorMetro.toFixed(4) + '/m ---');
    rend.forEach(function (x) {
      if (String(x.tipoProduto).trim() !== ALVO) return;
      var tam = String(x.tamanho).trim();
      var tecido = x.metros * cet.valorPorMetro;
      var av = 0, avDet = [];
      aviam.forEach(function (a) {
        if (String(a.tipoProduto).trim() !== ALVO || String(a.tamanho).trim() !== tam) return;
        var u = porM(String(a.aviamento).trim()) || 0;
        av += a.quantidade * u;
        avDet.push(a.aviamento + ' ' + a.quantidade + '=' + (a.quantidade * u).toFixed(2));
      });
      var total = tecido + av + fichaTotal + costura + corte;
      L.push('  ' + (tam + '   ').slice(0, 3) + ' ' + x.metros + 'm  tecido ' + tecido.toFixed(2)
           + ' + aviam ' + av.toFixed(2) + ' (' + avDet.join(', ') + ')'
           + ' + ficha ' + fichaTotal.toFixed(2) + ' + costura ' + costura.toFixed(2)
           + ' + corte ' + corte.toFixed(2) + '  =  CUSTO ' + total.toFixed(2));
    });
  });

  Logger.log(L.join('\n'));
  return L.join('\n');
}

/**
 * _rodarMargemShein0712 -- margem da SHEIN por produto, por tamanho e em kit.
 *
 * Pedido pela Auditoria SHEIN em 07/12/2026 ("qual a margem dela mesmo",
 * alavancas SEM cortar preco). SO LEITURA: nao grava nada em aba de cadastro.
 *
 * DE ONDE SAI CADA NUMERO -- nenhum e' constante no codigo:
 *   imposto, comissao e taxa fixa .. _Precificacao_Config, linha SHEIN, pela
 *      tarifasEfetivasServer_ (a MESMA que a tela usa; percentual e fixo saem
 *      da mesma linha de faixa, nunca de linhas diferentes).
 *   rateio de custo fixo ......... getDespesasFixasPct_, media PONDERADA dos
 *      3 ultimos meses FECHADOS, por competencia.
 *   custo da peca ................ composicao de PISO DE PRECO (nao CMV):
 *      tecido + aviamento por tamanho + ficha do tipo + costura + CORTE.
 *      O corte entra aqui de proposito -- ver corte-fora-do-cmv: fora do CMV
 *      porque ja sai pela folha/nota da JB, DENTRO do piso porque o preco tem
 *      de pagar um custo que a empresa desembolsa.
 *
 * A CONTA DA DEVOLUCAO. Para 1 venda que FICA existem 1/(1-d) pedidos brutos.
 * Na devolucao a comissao ESTORNA e o imposto nao e' devido, mas a peca se
 * perde e o R$ 4,00 NAO volta. Entao:
 *     lucro = P*(1 - imposto - comissao - rateio) - (custo + fixo)/(1-d)
 * e o piso (lucro zero) e' P0 = (custo + fixo) / ((1-d)*(1 - imp - com - rat)).
 * Com d=0 a formula vira a do app, sem devolucao -- os dois casos no mesmo
 * lugar, para ninguem comparar numero de formula diferente.
 *
 * KIT: a SHEIN cobra o fixo UMA VEZ por pacote, entao no kit o custo soma e o
 * fixo nao. E' por isso que kit dilui -- e a unica alavanca de margem que nao
 * mexe em preco de peca.
 */
function _rodarMargemShein0712() {
  var L = [];
  var hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy');

  // ---------------- 1. parametros do canal, lidos
  var cfg = getPrecificacaoConfig_();
  var tf = tarifasEfetivasServer_('SHEIN', 89.90, cfg);
  var imp = num_(tf.tarifas.impostosPct);
  var com = num_(tf.tarifas.comissaoPct);
  var fixo = num_(tf.taxaFixaReais);
  var rateio = getDespesasFixasPct_(0);

  L.push('=== MARGEM SHEIN -- medido em ' + hoje + ' ===');
  L.push('canal na Config? ' + tf.canalConhecido + '   rotulo extra1: ' + (tf.tarifas.extra1Nome || '(vazio)'));
  L.push('imposto ....... ' + (imp * 100).toFixed(2) + '%');
  L.push('comissao ...... ' + (com * 100).toFixed(2) + '%');
  L.push('taxa fixa ..... ' + fixo.toFixed(2) + ' por PACOTE');
  L.push('rateio fixo ... ' + (rateio * 100).toFixed(2) + '%  (3 ultimos meses fechados, ponderado)');
  if (!(rateio > 0)) { L.push('!! RATEIO ZERO -- getDespesasFixasPct_ sem base. PARANDO.'); return _gravarShein_(L); }
  var sobra = 1 - imp - com - rateio;
  L.push('sobra por real de preco = 1 - ' + (imp * 100).toFixed(2) + ' - ' + (com * 100).toFixed(2)
         + ' - ' + (rateio * 100).toFixed(2) + ' = ' + (sobra * 100).toFixed(2) + '%');
  if (sobra <= 0) { L.push('!! SOBRA NEGATIVA. PARANDO.'); return _gravarShein_(L); }

  var DEVS = [0.0815, 0.04, 0];
  var lucroEm = function (preco, custo, d) { return preco * sobra - (custo + fixo) / (1 - d); };
  var precoPara = function (custo, d, m) {
    var k = sobra - m;
    if (k <= 0) return null;
    return (custo + fixo) / ((1 - d) * k);
  };

  // ---------------- 2. catalogos
  var mats = getPrecificacaoMateriaisCatalogo_();
  var porMat = {};
  mats.forEach(function (m) { porMat[String(m.material).trim().toLowerCase()] = m; });
  var regrasL = getPrecificacaoSkuRegras_();
  var regras = {};
  regrasL.forEach(function (r) { regras[String(r.familia).toUpperCase()] = r; });
  var rend = getPrecificacaoRendimentoCatalogo_();
  var aviam = getPrecificacaoAviamentosTamanhoCatalogo_();
  var ficha = getPrecificacaoFichaCatalogo_();
  var mdo = getPrecificacaoMaoDeObraPecasCatalogo_();
  var corteCat = getPrecificacaoCorteCatalogo_();
  var prodCat = getPrecificacaoProducao_();
  var prodPorChave = {};
  prodCat.forEach(function (p) { prodPorChave[String(p.canalGrupo).toLowerCase() + '|' + String(p.tipoPeca).toLowerCase()] = p; });

  // ---------------- 3. custo de piso de um (tipoProduto, tipoPeca, tamanho)
  var custoPiso = function (tipoProduto, tipoPeca, tam, matOverride, mat2Nome) {
    var av = [];
    var prod = prodPorChave['marketplace|' + String(tipoPeca).toLowerCase()];
    if (!prod) av.push('FALTA producao Marketplace|' + tipoPeca);

    var nomeMat = matOverride || (prod ? String(prod.material).trim() : '');
    var mat = nomeMat ? porMat[nomeMat.toLowerCase()] : null;
    if (nomeMat && !mat) av.push('FALTA material "' + nomeMat + '" no catalogo');

    var linhaR = null;
    rend.forEach(function (x) {
      if (String(x.tipoProduto).trim().toLowerCase() !== String(tipoProduto).trim().toLowerCase()) return;
      if (normTamanho_(x.tamanho) !== normTamanho_(tam)) return;
      linhaR = x;
    });
    if (!linhaR) av.push('FALTA rendimento "' + tipoProduto + '" tam ' + tam);
    var metros = linhaR ? num_(linhaR.metros) : 0;
    var vm = mat ? num_(mat.valorPorMetro) : 0;
    var tecido = metros * vm;

    /* TECIDO SECUNDARIO. O custoDoSku_ do CMV soma metros2 x materialSecundario
       (robe com forro/contraste), entao o piso tem de somar tambem -- senao o
       piso sai MENOR que o CMV, que e' o erro que faz vender no prejuizo. */
    var metros2 = linhaR ? num_(linhaR.metros2) : 0;
    var mat2 = mat2Nome ? porMat[String(mat2Nome).trim().toLowerCase()] : null;
    if (mat2Nome && !mat2) av.push('FALTA material secundario "' + mat2Nome + '" no catalogo');
    var vm2 = mat2 ? num_(mat2.valorPorMetro) : 0;
    var tecido2 = metros2 * vm2;

    var avT = 0, avDet = [];
    aviam.forEach(function (a) {
      if (String(a.tipoProduto).trim().toLowerCase() !== String(tipoProduto).trim().toLowerCase()) return;
      if (normTamanho_(a.tamanho) !== normTamanho_(tam)) return;
      var m2 = porMat[String(a.aviamento).trim().toLowerCase()];
      if (!m2) { av.push('FALTA aviamento "' + a.aviamento + '" no catalogo'); return; }
      var v = a.quantidade * num_(m2.valorPorMetro);
      avT += v;
      avDet.push(a.aviamento + ' ' + a.quantidade + '=' + v.toFixed(2));
    });

    // ficha: tipoPeca primeiro, tipoProduto (modelo) sobrepondo, como no front
    var porItem = {};
    ficha.forEach(function (l) { if (l.aplicaA === tipoPeca) porItem[l.item] = l; });
    ficha.forEach(function (l) { if (l.aplicaA === tipoProduto) porItem[l.item] = l; });
    var fT = 0, fDet = [], refsMdo = [];
    Object.keys(porItem).forEach(function (k) {
      var l = porItem[k];
      if (!(l.quantidade > 0)) return;
      var u = l.valorUnit, nota = '';
      if (l.fonte === 'maodeobra') {
        refsMdo.push(String(l.refNome));
        var cands = mdo.filter(function (x) { return String(x.tipoPeca).trim() === l.refNome; });
        if (cands.length) {
          var mn = cands.reduce(function (a, b) { return b.valor < a.valor ? b : a; });
          u = mn.valor; nota = mn.funcionario;
        } else { u = 0; nota = 'FALTA mao de obra ' + l.refNome; av.push('FALTA mao de obra "' + l.refNome + '"'); }
      }
      fT += l.quantidade * u;
      fDet.push(l.item + ' ' + l.quantidade + 'x' + Number(u).toFixed(3) + '=' + (l.quantidade * u).toFixed(2) + (nota ? '[' + nota + ']' : ''));
    });

    /* A LINHA DE MAO DE OBRA DA FICHA NAO E, SOZINHA, A COSTURA DA PECA.
       Medido em 07/12/2026: a ficha do "Pijama" tem uma linha maodeobra com
       refNome "Caseado" (5 casas x 0,50 = 2,50). Tratar qualquer maodeobra da
       ficha como "a costura ja esta aqui" zerava os R$ 11,00 de costura da
       _Precificacao_Producao, e TODO pijama saia R$ 11 mais barato do que e'.
       So conta como costura da peca a linha cujo refNome E o tipoPeca ou o
       tipoProduto; o resto (caseado, bordado) e' operacao a MAIS, nao em vez. */
    var costuraNaFicha = refsMdo.some(function (n) { return n === tipoPeca || n === tipoProduto; });
    var costura = 0, costuraDe = '';
    if (costuraNaFicha) { costuraDe = 'ja dentro da ficha'; }
    else if (prod && num_(prod.costuraValor) > 0) {
      costura = num_(prod.costuraValor);
      costuraDe = 'producao' + (refsMdo.length ? ' + ficha tem ' + refsMdo.join('/') + ' a mais' : '');
    }
    else { costuraDe = 'FALTA costura'; av.push('FALTA costura para ' + tipoPeca); }

    var corte = 0;
    corteCat.forEach(function (c) { if (String(c.tipoPeca).trim().toLowerCase() === String(tipoPeca).trim().toLowerCase()) corte = num_(c.valor); });
    if (!corte) av.push('FALTA corte para ' + tipoPeca);

    var total = tecido + tecido2 + avT + fT + costura + corte;
    return {
      total: total, avisos: av,
      linha: 'tecido ' + tecido.toFixed(2) + ' (' + metros + 'm x ' + vm.toFixed(2) + ' ' + (nomeMat || '?') + ')'
           + (tecido2 ? ' + tecido2 ' + tecido2.toFixed(2) + ' (' + metros2 + 'm x ' + vm2.toFixed(2) + ' ' + mat2Nome + ')' : '')
           + ' + aviam ' + avT.toFixed(2) + (avDet.length ? ' [' + avDet.join(', ') + ']' : '')
           + ' + ficha ' + fT.toFixed(2)
           + ' + costura ' + costura.toFixed(2) + ' (' + costuraDe + ')'
           + ' + corte ' + corte.toFixed(2)
    };
  };

  // ---------------- 4. produtos pedidos
  var ALVOS = [
    { rot: 'a) Robe cetim curto adulto', sku: 'RMC-CUR-STD-01', precos: [39.90, 42.00, 49.90] },
    { rot: 'b) Robe infantil', sku: 'RIF-CUR-016', precos: [34.40, 39.40] },
    { rot: 'c) Pijama infantil', sku: 'PIF-CUR-PRE-06', precos: [59.90] },
    { rot: 'd) Pijama longo Pink', sku: 'PML-LON-08', precos: [109.90] },
    { rot: 'e) Pijama 003 (americano MC)', sku: 'PMC-CUR-STD-01', precos: [89.90] }
  ];

  var custoPorAlvo = {};

  ALVOS.forEach(function (alvo) {
    L.push('');
    L.push('############ ' + alvo.rot + '  --  SKU de referencia ' + alvo.sku);
    var fam = familiaDoSku_(alvo.sku).toUpperCase();
    var regra = regras[fam];
    var usouBase = '';
    if (!regra) {
      var base = familiaBaseDoSku_(alvo.sku).toUpperCase();
      if (regras[base]) { regra = regras[base]; usouBase = base; }
    }
    L.push('familiaDoSku_ -> "' + fam + '"' + (usouBase ? '  (nao cadastrada; caiu na base "' + usouBase + '")' : ''));
    if (!regra) {
      L.push('!! SEM REGRA no _Precificacao_Sku_Regras para "' + fam + '" nem para a base. NAO CALCULO.');
      return;
    }
    L.push('regra: tipoProduto "' + regra.tipoProduto + '" | tipoPeca "' + regra.tipoPeca + '"'
           + (regra.custoManual > 0 ? ' | custoManual ' + regra.custoManual.toFixed(2) : ''));

    // tamanhos existentes no rendimento desse tipoProduto
    var tams = [];
    rend.forEach(function (x) {
      if (String(x.tipoProduto).trim().toLowerCase() === String(regra.tipoProduto).trim().toLowerCase()) tams.push(String(x.tamanho).trim());
    });
    if (regra.custoManual > 0) tams = ['(manual)'];
    if (!tams.length) { L.push('!! SEM LINHA DE RENDIMENTO para "' + regra.tipoProduto + '". NAO CALCULO.'); return; }

    var porTam = {};
    tams.forEach(function (t) {
      var c = (regra.custoManual > 0)
        ? { total: regra.custoManual, avisos: [], linha: 'custoManual no cadastro' }
        : custoPiso(regra.tipoProduto, regra.tipoPeca, t, '', regra.materialSecundario || '');
      porTam[t] = c;
      L.push('  ' + (t + '      ').slice(0, 6) + ' CUSTO ' + c.total.toFixed(2) + '   <- ' + c.linha);
      if (c.avisos.length) L.push('         AVISOS: ' + c.avisos.join(' ; '));
    });
    custoPorAlvo[alvo.sku] = porTam;

    DEVS.forEach(function (d) {
      L.push('  --- devolucao ' + (d * 100).toFixed(2) + '% ---');
      tams.forEach(function (t) {
        var c = porTam[t].total;
        var p0 = precoPara(c, d, 0);
        var p8 = precoPara(c, d, 0.08);
        var p15 = precoPara(c, d, 0.15);
        var lucros = alvo.precos.map(function (p) {
          var lu = lucroEm(p, c, d);
          return p.toFixed(2) + '->' + (lu >= 0 ? '+' : '') + lu.toFixed(2) + ' (' + (lu / p * 100).toFixed(1) + '%)';
        });
        L.push('    ' + (t + '      ').slice(0, 6) + ' piso ' + (p0 === null ? '--' : p0.toFixed(2))
               + ' | 8% ' + (p8 === null ? '--' : p8.toFixed(2))
               + ' | 15% ' + (p15 === null ? '--' : p15.toFixed(2))
               + '  ||  ' + lucros.join('  '));
      });
    });
  });

  // ---------------- 5. o que a Auditoria pediu e eu nao achei: procura pelo catalogo
  L.push('');
  L.push('############ b) ROBE INFANTIL e TOUCA -- procura no cadastro');
  L.push('(a Auditoria mandou "016" e "touca", que nao sao SKU; vou listar o que existe)');
  regrasL.forEach(function (r) {
    var txt = (String(r.familia) + ' ' + String(r.descricao) + ' ' + String(r.tipoProduto) + ' ' + String(r.tipoPeca)).toLowerCase();
    if (txt.indexOf('nfantil') < 0 && txt.indexOf('ouca') < 0 && txt.indexOf('rif') < 0) return;
    L.push('  ' + r.familia + ' | ' + r.descricao + ' | tipoProduto "' + r.tipoProduto + '" | tipoPeca "' + r.tipoPeca
           + '"' + (r.custoManual > 0 ? ' | custoManual ' + r.custoManual.toFixed(2) : ''));
  });
  L.push('  -- tipoPeca que a aba de corte conhece: ' + corteCat.map(function (c) { return c.tipoPeca + '=' + num_(c.valor).toFixed(2); }).join(', '));
  L.push('  -- producao Marketplace: ' + prodCat.filter(function (p) { return String(p.canalGrupo).toLowerCase() === 'marketplace'; })
      .map(function (p) { return p.tipoPeca + ' mat="' + p.material + '" costura=' + num_(p.costuraValor).toFixed(2); }).join(' | '));
  L.push('  -- materiais com "touca" ou "crystal" no nome: ' + mats.filter(function (m) {
      var n = String(m.material).toLowerCase(); return n.indexOf('touca') >= 0 || n.indexOf('crystal') >= 0;
    }).map(function (m) { return m.material + '=' + m.valorPorMetro.toFixed(3) + '/' + m.unidade; }).join(', ') || '(nenhum)');

  // ---------------- 6. kits
  L.push('');
  L.push('############ KITS -- o fixo de ' + fixo.toFixed(2) + ' entra UMA VEZ por pacote');
  var mixNome = 'mix de estoque anunciado SHEIN 06/11/2026 (via Auditoria SHEIN)';
  var MIX = { 'P': 0.201, 'M': 0.371, 'G': 0.289, 'GG': 0.139 };
  var medioPonderado = function (sku) {
    var porTam = custoPorAlvo[sku];
    if (!porTam) return null;
    var s = 0, w = 0, falta = [];
    Object.keys(MIX).forEach(function (t) {
      var achou = null;
      Object.keys(porTam).forEach(function (k) { if (normTamanho_(k) === normTamanho_(t)) achou = porTam[k]; });
      if (!achou) { falta.push(t); return; }
      s += achou.total * MIX[t]; w += MIX[t];
    });
    if (!w) return null;
    return { valor: s / w, falta: falta, cobertura: w };
  };

  var pmc = medioPonderado('PMC-CUR-STD-01');
  var rmc = medioPonderado('RMC-CUR-STD-01');
  L.push('custo medio ponderado pelo ' + mixNome + ':');
  L.push('  pijama 003 .. ' + (pmc ? pmc.valor.toFixed(2) + ' (cobertura ' + (pmc.cobertura * 100).toFixed(1) + '%'
        + (pmc.falta.length ? ', FALTA tamanho ' + pmc.falta.join('/') : '') + ')' : 'NAO CALCULADO'));
  L.push('  robe RMC .... ' + (rmc ? rmc.valor.toFixed(2) + ' (cobertura ' + (rmc.cobertura * 100).toFixed(1) + '%'
        + (rmc.falta.length ? ', FALTA tamanho ' + rmc.falta.join('/') : '') + ')' : 'NAO CALCULADO'));

  var KITS = [
    { rot: 'kit 2 pijamas 003', pecas: pmc ? [pmc.valor, pmc.valor] : null, sugestao: 169.90 },
    /* TOUCA: a familia TCA (touca de CETIM / magica) nao tem tipoProduto nem
       tipoPeca, entao nao da para calcular. A de RETALHO tem custoManual 2,30,
       e retalho ja foi pago dentro do robe -- os 2,30 sao aviamento + costura. */
    { rot: 'pijama 003 + touca de RETALHO (TCA-UNI)', pecas: (pmc && regras['TCA-UNI'] && regras['TCA-UNI'].custoManual > 0) ? [pmc.valor, regras['TCA-UNI'].custoManual] : null, sugestao: 94.90, nota: 'a touca de CETIM (familia TCA) continua sem custo no cadastro' },
    { rot: 'kit 2 robes RMC', pecas: rmc ? [rmc.valor, rmc.valor] : null, sugestao: 79.90 }
  ];
  KITS.forEach(function (k) {
    L.push('');
    L.push('  --- ' + k.rot + (k.nota ? '  [' + k.nota + ']' : ''));
    if (!k.pecas) { L.push('      NAO CALCULADO: falta custo de peca.'); return; }
    var c = k.pecas.reduce(function (a, b) { return a + b; }, 0);
    L.push('      custo das pecas somadas ... ' + c.toFixed(2) + '  (fixo ' + fixo.toFixed(2) + ' uma vez, nao ' + (fixo * k.pecas.length).toFixed(2) + ')');
    DEVS.forEach(function (d) {
      var p0 = precoPara(c, d, 0), p8 = precoPara(c, d, 0.08), p15 = precoPara(c, d, 0.15);
      var lu = lucroEm(k.sugestao, c, d);
      L.push('      dev ' + (d * 100).toFixed(2) + '%: piso ' + (p0 === null ? '--' : p0.toFixed(2))
             + ' | 8% ' + (p8 === null ? '--' : p8.toFixed(2))
             + ' | 15% ' + (p15 === null ? '--' : p15.toFixed(2))
             + '  ||  em ' + k.sugestao.toFixed(2) + ' -> ' + (lu >= 0 ? '+' : '') + lu.toFixed(2)
             + ' (' + (lu / k.sugestao * 100).toFixed(1) + '%)');
    });
    // quanto o kit ganha contra vender as pecas soltas
    var soltoD = 0.0815;
    var somaPisoSolto = k.pecas.reduce(function (a, v) { return a + precoPara(v, soltoD, 0); }, 0);
    var pisoKit = precoPara(c, soltoD, 0);
    L.push('      diluicao: piso somado peca a peca ' + somaPisoSolto.toFixed(2)
           + ' contra piso do kit ' + pisoKit.toFixed(2)
           + '  -> o kit abaixa o piso em ' + (somaPisoSolto - pisoKit).toFixed(2) + ' (dev 8,15%)');
  });

  /* ---------------- 7. ROBE CURTO ELASTANO, LISO E BORDADO
   * Pedido pela Auditoria SHEIN em 07/12/2026: a Karol quer levar para a SHEIN
   * a linha de cetim COM ELASTANO que ja vende na Shopee/ML, e tambem um robe
   * NOIVA BORDADO no mesmo tecido.
   *
   * NAO CHUTO O SKU. Varro o cadastro atras de toda familia de ROBE que tenha
   * "elast" no nome, descricao, tipoProduto ou tipoPeca, e calculo todas. Se
   * houver mais de uma linha de elastano, ela APARECE, em vez de eu escolher
   * uma calado e o numero sair plausivel.
   *
   * BORDADO: 2,00 de tempo de maquina + o material lido do catalogo pelo
   * BORDADO_CONSUMO_ (linha de bordar + entretela, ~0,38 medido em 27/10/2026).
   * Os 2,00 ficam FORA do CMV de proposito -- a maquina e' nossa e quem borda
   * esta na folha, entao soma-los ao CMV lancaria o mesmo salario duas vezes.
   * Mas aqui e' PISO DE PRECO, e preco tem de pagar o tempo de maquina. E' a
   * mesma separacao CMV x piso do corte. Se um dia o bordado for terceirizado,
   * os 2,00 viram desembolso e passam a entrar no CMV tambem. */
  var BORD_TEMPO = 2.00;   // R$ 20/hora, 6 min/peca -- taxa interna de PRECO
  var bordMat = 0, bordDet = [];
  (typeof BORDADO_CONSUMO_ !== 'undefined' ? BORDADO_CONSUMO_ : []).forEach(function (cc) {
    var mm = porMat[String(cc.material).trim().toLowerCase()];
    if (!mm) { bordDet.push('FALTA ' + cc.material); return; }
    var vv = cc.quantidade * num_(mm.valorPorMetro);
    bordMat += vv;
    bordDet.push(cc.material + ' ' + cc.quantidade + '=' + vv.toFixed(2));
  });
  var bordTotal = BORD_TEMPO + bordMat;

  L.push('');
  L.push('############ ROBE ELASTANO -- toda familia de robe com elastano no cadastro');
  L.push('  bordado padrao = tempo ' + BORD_TEMPO.toFixed(2) + ' + material ' + bordMat.toFixed(2)
         + ' [' + bordDet.join(', ') + ']  =  ' + bordTotal.toFixed(2) + ' por peca');
  var achouEls = 0;
  regrasL.forEach(function (r) {
    var txt = (String(r.familia) + ' ' + String(r.descricao) + ' ' + String(r.tipoProduto) + ' ' + String(r.tipoPeca)).toLowerCase();
    if (txt.indexOf('elast') < 0 || txt.indexOf('robe') < 0) return;
    achouEls++;
    L.push('');
    L.push('  >> ' + r.familia + ' | ' + r.descricao + ' | tipoProduto "' + r.tipoProduto + '" | tipoPeca "' + r.tipoPeca + '"'
           + (r.custoManual > 0 ? ' | custoManual ' + r.custoManual.toFixed(2) : ''));
    var tamsE = [];
    rend.forEach(function (x) {
      if (String(x.tipoProduto).trim().toLowerCase() === String(r.tipoProduto).trim().toLowerCase()) tamsE.push(String(x.tamanho).trim());
    });
    if (!tamsE.length) { L.push('     !! SEM LINHA DE RENDIMENTO para "' + r.tipoProduto + '". NAO CALCULO.'); return; }
    tamsE.forEach(function (t) {
      var c = custoPiso(r.tipoProduto, r.tipoPeca, t, '', r.materialSecundario || '');
      L.push('     ' + (t + '      ').slice(0, 6) + ' LISO ' + c.total.toFixed(2)
             + '  |  BORDADO ' + (c.total + bordTotal).toFixed(2) + '   <- ' + c.linha);
      if (c.avisos.length) L.push('            AVISOS: ' + c.avisos.join(' ; '));
      [['liso', c.total], ['bordado', c.total + bordTotal]].forEach(function (par) {
        [0.0815, 0.04].forEach(function (d) {
          var linha = '            ' + (par[0] + '    ').slice(0, 8) + ' dev ' + (d * 100).toFixed(2)
                    + '%: piso ' + precoPara(par[1], d, 0).toFixed(2)
                    + ' | 8% ' + precoPara(par[1], d, 0.08).toFixed(2)
                    + ' | 15% ' + precoPara(par[1], d, 0.15).toFixed(2);
          if (par[0] === 'bordado') {
            linha += '  ||  ' + [59.90, 69.90, 79.90].map(function (p) {
              var lu = lucroEm(p, par[1], d);
              return p.toFixed(2) + '->' + (lu >= 0 ? '+' : '') + lu.toFixed(2) + ' (' + (lu / p * 100).toFixed(1) + '%)';
            }).join('  ');
          }
          L.push(linha);
        });
      });
    });
  });
  if (!achouEls) L.push('  !! NENHUMA familia de robe com "elast" no cadastro.');

  /* ---------------- 8. CUSTOS PEDIDOS PELA AUDITORIA TIKTOKSHOP (07/12/2026)
   * So o CUSTO. A taxa do TikTok e' dela: aqui nao entra comissao de canal
   * nenhuma, para ninguem somar a taxa da SHEIN num calculo de TikTok. */
  L.push('');
  L.push('############ CUSTO DE SAQUINHO (KSC) E XUXINHA (SCR) -- so custo, sem taxa de canal');
  var achouKs = 0;
  regrasL.forEach(function (r) {
    var fam = String(r.familia).toUpperCase();
    if (fam.indexOf('KSC') !== 0 && fam.indexOf('SCR') !== 0) return;
    achouKs++;
    if (r.custoManual > 0) {
      L.push('  ' + r.familia + ' | ' + r.descricao + ' | CUSTO ' + r.custoManual.toFixed(2) + '  (custoManual no cadastro)');
      return;
    }
    var tamsK = [];
    rend.forEach(function (x) {
      if (String(x.tipoProduto).trim().toLowerCase() === String(r.tipoProduto).trim().toLowerCase()) tamsK.push(String(x.tamanho).trim());
    });
    if (!tamsK.length) tamsK = [''];
    tamsK.forEach(function (t) {
      var c = custoPiso(r.tipoProduto, r.tipoPeca, t, '', r.materialSecundario || '');
      L.push('  ' + r.familia + ' | ' + r.descricao + ' | tam ' + (t || '(unico)') + ' | CUSTO ' + c.total.toFixed(2) + '   <- ' + c.linha);
      if (c.avisos.length) L.push('       AVISOS: ' + c.avisos.join(' ; '));
    });
  });
  if (!achouKs) L.push('  !! NENHUMA familia KSC ou SCR no cadastro.');

  return _gravarShein_(L);
}


/** Grava o relatorio numa aba de rascunho: o log do editor PERDE linha
 *  (aconteceu nas 3 execucoes de 07/12), entao o que vale e' a aba. */
function _gravarShein_(L) {
  var ss = SpreadsheetApp.getActive();
  var nome = '_tmp_DRE_SHEIN';
  var sh = ss.getSheetByName(nome);
  if (!sh) sh = ss.insertSheet(nome);
  sh.clear();
  var linhas = L.map(function (t) { return [String(t)]; });
  sh.getRange(1, 1, linhas.length, 1).setValues(linhas);
  SpreadsheetApp.flush();
  Logger.log(L.join('\n'));
  return 'gravado em ' + nome + ': ' + linhas.length + ' linhas';
}


/* ================= RENDIMENTO DOS ROBES -- MESA NOVA (medido 03 a 07/12/2026)
 * Medicao da Karol e da Natielly, fechada em 07/12/2026, repassada pelo Claudio.
 * Fonte primaria conferida: C:\Claude\relatorios\medidas_mesa_nova_robes_03dez.md
 * (a tabela do arquivo bate linha a linha com o repasse -- conferi antes de gravar).
 *
 * SUBSTITUI a medicao antiga inteira: a Karol descartou a primeira rodada.
 *
 * O QUE ESTA FUNCAO NAO FAZ, DE PROPOSITO:
 *  - NAO apaga as linhas PP. O PP saiu de linha, mas o CMV historico de venda
 *    antiga de PP ainda le essa linha; apagar quebraria recalculo de mes fechado.
 *    Ficam com o valor velho e marcadas no relatorio.
 *  - NAO toca em "Robe manga flare tule" nem "Robe manga flare tule longo".
 *    A mesa nova nao mediu flare tule. Essas 16 linhas continuam com a medida
 *    VELHA, a mesma que a Karol descartou -- ou seja, estao suspeitas e nao
 *    foram corrigidas porque nao ha com que corrigir. Isso vai no relatorio.
 *  - NAO cria linha nova: so atualiza par (tipoProduto, tamanho) que ja existe.
 *    Par do mapa que nao achar linha vira AVISO, nao vira insert silencioso. */
function _rodarRendimentoRobes0712() {
  var MAPA = [
    ['Robe manga curta', 'P', 1.27], ['Robe manga curta', 'M', 1.43], ['Robe manga curta', 'G', 1.51],
    ['Robe manga curta', 'GG', 1.99], ['Robe manga curta', 'G1', 2.02], ['Robe manga curta', 'G2', 1.93],
    ['Robe manga curta', 'G3', 2.12],
    ['Robe manga 3/4', 'P', 1.36], ['Robe manga 3/4', 'M', 1.57], ['Robe manga 3/4', 'G', 1.64],
    ['Robe manga 3/4', 'GG', 1.99], ['Robe manga 3/4', 'G1', 2.02], ['Robe manga 3/4', 'G2', 1.93],
    ['Robe manga 3/4', 'G3', 2.12],
    ['Robe manga longa', 'P', 1.44], ['Robe manga longa', 'M', 1.57], ['Robe manga longa', 'G', 1.83],
    ['Robe manga longa', 'GG', 1.99], ['Robe manga longa', 'G1', 2.08], ['Robe manga longa', 'G2', 2.03],
    ['Robe manga longa', 'G3', 2.14],
    ['Robe infantil', '2', 0.77], ['Robe infantil', '4', 0.92], ['Robe infantil', '6', 0.89],
    ['Robe infantil', '8', 1.11], ['Robe infantil', '10', 1.22], ['Robe infantil', '12', 1.58],
    ['Robe infantil', '14', 1.58],
    ['Robe manga 3/4 longo', 'P', 1.85], ['Robe manga 3/4 longo', 'M', 1.85], ['Robe manga 3/4 longo', 'G', 2.07],
    ['Robe manga 3/4 longo', 'GG', 2.85], ['Robe manga 3/4 longo', 'G1', 2.68], ['Robe manga 3/4 longo', 'G2', 2.74],
    ['Robe manga 3/4 longo', 'G3', 2.76],
    ['Robe manga longa longo', 'P', 1.85], ['Robe manga longa longo', 'M', 2.03], ['Robe manga longa longo', 'G', 2.07],
    ['Robe manga longa longo', 'GG', 2.85], ['Robe manga longa longo', 'G1', 2.68], ['Robe manga longa longo', 'G2', 2.74],
    ['Robe manga longa longo', 'G3', 2.76]
  ];

  var PRECO_POLI = 3.09, PRECO_ELAS = 5.99;
  var L = [];
  L.push('RENDIMENTO DOS ROBES -- mesa nova, medido 03 a 07/12/2026 (Karol + Natielly)');
  L.push('gravado em ' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm'));
  L.push('');

  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_PRECIFICACAO_RENDIMENTO);
  if (!sh) { return 'ABORTADO: aba ' + ABA_PRECIFICACAO_RENDIMENTO + ' nao existe'; }
  var vals = sh.getDataRange().getValues();
  var hdr = vals[0].map(function (h) { return String(h).trim(); });
  var iTipo = hdr.indexOf('tipoProduto'), iTam = hdr.indexOf('tamanho'), iMet = hdr.indexOf('metros');
  if (iTipo < 0 || iTam < 0 || iMet < 0) { return 'ABORTADO: cabecalho inesperado: ' + hdr.join('|'); }

  /* 1a passada: so LE e confere. So grava depois que todo o mapa casou. */
  var plano = [], faltou = [];
  MAPA.forEach(function (m) {
    var achou = -1;
    for (var r = 1; r < vals.length; r++) {
      if (String(vals[r][iTipo]).trim() === m[0] && String(vals[r][iTam]).trim() === String(m[1])) { achou = r; break; }
    }
    if (achou < 0) { faltou.push(m[0] + ' / ' + m[1]); return; }
    plano.push({ linha: achou + 1, tipo: m[0], tam: m[1], antes: num_(vals[achou][iMet]), depois: m[2] });
  });

  if (faltou.length) {
    L.push('ABORTEI SEM GRAVAR NADA. Estes pares do mapa nao existem na aba:');
    faltou.forEach(function (f) { L.push('   ' + f); });
    L.push('Corrigir o cadastro ou o mapa antes de rodar de novo.');
    return _gravarRobes_(L);
  }

  /* 2a passada: grava. */
  plano.forEach(function (p) { sh.getRange(p.linha, iMet + 1).setValue(p.depois); });
  SpreadsheetApp.flush();

  L.push('GRAVADAS ' + plano.length + ' linhas. metros/peca, antes -> depois, e o efeito no custo da peca');
  L.push('(custo = metros x preco do tecido; poliester 3,09/m, elastano 5,99/m -- medidos 03/12/2026)');
  L.push('');
  var fam = '';
  plano.forEach(function (p) {
    if (p.tipo !== fam) { fam = p.tipo; L.push('--- ' + fam); }
    var d = p.depois - p.antes;
    L.push('   ' + (p.tam + '    ').slice(0, 4) + ' ' + p.antes.toFixed(2) + ' -> ' + p.depois.toFixed(2)
      + '   (' + (d >= 0 ? '+' : '') + d.toFixed(2) + ' m)'
      + '   custo poli ' + (d >= 0 ? '+' : '') + (d * PRECO_POLI).toFixed(2)
      + ' | elastano ' + (d >= 0 ? '+' : '') + (d * PRECO_ELAS).toFixed(2));
  });

  /* O que ficou de fora, dito na cara e nao escondido. */
  L.push('');
  L.push('NAO TOCADO (e por que):');
  var intactas = [];
  for (var r2 = 1; r2 < vals.length; r2++) {
    var t = String(vals[r2][iTipo]).trim();
    if (t.toLowerCase().indexOf('robe') < 0) continue;
    var naPlan = plano.some(function (p) { return p.linha === r2 + 1; });
    if (!naPlan) intactas.push(t + ' / ' + String(vals[r2][iTam]).trim() + ' = ' + num_(vals[r2][iMet]).toFixed(2));
  }
  intactas.forEach(function (x) { L.push('   ' + x); });
  L.push('   -> as linhas PP ficam: PP saiu de linha, mas o CMV de venda antiga de PP le essa linha.');
  L.push('   -> flare tule (curto e longo) NAO foi medido na mesa nova: segue com a medida VELHA,');
  L.push('      a mesma rodada que a Karol descartou. Esta suspeita e NAO foi corrigida.');

  return _gravarRobes_(L);
}

function _gravarRobes_(L) {
  var ss = SpreadsheetApp.getActive();
  var nome = '_tmp_DRE_ROBES';
  var sh = ss.getSheetByName(nome);
  if (!sh) sh = ss.insertSheet(nome);
  sh.clear();
  var linhas = L.map(function (t) { return [String(t)]; });
  sh.getRange(1, 1, linhas.length, 1).setValues(linhas);
  SpreadsheetApp.flush();
  Logger.log(L.join('\n'));
  return 'gravado em ' + nome + ': ' + linhas.length + ' linhas';
}

/* ------------------------------------------------------------------------
 * GRAVAR AS 3 FAIXAS DA SHOPEE + CONSERTAR O VISTO DE `confirmado`
 *
 * Autorizado pela Karol em 08/12/2026, pelo Claudio. Palavras dela:
 * "1, 2 e 3 pode". Escopo autorizado: gravar as 3 faixas medidas da Shopee,
 * tirar a validacao de checkbox da coluna precoMax, e mover o visto de
 * `confirmado` para a coluna certa nos 6 canais.
 *
 * O QUE ESTA FUNCAO NAO FAZ, DE PROPOSITO:
 *  - NAO mexe no Ads. A config tem extra2 "Ads + frete (medido)" = 0,77% e a
 *    recarga medida e 2% do pedido. Subir 0,77 -> 2,00 MOVE PRECO e foi
 *    perguntado a Karol em 03/12 sem resposta ate hoje. Nao esta neste "pode".
 *  - NAO cria a coluna `precoMin`. Nao esta no repasse. Sem ela a escada
 *    funciona (precoMin ausente = 0 em toda linha, e o loop pega a PRIMEIRA
 *    faixa cujo precoMax cobre o preco), mas passa a depender da ORDEM DAS
 *    LINHAS, porque o sort compara 0 com 0. Por isso as 3 ficam contiguas e
 *    em ordem crescente. Reordenar a aba a mao quebraria o calculo calado.
 *  - NAO toca em faixa acima de R$ 150: nunca foi medida. A tela mostra
 *    travessao, que e o certo.
 *  - NAO roda duas vezes: se achar mais de 1 linha Shopee, aborta.
 *
 * POR QUE extra1Pct VAI A ZERO: os 20% medidos sao comissao + taxa de
 * servico JUNTAS (provado no escrow: comissao 7,44 + servico 5,06 + protecao
 * 0,49 = 20% x 39,99 + 4,50 + 0,49). Deixar o extra1 "Taxa de servico" de
 * 11,41% no lugar contaria o servico DUAS VEZES. O nome do extra1 passa a
 * carregar a data da medicao, igual a linha da SHEIN; com extra1Pct = 0 ele
 * nunca entra na conta, porque os dois leitores exigem nome E pct.
 *
 * POR QUE O FIXO LEVA O 0,49 DENTRO: a aba tem UM campo de taxa fixa e a
 * Shopee cobra 4,50 por PECA mais 0,49 por PEDIDO. Pela regra que eu mesmo
 * registrei, o piso unitario se precifica pelo PIOR CASO, que e o pedido de
 * 1 peca: 4,50 + 0,49 = 4,99. Entao faixa 1 = 4,99, faixa 2 = 16,49,
 * faixa 3 = 20,49. Em pedido de varias pecas isso superestima o 0,49, e e de
 * proposito: precificar nao e medir.
 * ------------------------------------------------------------------------ */
function _rodarGravarFaixasShopee0812() {
  var L = [];
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName('_Precificacao_Config');
  if (!sh) { L.push('ABORTEI: aba _Precificacao_Config nao existe.'); return _gravarFaixas_(L); }

  var vals = sh.getDataRange().getValues();
  var cab = vals[0].map(function (c) { return String(c).trim(); });
  function col(n) { return cab.indexOf(n); }

  var C = {
    canal: col('canal'), imp: col('impostosPct'), com: col('comissaoPct'),
    e1n: col('extra1Nome'), e1p: col('extra1Pct'),
    e2n: col('extra2Nome'), e2p: col('extra2Pct'),
    fix: col('taxaFixaReais'), max: col('precoMax'), conf: col('confirmado')
  };
  var faltam = [];
  Object.keys(C).forEach(function (k) { if (C[k] < 0) faltam.push(k); });
  if (faltam.length) {
    L.push('ABORTEI SEM GRAVAR NADA. Nao achei no cabecalho: ' + faltam.join(', '));
    L.push('Cabecalho lido: ' + cab.join(' | '));
    return _gravarFaixas_(L);
  }

  /* 1a passada: so LE e confere. Nada e gravado antes de tudo casar. */
  var rShopee = [];
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][C.canal]).trim() === 'Shopee') rShopee.push(i + 1);
  }
  if (rShopee.length !== 1) {
    L.push('ABORTEI SEM GRAVAR NADA. Esperava 1 linha Shopee e achei ' + rShopee.length +
      ' (linhas ' + rShopee.join(', ') + '). Se as faixas ja estao gravadas, esta funcao nao roda de novo.');
    return _gravarFaixas_(L);
  }
  var rS = rShopee[0];
  var base = vals[rS - 1].slice();

  L.push('CONFIG ANTES (' + (vals.length - 1) + ' linhas de dados):');
  for (var i = 1; i < vals.length; i++) L.push('  ' + _txtLinhaConfig_(vals[i], C));

  /* ---- TAREFA 3: o visto de `confirmado` mora em `precoMax` em 6 dos 7 ---- */
  sh.getRange(2, C.max + 1, vals.length - 1, 1).clearDataValidations();
  var nMoveu = 0, nJaOk = 0;
  for (var i = 1; i < vals.length; i++) {
    if (vals[i][C.max] === true) {
      if (vals[i][C.conf] !== true) { sh.getRange(i + 1, C.conf + 1).setValue(true); nMoveu++; }
      else { nJaOk++; }
      sh.getRange(i + 1, C.max + 1).clearContent();
    }
  }
  SpreadsheetApp.flush();
  L.push('');
  L.push('TAREFA 3 FEITA: tirei a validacao de checkbox da coluna precoMax.');
  L.push('  vistos movidos de precoMax para confirmado: ' + nMoveu);
  L.push('  linhas que ja tinham confirmado certo (so limpei o precoMax): ' + nJaOk);
  L.push('  nenhum numero mudou aqui: `confirmado` so pinta o aviso da tela.');

  /* ---- TAREFA 1: as 3 faixas medidas ---- */
  var DT = 'medidos 08/12/2026';
  var FAIXAS = [
    { max: 79.99,  com: 0.20, fix: 4.99,  nota: '20% + 4,50/peca + 0,49/pedido ' + DT },
    { max: 99.99,  com: 0.14, fix: 16.49, nota: '14% + 16,00/peca + 0,49/pedido ' + DT },
    { max: 149.99, com: 0.14, fix: 20.49, nota: '14% + 20,00/peca + 0,49/pedido ' + DT }
  ];
  var bloco = FAIXAS.map(function (f) {
    var r = base.slice();
    r[C.com] = f.com;
    r[C.e1n] = f.nota;
    r[C.e1p] = 0;          /* ZERO: o servico de 11,41% ja esta dentro dos 20%/14% medidos */
    r[C.fix] = f.fix;
    r[C.max] = f.max;
    r[C.conf] = true;
    return r;
  });

  sh.insertRowsAfter(rS, 2);
  sh.getRange(rS, 1, 3, base.length).setValues(bloco);
  SpreadsheetApp.flush();

  var depois = sh.getDataRange().getValues();
  L.push('');
  L.push('TAREFA 1 FEITA: 3 faixas Shopee gravadas nas linhas ' + rS + ' a ' + (rS + 2) + '.');
  L.push('CONFIG DEPOIS (' + (depois.length - 1) + ' linhas de dados):');
  for (var i = 1; i < depois.length; i++) L.push('  ' + _txtLinhaConfig_(depois[i], C));

  /* ---- CONFERENCIA: quem responde e o APP, nao a minha aritmetica ---- */
  L.push('');
  L.push('CONFERENCIA pelo caminho do app (tarifasEfetivasServer_):');
  L.push('  o % abaixo soma comissao + extra1 + extra2 da faixa, ou seja inclui');
  L.push('  o Ads de 0,77% que esta na config (NAO os 2% medidos, que ficam por fora).');
  [34.15, 44.90, 79.90, 80.00, 95.90, 100.00, 111.52, 125.90, 199.90].forEach(function (p) {
    var t = tarifasEfetivasServer_('Shopee', p);
    var pct = num_(t.tarifas.comissaoPct) + num_(t.tarifas.extra1Pct) + num_(t.tarifas.extra2Pct);
    var taxa = p * pct + num_(t.taxaFixaReais);
    L.push('  ' + p.toFixed(2) +
      ' | faixa ate ' + (t.faixaAplicada ? num_(t.faixaAplicada.precoMax).toFixed(2) : '-') +
      ' | foraDeFaixa=' + t.foraDeFaixa +
      ' | comissao ' + (num_(t.tarifas.comissaoPct) * 100).toFixed(2) + '%' +
      ' | fixo ' + num_(t.taxaFixaReais).toFixed(2) +
      ' | taxa ' + taxa.toFixed(2) + ' (' + (taxa / p * 100).toFixed(1) + '%)' +
      (t.foraDeFaixa ? '  <-- FORA DE FAIXA: a tela mostra travessao, este numero NAO vale' : ''));
  });

  /* Guarda final: a escada tem de estar crescente e completa. */
  var cfg = getPrecificacaoConfig_();
  var fx = (cfg.canais.Shopee && cfg.canais.Shopee.faixas) || [];
  L.push('');
  L.push('GUARDA FINAL: a Shopee tem ' + fx.length + ' faixas no objeto que o app monta.');
  var ok = (fx.length === 3);
  for (var k = 1; k < fx.length; k++) {
    if (num_(fx[k].precoMax) <= num_(fx[k - 1].precoMax)) ok = false;
  }
  L.push(ok ? '  ESCADA OK: 3 faixas em ordem crescente de precoMax.'
            : '  ATENCAO: a escada NAO ficou crescente. Conferir a ordem das linhas na aba.');

  return _gravarFaixas_(L);
}

function _txtLinhaConfig_(r, C) {
  function v(i) { var x = r[i]; return (x === '' || x === null || x === undefined) ? '-' : String(x); }
  return [v(C.canal), 'imp=' + v(C.imp), 'com=' + v(C.com),
    'e1="' + v(C.e1n) + '"/' + v(C.e1p), 'e2="' + v(C.e2n) + '"/' + v(C.e2p),
    'fixo=' + v(C.fix), 'precoMax=' + v(C.max), 'conf=' + v(C.conf)].join('  ');
}

function _gravarFaixas_(L) {
  var ss = SpreadsheetApp.getActive();
  var nome = '_tmp_DRE_FAIXAS';
  var sh = ss.getSheetByName(nome);
  if (!sh) sh = ss.insertSheet(nome);
  sh.clear();
  var linhas = L.map(function (t) { return [String(t)]; });
  sh.getRange(1, 1, linhas.length, 1).setValues(linhas);
  SpreadsheetApp.flush();
  Logger.log(L.join('\n'));
  return 'gravado em ' + nome + ': ' + linhas.length + ' linhas';
}


/* ------------------------------------------------------------------------
 * CRIAR A COLUNA `precoMin` NA _Precificacao_Config (0 / 80 / 100)
 *
 * Autorizado pela Karol em 08/12/2026, pelo Claudio. Palavras dela:
 * "pode o piso da Ficha". Escopo: criar a coluna precoMin com 0/80/100 nas
 * 3 linhas de faixa da Shopee, e fazer os dois pisos da Ficha percorrerem
 * as faixas (esta parte e no front, docs/js/app.js).
 *
 * POR QUE ESTA COLUNA CONSERTA NUMERO, e nao e so arrumacao:
 *  - `getPrecificacaoConfig_` ja le `precoMin` (linha ~187). Sem a coluna,
 *    `iMin = -1` e TODA faixa nasce com precoMin 0. Com isso, no front:
 *      . `pisoQueima_` (app.js:5044) percorre as 3 faixas mas pede a tarifa
 *        em `taxaNoPreco_(canalObj, min)` com min SEMPRE 0 -> as 3 voltas
 *        usam a tarifa da faixa 1 (20% + 4,99). O piso de 15% sai baixo.
 *      . `faixasOrdenadas_` ordena por precoMin: 0 contra 0, sort nao faz
 *        nada, e a ordem passa a ser a ORDEM DAS LINHAS da planilha, calada.
 *      . `dentroDaFaixa_` vira so "p <= max", entao a faixa 2 aceita R$ 10.
 *      . o rotulo na tela sai "R$ 0,00 a 99,99" em vez de "R$ 80,00 a 99,99".
 *  - No servidor nao muda nada: `faixaDoPreco_` ja escolhia certo pelo
 *    precoMax, porque as 3 linhas estao em ordem crescente. Conferido abaixo
 *    ANTES e DEPOIS, nos mesmos 9 precos, para provar que nenhum numero do
 *    backend se mexeu.
 *
 * O QUE NAO FAZ, DE PROPOSITO:
 *  - NAO mexe no Ads (0,77% da Config contra os 2% medidos). Fora do repasse,
 *    pendente com a Karol desde 03/12. Vale ~R$ 1,31 no piso do robe.
 *  - NAO cria faixa acima de R$ 150: nunca foi medida, travessao e o certo.
 *  - NAO preenche precoMin nos outros canais: eles tem 1 linha so e caem no
 *    atalho `f.length <= 1`, que nem olha faixa.
 *  - NAO roda duas vezes: se a coluna ja existir, aborta sem gravar.
 * ---------------------------------------------------------------------- */
function _rodarCriarPrecoMin0812() {
  var L = [];
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName('_Precificacao_Config');
  if (!sh) { L.push('ABORTEI: aba _Precificacao_Config nao existe.'); return _gravarPrecoMin_(L); }

  var cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
    .map(function (c) { return String(c).trim(); });
  if (cab.indexOf('precoMin') >= 0) {
    L.push('ABORTEI SEM GRAVAR NADA: a coluna precoMin JA EXISTE (coluna ' +
      (cab.indexOf('precoMin') + 1) + '). Esta funcao nao roda duas vezes.');
    return _gravarPrecoMin_(L);
  }
  var cMax = cab.indexOf('precoMax');
  var cCanal = cab.indexOf('canal');
  if (cMax < 0 || cCanal < 0) {
    L.push('ABORTEI SEM GRAVAR NADA: nao achei precoMax e/ou canal no cabecalho.');
    L.push('Cabecalho lido: ' + cab.join(' | '));
    return _gravarPrecoMin_(L);
  }

  /* Conferencia ANTES, pelo caminho do app, para provar que o backend nao muda. */
  var PRECOS = [34.15, 44.90, 79.90, 80.00, 95.90, 100.00, 111.52, 125.90, 199.90];
  L.push('CONFIG ANTES (Shopee, pelo objeto que o app monta):');
  L.push('  ' + _jsonShopee_());
  L.push('');
  L.push('BACKEND ANTES (tarifasEfetivasServer_):');
  PRECOS.forEach(function (p) { L.push('  ' + _linhaTarifa_(p)); });

  /* 1a passada: so LE e confere. Nada e gravado antes de tudo casar. */
  var vals = sh.getDataRange().getValues();
  var rShopee = [];
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][cCanal]).trim() === 'Shopee') rShopee.push(i + 1);
  }
  if (rShopee.length !== 3) {
    L.push('');
    L.push('ABORTEI SEM GRAVAR NADA. Esperava 3 linhas Shopee e achei ' + rShopee.length +
      ' (linhas ' + rShopee.join(', ') + '). O repasse fala das 3 faixas gravadas em 08/12.');
    return _gravarPrecoMin_(L);
  }
  /* As 3 tem de estar contiguas e com os tetos 79,99 / 99,99 / 149,99 na ordem.
     Se a aba foi reordenada a mao, o 0/80/100 iria para a linha errada. */
  var tetos = rShopee.map(function (r) { return Math.round(Number(vals[r - 1][cMax]) * 100) / 100; });
  var contiguas = (rShopee[1] === rShopee[0] + 1 && rShopee[2] === rShopee[1] + 1);
  var ESPERADO = [79.99, 99.99, 149.99];
  var tetosOk = tetos.every(function (t, k) { return t === ESPERADO[k]; });
  if (!contiguas || !tetosOk) {
    L.push('');
    L.push('ABORTEI SEM GRAVAR NADA. As 3 linhas Shopee precisam estar contiguas e com');
    L.push('  precoMax 79,99 / 99,99 / 149,99 nessa ordem. Achei linhas ' + rShopee.join(', ') +
      ' com tetos ' + tetos.join(' / ') + '.');
    return _gravarPrecoMin_(L);
  }

  /* GRAVA: coluna nova logo ANTES de precoMax, para quem le ver min e max juntos. */
  sh.insertColumnBefore(cMax + 1);
  var cMin = cMax;                    // 0-based: a nova ocupa o indice do antigo precoMax
  /* Coluna nova herda formato e validacao do vizinho da esquerda. Limpo as
     duas: faixa de preco e numero solto, nao moeda nem caixa de marcar — foi
     uma validacao herdada que pos o visto de `confirmado` dentro do precoMax. */
  var colNova = sh.getRange(1, cMin + 1, sh.getMaxRows(), 1);
  colNova.clearDataValidations();
  colNova.clearFormat();
  sh.getRange(1, cMin + 1).setValue('precoMin');
  var MINS = [0, 80, 100];
  for (var k = 0; k < 3; k++) {
    sh.getRange(rShopee[k], cMin + 1).setValue(MINS[k]);
  }
  SpreadsheetApp.flush();

  L.push('');
  L.push('GRAVADO: coluna precoMin criada na posicao ' + (cMin + 1) + ', antes de precoMax.');
  L.push('  linha ' + rShopee[0] + ' (teto 79,99)  -> precoMin 0');
  L.push('  linha ' + rShopee[1] + ' (teto 99,99)  -> precoMin 80');
  L.push('  linha ' + rShopee[2] + ' (teto 149,99) -> precoMin 100');
  L.push('  demais linhas ficam em branco = faixa unica, igual a antes.');

  L.push('');
  L.push('CONFIG DEPOIS (Shopee, pelo objeto que o app monta):');
  L.push('  ' + _jsonShopee_());
  L.push('');
  L.push('BACKEND DEPOIS (tem de sair IDENTICO ao ANTES, nos mesmos 9 precos):');
  PRECOS.forEach(function (p) { L.push('  ' + _linhaTarifa_(p)); });

  /* GUARDA FINAL: a escada tem de ficar crescente, sem vao e sem sobreposicao. */
  var fx = ((getPrecificacaoConfig_().canais || {}).Shopee || {}).faixas || [];
  var ok = (fx.length === 3);
  var msg = [];
  for (var k = 0; k < fx.length; k++) {
    var mn = num_(fx[k].precoMin), mx = num_(fx[k].precoMax);
    if (mn > mx) { ok = false; msg.push('faixa ' + (k + 1) + ': min ' + mn + ' > max ' + mx); }
    if (k > 0) {
      var mxAnt = num_(fx[k - 1].precoMax);
      var dif = Math.round((mn - mxAnt) * 100) / 100;
      if (dif !== 0.01) { ok = false; msg.push('faixa ' + (k + 1) + ': comeca em ' + mn + ' e a de baixo termina em ' + mxAnt + ' (vao/sobreposicao de ' + dif + ')'); }
    }
  }
  L.push('');
  L.push(ok ? 'GUARDA FINAL OK: 3 faixas encaixadas, 0–79,99 / 80–99,99 / 100–149,99, sem vao.'
            : 'ATENCAO, a escada NAO encaixou: ' + msg.join(' | '));

  return _gravarPrecoMin_(L);
}

function _jsonShopee_() {
  var cfg = getPrecificacaoConfig_();
  var s = (cfg.canais || {}).Shopee || {};
  return JSON.stringify({
    dfx: cfg.despesasFixasPctPadrao,
    faixas: (s.faixas || []).map(function (f) {
      return { min: num_(f.precoMin), max: num_(f.precoMax), imp: num_(f.impostosPct),
        com: num_(f.comissaoPct), e1: f.extra1Nome || '', e1p: num_(f.extra1Pct),
        e2: f.extra2Nome || '', e2p: num_(f.extra2Pct), fixa: num_(f.taxaFixaReais) };
    })
  });
}

function _linhaTarifa_(p) {
  var t = tarifasEfetivasServer_('Shopee', p);
  var pct = custoVariavelPctServer_(t.tarifas);
  var taxa = p * pct + num_(t.taxaFixaReais);
  return p.toFixed(2) +
    ' | faixa ' + (t.faixaAplicada ? num_(t.faixaAplicada.precoMin).toFixed(2) + '–' + num_(t.faixaAplicada.precoMax).toFixed(2) : '-') +
    ' | foraDeFaixa=' + t.foraDeFaixa +
    ' | com ' + (num_(t.tarifas.comissaoPct) * 100).toFixed(2) + '%' +
    ' | fixo ' + num_(t.taxaFixaReais).toFixed(2) +
    ' | carga ' + (pct * 100).toFixed(2) + '%' +
    ' | taxa ' + taxa.toFixed(2);
}

function _gravarPrecoMin_(L) {
  var ss = SpreadsheetApp.getActive();
  var nome = '_tmp_DRE_PRECOMIN';
  var sh = ss.getSheetByName(nome);
  if (!sh) sh = ss.insertSheet(nome);
  sh.clear();
  var linhas = L.map(function (t) { return [String(t)]; });
  sh.getRange(1, 1, linhas.length, 1).setValues(linhas);
  SpreadsheetApp.flush();
  Logger.log(L.join('\n'));
  return 'gravado em ' + nome + ': ' + linhas.length + ' linhas';
}

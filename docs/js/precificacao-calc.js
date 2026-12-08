/**
 * Motor de cálculo da precificação — funções puras (sem DOM, sem fetch),
 * mesma fórmula confirmada nas 5 planilhas FPV reais da Leve Sonho.
 * Formato de dados:
 *   materiais: [{descricao, valorUnitario, qtdUtilizada, valorManual}]
 *     (se valorManual tiver número, usa ele direto; senão valorUnitario × qtdUtilizada)
 *   maoDeObra: [{descricao, salarioMensal, horasMes, tempoExecucaoMinutos}]
 *   outros:    [{descricao, valor}]
 *   tarifas:   {impostosPct, comissaoPct, extra1Nome, extra1Pct, extra2Nome, extra2Pct}
 */
window.PrecifCalc = (function () {
  const num = (v) => { const n = Number(v); return isNaN(n) ? 0 : n; };

  function custoMateriaPrima_(materiais) {
    return (materiais || []).reduce((soma, m) => {
      const manual = num(m.valorManual);
      if (manual > 0) return soma + manual;
      return soma + num(m.valorUnitario) * num(m.qtdUtilizada);
    }, 0);
  }

  function custoMaoDeObra_(maoDeObra) {
    return (maoDeObra || []).reduce((soma, f) => {
      const horas = num(f.horasMes);
      if (!horas) return soma;
      const valorHora = num(f.salarioMensal) / horas;
      return soma + valorHora * (num(f.tempoExecucaoMinutos) / 60);
    }, 0);
  }

  function custoOutros_(outros) {
    return (outros || []).reduce((soma, o) => soma + num(o.valor), 0);
  }

  function custoProduto_(materiais, maoDeObra, outros) {
    return custoMateriaPrima_(materiais) + custoMaoDeObra_(maoDeObra) + custoOutros_(outros);
  }

  function custoVariavelPct_(tarifas) {
    if (!tarifas) return 0;
    return num(tarifas.impostosPct) + num(tarifas.comissaoPct) + num(tarifas.extra1Pct) + num(tarifas.extra2Pct);
  }

  /**
   * Dado um preço de venda já escolhido, devolve o detalhamento completo.
   *
   * `taxaFixaReais` é a parte da taxa do canal cobrada em REAIS por peça —
   * na Shopee, R$ 4,99 na faixa até 79,99 (4,50/peça + 0,49/pedido, medidos
   * em 08/12/2026). É OPCIONAL e vale 0 quando não vem, então toda chamada
   * antiga de 4 argumentos continua idêntica.
   *
   * Ela soma dentro de `custoVariavelReais` porque é custo variável de
   * verdade. Assim lucro e margem de contribuição saem certos sem mexer em
   * mais nada na tela. `custoVariavelPct` continua sendo só o percentual,
   * para quem já lia esse campo; quem quiser a taxa efetiva (percentual mais
   * o fixo diluído no preço) usa `custoVariavelPctEfetivo`.
   */
  function breakdown_(precoVenda, custoProduto, custoVariavelPct, despesasFixasPct, taxaFixaReais) {
    const preco = num(precoVenda);
    const custo = num(custoProduto);
    const fixa = num(taxaFixaReais);
    const despesasFixasReais = preco * num(despesasFixasPct);
    const custoVariavelReais = preco * num(custoVariavelPct) + fixa;
    const lucroReais = preco - custo - despesasFixasReais - custoVariavelReais;
    const margemContribReais = preco - custo - custoVariavelReais;
    return {
      custoProduto: custo,
      custoProdutoPct: preco ? custo / preco : 0,
      despesasFixasReais, despesasFixasPct: num(despesasFixasPct),
      custoVariavelReais, custoVariavelPct: num(custoVariavelPct),
      taxaFixaReais: fixa,
      custoVariavelPctEfetivo: preco ? custoVariavelReais / preco : 0,
      lucroReais, lucroPct: preco ? lucroReais / preco : 0,
      markup: custo ? preco / custo : 0,
      margemContribReais, margemContribPct: preco ? margemContribReais / preco : 0
    };
  }

  /**
   * Preço necessário pra bater uma margem de lucro alvo, dado o custo e as
   * taxas. `taxaFixaReais` é opcional (0 quando não vem) e entra junto do
   * custo, não do divisor: um valor em reais não é percentual.
   */
  function precoSugerido_(custoProduto, despesasFixasPct, custoVariavelPct, margemAlvoPct, taxaFixaReais) {
    const divisor = 1 - num(despesasFixasPct) - num(custoVariavelPct) - num(margemAlvoPct);
    if (divisor <= 0) return null; // taxas + margem alvo somam 100%+, não dá pra atingir
    return (num(custoProduto) + num(taxaFixaReais)) / divisor;
  }

  /**
   * Escada de preços por margem alvo.
   *
   * `taxaFixa` aceita duas formas:
   *  - NÚMERO: canal de faixa única (ML, SHEIN, site, TikTok). Usa direto.
   *  - FUNÇÃO (preco -> taxa fixa daquela faixa): canal serrilhado como a
   *    Shopee. Aí o problema é CIRCULAR — a taxa depende do preço e o preço
   *    é justamente o que a conta procura — e se resolve iterando até parar
   *    de mudar de faixa, do mesmo jeito que o `pisoQueima_` já fazia.
   *    Começa com fixo 0, acha um preço, pergunta a taxa daquele preço,
   *    refaz. Para 3 faixas, 2 voltas bastam; deixo 5 de folga.
   *
   * A função devolvendo null quer dizer "acima da última faixa medida":
   * então o degrau sai null e a tela mostra travessão, em vez de inventar
   * um preço com a taxa de uma faixa que ninguém mediu.
   */
  function ladderSugerido_(custoProduto, despesasFixasPct, custoVariavelPct, taxaFixa) {
    const porFaixa = (typeof taxaFixa === 'function');
    return [0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30].map(margemAlvoPct => {
      if (!porFaixa) {
        return {
          margemAlvoPct,
          precoSugerido: precoSugerido_(custoProduto, despesasFixasPct, custoVariavelPct, margemAlvoPct, taxaFixa)
        };
      }
      let fixa = 0, anterior = null;
      for (let i = 0; i < 5; i++) {
        const p = precoSugerido_(custoProduto, despesasFixasPct, custoVariavelPct, margemAlvoPct, fixa);
        if (p === null) return { margemAlvoPct, precoSugerido: null };
        if (anterior !== null && Math.abs(p - anterior) < 0.005) break;
        anterior = p;
        const nova = taxaFixa(p);
        if (nova === null || nova === undefined) return { margemAlvoPct, precoSugerido: null };
        fixa = num(nova);
      }
      return { margemAlvoPct, precoSugerido: anterior };
    });
  }

  return {
    custoMateriaPrima_, custoMaoDeObra_, custoOutros_, custoProduto_,
    custoVariavelPct_, breakdown_, precoSugerido_, ladderSugerido_
  };
})();

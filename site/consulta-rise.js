/*!
 * Consulta de elegibilidade R.I.S.E. · D'Souza Advocacia Empresarial
 * Uso: <div id="consulta-rise" data-contato="URL" data-whatsapp="5561999999999" data-api="https://backend"></div>
 *      <script src=".../consulta-rise.js" defer></script>
 * O navegador baixa só o arquivo dos 2 primeiros dígitos do CNPJ: o servidor não sabe qual empresa foi consultada.
 *
 * A primeira metade deste arquivo é lógica pura (sem tela), testada em tests/test_consulta.js.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ utilidades */

  /* Teto do monitoramento gratuito, por pessoa (o backend confere). Mais do que isto
     é o Monitor de Elegibilidade, pago. */
  var MAX_MONITORADOS = 1;
  var MONITOR = "https://danielssouza.com/monitor-de-elegibilidade/";

  var ACIMA_DO_TETO = "O monitoramento gratuito acompanha 1 CNPJ por pessoa. Para acompanhar mais, conheça o Monitor de Elegibilidade.";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function digitos(s) { return String(s || "").replace(/\D/g, ""); }

  /**
   * Quebra o campo de monitoramento em CNPJs. Aceita um por linha, separados
   * por vírgula ou ponto e vírgula, com ou sem máscara. Devolve os válidos
   * sem repetição e os que não passam no dígito verificador, para o usuário
   * corrigir em vez de descobrir depois que um deles nunca foi acompanhado.
   */
  function listaDeCnpjs(texto) {
    var brutos = String(texto || "").split(/[\n,;]+/), validos = [], invalidos = [], visto = {};
    for (var i = 0; i < brutos.length; i++) {
      var t = brutos[i].trim();
      if (!t) continue;
      var d = digitos(t);
      if (!cnpjValido(d)) { invalidos.push(t); continue; }
      if (visto[d]) continue;
      visto[d] = 1; validos.push(d);
    }
    return { validos: validos, invalidos: invalidos };
  }
  function cnpjValido(c) {
    if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
    function dv(base) {
      var pesos = base.length === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2], soma = 0;
      for (var i = 0; i < base.length; i++) soma += +base[i] * pesos[i];
      var r = soma % 11; return r < 2 ? 0 : 11 - r;
    }
    return dv(c.slice(0, 12)) === +c[12] && dv(c.slice(0, 13)) === +c[13];
  }
  function mascara(c) {
    c = digitos(c).slice(0, 14);
    return c.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
            .replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
  }
  function data(iso) { if (!iso) return null; var p = String(iso).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function br(d) { return d ? ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear() : "—"; }
  function maisAnos(d, n) { var x = new Date(d.getTime()); x.setFullYear(x.getFullYear() + n); return x; }
  function dias(a, b) { return Math.round((b - a) / 86400000); }

  /** "33383,77" -> "33.383,77"; zero ou vazio -> "" (não se mostra multa de R$ 0,00). */
  function moeda(v) {
    var s = String(v == null ? "" : v).trim().replace(/[^\d.,-]/g, "");
    if (!s) return "";
    if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
    var n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return "";
    var p = n.toFixed(2).split(".");
    return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + p[1];
  }

  /** Tira o texto legal da caixa alta, preservando numerais romanos, "Lei" e início de frase. */
  function frase(txt) {
    var romano = /^m{0,3}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$/;
    var s = String(txt || "").toLowerCase().replace(/\s+/g, " ").trim();
    s = s.replace(/[a-zà-ú]+/g, function (w) {
      if (w === "lei" || w === "leis") return "L" + w.slice(1);
      if (w.length <= 4 && romano.test(w) && w !== "mil" && w !== "e" && w !== "a" && w !== "o") return w.toUpperCase();
      return w;
    });
    return s.replace(/(^|[.;:]\s+|-\s+)([a-zà-ú])/g, function (m, a, b) { return a + b.toUpperCase(); });
  }

  /* ------------------------------------------------------------------ regras */

  function tipo(cat) {
    var c = (cat || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    if (c.indexOf("inidone") >= 0) return "inidoneidade";
    if (c.indexOf("impedimento") >= 0 || c.indexOf("proibicao de contratar") >= 0) return "impedimento";
    if (c.indexOf("suspens") >= 0) return "suspensao";
    if (c.indexOf("multa") >= 0 || c.indexOf("leniencia") >= 0) return "multa";
    if (c.indexOf("judicial") >= 0 || c.indexOf("improbidade") >= 0) return "judicial";
    return "outra";
  }

  /** Todas as leis citadas no fundamento, na ordem de prioridade. */
  function leis(fund) {
    var f = fund || "", r = [];
    if (/14\.?133/.test(f)) r.push("14133");
    if (/8\.?666/.test(f)) r.push("8666");
    if (/10\.?520/.test(f)) r.push("10520");
    if (/12\.?846/.test(f)) r.push("12846");
    if (/8\.?429/.test(f)) r.push("8429");
    if (/13\.?303/.test(f)) r.push("13303");
    if (/8\.?443/.test(f)) r.push("8443");
    return r;
  }
  function lei(fund) { return leis(fund)[0] || ""; }
  /** Lei de licitação do fundamento, só quando há exatamente uma (sem ambiguidade). */
  function leiLicitacao(fund) {
    var l = leis(fund).filter(function (x) { return x === "14133" || x === "8666" || x === "10520" || x === "13303" || x === "8443"; });
    return l.length === 1 ? l[0] : "";
  }

  var NOME_LEI = { "14133": "Lei 14.133", "8666": "Lei 8.666", "10520": "Lei 10.520", "13303": "Lei 13.303", "8443": "Lei 8.443" };
  /* Prazo máximo, em anos, que a lei admite para cada sanção. */
  var MAXIMO = { "suspensao|8666": 2, "suspensao|13303": 2, "impedimento|14133": 3, "impedimento|10520": 5, "inidoneidade|14133": 6, "inidoneidade|8443": 5 };

  var NOMES = { inidoneidade: "Declaração de inidoneidade", impedimento: "Impedimento de licitar e contratar",
                suspensao: "Suspensão", multa: "Multa ou acordo", judicial: "Proibição por decisão judicial", outra: "Sanção" };

  function nome(s, t) {
    if (t === "outra" && /publica[cç][aã]o extraordin/i.test(s.c || "")) return "Publicação extraordinária da decisão condenatória";
    if (t === "outra" && lei(s.l) === "12846") return "Sanção da Lei Anticorrupção";
    return NOMES[t];
  }

  function alcance(s, t) {
    if (s.a) return "Definido em decisão judicial: " + s.a;
    if (t === "inidoneidade" && lei(s.l) === "8443")
      return "Declaração do TCU (Lei 8.443, art. 46): licitações da Administração Pública Federal. O TCU entende que alcança também licitações de estados e municípios com recursos federais. Confirme no acórdão.";
    if (t === "inidoneidade") return "Em regra, toda a Administração Pública, de todos os entes (União, estados, DF e municípios).";
    if (t === "impedimento") {
      if (lei(s.l) === "10520") return "Sanção do pregão (Lei 10.520). O alcance é discutido; em regra, o ente que aplicou. Confirme na decisão.";
      if (lei(s.l) === "14133") return "Em regra, só a Administração do ente que aplicou a sanção (Lei 14.133, art. 156, §4º).";
      if (leiLicitacao(s.l) === "13303") return "Em regra, só a empresa estatal que aplicou a sanção (Lei 13.303, art. 83, III). Confirme na decisão.";
      return "Em regra, só o ente ou a entidade que aplicou a sanção. Confirme na decisão.";
    }
    if (t === "suspensao") {
      /* a lei do registro decide o que se cita: 4 em cada 10 suspensões são de estatais (Lei 13.303) */
      if (/interdi/i.test(s.c || "")) return "Suspensão ou interdição de atividades. O efeito em licitações depende da decisão.";
      var ls = leiLicitacao(s.l);
      if (ls === "8666") return "Em regra, só o órgão ou a entidade que aplicou a sanção (Lei 8.666, art. 87, III).";
      if (ls === "13303") return "Em regra, só a empresa estatal que aplicou a sanção (Lei 13.303, art. 83, III). Confirme na decisão.";
      return "Em regra, só o órgão ou a entidade que aplicou a sanção. Confirme na decisão.";
    }
    if (t === "multa") return "Multa ou acordo: por si só, não impede de licitar.";
    if (t === "judicial") return "Conforme a decisão judicial.";
    return "A confirmar na decisão.";
  }

  /** Prazo registrado acima do máximo legal? Devolve {anos, max, lei} ou null. */
  function excesso(s, t) {
    var l = leiLicitacao(s.l), max = MAXIMO[t + "|" + l];
    var ini = data(s.i), fim = data(s.f);
    if (!max || !ini || !fim) return null;
    if (dias(maisAnos(ini, max), fim) <= 31) return null;          // tolerância de um mês para datas de cadastro
    return { anos: Math.round(dias(ini, fim) / 365.25 * 10) / 10, max: max, lei: NOME_LEI[l] };
  }

  /**
   * Situação da reabilitação. Devolve null (nada a dizer) ou
   * { caso, quando: Date|null, texto: string (texto puro; a data relevante vai em `destaque`) }.
   */
  function reabilitacao(s, t, hoje) {
    if (t !== "impedimento" && t !== "inidoneidade") return null;
    var ini = data(s.i) || data(s.p), fim = data(s.f), l = lei(s.l);
    if (!ini) return null;
    if (l === "8443") return { caso: "sem_regra", quando: null,
      texto: "Sanção do TCU, aplicada por acórdão (Lei 8.443, art. 46). Não segue a reabilitação do art. 163 da Lei 14.133: em regra, vale até a data final fixada pelo Tribunal. Vale analisar o processo." };
    var REQ = " O pedido exige, entre outros pontos, reparação integral do dano, pagamento da multa e cumprimento das " +
              "condições do ato punitivo; em certas infrações, também programa de integridade (Lei 14.133, art. 163).";

    if (l === "8666" && t === "inidoneidade") {
      var j8 = maisAnos(ini, 2);
      var base = fim ? "Pela Lei 8.666, a reabilitação " : "Pela Lei 8.666, a declaração de inidoneidade não tem data para acabar: vale até a reabilitação, que ";
      var cond = " (art. 87, IV e §3º), mediante ressarcimento dos prejuízos à Administração.";
      if (j8 <= hoje) return { caso: "aberta", quando: j8, texto: base + "já pode ser requerida: os 2 anos da aplicação se completaram em " + br(j8) + cond };
      return { caso: "futura", quando: j8, texto: base + "pode ser requerida após 2 anos da aplicação, a partir de " + br(j8) + cond };
    }
    if (l === "10520") return { caso: "sem_regra", quando: null,
      texto: "A Lei 10.520 não traz regra própria de reabilitação; em regra, a restrição termina no fim do prazo. Vale analisar o caso." };
    if (l !== "14133") return l && l !== "13303" ? { caso: "lei_anterior", quando: null,
      texto: "Sanção aplicada com base em lei anterior à Lei 14.133. As regras de reabilitação são diferentes; vale analisar o caso." } : null;

    var j = maisAnos(ini, t === "impedimento" ? 1 : 3);
    if (fim && dias(j, fim) <= 30) return { caso: "sem_ganho", quando: j,
      texto: "Esta sanção termina em " + br(fim) + ", junto ou antes do prazo mínimo para pedir a reabilitação (" + br(j) +
             "): aqui, a restrição se encerra pelo fim do prazo." +
             (t === "impedimento" ? " Até lá, o ponto a examinar é o alcance: em regra, ela só vale perante o ente que a aplicou, " +
              "e a empresa pode disputar contratos dos demais." : "") };
    var ganho = fim ? Math.floor(dias(j > hoje ? j : hoje, fim) / 30) : 0;
    var antecipa = ganho >= 1 ? " Deferida, antecipa o retorno em até " + ganho + (ganho === 1 ? " mês." : " meses.") : "";
    if (j <= hoje) return { caso: "aberta", quando: j,
      texto: "A Lei 14.133 já permite pedir a reabilitação: o prazo mínimo se completou em " + br(j) + "." + antecipa + REQ };
    return { caso: "futura", quando: j,
      texto: "A Lei 14.133 permite pedir a reabilitação a partir de " + br(j) + "." + antecipa + REQ };
  }

  /** Posições (0–100) da linha do tempo de uma sanção; null quando não há datas para desenhar. */
  function linhaDoTempo(s, t, hoje) {
    var ini = data(s.i), fim = data(s.f), r = reabilitacao(s, t, hoje);
    if (!ini) return null;
    var termino = fim || (r && r.quando && (r.caso === "aberta" || r.caso === "futura") ? maisAnos(r.quando, 1) : null);
    if (!termino || termino <= ini) return null;
    var total = termino - ini;
    function pos(d) { return Math.max(0, Math.min(100, Math.round((d - ini) / total * 1000) / 10)); }
    var marca = r && r.quando && (r.caso === "aberta" || r.caso === "futura") && r.quando > ini && r.quando < termino ? pos(r.quando) : null;
    return { decorrido: pos(hoje), marca: marca, aberto: !fim };
  }

  function prazo(s, t, hoje) {
    var fim = data(s.f);
    if (fim) { var d = dias(hoje, fim); return br(fim) + (d > 1 ? " (faltam " + d + " dias)" : d === 1 ? " (falta 1 dia)" : " (termina hoje)"); }
    if (t === "inidoneidade" && lei(s.l) === "8666") return "Sem data final: vale até a reabilitação";
    return "Sem data final informada";
  }

  /**
   * Registros cuja data final já passou e que continuam no cadastro (campo "v" dos dados). O mesmo aviso
   * serve a todos: o fato é a data vencida sem baixa; se a sanção ainda produz efeitos, só o ato diz.
   * Devolve null ou {titulo, fato, pergunta, parecer, curto}, em texto puro.
   */
  function avisoBaixa(vencidas, temVigente) {
    var v = vencidas || [], ultima = null;
    if (!v.length) return null;
    v.forEach(function (s) { var f = data(s.f); if (f && (!ultima || f > ultima)) ultima = f; });
    var um = v.length === 1, quando = ultima ? br(ultima) : "";
    return {
      titulo: (temVigente ? "Além disso, há registro que o cadastro diz que acabou. E ele continua lá."
        : "O cadastro diz que acabou. O registro continua lá."),
      fato: (um ? "A data final desta sanção, segundo o próprio cadastro, foi " + quando + ". Mesmo assim, ela segue registrada."
        : "São " + v.length + " sanções com data final já vencida, segundo o próprio cadastro (a mais recente, em " + quando + "). Mesmo assim, elas seguem registradas.") +
        " A baixa cabe ao órgão que aplicou a sanção, e o registro permanece visível para quem consulta o CNPJ da sua empresa.",
      pergunta: um ? "É só uma baixa esquecida ou a sanção ainda produz efeitos?" : "São só baixas esquecidas ou alguma sanção ainda produz efeitos?",
      resposta: "A resposta está no ato punitivo e no processo, não no cadastro.",
      parecer: "O Parecer de Elegibilidade responde por escrito: se a sanção ainda vale, onde a empresa pode licitar e o que pedir, a qual órgão. " +
        "Com ele em mãos, orientamos a sua empresa no pedido de baixa ou conduzimos o pedido por você.",
      curto: "O Parecer de Elegibilidade responde isso por escrito, e o escritório orienta ou conduz o pedido de baixa."
    };
  }

  /** Link do WhatsApp para quem quer regularizar o registro. Sem as palavras do pedido de resultado: quem responde é o atendimento. */
  function linkBaixa(whats, cnpj) {
    return "https://wa.me/" + whats + "?text=" + encodeURIComponent("Olá! Quero regularizar o registro do CNPJ " + mascara(cnpj) + " que continua no CEIS.");
  }

  function veredito(lista, vencidas) {
    var ts = lista.map(function (s) { return tipo(s.c); });
    var baixa = lista.length ? null : avisoBaixa(vencidas, false);
    if (baixa) return { c: "n", t: baixa.titulo, d: baixa.fato };
    if (!lista.length) return { c: "g", t: "Nenhuma sanção vigente no CEIS, no CNEP ou na lista de inidôneos do TCU para este CNPJ.",
      d: "Isso não cobre outros cadastros, como o SICAF ou cadastros estaduais." };
    var inid = lista.filter(function (s) { return tipo(s.c) === "inidoneidade"; });
    if (inid.length && inid.every(function (s) { return lei(s.l) === "8443"; })) {
      var outras = ts.some(function (t) { return t === "impedimento" || t === "suspensao" || t === "judicial"; });
      return { c: "r", t: "Há declaração de inidoneidade do TCU vigente.",
        d: "Ela impede de licitar na Administração Pública Federal e, para o TCU, em licitações com recursos federais. Fora disso, em regra, não alcança estados e municípios." +
          (outras ? " Há também outras sanções que restringem licitações: veja o alcance de cada registro." : " Veja o prazo no registro.") };
    }
    if (ts.indexOf("inidoneidade") >= 0) return { c: "r", t: "Há declaração de inidoneidade vigente.",
      d: "Em regra, enquanto ela durar, a empresa não pode licitar nem contratar com a Administração Pública de nenhum ente." };
    if (ts.some(function (t) { return t === "impedimento" || t === "suspensao" || t === "judicial"; }))
      return { c: "y", t: "Há sanção vigente que restringe licitações.",
        d: "Na maior parte dos casos, a restrição vale perante quem aplicou a sanção, não perante toda a Administração. Veja o alcance de cada registro." };
    return { c: "y", t: "Há registro no CNEP, sem impedimento de licitar.",
      d: "Multas e acordos não impedem a participação por si sós, mas aparecem em análises de habilitação e de integridade." };
  }

  var PLURAL = { inidoneidade: ["declaração de inidoneidade", "declarações de inidoneidade"], impedimento: ["impedimento", "impedimentos"],
                 suspensao: ["suspensão", "suspensões"], judicial: ["proibição judicial", "proibições judiciais"] };
  /** "8 registros vigentes: 1 declaração de inidoneidade, 4 impedimentos, 1 suspensão, 2 no CNEP" */
  function resumo(lista) {
    if (lista.length < 2) return "";
    var n = {}, cnep = 0;
    lista.forEach(function (s) { var t = tipo(s.c); if (PLURAL[t]) n[t] = (n[t] || 0) + 1; else cnep++; });
    var partes = ["inidoneidade", "impedimento", "suspensao", "judicial"].filter(function (t) { return n[t]; })
      .map(function (t) { return n[t] + " " + PLURAL[t][n[t] > 1 ? 1 : 0]; });
    if (cnep) partes.push(cnep + (cnep > 1 ? " outros registros" : " outro registro"));
    return lista.length + " registros vigentes: " + partes.join(", ") + ".";
  }

  /** Destino do botão de contato. "#secao" fica na mesma página; em URL, o CNPJ entra antes do "#". */
  function linkContato(contato, cnpj) {
    if (contato.charAt(0) === "#") return contato;
    var i = contato.indexOf("#"), base = i >= 0 ? contato.slice(0, i) : contato, hash = i >= 0 ? contato.slice(i) : "";
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + "cnpj=" + cnpj + "&origem=consulta" + hash;
  }

  /** Pasta dos dados a partir do endereço do script (ignora ?ver= que o WordPress acrescenta). */
  function baseDeScript(src) {
    return String(src || "").split("?")[0].split("#")[0].replace(/[^/]*$/, "") + "dados/";
  }

  /** Data da primeira janela de reabilitação que ainda vai abrir, entre as sanções; null se não houver. */
  function proximaJanela(lista, hoje) {
    var menor = null;
    (lista || []).forEach(function (s) {
      var r = reabilitacao(s, tipo(s.c), hoje);
      if (r && r.caso === "futura" && r.quando && (!menor || r.quando < menor)) menor = r.quando;
    });
    return menor;
  }

  var RESTRITIVAS = ["impedimento", "inidoneidade", "suspensao", "judicial"];

  /**
   * O que vale avisar: a primeira janela de reabilitação que ainda abre ou, quando não há nenhuma,
   * o dia em que a última restrição se encerra. Devolve {quando, motivo} ou null.
   */
  function marcoDeAviso(lista, hoje) {
    var j = proximaJanela(lista, hoje);
    if (j) return { quando: j, motivo: "janela" };
    var fim = null, incompleto = false;
    (lista || []).forEach(function (s) {
      if (RESTRITIVAS.indexOf(tipo(s.c)) < 0) return;
      var f = data(s.f);
      if (!f) { incompleto = true; return; }
      if (!fim || f > fim) fim = f;
    });
    if (incompleto || !fim || fim <= hoje) return null;
    return { quando: fim, motivo: "fim" };
  }

  /**
   * Para onde o formulário de captura envia. Aceita duas formas em data-captura:
   * a chave do Web3Forms, ou a URL do endpoint do Contact Form 7 no próprio site
   * (…/wp-json/contact-form-7/v1/contact-forms/<id>/feedback).
   */
  function destinoCaptura(valor) {
    var v = String(valor || "").trim();
    if (!v) return null;
    if (/^https?:/i.test(v)) return { url: v, cf7: true };
    return { url: "https://api.web3forms.com/submit", chave: v, cf7: false };
  }

  /**
   * Backend próprio (data-api): recebe o formulário em <endereço>/captura, grava o lead e envia o
   * resultado na hora. Também é ele que responde, pelo WhatsApp, a quem pede o resultado por lá.
   */
  function destinoApi(valor) {
    var v = String(valor || "").trim().replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(v)) return null;
    return { url: v + "/captura", cf7: false, api: true };
  }

  /** Link que abre o WhatsApp com o pedido pronto. O backend lê o CNPJ da mensagem e responde com o resultado. */
  function linkWhatsResultado(whats, cnpj) {
    return "https://wa.me/" + whats + "?text=" + encodeURIComponent("Quero receber o resultado da consulta do CNPJ " + mascara(cnpj));
  }

  /** De onde partiu o envio, para separar lead de LP e lead do site. */
  function origem() {
    try { return location.hostname || "desconhecida"; } catch (e) { return "desconhecida"; }
  }

  /** Resposta de sucesso do Web3Forms ({success:true}) ou do Contact Form 7 ({status:"mail_sent"}). */
  function enviouOk(resposta) {
    var j = resposta || {};
    return j.success === true || j.status === "mail_sent";
  }

  /* Eventos que também vão ao Pixel da Meta, para formar público (ex.: quem consultou e tinha sanção).
     O fbq só existe se a página carrega o cookies.js com data-pixel, e ali fica em fila: nada sai do
     navegador sem o aceite dos cookies. Vai só o tipo de resultado ou o canal, nunca o CNPJ. */
  var PIXEL = {
    consulta_elegibilidade: ["trackCustom", "ConsultaCNPJ"],
    captura_consulta: ["track", "Lead"],
    clique_contato_consulta: ["track", "Contact"]
  };
  function evento(nomeEv, params) {
    var g = typeof window !== "undefined" ? window : globalThis;
    try { if (g.gtag) g.gtag("event", nomeEv, params || {}); } catch (e) {}
    try {
      var p = PIXEL[nomeEv];
      if (p && typeof g.fbq === "function") g.fbq(p[0], p[1], params || {});
    } catch (e) {}
  }

  var API = { evento: evento, listaDeCnpjs: listaDeCnpjs, destinoCaptura: destinoCaptura, destinoApi: destinoApi, linkWhatsResultado: linkWhatsResultado, enviouOk: enviouOk, origem: origem, baseDeScript: baseDeScript, proximaJanela: proximaJanela, marcoDeAviso: marcoDeAviso, avisoBaixa: avisoBaixa, linkBaixa: linkBaixa, cnpjValido: cnpjValido, mascara: mascara, moeda: moeda, frase: frase, tipo: tipo, leis: leis, lei: lei,
              leiLicitacao: leiLicitacao, nome: nome, alcance: alcance, excesso: excesso, reabilitacao: reabilitacao,
              linhaDoTempo: linhaDoTempo, prazo: prazo, linkContato: linkContato, veredito: veredito, resumo: resumo, data: data };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (typeof document === "undefined") return;

  /* ------------------------------------------------------------------ tela */

  var SCRIPT = document.currentScript;          /* precisa ser lido aqui, no topo */

  /* Turnstile (Cloudflare): prova, sem pedir nada à pessoa na maioria dos casos, que há um navegador de
     verdade enviando o formulário. O script é carregado uma vez, só quando o formulário aparece. */
  var tsFila = null;
  function tsCarregar() {
    if (tsFila) return tsFila;
    tsFila = new Promise(function (ok) {
      if (window.turnstile) return ok(window.turnstile);
      window.__rcTurnstile = function () { ok(window.turnstile); };
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__rcTurnstile";
      s.async = true; s.defer = true;
      s.onerror = function () { ok(null); };          /* bloqueado ou fora do ar: segue sem ele */
      document.head.appendChild(s);
    });
    return tsFila;
  }
  function turnstile(caixa, chave) {
    var id = null, api = null;
    tsCarregar().then(function (t) {
      if (!t) return;
      try { api = t; id = t.render(caixa, { sitekey: chave, action: "captura", language: "pt-br", appearance: "interaction-only", size: "flexible" }); }
      catch (e) { api = null; }
    });
    function ler() { try { return api && id != null ? (api.getResponse(id) || "") : ""; } catch (e) { return ""; } }
    return {
      /* espera o código por até 8 segundos; devolve "" se ele não vier */
      codigo: function () {
        return new Promise(function (ok) {
          var n = 0;
          (function olhar() { var c = ler(); if (c || ++n > 32) return ok(c); setTimeout(olhar, 250); })();
        });
      },
      /* cada código vale para um único envio */
      renovar: function () { try { if (api && id != null) api.reset(id); } catch (e) {} }
    };
  }
  var PADRAO = "https://danielsouza-adv.github.io/rise-consulta/dados/";

  /* Onde buscar os dados. Construtores de página e otimizadores às vezes reinjetam o script,
     e nesse caso document.currentScript é nulo: daí os três caminhos. data-dados tem a palavra final. */
  function baseDados(raiz) {
    var d = raiz && raiz.getAttribute("data-dados");
    if (d) return d.replace(/\/?$/, "/");
    var s = SCRIPT && SCRIPT.src ? SCRIPT : null;
    if (!s) {
      var t = document.querySelectorAll('script[src*="consulta-rise"]');
      s = t.length ? t[t.length - 1] : null;
    }
    return s && s.src ? baseDeScript(s.src) : PADRAO;
  }
  var FONTE = "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&display=swap";

  var CSS = [
    /* tinta, papel e ouro: as mesmas três matérias de um documento oficial */
    ".rc{--rc-ink:#000;--rc-ink2:#1a1a1a;--rc-gold:#c8a96e;--rc-goldtx:#7a5c1e;--rc-paper:#fff;--rc-wash:#f7f4ee;--rc-line:#e2dccd;",
    "--rc-tx:#1a2b3c;--rc-mut:#5b6b78;--rc-red:#8f2a2a;--rc-redbg:#fbf1f0;--rc-yel:#7a5200;--rc-yelbg:#fff8e8;--rc-grn:#1d6341;--rc-grnbg:#eef7f1;",
    "--rc-serif:'Playfair Display','Iowan Old Style','Palatino Linotype',Georgia,serif;",
    "all:revert;display:block;box-sizing:border-box;max-width:var(--rc-max,780px);margin:32px auto;font-family:var(--rc-font,inherit);font-size:var(--rc-size,16px);line-height:1.55;color:var(--rc-tx);",
    /* Muitos sites usam serifada de título no corpo, com algarismos antigos: CNPJ e datas ficam
       difíceis de ler. Dentro da consulta, número é sempre de altura uniforme. */
    "font-variant-numeric:lining-nums tabular-nums;font-feature-settings:'lnum' 1,'tnum' 1;",
    "background:var(--rc-paper);border:1px solid var(--rc-line);border-radius:6px;overflow:hidden;box-shadow:0 30px 60px -38px rgba(0,0,0,.55);text-align:left}",
    ".rc *,.rc *::before,.rc *::after{box-sizing:border-box}",
    ".rc :where(p,h3,h4,dl,dd,dt){margin:0;padding:0}",

    /* cabeçalho */
    ".rc-topo{background:var(--rc-ink);color:#fff;padding:30px 32px 28px;border-bottom:3px solid var(--rc-gold)}",
    ".rc h3.rc-tit{font-family:var(--rc-serif);font-weight:600;font-size:1.688em;line-height:1.2;color:#fff}",
    ".rc-topo .rc-sub{color:#c9c9c9;font-size:0.938em;margin-top:8px}",
    ".rc-selo{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:16px;font-size:0.7em;letter-spacing:.09em;text-transform:uppercase;color:var(--rc-gold)}",
    ".rc-selo span{white-space:nowrap}",
    ".rc-form{display:flex;gap:10px;margin-top:22px;flex-wrap:wrap}",
    ".rc-form input{flex:1 1 250px;min-width:0;font:inherit;font-size:1.125em;letter-spacing:.02em;font-variant-numeric:tabular-nums;color:var(--rc-ink);",
    "background:#fff;border:1px solid transparent;border-radius:4px;padding:13px 15px;margin:0;height:auto;box-shadow:none}",
    ".rc-form input::placeholder{color:#9aa5b5}",
    ".rc-btn{font:inherit;font-size:1em;font-weight:600;line-height:1.2;padding:14px 24px;border-radius:4px;border:1px solid var(--rc-gold);background:var(--rc-gold);",
    "color:var(--rc-ink);cursor:pointer;text-decoration:none;display:inline-block;text-align:center;transition:background .15s,border-color .15s}",
    ".rc-btn:hover{background:#e8cc7a;border-color:#e8cc7a;color:var(--rc-ink)}",
    ".rc-btn.rc-sec{background:transparent;color:#fff;border-color:rgba(255,255,255,.45)}.rc-btn.rc-sec:hover{border-color:#fff;background:transparent;color:#fff}",
    ".rc-form input:focus-visible,.rc-btn:focus-visible,.rc summary:focus-visible{outline:2px solid var(--rc-gold);outline-offset:2px}",
    ".rc-msg{color:#ffd9d4;font-size:0.938em;margin-top:10px;min-height:0}.rc-msg:empty{display:none}",

    /* resultado */
    ".rc-res:empty{display:none}.rc-res{padding:28px 32px 4px}",
    ".rc-carga{color:var(--rc-mut)}",
    ".rc-ver{padding:16px 18px;border-left:4px solid;border-radius:0 4px 4px 0}",
    ".rc-ver.r{background:var(--rc-redbg);border-color:var(--rc-red)}.rc-ver.y{background:var(--rc-yelbg);border-color:#c08a12}.rc-ver.g{background:var(--rc-grnbg);border-color:var(--rc-grn)}",
    ".rc-ver.n{background:var(--rc-wash);border-color:var(--rc-gold)}.rc-ver.n strong{color:var(--rc-ink)}",
    ".rc-ver strong{display:block;font-family:var(--rc-serif);font-weight:600;font-size:1.25em;line-height:1.3}",
    ".rc-ver.r strong{color:var(--rc-red)}.rc-ver.y strong{color:var(--rc-yel)}.rc-ver.g strong{color:var(--rc-grn)}",
    ".rc-ver span{display:block;margin-top:4px;font-size:0.938em;max-width:82ch}",
    ".rc-emp{margin-top:24px;padding-bottom:16px;border-bottom:1px solid var(--rc-ink)}",
    ".rc-emp b{display:block;font-family:var(--rc-serif);font-weight:600;font-size:1.375em;line-height:1.25;color:var(--rc-ink)}",
    ".rc-emp span{display:block;color:var(--rc-mut);font-size:0.938em;font-variant-numeric:tabular-nums;margin-top:2px}",
    ".rc-emp em{display:block;font-style:normal;font-size:0.938em;margin-top:10px}",

    /* cada registro é uma entrada de um extrato, não um cartão */
    ".rc-reg{padding:22px 0;border-bottom:1px solid var(--rc-line)}",
    ".rc-cab{display:flex;justify-content:space-between;align-items:baseline;gap:12px}",
    ".rc h4.rc-nome{font-family:var(--rc-serif);font-weight:600;font-size:1.125em;line-height:1.3;color:var(--rc-ink)}",
    ".rc-base{flex:none;font-size:0.812em;color:var(--rc-mut);border:1px solid var(--rc-line);border-radius:3px;padding:1px 7px}",
    ".rc-dl{display:grid;grid-template-columns:150px 1fr;gap:6px 16px;margin-top:12px;font-size:0.938em}",
    ".rc-dl dt{color:var(--rc-mut)}",
    ".rc-dl dd{max-width:74ch}",

    /* linha do tempo: decorrido em tinta, janela de reabilitação em ouro */
    ".rc-lt{margin-top:18px}",
    ".rc-lt-m{position:relative;height:20px;font-size:0.812em;color:var(--rc-goldtx);font-weight:600}",
    ".rc-lt-m span{position:absolute;bottom:2px;white-space:nowrap;transform:translateX(-50%)}",
    ".rc-lt-m span.e{transform:none}.rc-lt-m span.d{transform:translateX(-100%)}",
    ".rc-lt-t{position:relative;height:6px;background:#e6e0d2;border-radius:3px}",
    ".rc-lt-t.a{border-radius:3px 0 0 3px;background:linear-gradient(90deg,#e6e0d2 70%,rgba(230,224,210,0))}",
    ".rc-lt-t i{position:absolute;left:0;top:0;bottom:0;background:var(--rc-ink2);border-radius:3px}",
    ".rc-lt-t b{position:absolute;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;background:var(--rc-gold);border:2px solid #fff;transform:rotate(45deg)}",
    ".rc-lt-d{display:flex;justify-content:space-between;font-size:0.812em;color:var(--rc-mut);margin-top:6px;font-variant-numeric:tabular-nums}",

    ".rc-nota{margin-top:14px;padding:12px 14px;background:var(--rc-wash);border-left:3px solid var(--rc-gold);font-size:0.938em;max-width:88ch}",
    ".rc-nota.s{border-left-color:#bdb49f}",
    ".rc-alerta{margin-top:10px;padding:12px 14px;background:var(--rc-yelbg);border-left:3px solid #c08a12;font-size:0.938em}",
    ".rc-alerta b{color:var(--rc-yel)}",
    ".rc details{margin-top:12px;font-size:0.875em}",
    ".rc summary{cursor:pointer;color:var(--rc-goldtx);font-weight:600;width:fit-content}",
    ".rc details p{margin-top:8px;color:var(--rc-mut);line-height:1.6}",

    /* chamada */
    ".rc-cta{margin:26px -32px 0;padding:26px 32px;background:var(--rc-ink);color:#fff;display:flex;gap:14px 20px;flex-wrap:wrap;align-items:center}",
    ".rc-cta p{flex:1 1 280px;font-family:var(--rc-serif);font-weight:600;font-size:1.188em;line-height:1.35;color:#fff}",
    ".rc-cta .rc-acoes{display:flex;gap:10px;flex-wrap:wrap}",
    /* data final vencida e registro sem baixa */
    ".rc-baixa{margin-top:24px;padding:24px;border:1px solid var(--rc-gold);border-top:3px solid var(--rc-gold);background:#fff}",
    ".rc-baixa > strong{display:block;font-family:var(--rc-serif);font-weight:600;font-size:1.25em;line-height:1.3;color:var(--rc-ink)}",
    ".rc-baixa > p{margin-top:10px;max-width:82ch}",
    ".rc-baixa ul{list-style:none;margin:14px 0 0;padding:0;border-top:1px solid var(--rc-line)}",
    ".rc-baixa li{padding:10px 0;border-bottom:1px solid var(--rc-line);font-size:0.938em}",
    ".rc-baixa ul:first-child{margin-top:0;border-top:0}.rc-baixa ul:first-child li:first-child{padding-top:0}",
    ".rc-baixa b{font-family:var(--rc-serif);font-weight:600;color:var(--rc-ink);word-spacing:normal}.rc-baixa li span{display:block;color:var(--rc-mut)}",
    ".rc-baixa .rc-acoes{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}",
    /* captura: aparece depois do resultado, em tom de papel, para não competir com a chamada */
    ".rc-cap{margin-top:22px;padding:22px 24px;background:var(--rc-wash);border-top:3px solid var(--rc-gold)}",
    ".rc-cap strong{display:block;font-family:var(--rc-serif);font-weight:600;font-size:1.188em;color:var(--rc-ink);line-height:1.3}",
    ".rc-cap > p{margin-top:5px;font-size:0.938em;color:var(--rc-mut)}",
    ".rc-cap-campos{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}",
    ".rc-cap-campos input{grid-column:span 1}.rc-cap-campos input:first-child{grid-column:1/-1}",
    ".rc-cap input[type=text],.rc-cap input[type=email]{width:100%;font:inherit;font-size:1em;color:var(--rc-tx);",
    "background:#fff;border:1px solid var(--rc-line);border-radius:4px;padding:11px 13px;margin:0}",
    ".rc-cap input::placeholder{color:#9aa5b5}",
    ".rc-check{display:flex;gap:9px;align-items:flex-start;margin-top:12px;font-size:0.938em;line-height:1.45;cursor:pointer}",
    ".rc-check input{margin:3px 0 0;flex:none;width:16px;height:16px;accent-color:var(--rc-goldtx)}",
    ".rc-cap button{margin-top:16px}",
    ".rc-cap .rc-ts{margin-top:14px}.rc-cap .rc-ts:empty{margin-top:0}.rc-cap-leg a{color:inherit;text-decoration:underline}",
    ".rc-cap .rc-cap-whats{margin-top:14px}.rc-cap > p.rc-cap-ou{margin-top:18px}",
    ".rc-cap > p.rc-cap-leg{margin-top:12px;font-size:0.75em;line-height:1.5;color:var(--rc-mut)}",
    ".rc-cap .rc-msg{color:var(--rc-red);margin-top:10px;font-size:0.938em}",
    ".rc-mon .rc-cap-campos input{grid-column:span 1}",
    ".rc .rc-mon-rotulo{display:block;margin-top:16px;font-size:0.813em;letter-spacing:.06em;text-transform:uppercase;color:var(--rc-mut)}",
    ".rc .rc-mon-rotulo span{text-transform:none;letter-spacing:0;font-style:italic}",
    ".rc-mon textarea{width:100%;margin-top:7px;font:inherit;font-size:1em;line-height:1.6;color:var(--rc-tx);",
    "background:#fff;border:1px solid var(--rc-ln);border-radius:0;padding:11px 13px;resize:vertical}",
    ".rc-mon textarea:focus{outline:none;border-color:var(--rc-gold)}",
    ".rc-cap-ok{font-size:1em;color:var(--rc-grn)}",
    ".rc-cap-ok b{display:block;font-family:var(--rc-serif);font-size:1.188em;margin-bottom:4px}",
    /* Monitor pago: filete dourado e fundo branco, para não disputar com a chamada preta nem com o formulário */
    ".rc-moni{margin:22px 0;padding:22px 24px;border:1px solid var(--rc-gold);border-left-width:3px;background:#fff}",
    ".rc-moni .rc-moni-olho{font-size:0.875em;font-weight:600;color:var(--rc-goldtx)}",
    ".rc-moni strong{display:block;margin-top:4px;font-family:var(--rc-serif);font-weight:600;font-size:1.25em;line-height:1.3;color:var(--rc-ink)}",
    ".rc-moni > p{margin-top:8px;max-width:72ch}.rc-moni .rc-btn{margin-top:16px}",
    ".rc-aviso{padding:14px 32px 18px;font-size:0.7em;line-height:1.5;color:var(--rc-mut);opacity:.8}",

    "@media (max-width:560px){.rc{margin:20px auto}.rc-topo{padding:24px 20px 22px}.rc h3.rc-tit{font-size:1.438em}.rc-res{padding:22px 20px 4px}",
    ".rc-cap{padding:20px}.rc-cap-campos{grid-template-columns:1fr}",
    ".rc-dl{grid-template-columns:1fr;gap:2px}.rc-dl dt{margin-top:8px;font-size:0.812em}.rc-cta{margin:22px -20px 0;padding:22px 20px}.rc-aviso{padding:16px 20px 20px}",
    ".rc-btn{flex:1 1 auto}.rc-cta .rc-acoes{width:100%}.rc-baixa{padding:20px}}",
    "@media (prefers-reduced-motion:reduce){.rc-btn{transition:none}}",

    /* Blindagem: temas de site (Elementor e afins) estilizam button e input por conta própria.
       Estas regras repetem o essencial com especificidade maior, para vencer sem !important. */
    ".rc .rc-btn{font-family:inherit;font-size:1em;font-weight:600;line-height:1.2;padding:14px 24px;",
    "background:var(--rc-gold);color:var(--rc-ink);border:1px solid var(--rc-gold);border-radius:4px;",
    "box-shadow:none;text-transform:none;letter-spacing:normal;text-decoration:none;width:auto;min-width:0;height:auto;opacity:1}",
    ".rc .rc-btn:hover{background:#e8cc7a;border-color:#e8cc7a;color:var(--rc-ink)}",
    ".rc .rc-btn.rc-sec{background:transparent;color:#fff;border-color:rgba(255,255,255,.45)}",
    ".rc .rc-btn.rc-sec:hover{background:transparent;color:#fff;border-color:#fff}",
    ".rc .rc-baixa .rc-btn.rc-sec,.rc .rc-baixa .rc-btn.rc-sec:hover{background:transparent;color:var(--rc-ink);border-color:var(--rc-ink)}",
    ".rc .rc-form input{font-family:inherit;font-size:1.125em;background:#fff;color:var(--rc-ink);",
    "border:1px solid transparent;border-radius:4px;box-shadow:none;height:auto;line-height:normal;margin:0}",
    ".rc .rc-aviso a,.rc .rc-nota a,.rc .rc-alerta a{color:var(--rc-goldtx)}",
    ".rc .rc-cap input[type=text],.rc .rc-cap input[type=email]{font-family:inherit;font-size:1em;background:#fff;",
    "color:var(--rc-tx);border:1px solid var(--rc-line);border-radius:4px;box-shadow:none;height:auto;line-height:normal;margin:0;width:100%}",
    ".rc .rc-check input[type=checkbox]{width:16px;height:16px;margin:3px 0 0;opacity:1;position:static;appearance:auto;-webkit-appearance:checkbox}"
  ].join("");

  function htmlLinha(lt, s, r) {
    if (!lt) return "";
    var rot = "";
    if (lt.marca != null) {
      var cls = lt.marca < 35 ? "e" : lt.marca > 60 ? "d" : "";
      rot = '<span class="' + cls + '" style="left:' + lt.marca + '%">Reabilitação possível em ' + esc(br(r.quando)) + '</span>';
    }
    return '<div class="rc-lt" aria-hidden="true"><div class="rc-lt-m">' + rot + '</div>' +
      '<div class="rc-lt-t' + (lt.aberto ? " a" : "") + '"><i style="width:' + lt.decorrido + '%"></i>' +
      (lt.marca != null ? '<b style="left:' + lt.marca + '%"></b>' : "") + '</div>' +
      '<div class="rc-lt-d"><span>Início ' + esc(br(data(s.i))) + '</span><span>' +
      (lt.aberto ? "Sem data final" : "Fim " + esc(br(data(s.f)))) + '</span></div></div>';
  }

  function htmlRegistro(s, hoje) {
    var t = tipo(s.c), r = reabilitacao(s, t, hoje), ex = excesso(s, t), multa = moeda(s.m);
    var h = '<div class="rc-reg"><div class="rc-cab"><h4 class="rc-nome">' + esc(nome(s, t)) + '</h4><span class="rc-base">' + esc(s.b) + '</span></div>' +
      '<dl class="rc-dl"><dt>Órgão sancionador</dt><dd>' + esc(s.o) + (s.u ? " (" + esc(s.u) + ")" : "") + '</dd>' +
      (s.e ? '<dt>Esfera</dt><dd>' + esc(s.e.charAt(0) + s.e.slice(1).toLowerCase()) + '</dd>' : "") +
      '<dt>Alcance</dt><dd>' + esc(alcance(s, t)) + '</dd>' +
      '<dt>Vigência</dt><dd>' + esc(prazo(s, t, hoje)) + '</dd>' +
      (multa ? '<dt>Valor da multa</dt><dd>R$ ' + esc(multa) + '</dd>' : "") +
      (s.n ? '<dt>Processo</dt><dd>' + esc(s.n) + '</dd>' : "") + '</dl>' +
      htmlLinha(linhaDoTempo(s, t, hoje), s, r);
    if (r) h += '<p class="rc-nota' + (r.caso === "aberta" || r.caso === "futura" ? "" : " s") + '">' + esc(r.texto) + '</p>';
    if (ex) h += '<p class="rc-alerta"><b>Prazo acima do previsto em lei.</b> O registro indica cerca de ' + String(ex.anos).replace(".", ",") +
      ' anos, e a ' + esc(ex.lei) + ' admite no máximo ' + ex.max + ' para esta sanção. Pode ser erro de cadastro ou excesso do ato: vale conferir a decisão.</p>';
    if (s.l) h += '<details><summary>Fundamento legal registrado</summary><p>' + esc(frase(s.l)) + '</p></details>';
    return h + '</div>';
  }

  /* Um aviso só para todos os registros vencidos. Com sanção vigente, vem depois dela e traz o próprio título. */
  function htmlBaixa(vencidas, temVigente, links) {
    var a = avisoBaixa(vencidas, temVigente);
    if (!a) return "";
    return '<div class="rc-baixa">' + (temVigente ? '<strong>' + esc(a.titulo) + '</strong><p>' + esc(a.fato) + '</p>' : "") +
      '<ul>' + vencidas.map(function (s) {
        return '<li><b>' + esc(nome(s, tipo(s.c))) + '</b> · data final ' + esc(br(data(s.f))) + '<span>' + esc(s.o) + (s.u ? " (" + esc(s.u) + ")" : "") +
          (s.n ? " · processo " + esc(s.n) : "") + '</span></li>';
      }).join("") + '</ul>' +
      '<p><b>' + esc(a.pergunta) + '</b> ' + esc(a.resposta) + '</p><p>' + esc(a.parecer) + '</p>' +
      '<div class="rc-acoes"><a class="rc-btn" data-baixa="' + (links.whats ? "whatsapp" : "contato") + '" href="' + esc(links.whats || links.contato) + '"' +
      (links.whats ? ' target="_blank" rel="noopener"' : "") + '>Quero regularizar meu registro</a>' +
      '<a class="rc-btn rc-sec" data-baixa="parecer" href="' + esc(links.parecer) + '">Conhecer o parecer</a></div></div>';
  }

  function montar(raiz) {
    var contato = raiz.getAttribute("data-contato") || "https://rise.dssouza.com/";
    var parecer = raiz.getAttribute("data-parecer") || contato;       /* destino de "Conhecer o parecer" */
    var whats = digitos(raiz.getAttribute("data-whatsapp"));
    var titulo = raiz.getAttribute("data-titulo") || "Consulta de elegibilidade para licitações";
    var captura = destinoCaptura(raiz.getAttribute("data-captura"));  /* nulo = sem formulário de captura */
    var reserva = destinoCaptura(raiz.getAttribute("data-captura-reserva"));  /* tentado se o primeiro falhar */
    var chaveTs = String(raiz.getAttribute("data-turnstile") || "").trim();   /* chave do site no Turnstile (só vale com data-api) */
    var politica = raiz.getAttribute("data-privacidade") || "https://danielssouza.com/politica-de-privacidade/";
    var api = destinoApi(raiz.getAttribute("data-api"));              /* backend próprio: tem a vez antes dos outros dois */
    var temForm = !!(api || captura);
    var whatsRes = !!(api && whats);                                  /* resultado na hora pelo WhatsApp: só com o backend */
    if (!document.getElementById("rc-css")) {
      var st = document.createElement("style"); st.id = "rc-css"; st.textContent = CSS; document.head.appendChild(st);
      if (raiz.getAttribute("data-fontes") !== "nao") {
        var lk = document.createElement("link"); lk.rel = "stylesheet"; lk.href = FONTE; document.head.appendChild(lk);
      }
    }
    raiz.className += " rc";
    raiz.innerHTML =
      '<div class="rc-topo"><h3 class="rc-tit">' + esc(titulo) + '</h3>' +
      '<p class="rc-sub">Digite o CNPJ para ver se há sanção vigente no CEIS, no CNEP ou na lista de inidôneos do TCU, onde ela impede de licitar e quando a reabilitação pode ser pedida.</p>' +
      '<p class="rc-selo"><span>Gratuita</span><span>Sem cadastro</span><span>Você consulta sem se identificar</span></p>' +
      '<form class="rc-form" novalidate>' +
      '<input id="rc-cnpj" inputmode="numeric" autocomplete="off" placeholder="00.000.000/0000-00" maxlength="18" aria-label="CNPJ da empresa">' +
      '<button class="rc-btn" type="submit">Consultar</button></form>' +
      '<div class="rc-msg" role="alert" aria-live="polite"></div></div>' +
      '<div class="rc-res" aria-live="polite"></div>' +
      '<p class="rc-aviso">Dados públicos do Portal da Transparência (CEIS e CNEP) e do TCU (licitantes inidôneos)<span class="rc-atual"></span>. ' +
      'Não registramos qual CNPJ foi consultado: ' + (whatsRes
        ? 'ele só sai desta página se você pedir o resultado pelo WhatsApp, pedir por e-mail ou ativar o monitoramento.'
        : temForm ? 'ele só sai desta página se você pedir o resultado por e-mail ou ativar o monitoramento.'
        : 'o CNPJ digitado não é enviado nem armazenado.') +
      ' As informações têm caráter informativo e não substituem a leitura do ato punitivo nem a análise jurídica do caso.</p>';
    var input = raiz.querySelector("input"), msg = raiz.querySelector(".rc-msg"), res = raiz.querySelector(".rc-res");
    var base = baseDados(raiz), cache = {};

    fetch(base + "meta.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (m) {
      var d = data((m.data_base || m.data_referencia || "").slice(0, 10));
      if (d) raiz.querySelector(".rc-atual").textContent = ", base de " + br(d);
    }).catch(function () {});

    input.addEventListener("input", function () { input.value = mascara(input.value); });
    raiz.querySelector("form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var c = digitos(input.value);
      msg.textContent = ""; res.innerHTML = "";
      if (!cnpjValido(c)) { msg.textContent = "Este CNPJ não é válido. Confira os 14 dígitos."; return; }
      res.innerHTML = '<p class="rc-carga">Consultando…</p>';
      var pref = c.slice(0, 2);
      var url = base + pref + ".json";
      var p = cache[pref] || (cache[pref] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status); return r.json();
      }));
      p.then(function (dados) { mostrar(c, dados[c]); }).catch(function (e) {
        delete cache[pref]; res.innerHTML = "";
        msg.textContent = "Não consegui alcançar a base de dados. Tente de novo em instantes.";
        if (window.console) console.error("[consulta-rise] falhou ao buscar " + url, e);
      });
    });

    /* Oferta do Monitor pago, em todo resultado e sempre por último: com sanção, o caminho principal é a análise do caso */
    function htmlMonitor(limpo) {
      return '<div class="rc-moni"><p class="rc-moni-olho">Monitor de Elegibilidade</p><strong>' +
        (limpo ? 'A sua empresa conferida todos os dias, com relatório assinado por advogado.' : 'Saiba da próxima mudança quando ela aparecer na base pública.') + '</strong>' +
        '<p>' + (limpo ? 'Além do CEIS, do CNEP e do TCU, conferimos a situação na Receita Federal e as publicações do Diário Oficial do DF que citam o CNPJ.'
          : 'Conferimos o CNPJ todos os dias no CEIS, no CNEP, no TCU, na Receita Federal e no Diário Oficial do DF: registro novo, data que muda, baixa que sai.') +
        ' Todo mês, você recebe um relatório assinado.</p>' +
        '<p class="rc-moni-preco">A partir de <b>R$ 147 por mês</b>, para 1 CNPJ. Planos para filiais e grupos.</p>' +
        '<a class="rc-btn rc-moni-link" href="' + MONITOR + '" target="_blank" rel="noopener">Conhecer o Monitor</a></div>';
    }

    function mostrar(c, emp) {
      var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      var lista = emp ? emp.s : [], vencidas = (emp && emp.v) || [];
      var v = veredito(lista, vencidas), rs = resumo(lista);
      evento("consulta_elegibilidade", { resultado: lista.length ? "com_sancao" : vencidas.length ? "sem_baixa" : "sem_sancao" });
      if (vencidas.length) evento("aviso_baixa_exibido", { vigente: lista.length ? 1 : 0 });
      var h = '<div class="rc-ver ' + v.c + '"><strong>' + esc(v.t) + '</strong><span>' + esc(v.d) + '</span></div>';
      if (emp) h += '<div class="rc-emp"><b>' + esc(emp.n) + '</b><span>CNPJ ' + esc(mascara(c)) + '</span>' + (rs ? '<em>' + esc(rs) + '</em>' : "") + '</div>';
      lista.forEach(function (s) { h += htmlRegistro(s, hoje); });
      h += htmlBaixa(vencidas, lista.length > 0, { whats: whats ? linkBaixa(whats, c) : "", contato: linkContato(contato, c), parecer: linkContato(parecer, c) });
      if (lista.length) {
        var url = linkContato(contato, c);
        h += '<div class="rc-cta"><p>O que estes registros significam para os seus contratos, e qual o caminho para voltar a licitar.</p>' +
          '<div class="rc-acoes"><a class="rc-btn rc-cta-link" href="' + esc(url) + '">Pedir análise do caso</a>' +
          (whats ? '<a class="rc-btn rc-sec rc-cta-whats" target="_blank" rel="noopener" href="https://wa.me/' + whats +
            '?text=' + encodeURIComponent("Olá! Fiz a consulta de elegibilidade do CNPJ " + mascara(c) + " e gostaria de entender minhas opções.") + '">WhatsApp</a>' : "") +
          '</div></div>';
      }
      var marco = marcoDeAviso(lista, hoje);
      var semSancao = !lista.length && !vencidas.length;

      /*
       * Quem consulta e não tem sanção é a maioria, e até aqui saía da página
       * sem nada. O monitoramento é a oferta honesta para esse caso: o
       * resultado vale para hoje, a consulta é por CNPJ (sócio sancionado é
       * registrado por CPF e não aparece), e o registro costuma entrar no
       * cadastro antes de a empresa saber.
       */
      /* só com o backend próprio: os destinos de reserva recebem o e-mail, mas não gravam nem conferem nada */
      if (api && semSancao) {
        h += '<form class="rc-cap rc-mon"><strong>Este resultado vale para hoje.</strong>' +
          '<p>Uma sanção nova pode ser registrada a qualquer momento, e quem contrata com a empresa nem sempre ' +
          'fica sabendo. Esta consulta também é por CNPJ: sócio ou administrador ' +
          'sancionado é registrado por CPF e não aparece aqui.</p>' +
          '<p class="rc-cap-ou">Acompanhe 1 CNPJ de graça. Se ele entrar no CEIS, no CNEP ou na lista de inidôneos do TCU, avisamos por e-mail.</p>' +
          '<div class="rc-cap-campos">' +
          '<input type="text" name="nome" placeholder="Seu nome" autocomplete="name" required>' +
          '<input type="email" name="email" placeholder="E-mail" autocomplete="email" required></div>' +
          '<label class="rc-mon-rotulo" for="rc-mon-lista">CNPJ para acompanhar</label>' +
          '<textarea id="rc-mon-lista" name="monitorar" rows="1" spellcheck="false">' + esc(mascara(c)) + '</textarea>' +
          '<label class="rc-check"><input type="checkbox" name="conteudo">' +
          '<span>Quero receber conteúdos sobre licitações e reabilitação.</span></label>' +
          (api && chaveTs ? '<div class="rc-ts"></div>' : "") +
          '<button class="rc-btn" type="submit">Ativar o monitoramento</button>' +
          '<p class="rc-cap-leg">Gratuito. Usamos seu e-mail para esses avisos, para um resumo mensal, que pode apresentar ' +
          'serviços do escritório, e para o que você marcar acima, conforme a nossa <a href="' + esc(politica) + '" target="_blank" rel="noopener">Política de ' +
          'Privacidade</a>. Você cancela quando quiser.</p>' +
          '<p class="rc-msg" role="alert"></p></form>';
      } else if (temForm && (lista.length || vencidas.length)) {
        h += '<form class="rc-cap"><strong>' + (whatsRes ? 'Receba este resultado' : 'Receba este resultado por e-mail') + '</strong>' +
          (whatsRes
            ? '<p>No WhatsApp, o resumo das sanções e as datas chegam na hora, para você guardar ou mostrar ao seu contador.</p>' +
              '<a class="rc-btn rc-cap-whats" target="_blank" rel="noopener" href="' + esc(linkWhatsResultado(whats, c)) + '">Receber no WhatsApp</a>' +
              '<p class="rc-cap-ou">Ou, se preferir, por e-mail:</p>'
            : '<p>Enviamos ' + (api ? 'agora o resumo das sanções e as datas' : 'o resumo das sanções e as datas em até 24 horas úteis') +
              ', para você guardar ou mostrar ao seu contador.</p>') +
          '<div class="rc-cap-campos">' +
          '<input type="text" name="nome" placeholder="Seu nome" autocomplete="name" required>' +
          '<input type="email" name="email" placeholder="E-mail" autocomplete="email" required>' +
          '<input type="text" name="whatsapp" placeholder="WhatsApp (opcional)" autocomplete="tel"></div>' +
          (marco ? '<label class="rc-check"><input type="checkbox" name="avisar" checked><span>Quero ser avisado quando ' +
            (marco.motivo === "janela" ? "a janela de reabilitação abrir" : "a última sanção terminar") +
            ', em ' + esc(br(marco.quando)) + '.</span></label>' : "") +
          '<label class="rc-check"><input type="checkbox" name="conteudo">' +
          '<span>Quero receber conteúdos sobre licitações e reabilitação.</span></label>' +
          (api && chaveTs ? '<div class="rc-ts"></div>' : "") +
          '<button class="rc-btn" type="submit">Enviar para o meu e-mail</button>' +
          '<p class="rc-cap-leg">Usamos seus dados para este envio e para o que você marcar acima, conforme a nossa ' +
          '<a href="' + esc(politica) + '" target="_blank" rel="noopener">Política de Privacidade</a>. ' +
          'Você pode pedir a exclusão quando quiser.</p>' +
          '<p class="rc-msg" role="alert"></p></form>';
      }
      h += htmlMonitor(semSancao);
      res.innerHTML = h;
      var form = res.querySelector(".rc-cap");
      var ts = form && form.querySelector(".rc-ts") ? turnstile(form.querySelector(".rc-ts"), chaveTs) : null;
      if (form) form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var bt = form.querySelector("button"), erro = form.querySelector(".rc-msg"), antes = bt.textContent;
        bt.disabled = true; bt.textContent = "Enviando…"; erro.textContent = "";
        var avisar = marco && form.avisar && form.avisar.checked;
        var monitorados = null;
        if (form.monitorar) {
          monitorados = listaDeCnpjs(form.monitorar.value);
          if (monitorados.invalidos.length) {
            erro.textContent = "Confira " + (monitorados.invalidos.length > 1 ? "estes CNPJs" : "este CNPJ") +
              ": " + monitorados.invalidos.join(", ");
            bt.disabled = false; bt.textContent = antes; return;
          }
          if (!monitorados.validos.length) {
            erro.textContent = "Informe ao menos um CNPJ para acompanhar.";
            bt.disabled = false; bt.textContent = antes; return;
          }
          if (monitorados.validos.length > MAX_MONITORADOS) {
            erro.textContent = ACIMA_DO_TETO;
            bt.disabled = false; bt.textContent = antes; return;
          }
        }

        var campos = {
          nome: form.nome.value,
          email: form.email.value,
          whatsapp: form.whatsapp ? form.whatsapp.value : "",       /* o monitoramento não pede WhatsApp: o aviso é só por e-mail */
          cnpj: mascara(c),
          empresa: emp ? emp.n : "",
          resultado: (rs || v.t) + " (" + lista.length + " registro(s)" + (vencidas.length ? ", " + vencidas.length + " sem baixa" : "") + ")",
          avisar_em: avisar ? br(marco.quando) : "não",
          motivo_aviso: avisar ? (marco.motivo === "janela" ? "janela de reabilitação" : "fim da sanção") : "—",
          aceita_conteudo: form.conteudo.checked ? "sim" : "não",
          origem: origem()
        };
        if (monitorados) {
          campos.monitorar = monitorados.validos.map(mascara).join(", ");
          campos.motivo_aviso = "monitoramento";
          campos.avisar_em = "contínuo";
        }

        var acima = false;                  /* o backend respondeu que este e-mail já acompanha outro CNPJ */
        /* Envia a um destino e responde se ele aceitou. Nunca rejeita: quem chama decide se tenta o próximo. */
        function enviar(destino) {
          if (!destino) return Promise.resolve(false);
          var d = new FormData();
          if (destino.cf7) {
            d.append("_wpcf7_unit_tag", "consulta-rise");
          } else if (!destino.api) {
            d.append("access_key", destino.chave);
            d.append("subject", "Consulta CEIS/CNEP — " + (emp ? emp.n : mascara(c)));
            d.append("from_name", "Consulta de elegibilidade");
          }
          for (var k in campos) if (campos.hasOwnProperty(k)) d.append(k, campos[k]);
          if (destino.api && destino.codigo) d.append("cf-turnstile-response", destino.codigo);
          return fetch(destino.url, { method: "POST", body: d })
            .then(function (r) { return r.json(); })
            .then(function (r) { if (r && r.erro === "acima do teto") acima = true; return enviouOk(r); })
            .catch(function () { return false; });
        }

        var naHora = false;                 /* o backend próprio envia o e-mail na hora; os outros, não */
        /* o backend confere o código do Turnstile; sem código ele recusa e o envio segue para o destino reserva */
        (ts ? ts.codigo() : Promise.resolve(""))
          .then(function (codigo) { return enviar(api ? { url: api.url, api: true, codigo: codigo } : null); })
          .then(function (ok) { naHora = ok; if (ts) ts.renovar(); return (ok || monitorados) ? ok : enviar(captura); })
          .then(function (ok) { return (ok || monitorados) ? ok : enviar(reserva); })
          .then(function (ok) {
            if (!ok) throw new Error("recusado");
            if (monitorados) {
              evento("monitoramento_ativado", { cnpjs: monitorados.validos.length });
              form.innerHTML = '<p class="rc-cap-ok"><b>Monitoramento ativo.</b>' +
                'Avisamos por e-mail se ' + (monitorados.validos.length > 1
                  ? 'algum destes ' + monitorados.validos.length + ' CNPJs entrar'
                  : 'este CNPJ entrar') +
                ' no CEIS, no CNEP ou na lista do TCU, e enviamos um resumo por mês. Outros conteúdos, só se você tiver pedido acima.</p>';
              return;
            }
            evento("captura_consulta", { avisar: avisar ? 1 : 0 });
            form.innerHTML = '<p class="rc-cap-ok">' + (naHora ? '<b>Resultado enviado.</b>O resumo já está a caminho do seu e-mail'
              : '<b>Pedido recebido.</b>O resumo chega ao seu e-mail em até 24 horas úteis') +
              (avisar ? ', e guardamos a data de ' + esc(br(marco.quando)) + ' para avisar você.' : '.') + '</p>';
          })
          .catch(function () {
            bt.disabled = false; bt.textContent = antes;
            erro.textContent = acima ? ACIMA_DO_TETO : "Não consegui enviar agora. Tente de novo em instantes.";
          });
      });
      /* A página que hospeda a consulta pode ouvir o resultado (por exemplo, para preencher o formulário). */
      try { document.dispatchEvent(new CustomEvent("consulta-rise:resultado", { detail: { cnpj: c, empresa: emp ? emp.n : "",
        registros: lista.length, tipos: lista.map(function (s) { return tipo(s.c); }),
        vencidas: vencidas.length, tiposVencidas: vencidas.map(function (s) { return tipo(s.c); }) } })); } catch (e) {}
      var wr = res.querySelector(".rc-cap-whats");
      var mo = res.querySelector(".rc-moni-link");
      if (mo) mo.addEventListener("click", function () { evento("clique_monitor", { resultado: lista.length ? "com_sancao" : vencidas.length ? "sem_baixa" : "sem_sancao" }); });
      if (wr) wr.addEventListener("click", function () { evento("clique_whatsapp_resultado", {}); });
      Array.prototype.forEach.call(res.querySelectorAll("[data-baixa]"), function (a) {
        a.addEventListener("click", function () {
          var canal = a.getAttribute("data-baixa");
          evento("clique_baixa", { canal: canal });
          if (canal === "whatsapp") evento("clique_contato_consulta", { canal: "whatsapp" });   /* a conversão do Ads é esta */
        });
      });
      Array.prototype.forEach.call(res.querySelectorAll(".rc-cta a"), function (a) {
        a.addEventListener("click", function () { evento("clique_contato_consulta", { canal: a.classList.contains("rc-cta-whats") ? "whatsapp" : "formulario" }); });
      });
    }
  }

  function iniciar() {
    var alvos = document.querySelectorAll("#consulta-rise, [data-consulta-rise]");
    Array.prototype.forEach.call(alvos, function (el) { if (!el.getAttribute("data-rc-ok")) { el.setAttribute("data-rc-ok", "1"); montar(el); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();

// Testes da lógica da página (site/consulta-rise.js). Rodar: node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const c = require("../site/consulta-rise.js");

const HOJE = new Date(2026, 10, 10);                       // 10/11/2026
const reab = (s) => c.reabilitacao(s, c.tipo(s.c), HOJE);

test("inidoneidade da Lei 8.666 sem data final: vale até a reabilitação, possível após 2 anos", () => {
  const s = { c: "Declaração de Inidoneidade", i: "2026-05-13", f: null, l: "LEI 8666 - ART. 87, IV" };
  const r = reab(s);
  assert.strictEqual(r.caso, "futura");
  assert.strictEqual(r.quando.getFullYear(), 2028);
  assert.match(r.texto, /não tem data para acabar/);
  assert.match(r.texto, /13\/05\/2028/);
  assert.match(r.texto, /art\. 87, IV e §3º/);
  assert.strictEqual(c.prazo(s, "inidoneidade", HOJE), "Sem data final: vale até a reabilitação");
});

test("inidoneidade da Lei 8.666 aplicada há mais de 2 anos: reabilitação já pode ser requerida", () => {
  const r = reab({ c: "Declaração de Inidoneidade", i: "2024-01-10", f: null, l: "Lei 8.666, art. 87, IV" });
  assert.strictEqual(r.caso, "aberta");
  assert.match(r.texto, /já pode ser requerida/);
});

test("janela de reabilitação igual ao fim da sanção não é apresentada como oportunidade", () => {
  const r = reab({ c: "Impedimento", i: "2026-03-30", f: "2027-03-30", l: "LEI 14133 - ART. 156, III" });
  assert.strictEqual(r.caso, "sem_ganho");
  assert.match(r.texto, /se encerra pelo fim do prazo/);
  assert.doesNotMatch(r.texto, /permite pedir/);
  assert.match(r.texto, /o ponto a examinar é o alcance/);          // não vende reabilitação, mas diz o que vale analisar
});

test("botão de contato: âncora fica na página; em URL, o CNPJ entra antes do #", () => {
  assert.strictEqual(c.linkContato("#contato", "11222333000181"), "#contato");
  assert.strictEqual(c.linkContato("https://rise.dssouza.com/", "11222333000181"),
    "https://rise.dssouza.com/?cnpj=11222333000181&origem=consulta");
  assert.strictEqual(c.linkContato("https://rise.dssouza.com/?utm=x#contato", "11222333000181"),
    "https://rise.dssouza.com/?utm=x&cnpj=11222333000181&origem=consulta#contato");
});

test("impedimento de 3 anos da Lei 14.133: reabilitação em 1 ano e ganho em meses", () => {
  const r = reab({ c: "Impedimento", i: "2026-03-31", f: "2029-03-31", l: "LEI 14133 - ART. 156, §4º" });
  assert.strictEqual(r.caso, "futura");
  assert.match(r.texto, /a partir de 31\/03\/2027/);
  assert.match(r.texto, /antecipa o retorno em até 24 meses/);
});

test("impedimento da Lei 14.133 com prazo mínimo já cumprido", () => {
  const r = reab({ c: "Impedimento", i: "2025-06-01", f: "2028-06-01", l: "Lei 14.133" });
  assert.strictEqual(r.caso, "aberta");
  assert.match(r.texto, /já permite pedir/);
});

test("sem lei identificada, não se afirma regra de reabilitação", () => {
  assert.strictEqual(reab({ c: "Impedimento", i: "2026-03-31", f: "2029-03-31", l: "" }), null);
  assert.strictEqual(reab({ c: "Suspensão", i: "2026-03-31", f: "2027-03-31", l: "Lei 8.666" }), null);
});

test("prazo acima do máximo legal é sinalizado; dentro do máximo, não", () => {
  const susp = { c: "Suspensão", i: "2024-11-18", f: "2027-11-18", l: "LEI 8666 - ART. 87, II E III" };
  assert.deepStrictEqual(c.excesso(susp, "suspensao"), { anos: 3, max: 2, lei: "Lei 8.666" });
  assert.strictEqual(c.excesso({ c: "Suspensão", i: "2025-01-01", f: "2027-01-01", l: "Lei 8.666" }, "suspensao"), null);
  assert.strictEqual(c.excesso({ c: "Impedimento", i: "2026-03-31", f: "2029-03-31", l: "Lei 14133" }, "impedimento"), null);
  assert.ok(c.excesso({ c: "Impedimento", i: "2026-01-01", f: "2031-01-01", l: "Lei 14133" }, "impedimento"));
});

test("fundamento com duas leis de licitação é ambíguo: não se sinaliza excesso", () => {
  const s = { c: "Suspensão", i: "2024-11-18", f: "2027-11-18", l: "Lei 8.666, art. 87; Lei 14.133, art. 156" };
  assert.strictEqual(c.leiLicitacao(s.l), "");
  assert.strictEqual(c.excesso(s, "suspensao"), null);
});

test("destaque da inidoneidade não é categórico", () => {
  const v = c.veredito([{ c: "Declaração de Inidoneidade" }]);
  assert.strictEqual(v.c, "r");
  assert.match(v.d, /^Em regra/);
});

test("multa: separador de milhar, e valor zero não aparece", () => {
  assert.strictEqual(c.moeda("33383,77"), "33.383,77");
  assert.strictEqual(c.moeda("1.250.000,00"), "1.250.000,00");
  assert.strictEqual(c.moeda("150000.5"), "150.000,50");
  assert.strictEqual(c.moeda("0,00"), "");
  assert.strictEqual(c.moeda(""), "");
});

test("resumo conta os registros por tipo", () => {
  const l = ["Impedimento", "Impedimento", "Impedimento", "Impedimento", "Suspensão", "Declaração de Inidoneidade", "Multa", "Outra"]
    .map((x) => ({ c: x }));
  assert.strictEqual(c.resumo(l),
    "8 registros vigentes: 1 declaração de inidoneidade, 4 impedimentos, 1 suspensão, 2 outros registros.");
  assert.strictEqual(c.resumo([{ c: "Multa" }]), "");
});

test("fundamento sai da caixa alta sem perder numerais romanos nem 'Lei'", () => {
  assert.strictEqual(c.frase("LEI 14133 - ART. 156, III - IMPEDIMENTO DE LICITAR E CONTRATAR"),
    "Lei 14133 - Art. 156, III - Impedimento de licitar e contratar");
  assert.match(c.frase("INCISOS II, III, IV, V, VI E VII DO CAPUT"), /incisos II, III, IV, V, VI e VII do caput/i);
});

test("sanção genérica da Lei 12.846 recebe nome próprio", () => {
  assert.strictEqual(c.nome({ l: "LEI 12846 - ART. 5º" }, "outra"), "Sanção da Lei Anticorrupção");
  assert.strictEqual(c.nome({ l: "" }, "outra"), "Sanção");
});

test("linha do tempo: marca da reabilitação entre início e fim; sem marca quando não há ganho", () => {
  const a = c.linhaDoTempo({ c: "Impedimento", i: "2026-03-31", f: "2029-03-31", l: "Lei 14133" }, "impedimento", HOJE);
  assert.ok(a.marca > 30 && a.marca < 36);
  assert.ok(a.decorrido > 15 && a.decorrido < 25);
  assert.strictEqual(a.aberto, false);
  const b = c.linhaDoTempo({ c: "Impedimento", i: "2026-03-30", f: "2027-03-30", l: "Lei 14133" }, "impedimento", HOJE);
  assert.strictEqual(b.marca, null);
  const d = c.linhaDoTempo({ c: "Declaração de Inidoneidade", i: "2026-05-13", f: null, l: "Lei 8666" }, "inidoneidade", HOJE);
  assert.strictEqual(d.aberto, true);
  assert.ok(d.marca > 60 && d.marca < 70);
});

test("pasta dos dados sai do endereço do script, com ou sem ?ver=", () => {
  assert.strictEqual(c.baseDeScript("https://x.github.io/rise-consulta/consulta-rise.js"),
    "https://x.github.io/rise-consulta/dados/");
  assert.strictEqual(c.baseDeScript("https://x.github.io/rise-consulta/consulta-rise.js?ver=1.1.0"),
    "https://x.github.io/rise-consulta/dados/");
  assert.strictEqual(c.baseDeScript("https://x.github.io/rise-consulta/consulta-rise.js#x"),
    "https://x.github.io/rise-consulta/dados/");
  assert.strictEqual(c.baseDeScript("/js/consulta-rise.js"), "/js/dados/");
});

test("próxima janela: a data mais próxima que ainda vai abrir", () => {
  const lista = [
    { c: "Impedimento", i: "2026-03-31", f: "2029-03-31", l: "Lei 14133" },          // abre em 31/03/2027
    { c: "Declaração de Inidoneidade", i: "2026-05-13", f: null, l: "Lei 8666" },     // abre em 13/05/2028
  ];
  const j = c.proximaJanela(lista, HOJE);
  assert.strictEqual(j.getFullYear(), 2027);
  assert.strictEqual(j.getMonth(), 2);
  assert.strictEqual(j.getDate(), 31);
});

test("próxima janela: nada a avisar quando o prazo já se cumpriu ou não há ganho", () => {
  assert.strictEqual(c.proximaJanela([{ c: "Impedimento", i: "2025-06-01", f: "2028-06-01", l: "Lei 14133" }], HOJE), null);
  assert.strictEqual(c.proximaJanela([{ c: "Impedimento", i: "2026-03-30", f: "2027-03-30", l: "Lei 14133" }], HOJE), null);
  assert.strictEqual(c.proximaJanela([{ c: "Suspensão", i: "2026-01-01", f: "2027-01-01", l: "Lei 8.666" }], HOJE), null);
  assert.strictEqual(c.proximaJanela([], HOJE), null);
});

test("marco de aviso: a janela quando existe", () => {
  const m = c.marcoDeAviso([{ c: "Impedimento", i: "2026-03-31", f: "2029-03-31", l: "Lei 14133" }], HOJE);
  assert.strictEqual(m.motivo, "janela");
  assert.strictEqual(m.quando.getFullYear(), 2027);
});

test("marco de aviso: sem janela, avisa o fim da última restrição", () => {
  const m = c.marcoDeAviso([
    { c: "Impedimento", i: "2026-03-30", f: "2027-03-30", l: "Lei 14133" },   // sem ganho
    { c: "Suspensão", i: "2026-01-10", f: "2027-09-10", l: "Lei 8.666" },     // termina depois
  ], HOJE);
  assert.strictEqual(m.motivo, "fim");
  assert.strictEqual(m.quando.getFullYear(), 2027);
  assert.strictEqual(m.quando.getMonth(), 8);
});

test("marco de aviso: nada a prometer quando falta data ou só há multa", () => {
  assert.strictEqual(c.marcoDeAviso([{ c: "Suspensão", i: "2026-01-10", f: null, l: "Lei 8.666" }], HOJE), null);
  assert.strictEqual(c.marcoDeAviso([{ c: "Multa", i: "2025-12-02", f: null, l: "Lei 12846" }], HOJE), null);
  assert.strictEqual(c.marcoDeAviso([], HOJE), null);
});

test("destino da captura: chave do Web3Forms ou endpoint do Contact Form 7", () => {
  const w = c.destinoCaptura("0ea5e920-c227-4deb-bfc7-b73f85ac9990");
  assert.strictEqual(w.cf7, false);
  assert.strictEqual(w.url, "https://api.web3forms.com/submit");
  assert.strictEqual(w.chave, "0ea5e920-c227-4deb-bfc7-b73f85ac9990");
  const f = c.destinoCaptura(" https://danielssouza.com/wp-json/contact-form-7/v1/contact-forms/12/feedback ");
  assert.strictEqual(f.cf7, true);
  assert.strictEqual(f.url, "https://danielssouza.com/wp-json/contact-form-7/v1/contact-forms/12/feedback");
  assert.strictEqual(c.destinoCaptura(""), null);
  assert.strictEqual(c.destinoCaptura(null), null);
});

test("origem devolve sempre um texto, mesmo fora do navegador", () => {
  const o = c.origem();
  assert.strictEqual(typeof o, "string");
  assert.ok(o.length > 0);
});

test("envio bem-sucedido nos dois serviços, e recusa em ambos", () => {
  assert.ok(c.enviouOk({ success: true }));
  assert.ok(c.enviouOk({ status: "mail_sent", message: "Obrigado" }));
  assert.ok(!c.enviouOk({ status: "validation_failed" }));
  assert.ok(!c.enviouOk({ success: false }));
  assert.ok(!c.enviouOk({}));
  assert.ok(!c.enviouOk(null));
});

test("CNPJ: validação e máscara", () => {
  assert.ok(c.cnpjValido("31797544000150"));
  assert.ok(!c.cnpjValido("31797544000151"));
  assert.strictEqual(c.mascara("31797544000150"), "31.797.544/0001-50");
});

test("backend próprio: data-api vira o endereço de captura; chave ou texto solto não servem", () => {
  assert.deepStrictEqual(c.destinoApi("https://rise-leads.exemplo.workers.dev/"),
    { url: "https://rise-leads.exemplo.workers.dev/captura", cf7: false, api: true });
  assert.strictEqual(c.destinoApi("https://api.dssouza.com").url, "https://api.dssouza.com/captura");
  assert.strictEqual(c.destinoApi("a1b2c3d4-chave"), null);
  assert.strictEqual(c.destinoApi(""), null);
  assert.strictEqual(c.destinoApi(null), null);
});

test("pedido do resultado pelo WhatsApp leva o CNPJ na mensagem, que é o que o backend lê", () => {
  const link = c.linkWhatsResultado("5561999999999", "11222333000181");
  assert.ok(link.startsWith("https://wa.me/5561999999999?text="));
  assert.strictEqual(decodeURIComponent(link.split("?text=")[1]), "Quero receber o resultado da consulta do CNPJ 11.222.333/0001-81");
});

test("data final vencida sem baixa: aviso próprio, sem dizer que não há sanção nem que a empresa está livre", () => {
  const v = [{ c: "Declaração de Inidoneidade sem prazo determinado", f: "2025-03-14", o: "Órgão" }];
  const ver = c.veredito([], v), a = c.avisoBaixa(v, false);
  assert.strictEqual(ver.c, "n");
  assert.strictEqual(ver.t, "O cadastro diz que acabou. O registro continua lá.");
  assert.match(ver.d, /foi 14\/03\/2025\. Mesmo assim, ela segue registrada/);
  const tudo = Object.values(a).join(" ") + ver.t + ver.d;
  assert.doesNotMatch(tudo, /Nenhuma sanção|não impede|está livre|finalizada/);
  assert.match(a.parecer, /Parecer de Elegibilidade.*pedido de baixa/);
});

test("com sanção vigente, o veredito continua sendo o dela e o aviso vem como complemento", () => {
  const s = [{ c: "Suspensão", i: "2026-01-01", f: "2027-01-01", l: "Lei 8.666" }], v = [{ c: "Suspensão", f: "2025-01-01" }, { c: "Impedimento", f: "2026-02-02" }];
  assert.match(c.veredito(s, v).t, /Há sanção vigente/);
  assert.match(c.avisoBaixa(v, true).titulo, /^Além disso/);
  assert.match(c.avisoBaixa(v, true).fato, /São 2 sanções.*em 02\/02\/2026/);
  assert.strictEqual(c.resumo(s), "");
});

test("sem registro vencido nada muda", () => {
  assert.strictEqual(c.avisoBaixa([], false), null);
  assert.strictEqual(c.avisoBaixa(undefined, true), null);
  assert.match(c.veredito([]).t, /Nenhuma sanção vigente/);
  assert.match(c.veredito([], []).t, /Nenhuma sanção vigente/);
});

test("o pedido de baixa não usa as palavras que o backend trata como pedido de resultado", () => {
  const txt = decodeURIComponent(c.linkBaixa("5561999999999", "11222333000181"));
  assert.match(txt, /11\.222\.333\/0001-81/);
  assert.doesNotMatch(txt, /resultado da consulta|consulta de elegibilidade/i);
});

test("publicação extraordinária é chamada pelo nome, e não de sanção genérica", () => {
  const s = { c: "Publicação extraordinária da decisão condenatória", l: "LEI 12846 - ART. 6º, II" };
  assert.strictEqual(c.nome(s, c.tipo(s.c)), "Publicação extraordinária da decisão condenatória");
  assert.strictEqual(c.nome({ c: "Perdimento de bens", l: "LEI 12846" }, "outra"), "Sanção da Lei Anticorrupção");
});

test("suspensão: o alcance cita a lei do próprio registro", () => {
  const a = (l, cat) => c.alcance({ c: cat || "Suspensão", l }, "suspensao");
  assert.match(a("LEI 8666 - ART. 87, III"), /Lei 8\.666, art\. 87, III/);
  assert.match(a("LEI 13303 - ART. 83, II E III"), /empresa estatal.*Lei 13\.303, art\. 83, III/);
  for (const l of ["LEI 9433 (BA) - ART. 186", "", "LEI 8666 - ART. 87; LEI 13303 - ART. 83"]) assert.doesNotMatch(a(l), /8\.666|13\.303/);
  assert.match(a("LEI 12846", "Suspensão/Interdição das atividades com prazo determinado"), /interdição de atividades/);
});

test("suspensão de estatal acima de 2 anos é apontada; até 2 anos, não", () => {
  const s = (f) => ({ c: "Suspensão", i: "2026-04-10", f, l: "LEI 13303 - ART. 83, III" });
  assert.strictEqual(c.excesso(s("2028-04-09"), "suspensao"), null);
  assert.strictEqual(c.excesso(s("2030-04-10"), "suspensao").lei, "Lei 13.303");
});

test("impedimento: o alcance cita a Lei 14.133 só quando o registro a traz; a Lei 13.303 não é lei anterior", () => {
  const a = (l) => c.alcance({ c: "Impedimento", l }, "impedimento");
  assert.match(a("LEI 14133 - ART. 156, III"), /14\.133, art\. 156/);
  assert.match(a("LEI 13303 - ART. 83, III"), /13\.303/);
  for (const l of ["", "LEI 8666 - ART. 87, III", "LEI 9433 (BA)"]) assert.doesNotMatch(a(l), /14\.133|13\.303/);
  assert.strictEqual(reab({ c: "Impedimento", i: "2026-03-31", f: "2028-03-31", l: "LEI 13303 - ART. 83, III" }), null);
});

test("eventos: GA4 recebe todos; Pixel só resultado, captura e contato, sem CNPJ", () => {
  const ga = [], fb = [];
  globalThis.gtag = (...a) => ga.push(a);
  globalThis.fbq = (...a) => fb.push(a);
  try {
    c.evento("consulta_elegibilidade", { resultado: "com_sancao" });
    c.evento("captura_consulta", { avisar: 1 });
    c.evento("clique_contato_consulta", { canal: "whatsapp" });
    c.evento("clique_baixa", { canal: "whatsapp" });
    assert.strictEqual(ga.length, 4);
    assert.deepStrictEqual(fb, [
      ["trackCustom", "ConsultaCNPJ", { resultado: "com_sancao" }],
      ["track", "Lead", { avisar: 1 }],
      ["track", "Contact", { canal: "whatsapp" }]
    ]);
    assert.doesNotMatch(JSON.stringify(fb), /\d{14}/);
  } finally { delete globalThis.gtag; delete globalThis.fbq; }
});

test("eventos: sem gtag nem fbq na página, nada quebra", () => {
  assert.doesNotThrow(() => c.evento("consulta_elegibilidade", { resultado: "sem_sancao" }));
});

test("monitoramento: aceita um CNPJ por linha, com ou sem máscara", () => {
  const r = c.listaDeCnpjs("49.438.548/0001-07\n10568340000177");
  assert.deepStrictEqual(r.validos, ["49438548000107", "10568340000177"]);
  assert.deepStrictEqual(r.invalidos, []);
});

test("monitoramento: aceita vírgula e ponto e vírgula como separadores", () => {
  const r = c.listaDeCnpjs("49.438.548/0001-07, 10568340000177; 10700757000141");
  assert.strictEqual(r.validos.length, 3);
});

test("monitoramento: descarta repetidos, mesmo escritos de formas diferentes", () => {
  const r = c.listaDeCnpjs("49.438.548/0001-07\n49438548000107");
  assert.deepStrictEqual(r.validos, ["49438548000107"]);
});

test("monitoramento: separa os CNPJs que não passam no dígito verificador", () => {
  const r = c.listaDeCnpjs("49.438.548/0001-07\n11.111.111/1111-11\n123");
  assert.deepStrictEqual(r.validos, ["49438548000107"]);
  assert.deepStrictEqual(r.invalidos, ["11.111.111/1111-11", "123"]);
});

test("monitoramento: linhas vazias e espaços não viram entradas", () => {
  const r = c.listaDeCnpjs("\n  \n49438548000107\n\n");
  assert.deepStrictEqual(r.validos, ["49438548000107"]);
  assert.deepStrictEqual(r.invalidos, []);
});

test("inidoneidade do TCU (Lei 8.443): alcance federal, sem reabilitação do art. 163, veredito próprio", () => {
  const s = { b: "TCU", c: "Declaração de inidoneidade (TCU)", l: "Lei 8.443/1992, art. 46 (Acórdão 1234/2024)", i: "2026-02-21", f: "2031-02-21" };
  const t = c.tipo(s.c);
  assert.strictEqual(t, "inidoneidade");
  assert.match(c.alcance(s, t), /Administração Pública Federal/);
  assert.doesNotMatch(c.alcance(s, t), /todos os entes/);
  const r = c.reabilitacao(s, t, new Date(2026, 11, 21));
  assert.strictEqual(r.caso, "sem_regra");
  assert.match(r.texto, /art\. 163/);
  assert.match(c.veredito([s]).t, /inidoneidade do TCU/);
  assert.match(c.veredito([s, { c: "Impedimento de licitar", l: "Lei 14.133" }]).d, /outras sanções/);
  assert.match(c.veredito([s, { c: "Declaração de Inidoneidade", l: "Lei 14.133" }]).d, /nenhum ente/);   // inidoneidade geral prevalece
  assert.strictEqual(c.excesso({ ...s, f: "2033-02-21" }, t).max, 5);
  assert.match(c.veredito([]).t, /TCU/);
});

test("oferta do Monitor: sai em todo resultado, depois das outras ofertas, e o clique é medido", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../site/consulta-rise.js"), "utf8");
  const m = src.slice(src.indexOf("function mostrar(c, emp)"));
  assert.ok(m.indexOf("h += htmlMonitor(semSancao);") > m.indexOf("Receba este resultado"));
  assert.match(m, /evento\("clique_monitor"/);
});

# Textos do monitoramento CEIS/CNEP/TCU

Os textos que o monitoramento usa, do convite ao aviso. Aqui ficam só as
palavras: a implementação do formulário está em `site/consulta-rise.js` e o
disparo fica no `rise-leads`.

Quem mexer no backend pode copiar daqui sem reescrever nada. Quem mexer nos
textos muda aqui primeiro, e só depois no código.

**Regra que vale para todos:** o monitoramento é gratuito e informativo. Não
promete resultado, não oferece serviço no corpo do aviso e não usa a má
notícia como gancho de venda. Provimento 205/2021 da OAB.

---

## 1. Convite, na página da consulta

Aparece **só quando a consulta não encontra registro** — quem tem sanção
recebe o outro bloco, o do parecer.

> **Este resultado vale para hoje.**
>
> Uma sanção nova pode ser registrada a qualquer momento, e quem contrata com
> a empresa nem sempre fica sabendo. Esta consulta também é por CNPJ: sócio ou administrador sancionado é registrado por CPF e não
> aparece aqui.
>
> Acompanhe 1 CNPJ de graça. Se ele entrar no CEIS, no CNEP ou na lista de
> inidôneos do TCU, avisamos por e-mail.
>
> Tem filiais ou outras empresas no grupo? Conheça o Monitor de Elegibilidade.

*(Um CNPJ por pessoa desde 30/12/2026, decisão do Daniel. Antes eram 10.)*

Campos: **Seu nome** · **E-mail** ·
**CNPJ para acompanhar** *(já vem com o consultado)*

Caixa: ☐ Quero receber conteúdos sobre licitações e reabilitação.

Botão: **Ativar o monitoramento**

Legenda: Gratuito. Usamos seu e-mail para esses avisos, para um resumo mensal,
que pode apresentar serviços do escritório, e para o que você marcar acima, conforme a nossa Política de Privacidade. Você cancela
quando quiser.

### Erros do formulário

| Situação | Texto |
| --- | --- |
| CNPJ inválido | Confira este CNPJ: `{cnpj}` — *(plural: "Confira estes CNPJs:")* |
| Nenhum CNPJ | Informe ao menos um CNPJ para acompanhar. |
| Acima do teto | O monitoramento gratuito acompanha 1 CNPJ por pessoa. Para acompanhar mais, conheça o Monitor de Elegibilidade. |

### Confirmação na tela

> **Monitoramento ativo.** Avisamos por e-mail se algum destes `{n}` CNPJs
> entrar no CEIS, no CNEP ou na lista do TCU, e enviamos um resumo por mês. Outros
> conteúdos, só se você tiver pedido acima.

*(com um só CNPJ: "se este CNPJ entrar")*

---

## 2. E-mail de recibo, na ativação

**Não é double opt-in.** O monitoramento já está ativo quando esta mensagem
chega: ela não pede clique, não condiciona nada e não tem botão. Quem forneceu
os dados já consentiu — o recibo não repete o pedido de permissão.

Existe por três motivos práticos, nenhum deles de consentimento:

1. **Erro de digitação.** Sem o recibo, quem escreve `gmai.com` fica com
   monitoramento ativo para um endereço inexistente, e ninguém descobre — nem
   a pessoa, nem o escritório. O aviso sairia meses depois e voltaria com erro.
2. **Entregabilidade.** O próximo e-mail pode ser daqui a muitos meses, no dia
   em que a notícia importa. Um remetente que nunca escreveu antes tende a cair
   em spam. O recibo chega enquanto a pessoa está na página e esperando, que é
   quando ela consegue resgatar.
3. **Expectativa.** Sem a linha "se nada mudar, você não recebe nada", quem
   passa um ano sem receber conclui que o serviço não funciona.

**Assunto:** Monitoramento ativo — `{n}` CNPJ(s) no CEIS, no CNEP e no TCU

> `{nome}`, seu monitoramento está ativo.
>
> Vamos conferir estes CNPJs no CEIS, no CNEP e na lista de inidôneos do TCU
> e avisar você por e-mail se
> algum deles passar a ter registro:
>
> `{lista de CNPJs, um por linha, com o nome da empresa quando houver}`
>
> A conferência é diária e usa os dados públicos do Portal da Transparência e
> do TCU.
> Se a conferência encontrar mudança, avisamos por e-mail. Fora isso, você
> recebe só um resumo no começo de cada mês.
>
> Para parar de acompanhar um CNPJ ou encerrar o monitoramento, responda esta
> mensagem.
>
> D'Souza Advocacia Empresarial

---

## 3. E-mail de aviso — o CNPJ entrou no cadastro

O principal. Chega quando um CNPJ monitorado passa a ter registro.

É uma má notícia, e o texto trata assim: diz o que apareceu, o que aquilo
alcança, e qual é o próximo passo concreto. **Não oferece serviço.** Quem
precisar vai perguntar.

**Assunto:** `{empresa ou CNPJ}` entrou no `{CEIS|CNEP}` *(ou "entrou na lista de inidôneos do TCU")*

> `{nome}`, apareceu um registro novo em um dos CNPJs que você acompanha.
>
> **`{empresa}`** — `{cnpj}`
> Cadastro: `{CEIS|CNEP|lista de inidôneos do TCU}`
> Sanção: `{tipo}`
> Órgão sancionador: `{orgão}` (`{esfera}`)
> Vigência: `{início}` a `{fim}` *(ou "sem data final registrada")*
> Processo: `{processo}`
>
> **O que isso alcança.** `{alcance}`
>
> Encontramos este registro na conferência de `{data}`, feita sobre os dados
> públicos do Portal da Transparência e do TCU. A data em que o órgão registrou pode
> ser anterior.
>
> O documento que decide o resto é o ato punitivo: é nele que estão o
> fundamento, o alcance real e as condições fixadas. Se você ainda não tem
> cópia, peça ao órgão sancionador.
>
> Para parar de acompanhar este CNPJ, responda esta mensagem.
>
> D'Souza Advocacia Empresarial

### A linha do alcance

Preenchida conforme a sanção, com o mesmo texto que a página da consulta já
usa:

**No backend, a linha sai da função `alcance()` de `site/consulta-rise.js`**, a mesma da
página. A tabela abaixo é um resumo: se divergir da página, vale a página.

| Sanção | Texto |
| --- | --- |
| Impedimento (Lei 14.133) | Em regra, vale perante o ente federativo que aplicou a sanção, não perante toda a Administração. |
| Suspensão (Lei 8.666, art. 87, III) | Em regra, só o órgão ou a entidade que aplicou a sanção. |
| Inidoneidade (Lei 14.133 ou Lei 8.666) | Alcança a Administração direta e indireta de todos os entes federativos. |
| Inidoneidade do TCU (Lei 8.443, art. 46) | Declaração do TCU (Lei 8.443, art. 46): licitações da Administração Pública Federal. O TCU entende que alcança também licitações de estados e municípios com recursos federais. Confirme no acórdão. |
| Outro registro | Verifique o alcance no ato punitivo: ele varia conforme o fundamento. |

### Quando for CNPJ de terceiro

Mesmo e-mail, com a abertura trocada — quem acompanha fornecedor não precisa
de orientação sobre o próprio ato punitivo, precisa saber do risco de
contratar:

> `{nome}`, um CNPJ que você acompanha passou a ter registro.
>
> `{bloco de dados, igual}`
>
> **O que isso alcança.** `{alcance}`
>
> Se houver contrato em curso ou licitação em andamento com esta empresa, o
> registro pode afetar a habilitação dela. A verificação de regularidade é
> exigida no momento da contratação e durante a execução.

*(O backend distingue pelo CNPJ: o consultado na página é o "próprio"; os
demais da lista são "terceiro". Se a pessoa digitou só um e é o consultado,
usa a versão própria.)*

---

## 3-A. Quando a data final muda, ou passa e o registro continua

**Assunto:** `{empresa ou CNPJ}`: mudou a data final de um registro *(ou ": a data final passou e o registro continua")*

> `{nome}`, a data final de um registro que você acompanha mudou.
> *(ou: "passou, e ele continua no cadastro.")*
>
> `{bloco de dados}` · Data final antes: `{data}` · Data final agora: `{data}`
>
> *(se venceu)* A data final passou, e o registro segue visível para quem
> consulta este CNPJ. A baixa cabe ao órgão que aplicou a sanção. Se ela ainda
> produz efeitos, só o ato punitivo diz.

---

## 4. Quando o registro sai do cadastro

Vale avisar: é a notícia boa do mesmo acompanhamento, e é o momento em que a
empresa volta a poder disputar.

**Assunto:** `{empresa ou CNPJ}` saiu do `{CEIS|CNEP}` *(ou "saiu da lista de inidôneos do TCU")*

> `{nome}`, o registro deste CNPJ não aparece mais no cadastro.
>
> **`{empresa}`** — `{cnpj}`
> Cadastro: `{CEIS|CNEP|lista de inidôneos do TCU}`
> Deixou de constar na conferência de `{data}`
>
> A baixa do registro é feita pelo órgão sancionador. Se a saída não era
> esperada, vale confirmar com ele antes de contar com ela para habilitação.
>
> Seguimos acompanhando os demais CNPJs da sua lista.
>
> D'Souza Advocacia Empresarial

---

## 5. Cancelamento

Em todos os e-mails o caminho é responder a mensagem — não há link de
descadastro automático. Quando houver, o texto passa a ser:

> Para parar de acompanhar este CNPJ, use este link: `{link}`. Para encerrar
> o monitoramento inteiro, `{link}`.

---

## O que o backend precisa passar

Campos citados acima, para quem for implementar: `nome`, `cnpj`, `empresa`,
`cadastro`, `tipo`, `orgao`, `esfera`, `inicio`, `fim`, `processo`,
`alcance`, `data` (a da conferência), `n` (quantidade de CNPJs) e
`proprio|terceiro`.

Quando um campo não vier, a linha inteira sai do e-mail — melhor faltar a
linha do que exibir "não informado".

# Controle de Caronas

Aplicativo web (PWA) simples para controlar caronas diárias, faltas, feriados, pagamentos e acertos mensais. Ele funciona direto no celular, inclusive sem internet, e salva todos os dados apenas no próprio aparelho.

Não usa login, conta, servidor nem banco de dados externo. O app começa vazio: a diária, os passageiros e a chave Pix (opcional) são cadastrados dentro do próprio aplicativo.

## O que o app faz

- **Calendário do mês**: dias úteis contam automaticamente para quem está ativo. Feriados nacionais oficiais (incluindo 20/11 e Sexta-feira Santa) já entram descontados, mas podem ser desmarcados se houve carona. Toque num dia para marcar faltas ou dias sem carona (como Carnaval, Corpus Christi ou feriados municipais). Os pontinhos verdes mostram quem foi e os âmbar mostram quem faltou.
- **Acerto mensal**: calcula dias usados × diária vigente naquele mês, aplica créditos automáticos de sobras anteriores, mostra quanto falta pagar e o vencimento no 5º dia útil do mês seguinte (segunda a sexta, descontando feriados nacionais, Carnaval e Corpus Christi).
- **Diária com histórico**: cada reajuste vale a partir do mês escolhido, sem alterar os meses antigos nem o status do que já foi pago.
- **Passageiros com períodos**: dá para registrar saída e reabrir um novo período ("Voltou a ir") mantendo todo o histórico. Excluir só é permitido para quem não tem histórico.
- **Totais**: separa o acerto por mês de referência do valor recebido em caixa (pela data do pagamento), com resumo mensal e anual.
- **Relatório individual**: gera um texto pronto para enviar no WhatsApp (botão Compartilhar no iPhone ou Copiar texto), avisando automaticamente se o mês ainda está em andamento.
- **Backup e CSV**: exporta e importa backup completo em JSON e exporta o acerto do mês em CSV.

## Como instalar no iPhone

> **Importante:** instale na Tela de Início **antes** de cadastrar qualquer dado. No iPhone, o que é digitado na aba do Safari pode não aparecer dentro do app instalado pelo ícone.

1. Abra o link do app no **Safari** (não use o navegador interno de outros apps).
2. Toque no botão **Compartilhar** (o quadrado com uma seta para cima).
3. Role para baixo e toque em **Adicionar à Tela de Início**.
4. Confirme o nome e toque em **Adicionar**.
5. Daqui em diante, abra o app sempre pelo ícone criado na Tela de Início e cadastre a diária e os passageiros lá dentro.

Depois da primeira abertura com internet, o app guarda os arquivos em cache e abre mesmo em modo avião.

## Como fazer backup dos dados

Como tudo fica salvo somente no aparelho, apagar o ícone ou limpar os dados do Safari apaga o histórico.

1. Abra a aba **Ajustes**.
2. Em **Backup dos dados**, toque em **Exportar backup (JSON)**.
3. Salve o arquivo num lugar seguro (como iCloud Drive, Arquivos ou e-mail pessoal).
4. Para restaurar em outro celular, toque em **Importar backup** e escolha o arquivo `.json` salvo.

O app mostra a data do último backup e lembra de salvar um novo ao fechar o mês. **Nunca** suba um arquivo de backup com dados reais em repositórios públicos.

## Como rodar no computador (para testes)

Como o service worker precisa de `http://localhost` ou `https://` (não funciona abrindo `index.html` por duplo clique), sirva a pasta com qualquer servidor estático simples:

- Com Python: `python -m http.server 8080`
- Com Node: `npx serve`

Depois acesse `http://localhost:8080` no navegador.

Para conferir os testes automáticos das regras de negócio, abra `http://localhost:8080/tests/regras.test.html`.

Projeto feito com colaboração de inteligência artificial no código. Montado, testado e publicado por mim.

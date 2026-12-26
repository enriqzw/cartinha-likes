# cartinha: likes nas cartas da troca

Script para o Tampermonkey, não oficial, para o [cartinha.net](https://cartinha.net).

- **Nas cartas:** quantas pessoas querem o personagem (♥), quantas querem a obra (📚) e quantas têm (👥).
- **Ao propor troca:** um filtro que mostra só as cartas com um mínimo de corações (♥). Você escolhe quantas páginas do jogo ler (já vem 10);
  o script lê 5 páginas por busca, com 3 segundos entre elas, e só quando você clica em **Buscar**. Clicar numa carta achada a procura na lista do jogo.
- **Na Coleção:** um botão ao lado do coração do jogo põe as cartas em ordem de quantas pessoas querem o **personagem** (o do jogo conta também
  quem quer a obra). Segue os filtros e o botão de inverter do jogo; cada coleção aberta tem o próprio botão, ao lado do nome.
- **Ao escolher uma carta na troca:** se ela já está em outras propostas em aberto, um painel à direita da janela mostra com quem e as cartas dos dois lados.
- **No Leilão por selinhos:** a mediana das vendas da mesma versão da carta nos últimos 10 dias, comparada com o lance atual,
  nos leilões que acabam em até 8 horas.
  Ao abrir um desses leilões, também mostra média, menor, maior, as últimas 15 vendas e a mediana e a média do nível 1.
- **Ao anunciar uma carta (janela "Leiloar", por selinhos):** mediana, média, menor, maior e as últimas 15 vendas da mesma versão, e a
  mediana e a média do nível 1, para ajudar a escolher o primeiro lance.
- **Na aba Meus lances do Leilão:** se você está ganhando ou se cobriram, e o valor do seu lance.
- **Nos avisos de leilão do jogo:** a carta, o personagem, o valor (também quando outra pessoa levou), o seu último lance e a mediana.
- **Nos avisos de proposta aceita ou recusada:** as cartas dos dois lados da troca.
- **No Jogo da memória:** as cartas que você já virou na rodada continuam à vista, apagadas, e os pares já vistos ganham contorno verde.

## Instalar

1. Instale o [Tampermonkey](https://www.tampermonkey.net/) no navegador.
2. Abra [este link](https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.user.js) e clique em **Instalar**.

Quem já usava uma versão colada à mão precisa instalar uma vez por esse link. Depois disso, o Tampermonkey atualiza sozinho.

Quando sai uma versão nova, aparece um aviso no topo do cartinha com o botão **Atualizar**. O script lê o número da versão no GitHub
ao abrir o site e de hora em hora; também dá para checar na hora em **Procurar atualização**, no menu do Tampermonkey.

## Opções

Ficam no menu do Tampermonkey, com o cartinha aberto, das mais novas para as mais antigas: abrir a troca ao clicar na pessoa em "Quem tem",
avisos do jogo no topo da tela (começa desligada), estilo do selo (novo ou antigo), mediana no Leilão, selos na janela de troca e desligar numa tela.
**Ver recusas do site** mostra quando o site recusou buscas por excesso, em que tela e qual foi a busca. Essa lista fica só no seu navegador.

O script consulta o cartinha com a conta de quem está usando, no ritmo de no máximo uma busca a cada 1,5 segundo (3 segundos por meia hora, se o site pedir calma), e não dá lances nem propõe trocas sozinho.

## Ao publicar

O `cartinha-likes.meta.js` é uma cópia do cabeçalho do script: mudou a versão num, mude no outro. É por ele que o aviso de versão nova e o Tampermonkey checam.

A linha `@novidade` do cabeçalho é a frase mostrada no aviso de versão nova e uma vez depois de atualizar: troque a cada versão, ou apague para não mostrar nada.

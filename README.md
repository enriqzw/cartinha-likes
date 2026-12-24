# cartinha: likes nas cartas da troca

Script para o Tampermonkey, não oficial, para o [cartinha.net](https://cartinha.net).

- **Nas cartas:** quantas pessoas querem o personagem (♥), quantas querem a obra (📚) e quantas têm (👥).
- **No Leilão por selinhos:** a mediana das vendas da mesma versão da carta nos últimos 10 dias, comparada com o lance atual.
  Ao abrir o leilão, também mostra média, menor, maior, as últimas 15 vendas e a mediana e a média do nível 1.
- **Nos avisos de leilão do jogo:** a carta, o personagem, o valor (também quando outra pessoa levou), o seu último lance e a mediana.
- **No Jogo da memória:** as cartas que você já virou na rodada continuam à vista, apagadas, e os pares já vistos ganham contorno verde.

## Instalar

1. Instale o [Tampermonkey](https://www.tampermonkey.net/) no navegador.
2. Abra [este link](https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.user.js) e clique em **Instalar**.

Quem já usava uma versão colada à mão precisa instalar uma vez por esse link. Depois disso, o Tampermonkey atualiza sozinho.

Quando sai uma versão nova, aparece um aviso no topo do cartinha com o botão **Atualizar**. O script lê o número da versão no GitHub
ao abrir o site e de hora em hora; também dá para checar na hora em **Procurar atualização**, no menu do Tampermonkey.

## Opções

Ficam no menu do Tampermonkey, com o cartinha aberto: estilo do selo (novo ou antigo), desligar numa tela, selos na janela de troca,
mediana no Leilão, avisos do jogo no topo da tela (começa desligada) e abrir perfis em "Quem quer" (começa desligada).

O script consulta o cartinha com a conta de quem está usando, no ritmo de no máximo uma busca a cada 1,5 segundo (3 segundos por meia hora, se o site pedir calma), e não dá lances nem propõe trocas sozinho.

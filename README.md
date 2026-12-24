# cartinha: likes nas cartas da troca

Script para o Tampermonkey, não oficial, para o [cartinha.net](https://cartinha.net).

- **Nas cartas:** quantas pessoas querem o personagem (♥), quantas querem a obra (📚) e quantas têm (👥).
- **No Leilão por selinhos:** a média das vendas da mesma versão da carta nos últimos 10 dias, comparada com o lance atual.
  Ao abrir o leilão, também mostra mediana, menor, maior, as últimas 15 vendas e a média e a mediana do nível 1.

## Instalar

1. Instale o [Tampermonkey](https://www.tampermonkey.net/) no navegador.
2. Abra [este link](https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.user.js) e clique em **Instalar**.

Quem já usava uma versão colada à mão precisa instalar uma vez por esse link. Depois disso, o Tampermonkey atualiza sozinho.

Quando sai uma versão nova, aparece um aviso no canto do cartinha com o botão **Atualizar**. O script lê o número da versão no GitHub
ao abrir o site e de hora em hora; também dá para checar na hora em **Procurar atualização**, no menu do Tampermonkey.

## Opções

Ficam no menu do Tampermonkey, com o cartinha aberto: estilo do selo (pílulas ou o antigo), desligar numa tela, selos na janela de troca,
média no Leilão e abrir perfis em "Quem quer" (começa desligada).

O script consulta o cartinha com a conta de quem está usando, no ritmo de cerca de uma busca por segundo, e não dá lances nem propõe trocas sozinho.

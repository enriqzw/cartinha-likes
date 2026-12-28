// ==UserScript==
// @name         cartinha: likes nas cartas da troca
// @namespace    https://cartinha.net/
// @version      3.90
// @novidade     Raio verde nas cartas das Trocas rápidas que você enviou e raio amarelo nas que pedem a você, com o número de pessoas; passe o mouse para ver a versão pedida. O ícone amarelo de troca mostra em quantas propostas a carta está, sempre no topo dela. Quem quer com 2 perfis por linha: abrir um perfil não afasta mais os da outra coluna. Os previews da carta aberta ficam escondidos: o botão em cima da carta mostra. Ícone amarelo nas cartas que estão numa troca em aberto (as Trocas rápidas não contam). Os painéis dos lados abrem junto com a janela da carta. Na Coleção, o botão de maior mediana aparece também em cada coleção, e as medianas (da versão da carta e do nível 1) ficam embaixo dela: clique para ver o histórico de vendas.
// @description  Mostra em cada carta quantas pessoas querem o personagem, quantas querem a obra e quantas têm, e a mediana de preço no Leilão.
// @match        https://cartinha.net/*
// @updateURL    https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.meta.js
// @downloadURL  https://raw.githubusercontent.com/enriqzw/cartinha-likes/main/cartinha-likes.user.js
// @run-at       document-start
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// ==/UserScript==

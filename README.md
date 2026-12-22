# Little Candy Dream

Cardápio digital da Little Candy Dream, confeitaria de doces artesanais feitos por encomenda.

**[Abrir o cardápio](https://cardapio-little-candy.vercel.app)**

No cardápio, o cliente:

- vê os doces por categoria: clássicos, docinhos, bolos, zero açúcar, kit festa e Natal;
- busca um produto e escolhe sabor, tamanho e quantidade;
- junta tudo numa sacola, que confere os mínimos e mostra o valor estimado;
- envia o pedido pelo WhatsApp com a mensagem já escrita. A confeitaria confirma o preço e o pedido na conversa.

O site foi criado e desenvolvido por VonLuqi. A marca, os textos e os produtos são da Little Candy Dream.

## Para quem programa

HTML, CSS e JavaScript, sem etapa de build. Os produtos e preços ficam em `data/produtos.json`.

Para ver no seu computador, sirva a pasta por HTTP:

```bash
python3 -m http.server 8000
```

Para rodar os testes (Node.js):

```bash
node --test
```

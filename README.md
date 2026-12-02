# SantoPresentesc — Moda católica

App da loja **SantoPresentesc** (oversized, camisetas estampadas, moletons e babylooks) feito em **Expo**, com backend **FastAPI + MongoDB Atlas** e o programa de fidelidade **Santo Club**.

O mesmo app roda no **Android**, no **iOS** e no **navegador**.

```
SantoPresentesc/
├── frontend/                 # App Expo (React Native + TypeScript + Expo Router)
│   ├── app/                  # Telas (rotas por arquivo)
│   │   ├── _layout.tsx       # Provedores, fontes e tela de carregamento
│   │   ├── (tabs)/           # Navegação inferior
│   │   │   ├── index.tsx     # Início (hero com parallax, categorias, destaques, Santo Club)
│   │   │   ├── shop.tsx      # Loja (busca, categorias, filtros, paginação)
│   │   │   ├── favorites.tsx # Favoritos
│   │   │   ├── cart.tsx      # Sacola (cupom, pontos, frete)
│   │   │   └── profile.tsx   # Conta, cartão do clube, pedidos, extrato
│   │   ├── product/[slug].tsx# Produto (galeria com zoom, tamanhos, relacionados)
│   │   ├── checkout.tsx      # Endereço com CEP, pagamento, resumo
│   │   ├── order-success.tsx # Confirmação com confete e linha do tempo
│   │   └── auth.tsx          # Login e cadastro (modal)
│   ├── components/           # Card de produto, coração, botão da sacola, barra de abas…
│   ├── contexts/             # Auth, Sacola, Favoritos, Efeitos (toast + voo até a sacola)
│   ├── hooks/useQuote.ts     # Cálculo oficial da sacola no servidor
│   ├── services/             # API, armazenamento seguro, formatação, haptics
│   ├── constants/theme.ts    # Cores, fontes, tamanhos
│   └── types/                # Tipos TypeScript
├── backend/                  # API Python (FastAPI + MongoDB)
├── start-backend.bat / .sh
└── start-app.bat / .sh
```

---

## 1. Pré-requisitos

- **Python 3.11+** (backend)
- **Node.js 20+** (app)
- **Expo Go** no celular (App Store / Play Store), se quiser testar no aparelho
- Conta gratuita no **MongoDB Atlas**

## 2. Conectar ao MongoDB Atlas

1. Crie um cluster em https://cloud.mongodb.com (o M0 gratuito serve).
2. **Database Access** → crie um usuário e senha.
3. **Network Access** → libere seu IP (ou `0.0.0.0/0` só para testes).
4. **Database → Connect → Drivers** → copie a connection string.
5. Copie `backend/.env.example` para `backend/.env` e preencha `MONGODB_URI` e `JWT_SECRET`
   (gere com `python -c "import secrets; print(secrets.token_urlsafe(64))"`).

## 3. Rodar

**Windows:** abra `start-backend.bat` e depois `start-app.bat`.
**macOS / Linux:** `./start-backend.sh` em um terminal e `./start-app.sh` em outro.

- Na primeira vez, o backend cria o ambiente Python, instala tudo e **popula o catálogo** de exemplo.
- Na primeira vez, o app roda `npm install` e `npx expo install --fix` (que acerta as versões de todos os pacotes para o Expo SDK 58).
- No terminal do Expo: **escaneie o QR code com o Expo Go**, ou aperte **W** para abrir no navegador.

A API fica em `http://localhost:8000` (documentação interativa em `/docs`).

### Celular na mesma rede
O app descobre sozinho o IP do computador que está rodando o Expo e chama a API na porta 8000. Para funcionar:
- celular e computador na **mesma rede Wi-Fi**;
- o backend precisa rodar com `--host 0.0.0.0` (os scripts já fazem isso);
- no Windows, permita o Python no **Firewall** quando ele perguntar.

Se a API estiver em outro endereço, crie `frontend/.env` com `EXPO_PUBLIC_API_URL=https://seu-dominio/api`.

### Criar um administrador
```bash
cd backend
python -m scripts.create_admin admin@santopresentesc.com.br "Seu Nome" 'SenhaForte123'
```

---

## 4. O que o app faz

| Recurso | Onde |
|---|---|
| **Tela de carregamento** com a logo oficial: revelação de cima para baixo, brilho champanhe ao fundo, linha terracota com o progresso real e dissolução suave para a página inicial | `components/AppLoader.tsx`, `app/_layout.tsx` |
| **Efeitos de rolagem**: parallax e zoom no hero e na foto do produto, barra superior que ganha fundo, seções que sobem ao aparecer, faixa de avisos em movimento | `app/(tabs)/index.tsx`, `components/Reveal.tsx` |
| **Adicionar à sacola**: a foto voa até o ícone da sacola, o ícone balança, o contador pulsa, o botão vira ✓, vibração e aviso com "Ver sacola" | `components/AddToCartButton.tsx`, `contexts/FxContext.tsx`, `components/TabBar.tsx` |
| **Curtir**: coração pulsa com anel, partículas e coraçõezinhos que sobem; vibração; o ícone de Favoritos balança; salvo na conta | `components/HeartButton.tsx` |
| Escolha de **tamanho** obrigatória (o seletor balança se faltar) | `app/product/[slug].tsx` |
| Loja com busca, categorias, ordenação, faixa de preço, paginação infinita e skeleton | `app/(tabs)/shop.tsx` |
| Sacola com quantidades, remover com "Desfazer", barra de frete grátis, cupom, uso de pontos e tipo de entrega | `app/(tabs)/cart.tsx` |
| Checkout com CEP automático (ViaCEP), pagamento por **Pix ou cartão de crédito** e mensagem de presente | `app/checkout.tsx` |
| Confirmação com check desenhado, confete e linha do tempo do pedido | `app/order-success.tsx` |
| Login/cadastro com medidor de força de senha; sessão salva com **SecureStore** | `app/auth.tsx`, `services/storage.ts` |
| Conta: seção **Santo Club** com o cartão preto exclusivo (número, titular, membro desde, pontos) e extrato; pedidos com linha do tempo e cancelamento; edição de dados; sair | `app/(tabs)/profile.tsx`, `components/MemberCard.tsx` |
| Favoritos de visitante passam para a conta ao entrar | `contexts/FavoritesContext.tsx` |

## 5. Santo Club — cartão único (configurável no `backend/.env`)

- Todo cliente recebe o **mesmo cartão Santo Club** no cadastro. Não há níveis nem categorias.
- O cartão tem número próprio (fixo por cliente), nome do titular, data de adesão e saldo de pontos.
- **Boas-vindas:** 100 pontos (`LOYALTY_WELCOME_BONUS`).
- **Ganho:** 1 ponto a cada R$ 1 pago em peças, após cupom e pontos e sem frete (`LOYALTY_POINTS_PER_REAL`). **Os pontos só entram quando o pagamento é aprovado.**
- **Resgate:** 100 pontos = R$ 5, mínimo 100 pontos, até 30% do valor das peças.
- Cancelar o pedido devolve pontos, estoque e uso do cupom.

## Identidade visual

- Logo oficial em `frontend/assets/`: `logo.png` (cor original, fundo transparente), `logo-light.png` (versão clara para fundos escuros, mesmo desenho e proporção) e `logo-original.png` (recorte da arte enviada).
- Paleta derivada da logo (`frontend/constants/theme.ts`): creme `#F5F5EF`, terracota `#8F3013`, preto quente `#141110`, champanhe `#D9C8A4`.
- Ícone do app, ícone adaptativo do Android, favicon e splash usam a logo oficial.

## 6. Segurança e consistência

- Senhas com **bcrypt**; sessão com **JWT**; no celular o token fica no **Keychain/Keystore** (SecureStore).
- O servidor recalcula **todos** os preços, descontos, frete e pontos. O app só exibe.
- Estoque, pontos e cupom são reservados com **updates atômicos condicionais** e desfeitos se algo falhar: sem venda acima do estoque, sem saldo negativo.
- Aprovação de pagamento **idempotente** (pontos nunca creditados duas vezes).
- Rotas `/api/admin/*` só para `role: admin`. Nenhuma credencial vai para o app.

## 7. API

Base `http://<servidor>:8000/api` — documentação completa em `/docs`.

| Método | Rota | Auth | Descrição |
|---|---|---|---|
| GET | `/categories` | – | Categorias |
| GET | `/products?category=&q=&min_price=&max_price=&featured=&sort=&page=&limit=` | – | Catálogo (centavos) |
| GET | `/products/{slug}` | – | Produto + relacionados |
| POST | `/auth/register`, `/auth/login` | – | → `{token, user}` |
| GET/PATCH | `/auth/me` | ✓ | Perfil |
| GET · PUT/DELETE | `/favorites` · `/favorites/{id}` | ✓ | Favoritos |
| GET | `/loyalty` | ✓ | Cartão Santo Club, saldo e extrato |
| POST | `/checkout/quote` | opcional | Totais, frete e pontos |
| POST · GET | `/orders` | ✓ | Criar / listar pedidos |
| POST | `/orders/{id}/cancel` | ✓ | Cancelar (aguardando pagamento) |
| GET | `/admin/dashboard` | admin | Faturamento, estoque baixo, mais vendidos |
| PATCH | `/admin/orders/{id}/status` | admin | Avançar status (`pagamento_aprovado` credita pontos) |
| POST/PATCH/DELETE | `/admin/products[/{id}]` | admin | Produtos |
| POST | `/admin/coupons` | admin | Cupons |

## 8. Antes de publicar

1. **Catálogo real**: `backend/scripts/seed_data.json` traz 12 peças **de exemplo** (nomes, preços e estoques fictícios, fotos do Unsplash). Troque pelas peças da loja e hospede as fotos próprias. O estoque é por produto; se precisar controlar estoque **por tamanho**, isso é uma evolução do modelo.
2. **Pagamento**: o pedido nasce *aguardando pagamento*. Integre Mercado Pago ou Stripe com as chaves no `.env` e um webhook que valide a assinatura e chame `services.orders.approve_payment(...)`. Até lá, a aprovação é manual pelo admin. Nenhum pagamento é simulado.
3. **Ainda não implementado**: recuperação de senha por e-mail, notificações push (Expo Notifications) e o painel administrativo visual (a API de admin já existe).
4. **Publicar nas lojas**: API em HTTPS, `EXPO_PUBLIC_API_URL` apontando para ela, ícone e splash próprios em `frontend/assets/`, e builds com `eas build`.

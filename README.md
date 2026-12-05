# SantoPresentesc — Moda católica

App da loja **SantoPresentesc** (oversized, camisetas estampadas, moletons e babylooks) feito em **Expo**, com backend **FastAPI + MongoDB Atlas** e o programa de fidelidade **Santo Club**.

O mesmo app roda no **Android**, no **iOS** e no **navegador**. O **painel administrativo** é um site separado, em **React + TypeScript (Vite)**, para usar no computador.

```
SantoPresentesc/
├── frontend/                 # App Expo (React Native + TypeScript + Expo Router)
│   ├── app/                  # Telas (rotas por arquivo)
│   │   ├── _layout.tsx       # Provedores, fontes e tela de carregamento
│   │   ├── (tabs)/           # Navegação inferior
│   │   │   ├── index.tsx     # Início (hero com parallax, categorias, destaques, Santo Club)
│   │   │   ├── shop.tsx      # Loja (busca, categorias, filtros, paginação)
│   │   │   ├── favorites.tsx # Favoritos
│   │   │   ├── cart.tsx      # Sacola (cupom, resgates, frete)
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
├── admin/                    # Painel administrativo (React + TypeScript + Vite) — separado do app
│   ├── src/pages/            # Login, Visão geral, Pedidos, Produtos, Categorias, Cupons, Clientes
│   ├── src/components/       # Menu lateral, upload de fotos, gráfico de vendas
│   └── src/lib/              # API, login, rotas, formatação
├── backend/                  # API Python (FastAPI + MongoDB)
├── start-backend.bat / .sh
├── start-app.bat / .sh
└── start-admin.bat / .sh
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

**Windows:** abra `start-backend.bat`, depois `start-app.bat` (loja) e/ou `start-admin.bat` (painel).
**macOS / Linux:** `./start-backend.sh`, `./start-app.sh` e `./start-admin.sh`, cada um em um terminal.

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
| Sacola com quantidades, remover com "Desfazer", barra de frete grátis, cupom, peças resgatadas com pontos e tipo de entrega | `app/(tabs)/cart.tsx` |
| Checkout com CEP automático (ViaCEP), pagamento por **Pix ou cartão de crédito** e mensagem de presente | `app/checkout.tsx` |
| Confirmação com check desenhado, confete e linha do tempo do pedido | `app/order-success.tsx` |
| Login/cadastro com medidor de força de senha; sessão salva com **SecureStore** | `app/auth.tsx`, `services/storage.ts` |
| Conta: seção **Santo Club** com o cartão preto exclusivo (número, titular, membro desde, pontos) e extrato; pedidos com linha do tempo e cancelamento; edição de dados; sair | `app/(tabs)/profile.tsx`, `components/MemberCard.tsx` |
| Favoritos de visitante passam para a conta ao entrar | `contexts/FavoritesContext.tsx` |
| **Estoque por tamanho**: tamanhos esgotados aparecem riscados e a sacola respeita o estoque de cada tamanho | `app/product/[slug].tsx`, `backend/app/services/stock.py` |
| **Frete por CEP** (Melhor Envio, ou tabela fixa sem token) com frete grátis acima de R$ 299 | `app/checkout.tsx`, `backend/app/services/shipping.py` |
| **Pagamento dentro do app** (Mercado Pago Checkout Transparente, API de Orders): Pix com QR Code e copia e cola; cartão de crédito em até 6x com formulário próprio. Sem boleto e sem sair do app | `app/order-success.tsx`, `components/payment/`, `backend/app/services/payments.py` |
| **CPF verificado** no cadastro (dígitos, 1 conta por CPF e, com Serpro, consulta na Receita) | `app/auth.tsx`, `backend/app/services/cpf.py` |
| **Cupom: 1 uso por pessoa** (por conta e por CPF; pedido cancelado libera) | `backend/app/services/pricing.py`, `orders.py` |
| **Esqueci minha senha**: código de 6 dígitos por e-mail | `app/forgot-password.tsx` |
| **Termos, privacidade e trocas** | `app/legal/[doc].tsx`, `constants/legal.ts` |
| **Painel administrativo** (site separado) | pasta `admin/` |

## 5. Santo Club — cartão único (configurável no `backend/.env`)

- Todo cliente recebe o **mesmo cartão Santo Club** no cadastro. Não há níveis nem categorias.
- O cartão tem número próprio (fixo por cliente), nome do titular, data de adesão e saldo de pontos.
- **Boas-vindas:** 100 pontos (`LOYALTY_WELCOME_BONUS`).
- **Ganho:** 1 ponto a cada R$ 1 pago em peças, após cupom e sem frete (`LOYALTY_POINTS_PER_REAL`). **Os pontos só entram quando o pagamento é aprovado.**
- **Resgate só por produto:** pontos **nunca** viram desconto ou dinheiro. No painel, cada peça pode ter um **Preço em pontos** (campo opcional). Essas peças aparecem em **Resgates** (`app/rewards.tsx`) e na página do produto com o botão **Resgatar por X pontos**. A peça resgatada entra na sacola por R$ 0; o cliente paga só o frete (ou nada, se houver frete grátis).
- O servidor confere saldo, estoque do tamanho e preço em pontos; se o pedido for cancelado, os pontos usados voltam.
- No painel → **Clientes**, é possível creditar ou debitar pontos manualmente (com motivo, que aparece no extrato do cliente).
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
| POST | `/shipping/options` | – | Opções de frete para um CEP |
| POST | `/orders/{id}/pay/pix` | ✓ | Gera o Pix (QR Code + copia e cola) |
| GET | `/orders/{id}/installments?bin=` | ✓ | Bandeira e parcelas do cartão |
| POST | `/orders/{id}/pay/card` | ✓ | Paga com o token do cartão |
| GET | `/payments/config` | – | Chave pública e formas disponíveis |
| PUT | `/auth/cpf` | ✓ | Cadastra o CPF (contas antigas) |
| POST | `/orders/{id}/payment/refresh` | ✓ | Confere o pagamento no Mercado Pago |
| POST | `/auth/forgot-password`, `/auth/reset-password` | – | Recuperação de senha |
| POST | `/payments/webhook` | assinatura | Notificações do Mercado Pago |
| GET | `/images/{id}` | – | Fotos enviadas pelo painel |
| GET | `/admin/dashboard` | admin | Faturamento, estoque baixo, mais vendidos |
| PATCH | `/admin/orders/{id}/status` | admin | Avançar status (`pagamento_aprovado` credita pontos) |
| POST/PATCH/DELETE | `/admin/products[/{id}]` | admin | Produtos |
| GET/POST · PATCH | `/admin/coupons` · `/admin/coupons/{code}` | admin | Cupons |
| GET/POST · PATCH | `/admin/categories` · `/admin/categories/{slug}` | admin | Categorias |
| POST | `/admin/images` | admin | Envio de fotos |
| GET | `/admin/orders`, `/admin/orders/{id}`, `/admin/customers` | admin | Pedidos e clientes |

## 8. Painel administrativo (site separado, no computador)

O painel fica na pasta **`admin/`**: um site em **React + TypeScript (Vite)**, independente do app Expo. Ele usa a mesma API, mas só aceita contas com `role: admin`.

1. Crie o administrador (uma vez): `cd backend` e `python -m scripts.create_admin seu@email.com "Seu Nome" "SenhaForte123"`.
2. Com o backend rodando, abra `start-admin.bat` (ou `cd admin`, `npm install`, `npm run dev`).
3. Acesse **http://localhost:5173** e entre com o e-mail e a senha do administrador.

O endereço da API vem de `admin/.env` (`VITE_API_URL`, padrão `http://localhost:8000/api`). O backend já libera o painel local no CORS (`ADMIN_ORIGINS`); em produção, coloque ali a URL publicada do painel.

| Tela | O que faz |
|---|---|
| Visão geral | Faturamento, pedidos pagos, números do Santo Club, a enviar, aguardando pagamento, clientes, gráfico de vendas dos últimos 30 dias, estoque baixo por tamanho e mais vendidos |
| Pedidos | Filtros por status e busca pelo número. No detalhe: cliente (e-mail/WhatsApp), endereço, peças, mensagem de presente; verificar pagamento no Mercado Pago, confirmar manualmente, avançar status (preparando → enviado com código de rastreio → entregue) e cancelar |
| Produtos | Cadastrar e editar: fotos (arrastar e soltar, reordenar, definir capa), preço e promoção, categoria, **estoque por tamanho**, peso, **preço em pontos**, destaque, ativo/inativo; filtros por categoria, estoque baixo e resgatáveis |
| Cupons | Criar (percentual, mínimo, limite de usos, validade) e ativar/desativar |
| Categorias | Criar e trocar a foto |
| Clientes | Busca, total gasto, pedidos pagos, pontos e ajuste manual de pontos |

## 9. Roteiro de teste (faça antes de publicar)

1. Backend rodando (`start-backend`) e app aberto (`npx expo start`).
2. Crie uma conta no app → o cartão Santo Club aparece com 100 pontos.
3. Escolha uma peça, um **tamanho**, adicione à sacola e vá ao checkout.
4. Digite um CEP → aparecem as opções de entrega → confirme.
5. Na tela de pagamento:
   - **com** as credenciais de teste do Mercado Pago (`MERCADOPAGO_ACCESS_TOKEN` + `MERCADOPAGO_PUBLIC_KEY`): na aba **Cartão**, use um cartão de teste do Mercado Pago com o nome do titular `APRO` (aprovado) ou `OTHE` (recusado); na aba **Pix**, o QR Code e o copia e cola aparecem na tela;
   - **sem** token: entre como admin → Pedidos → o pedido → **Confirmar pagamento manualmente**.
6. Confira: os pontos entraram no cartão, o estoque do tamanho baixou e o pedido aparece em **Para enviar** no painel.
7. Avance o pedido até **Entregue** pelo painel e acompanhe a linha do tempo no perfil do cliente.
8. Teste **Esqueci minha senha** (sem SMTP, o código aparece no terminal do backend).

## 10. Publicação

O passo a passo completo está em **[docs/PUBLICACAO.md](docs/PUBLICACAO.md)**: banco de produção, servidor no Render (`render.yaml` + `backend/Dockerfile`), Mercado Pago, Melhor Envio, e-mail, textos legais, app nas lojas com EAS (`frontend/eas.json`) e site.

### O que depende de você
- **Peças reais:** cadastre pelo painel e desative as 12 peças de exemplo.
- **Contas e credenciais:** Mercado Pago, Melhor Envio, SMTP, Expo, Google Play/Apple.
- **Textos legais:** preencha os [CAMPOS] em `frontend/constants/legal.ts` e peça a revisão de um advogado.

### Ainda não implementado
- Notificações push de status do pedido
- Avaliações de clientes
- Serviço em Java (opcional, para relatórios e notificações)
- Emissão de nota fiscal

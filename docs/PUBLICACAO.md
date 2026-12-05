# Guia de publicação — SantoPresentesc

Siga na ordem. Cada etapa diz o que você precisa criar e qual variável preencher.

## 1. Banco de dados de produção (MongoDB Atlas)
1. No Atlas, crie um **projeto separado** para produção (não use o banco de testes).
2. Crie o usuário do banco com **Read and write to any database**.
3. Em **Network Access**, libere o acesso do servidor. No Render, a forma mais simples é `0.0.0.0/0`; nesse caso, use uma senha forte.
4. Guarde a connection string. Ela vai em `MONGODB_URI`.

## 2. Hospedar o backend (Render)
1. Suba o projeto para um repositório no GitHub (o `.gitignore` já impede o envio do `.env`).
2. No Render: **New → Blueprint** → escolha o repositório. Ele lê o `render.yaml`.
3. Preencha as variáveis pedidas:
   - `MONGODB_URI`: do passo 1
   - `PUBLIC_URL`: o endereço do serviço, por exemplo `https://santopresentesc-api.onrender.com`. Depois, se quiser, configure um domínio próprio, como `https://api.santopresentesc.com.br`.
   - `CORS_ORIGINS`: o endereço do site, se publicar a versão web (por exemplo `https://santopresentesc.com.br`)
4. Teste: `https://SEU-ENDERECO/api/health` deve responder `{"status":"ok"}`.
5. Popule o catálogo e crie o admin. No Render, em **Shell**:
   ```
   python -m scripts.seed
   python -m scripts.create_admin seu@email.com "Seu Nome" 'SenhaForte123'
   ```

6. **Painel administrativo:** o mesmo Blueprint cria o site estático `santopresentesc-admin` (pasta `admin/`). Preencha:
   - `VITE_API_URL`: `https://SEU-ENDERECO/api`
   - `VITE_STORE_URL` (opcional): o endereço da loja
   Depois copie a URL do painel (ex.: `https://santopresentesc-admin.onrender.com`) para a variável `ADMIN_ORIGINS` do backend e reinicie a API. O painel não aparece no Google (`noindex`) e só aceita contas de administrador.

> Plano gratuito do Render: o servidor "dorme" depois de um tempo sem uso e demora uns 30 s para acordar. Para a loja no ar, use um plano pago.

## 3. Pagamentos (Mercado Pago — dentro do app)
O cliente paga sem sair do app: **Pix** (QR Code + copia e cola) e **cartão de crédito** (formulário próprio, até `MAX_INSTALLMENTS` parcelas). O Mercado Pago continua processando por trás — é ele que fala com os bancos —, mas o cliente não é mais levado para a página dele.

1. Acesse <https://www.mercadopago.com.br/developers> → **Suas integrações → Criar aplicação** (solução: **Checkout Transparente**, tipo de API: **API de Orders**).
2. Em **Credenciais**, copie:
   - **Access Token** → `MERCADOPAGO_ACCESS_TOKEN` (secreto, só no servidor);
   - **Public Key** → `MERCADOPAGO_PUBLIC_KEY` (o app usa para proteger os dados do cartão; sem ela, só o Pix aparece).
3. **Testes:** use as credenciais de **Testes → Credenciais de teste** (também começam com `APP_USR`), deixe `MERCADOPAGO_TEST_MODE=true` e use os cartões de teste do Mercado Pago (nome do titular `APRO` = aprovado, `OTHE` = recusado).
4. **Produção:** troque pelas credenciais de produção e mude `MERCADOPAGO_TEST_MODE=false`. Para receber Pix, a conta do Mercado Pago precisa ter uma **chave Pix cadastrada**.
5. **Webhook:** em **Webhooks → Configurar notificações**:
   - URL: `https://SEU-ENDERECO/api/payments/webhook`
   - evento: **Order (Mercado Pago)**
   - copie a **assinatura secreta** para `MERCADOPAGO_WEBHOOK_SECRET`
6. Segurança: o número do cartão vai do aparelho direto ao Mercado Pago e volta como um token de uso único. O servidor só recebe o token; nada do cartão é salvo. Cada pedido aceita até `MAX_CARD_ATTEMPTS` tentativas de cartão.

### Verificação de CPF na Receita (opcional)
Sem configuração, o CPF é validado pelos dígitos verificadores e só pode existir em **uma conta**. Para conferir na Receita Federal (CPF existente, situação regular, nome e data de nascimento):
1. Contrate a **Consulta CPF** na loja do Serpro (<https://loja.serpro.gov.br>). É cobrada por consulta.
2. Copie a **Consumer Key** e o **Consumer Secret** para `SERPRO_CONSUMER_KEY` e `SERPRO_CONSUMER_SECRET`.
3. Confira na documentação do seu contrato o endereço da consulta v3 e ajuste `SERPRO_CPF_URL` se for diferente (use `{cpf}` e `{nascimento}` no lugar dos valores).

7. Boleto já vem bloqueado pelo código. O cliente só vê **Pix** ou **cartão de crédito**.

O pagamento é confirmado de duas formas: pelo webhook e por uma consulta automática que o app faz a cada poucos segundos enquanto a tela de pagamento está aberta. Pedidos não pagos em 48 h (`ORDER_PAYMENT_TIMEOUT_HOURS`) são cancelados sozinhos e o estoque volta.

## 4. Frete (Melhor Envio)
1. Crie conta em <https://melhorenvio.com.br> com o CNPJ/CPF da loja.
2. Gere um token: **Integrações → Permissões de acesso → Gerar novo token** (permissão de cotação de frete).
   - Para testar, crie conta também em <https://sandbox.melhorenvio.com.br> e use `MELHORENVIO_SANDBOX=true`.
3. Preencha:
   - `MELHORENVIO_TOKEN`
   - `MELHORENVIO_FROM_CEP`: o CEP de onde você despacha
   - `MELHORENVIO_CONTACT_EMAIL`: o e-mail de contato da loja
   - `MELHORENVIO_SERVICES`: as transportadoras oferecidas (1 = PAC, 2 = SEDEX)
4. Ajuste o tamanho da caixa padrão em `PACKAGE_*_CM` e o peso de cada peça no painel (campo **Peso**).

Sem token, o app usa a tabela fixa (`SHIPPING_STANDARD_CENTS` / `SHIPPING_EXPRESS_CENTS`). O frete grátis acima de `SHIPPING_FREE_FROM_CENTS` vale para a opção mais barata.

## 5. E-mail (recuperação de senha)
Qualquer SMTP funciona. Com Gmail:
1. Ative a verificação em duas etapas na conta Google.
2. Crie uma **senha de app** (Conta Google → Segurança → Senhas de app).
3. Preencha:
   - `SMTP_HOST=smtp.gmail.com`
   - `SMTP_PORT=587`
   - `SMTP_USER`: seu e-mail
   - `SMTP_PASSWORD`: a senha de app
   - `SMTP_FROM=SantoPresentesc <seu@email>`

Sem SMTP, o código aparece só no log do servidor, o que serve apenas para testes.

## 6. Textos legais
Abra `frontend/constants/legal.ts` e substitua tudo o que está entre **[COLCHETES]**: razão social, CNPJ, endereço, e-mail, telefone e a sua regra de troca de tamanho. Peça a revisão de um advogado antes de publicar.

## 7. App nas lojas (Expo EAS)
1. Crie conta em <https://expo.dev> e rode, na pasta `frontend`:
   ```
   npm install -g eas-cli
   eas login
   eas init
   ```
2. Em `frontend/eas.json`, troque `https://api.SEU-DOMINIO.com.br/api` pelo endereço real da API (`PUBLIC_URL` + `/api`).
3. Para gerar um APK de teste para Android: `eas build -p android --profile preview`
4. **Google Play** (taxa única de US$ 25):
   ```
   eas build -p android --profile production
   eas submit -p android
   ```
5. **App Store** (US$ 99 por ano, exige conta Apple Developer):
   ```
   eas build -p ios --profile production
   eas submit -p ios
   ```
6. As lojas pedem: política de privacidade publicada num link público (você pode publicar o texto de `legal.ts` no site), ícone (já em `assets/icon.png`), capturas de tela e descrição.

### Notificações no celular (pedidos)
O cliente ativa em **Perfil → Meus dados → Notificações dos pedidos** e passa a receber aviso de pagamento aprovado, envio (com rastreio), saiu para entrega e entregue — mesmo com o app fechado. Requisitos:
1. `npx eas init` dentro de `frontend` (grava o `projectId` no `app.json`; sem ele o botão avisa que falta configurar).
2. **Android:** crie um projeto no Firebase, gere a chave de conta de serviço (FCM v1) e envie para o Expo em `eas credentials` → Android → *Push Notifications (FCM V1)*.
3. **iOS:** o `eas build` cria a chave de push da Apple automaticamente.
4. Teste num app instalado (`eas build --profile preview --platform android` gera um APK). **No Expo Go as notificações não funcionam** (limitação do Expo desde o SDK 53); lá o botão explica isso.

## 8. Site (versão web, opcional)
```
cd frontend
EXPO_PUBLIC_API_URL=https://SEU-ENDERECO/api npx expo export -p web
```
A pasta `dist/` gerada pode ser publicada em Netlify, Vercel ou Render (Static Site). Lembre de pôr o domínio do site em `CORS_ORIGINS`.

## 9. Checklist antes de abrir a loja
- [ ] Produtos reais cadastrados pelo painel (fotos, preços, tamanhos e estoque) e os 12 de exemplo desativados
- [ ] Compra de teste completa com credenciais **de teste** do Mercado Pago: pedido → pagamento → status "Pago" → pontos no cartão
- [ ] Credenciais de **produção** do Mercado Pago e webhook configurados
- [ ] Frete conferido com 3 CEPs diferentes (capital, interior, outro estado)
- [ ] Recuperação de senha testada com e-mail real
- [ ] Textos legais preenchidos e revisados
- [ ] `JWT_SECRET` forte e `PUBLIC_URL` em HTTPS

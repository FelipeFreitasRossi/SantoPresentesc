/*
 * MODELOS de documentos legais. Antes de publicar:
 * 1) troque os campos entre [COLCHETES] pelos dados da empresa;
 * 2) peça a revisão de um advogado — estes textos são um ponto de partida, não aconselhamento jurídico.
 */
export const COMPANY = {
  name: "[RAZÃO SOCIAL DA EMPRESA]",
  cnpj: "[CNPJ]",
  address: "[ENDEREÇO COMPLETO]",
  email: "[E-MAIL DE ATENDIMENTO]",
  phone: "[WHATSAPP / TELEFONE]",
  /** Somente números com DDI, ex.: 5547999990000 (deixe vazio para esconder o botão) */
  whatsapp: "",
  /** Usuário do Instagram sem @ (deixe vazio para esconder) */
  instagram: "",
  updated: "[DATA DA ÚLTIMA ATUALIZAÇÃO]",
};

export interface LegalDoc {
  title: string;
  sections: { heading: string; body: string }[];
}

export const LEGAL: Record<string, LegalDoc> = {
  termos: {
    title: "Termos de uso",
    sections: [
      {
        heading: "1. Quem somos",
        body: `A SantoPresentesc é uma loja de moda católica operada por ${COMPANY.name}, CNPJ ${COMPANY.cnpj}, com sede em ${COMPANY.address}. Atendimento: ${COMPANY.email} · ${COMPANY.phone}.`,
      },
      {
        heading: "2. Cadastro",
        body: "Para comprar é preciso criar uma conta com dados verdadeiros. Você é responsável por manter sua senha em sigilo. Podemos suspender contas usadas de forma fraudulenta.",
      },
      {
        heading: "3. Produtos, preços e estoque",
        body: "As fotos são ilustrativas e as cores podem variar levemente conforme a tela. Preços e disponibilidade podem mudar sem aviso, mas o valor confirmado no fechamento do pedido é o que vale. O estoque fica reservado enquanto o pedido aguarda pagamento, pelo prazo informado no app.",
      },
      {
        heading: "4. Pagamento",
        body: "Aceitamos Pix e cartão de crédito, pagos dentro do app e processados pelo Mercado Pago. Não aceitamos boleto. Os dados do cartão vão direto ao Mercado Pago; a SantoPresentesc não vê nem armazena o número do cartão. O pedido só segue para separação depois da confirmação do pagamento. Cupons de desconto valem uma vez por pessoa (por conta e por CPF) e não são cumulativos; se o pedido for cancelado antes do pagamento, o cupom pode ser usado de novo. Para comprar é preciso informar um CPF válido, que fica vinculado a uma única conta.",
      },
      {
        heading: "5. Entrega",
        body: "O prazo de entrega começa a contar após a aprovação do pagamento e é informado no checkout conforme o CEP e a modalidade escolhida. O código de rastreio fica disponível em Meus pedidos.",
      },
      {
        heading: "6. Santo Club",
        body: "O cartão Santo Club é gratuito e criado automaticamente no cadastro. Os pontos são creditados após a aprovação do pagamento, não têm valor em dinheiro, não podem ser transferidos e só podem ser trocados por peças da loja marcadas como disponíveis para resgate, pelo valor em pontos exibido no app. Os pontos nunca são convertidos em desconto, crédito ou dinheiro. No resgate, o cliente paga apenas o frete, quando houver. Se um pedido com resgate for cancelado, os pontos usados voltam ao saldo; pedidos cancelados ou estornados têm os pontos ganhos ajustados.",
      },
      {
        heading: "7. Trocas e devoluções",
        body: "Consulte a Política de trocas e devoluções disponível no app.",
      },
      {
        heading: "8. Alterações e foro",
        body: `Estes termos podem ser atualizados; a versão vigente fica sempre disponível no app. Fica eleito o foro do domicílio do consumidor. Última atualização: ${COMPANY.updated}.`,
      },
    ],
  },
  privacidade: {
    title: "Política de privacidade",
    sections: [
      {
        heading: "1. Controlador dos dados",
        body: `${COMPANY.name} (CNPJ ${COMPANY.cnpj}) é a controladora dos seus dados pessoais, nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018). Contato do encarregado: ${COMPANY.email}.`,
      },
      {
        heading: "2. Dados que coletamos",
        body: "Nome, e-mail, telefone, CPF e data de nascimento (para identificar o comprador, emitir a nota fiscal, evitar fraudes e garantir as regras de cupons; o CPF pode ser conferido na base da Receita Federal por meio do Serpro), endereço de entrega, histórico de pedidos, favoritos e pontos do Santo Club. Dados de pagamento (como número do cartão) são tratados diretamente pelo Mercado Pago e não ficam com a SantoPresentesc.",
      },
      {
        heading: "3. Para que usamos",
        body: "Para criar e manter sua conta, processar e entregar pedidos, calcular frete, prevenir fraudes, manter o programa Santo Club, recuperar sua senha e prestar atendimento. Comunicações de marketing só com o seu consentimento.",
      },
      {
        heading: "4. Com quem compartilhamos",
        body: "Somente com quem é necessário para concluir sua compra: processador de pagamento (Mercado Pago), transportadoras e plataforma de envio (Melhor Envio / Correios), e provedores de hospedagem e banco de dados. Não vendemos seus dados.",
      },
      {
        heading: "5. Segurança e retenção",
        body: "Senhas são armazenadas com criptografia (hash) e a sessão no celular fica no armazenamento seguro do aparelho. Guardamos os dados enquanto a conta estiver ativa e pelo prazo exigido pela legislação fiscal e de consumo.",
      },
      {
        heading: "6. Seus direitos",
        body: `Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados e revogar consentimentos pelo e-mail ${COMPANY.email}. Última atualização: ${COMPANY.updated}.`,
      },
    ],
  },
  trocas: {
    title: "Trocas e devoluções",
    sections: [
      {
        heading: "Direito de arrependimento (7 dias)",
        body: "Em compras pela internet você pode desistir em até 7 dias corridos após o recebimento, sem precisar justificar (art. 49 do Código de Defesa do Consumidor). O valor pago, incluindo o frete, é devolvido.",
      },
      {
        heading: "Troca de tamanho",
        body: "[DEFINA SUA REGRA — ex.: a primeira troca de tamanho é gratuita em até 30 dias, desde que a peça esteja sem uso, com etiqueta e na embalagem original.]",
      },
      {
        heading: "Produto com defeito",
        body: "Peças com defeito podem ser trocadas ou devolvidas em até 90 dias do recebimento (art. 26 do Código de Defesa do Consumidor). O frete de envio e retorno fica por nossa conta.",
      },
      {
        heading: "Como solicitar",
        body: `Envie o número do pedido e fotos da peça para ${COMPANY.email} ou ${COMPANY.phone}. Vamos responder com as instruções de envio.`,
      },
      {
        heading: "Reembolso",
        body: "Pix: devolvido na mesma conta em até [X] dias úteis após recebermos a peça. Cartão de crédito: estorno solicitado ao Mercado Pago, que aparece em até duas faturas, conforme o banco emissor.",
      },
    ],
  },
};

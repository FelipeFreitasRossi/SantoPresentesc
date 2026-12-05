/*
 * Pedido criado → pagamento DENTRO do app.
 * Pix: QR Code + copia e cola, com verificação automática.
 * Cartão: formulário próprio; os dados vão direto ao Mercado Pago (token) e o servidor cobra com o token.
 * Quem confirma o pagamento é sempre o servidor, consultando o Mercado Pago.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, AppState, Easing, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { BackButton } from "@/components/BackButton";
import { Confetti } from "@/components/Confetti";
import { Icon } from "@/components/Icon";
import { OrderTimeline } from "@/components/OrderTimeline";
import { CardPanel } from "@/components/payment/CardPanel";
import { useOrderUpdates } from "@/contexts/RealtimeContext";
import { PixPanel } from "@/components/payment/PixPanel";
import { Button } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { api } from "@/services/api";
import { money, num } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { Order, PaymentConfig, PaymentMethod } from "@/types";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

export default function OrderPaymentScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const { lastOrder } = useCart();
  const { refresh: refreshUser } = useAuth();
  const [order, setOrder] = useState<Order | null>(params.id ? null : lastOrder);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState("");
  const [celebrate, setCelebrate] = useState(false);
  const wasPaid = useRef(false);

  const circle = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const content = useRef(new Animated.Value(0)).current;

  const paid = order?.payment_status === "aprovado";
  const cancelled = order?.status === "cancelado";

  // Carrega o pedido quando aberto a partir de "Meus pedidos"
  useEffect(() => {
    if (params.id) {
      api.order(params.id).then(setOrder).catch(() => router.replace("/profile"));
    } else if (!lastOrder) {
      router.replace("/");
    }
  }, [params.id, lastOrder]);

  const loadConfig = useCallback(() => {
    setConfigError(false);
    api
      .paymentConfig()
      .then(setConfig)
      .catch(() => setConfigError(true)); // falha de conexão não é "pagamento desativado"
  }, []);
  useEffect(loadConfig, [loadConfig]);

  // Começa na forma escolhida no checkout (se estiver disponível)
  const methodSet = useRef(false);
  useEffect(() => {
    if (!order || !config || methodSet.current) return;
    methodSet.current = true;
    setMethod(order.payment_method === "credit_card" && config.card_enabled ? "credit_card" : "pix");
  }, [order, config]);

  useEffect(() => {
    Animated.timing(content, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [content]);

  // Animação de confirmação quando o pagamento é aprovado
  useEffect(() => {
    if (!paid || wasPaid.current) return;
    wasPaid.current = true;
    haptic.success();
    setCelebrate(true);
    refreshUser();
    Animated.sequence([
      Animated.timing(circle, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(tick, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();
  }, [paid, circle, tick, refreshUser]);

  const check = useCallback(async (silent = false) => {
    if (!order || order.payment_status !== "pendente") return;
    if (!silent) setChecking(true);
    try {
      const o = await api.refreshPayment(order.id);
      setOrder(o);
      if (o.payment_status === "pendente" && !silent) setNotice("Ainda não recebemos a confirmação. Se você já pagou, aguarde alguns segundos.");
    } catch {
      if (!silent) setNotice("Não foi possível verificar agora. Tente de novo em instantes.");
    } finally {
      if (!silent) setChecking(false);
    }
  }, [order]);

  // Sempre a versão mais recente de `check`, sem reiniciar timers e ouvintes a cada atualização do pedido
  const checkRef = useRef(check);
  checkRef.current = check;

  // Verifica sozinho quando o cliente volta para o app (ex.: depois de pagar o Pix no app do banco)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st: string) => {
      if (st === "active") checkRef.current(true);
    });
    return () => sub.remove();
  }, []);

  // Enquanto o pedido espera pagamento, pergunta ao servidor a cada 5 s
  const pending = order?.payment_status === "pendente" && order?.status !== "cancelado";
  useEffect(() => {
    if (!pending) return;
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (tries > 180) return clearInterval(t); // ~15 min
      checkRef.current(true);
    }, 5000);
    return () => clearInterval(t);
  }, [pending]);

  const onPaid = useCallback(() => checkRef.current(true), []);

  // Confirmação instantânea: o servidor avisa assim que o pagamento cai ou a loja muda o pedido
  useOrderUpdates((m) => {
    if (m.type === "resync") return checkRef.current(true);
    if (m.order.id === params.id) setOrder(m.order);
  });

  if (!order) {
    return (
      <View style={[styles.loading, { paddingTop: insets.top }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}>
        {/* Depois de criar o pedido, "voltar" leva para Meus pedidos (o checkout já foi concluído) */}
        <BackButton onPress={() => router.replace({ pathname: "/profile", params: { tab: "orders" } })} style={{ marginBottom: 16 }} />
        {paid ? (
          <Svg width={104} height={104} viewBox="0 0 100 100">
            <AnimatedCircle
              cx={50} cy={50} r={46} stroke={colors.ok} strokeWidth={3} fill="none"
              strokeDasharray={[290, 290]}
              strokeDashoffset={circle.interpolate({ inputRange: [0, 1], outputRange: [290, 0] })}
            />
            <AnimatedPath
              d="M30 52l13 13 27-29" stroke={colors.ok} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none"
              strokeDasharray={[70, 70]}
              strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [70, 0] })}
            />
          </Svg>
        ) : (
          <View style={[styles.badge, cancelled && { backgroundColor: "#f6dcda" }]}>
            <Icon name={cancelled ? "close" : "bag"} size={40} color={cancelled ? colors.err : colors.primary} strokeWidth={1.6} />
          </View>
        )}

        <Animated.View
          style={{ alignItems: "center", width: "100%", opacity: content, transform: [{ translateY: content.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}
        >
          <Text style={styles.eyebrow}>PEDIDO {order.number}</Text>
          {paid ? (
            <>
              <Text style={styles.title}>Pagamento aprovado!</Text>
              <Text style={styles.p}>
                Recebemos <Text style={styles.b}>{money(order.total_cents)}</Text>. Agora é com a gente: vamos preparar seu pedido com carinho.
              </Text>
              <Text style={styles.p}>
                <Text style={[styles.b, { color: colors.gold }]}>+{num(order.points_earned ?? order.points_to_earn)} pontos</Text> no seu cartão Santo Club.
              </Text>
            </>
          ) : cancelled ? (
            <>
              <Text style={styles.title}>Pedido cancelado</Text>
              <Text style={styles.p}>
                {order.payment_status === "pago_apos_cancelamento"
                  ? "Recebemos o seu pagamento depois do prazo do pedido. A loja vai entrar em contato para devolver o valor ou combinar o envio."
                  : "Este pedido foi cancelado e as peças voltaram ao estoque."}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.title}>Falta só o pagamento</Text>
              <Text style={styles.p}>
                Seu pedido de <Text style={styles.b}>{money(order.total_cents)}</Text> está reservado. Pague aqui mesmo, sem sair do app.
              </Text>

              {configError ? (
                <View style={{ alignItems: "center", gap: 10, marginTop: 14 }}>
                  <Text style={styles.notice}>Não conseguimos falar com o servidor para carregar as formas de pagamento. Verifique a conexão.</Text>
                  <Button title="Tentar de novo" variant="outline" onPress={loadConfig} />
                </View>
              ) : !config ? (
                <ActivityIndicator color={colors.primary} style={{ marginVertical: 24 }} />
              ) : !config.pix_enabled ? (
                <Text style={styles.notice}>
                  O pagamento online ainda não foi ativado pela loja. Seu pedido está reservado e a loja vai entrar em contato para combinar o pagamento.
                </Text>
              ) : (
                <>
                  <View style={styles.tabs}>
                    {([["pix", "Pix", "pix"], ["credit_card", "Cartão de crédito", "card"]] as const)
                      .filter(([m]) => m === "pix" || config.card_enabled)
                      .map(([m, label, icon]) => {
                        const on = method === m;
                        return (
                          <Pressable key={m} onPress={() => setMethod(m)} style={[styles.tab, on && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                            <Icon name={icon} size={17} color={on ? colors.cream : colors.ink} />
                            <Text style={[styles.tabTxt, on && { color: colors.cream }]}>{label}</Text>
                          </Pressable>
                        );
                      })}
                  </View>
                  {config.test_mode && <Text style={styles.test}>Modo de teste do Mercado Pago: nenhuma cobrança real.</Text>}
                  {method === "pix" ? (
                    <PixPanel key={`pix-${order.id}`} order={order} onPaid={onPaid} />
                  ) : (
                    <CardPanel key={`card-${order.id}`} order={order} config={config} onResult={setOrder} />
                  )}
                </>
              )}
              <Button title="Já paguei, verificar" variant="ghost" onPress={() => check(false)} loading={checking} style={[styles.full, { marginTop: 10 }]} />
              {!!notice && <Text style={styles.notice}>{notice}</Text>}
              <Text style={styles.small}>As peças ficam reservadas por até 48 horas aguardando o pagamento.</Text>
            </>
          )}

          <View style={styles.card}>
            <OrderTimeline order={order} />
            {order.tracking_code ? <Text style={styles.track}>Código de rastreio: <Text style={styles.b}>{order.tracking_code}</Text></Text> : null}
          </View>

          <Button title="Ver meus pedidos" variant={paid ? "primary" : "outline"} onPress={() => router.replace({ pathname: "/profile", params: { tab: "orders" } })} style={styles.full} />
          <Button title="Continuar comprando" variant="outline" onPress={() => router.replace("/shop")} style={[styles.full, { marginTop: 10 }]} />
        </Animated.View>
      </ScrollView>
      {celebrate && <Confetti />}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.cream },
  body: { alignItems: "center", paddingHorizontal: 24, maxWidth: 560, width: "100%", alignSelf: "center" },
  badge: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.sand, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.muted, marginTop: 22 },
  title: { fontFamily: fonts.display, fontSize: 40, color: colors.ink, marginTop: 4, marginBottom: 10, textAlign: "center" },
  p: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: "center", marginBottom: 8 },
  b: { fontFamily: fonts.bold, color: colors.ink },
  full: { alignSelf: "stretch", marginTop: 14 },
  notice: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.ink, backgroundColor: colors.sand, padding: 12, borderRadius: 12, marginTop: 14, textAlign: "center" },
  tabs: { flexDirection: "row", alignSelf: "stretch", gap: 8, marginTop: 18, marginBottom: 12 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  tabOn: { backgroundColor: colors.night, borderColor: colors.night },
  tabTxt: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  test: { alignSelf: "stretch", fontFamily: fonts.medium, fontSize: 12, color: "#8a5a12", backgroundColor: "#f3e6cf", padding: 8, borderRadius: 8, textAlign: "center", marginBottom: 10 },
  small: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 12, textAlign: "center" },
  card: { alignSelf: "stretch", backgroundColor: colors.paper, borderRadius: radius.lg, padding: 20, marginVertical: 22, borderWidth: 1, borderColor: colors.line },
  track: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 6 },
});

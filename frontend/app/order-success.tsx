import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { Confetti } from "@/components/Confetti";
import { OrderTimeline } from "@/components/OrderTimeline";
import { Button } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { useCart } from "@/contexts/CartContext";
import { money, num } from "@/services/format";
import { haptic } from "@/services/haptics";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const PAY: Record<string, string> = { pix: "Pix", credit_card: "cartão de crédito" };

export default function OrderSuccessScreen() {
  const insets = useSafeAreaInsets();
  const { lastOrder: order } = useCart();
  const circle = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const content = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!order) {
      router.replace("/");
      return;
    }
    haptic.success();
    Animated.sequence([
      Animated.timing(circle, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(tick, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();
    Animated.timing(content, { toValue: 1, duration: 700, delay: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [order, circle, tick, content]);

  if (!order) return null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 30 }]}>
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

        <Animated.View
          style={{ alignItems: "center", width: "100%", opacity: content, transform: [{ translateY: content.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}
        >
          <Text style={styles.eyebrow}>PEDIDO {order.number}</Text>
          <Text style={styles.title}>Pedido recebido!</Text>
          <Text style={styles.p}>
            Total de <Text style={styles.b}>{money(order.total_cents)}</Text>. Seu pedido está reservado e{" "}
            <Text style={styles.b}>aguardando o pagamento</Text> via {PAY[order.payment_method] ?? order.payment_method}.
          </Text>
          <Text style={styles.p}>
            Quando o pagamento for aprovado, você ganha <Text style={[styles.b, { color: colors.gold }]}>+{num(order.points_to_earn)} pontos</Text> no Santo Club.
          </Text>

          <View style={styles.card}>
            <OrderTimeline order={order} />
          </View>

          <Button title="Acompanhar pedido" onPress={() => router.replace({ pathname: "/profile", params: { tab: "orders" } })} style={{ alignSelf: "stretch" }} />
          <Button title="Continuar comprando" variant="outline" onPress={() => router.replace("/shop")} style={{ alignSelf: "stretch", marginTop: 10 }} />
        </Animated.View>
      </ScrollView>
      <Confetti />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", paddingHorizontal: 24, maxWidth: 560, width: "100%", alignSelf: "center" },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.muted, marginTop: 22 },
  title: { fontFamily: fonts.display, fontSize: 42, color: colors.ink, marginTop: 4, marginBottom: 10, textAlign: "center" },
  p: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: "center", marginBottom: 8 },
  b: { fontFamily: fonts.bold, color: colors.ink },
  card: { alignSelf: "stretch", backgroundColor: colors.paper, borderRadius: 20, padding: 20, marginVertical: 22, borderWidth: 1, borderColor: colors.line },
});

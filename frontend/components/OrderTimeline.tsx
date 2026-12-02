/* Linha do tempo do pedido com etapa atual pulsando. */
import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

import { colors, fonts } from "@/constants/theme";
import { dateTime } from "@/services/format";
import type { Order, OrderStatus } from "@/types";

const STEPS: [OrderStatus, string][] = [
  ["pedido_recebido", "Pedido recebido"],
  ["pagamento_aprovado", "Pagamento aprovado"],
  ["preparando", "Preparando pedido"],
  ["enviado", "Pedido enviado"],
  ["saiu_para_entrega", "Saiu para entrega"],
  ["entregue", "Pedido entregue"],
];

export function OrderTimeline({ order }: { order: Pick<Order, "status" | "timeline"> }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const grow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1500, useNativeDriver: true }));
    loop.start();
    Animated.timing(grow, { toValue: 1, duration: 900, useNativeDriver: false }).start();
    return () => loop.stop();
  }, [pulse, grow]);

  const cancelled = order.status === "cancelado";
  const steps: [OrderStatus, string][] = cancelled ? [STEPS[0], ["cancelado", "Pedido cancelado"]] : STEPS;
  const idx = cancelled ? 1 : STEPS.findIndex(([k]) => k === order.status);

  return (
    <View style={{ marginTop: 6 }}>
      {steps.map(([key, label], i) => {
        const at = order.timeline?.find((t) => t.status === key)?.at;
        const done = i <= idx;
        const current = i === idx && !cancelled && key !== "entregue";
        const dotColor = cancelled && i === 1 ? colors.err : current ? colors.gold : done ? colors.ok : colors.paper;
        return (
          <View key={key} style={styles.row}>
            <View style={styles.rail}>
              {current && (
                <Animated.View
                  style={[
                    styles.halo,
                    {
                      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }),
                      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
                    },
                  ]}
                />
              )}
              <View style={[styles.dot, { backgroundColor: dotColor, borderColor: done ? dotColor : colors.line }]} />
              {i < steps.length - 1 && (
                <View style={styles.lineBg}>
                  {i < idx && (
                    <Animated.View style={[styles.lineFill, { height: grow.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
                  )}
                </View>
              )}
            </View>
            <View style={styles.txt}>
              <Text style={[styles.label, done && styles.labelDone]}>{label}</Text>
              {at && <Text style={styles.at}>{dateTime(at)}</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", minHeight: 46 },
  rail: { width: 22, alignItems: "center" },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2, marginTop: 2 },
  halo: { position: "absolute", top: 2, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.gold },
  lineBg: { flex: 1, width: 2, backgroundColor: colors.line, marginVertical: 2 },
  lineFill: { width: 2, backgroundColor: colors.ok },
  txt: { flex: 1, paddingLeft: 12, paddingBottom: 12 },
  label: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
  labelDone: { fontFamily: fonts.bold, color: colors.ink },
  at: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 1 },
});

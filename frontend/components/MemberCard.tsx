/*
 * Cartão Santo Club — único para todos os clientes (sem níveis).
 * Preto quente, filete champanhe, chip, logo oficial em versão clara e um reflexo de luz que atravessa o cartão.
 * Sem `user`, mostra a prévia do cartão (para visitantes).
 */
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius, shadow } from "@/constants/theme";
import { money, num } from "@/services/format";
import type { User } from "@/types";
import { BrandLogo } from "./Logo";

function sinceLabel(iso: string | null | undefined) {
  if (!iso) return "--/--";
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getFullYear()).slice(2)}`;
}

export function MemberCard({ user, width }: { user?: User | null; width: number }) {
  const h = width / 1.586; // proporção de cartão bancário
  const preview = !user;
  const points = user?.loyalty.points ?? 100;
  const count = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const id = count.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(count, { toValue: points, duration: 1300, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => count.removeListener(id);
  }, [points, count]);

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 900, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(700),
        Animated.timing(sheen, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(5200),
        Animated.timing(sheen, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sheen, enter]);

  const rules = user?.loyalty.rules;
  const value = user ? user.loyalty.points_value_cents : points * 5;

  return (
    <Pressable
      onPressIn={() => Animated.spring(press, { toValue: 0.98, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, friction: 5, useNativeDriver: true }).start()}
      accessibilityLabel={`Cartão Santo Club${user ? ` de ${user.name}, ${points} pontos` : ""}`}
    >
      <Animated.View
        style={[
          styles.card,
          shadow,
          { width, height: h, shadowOpacity: 0.35, shadowRadius: 24 },
          {
            opacity: enter,
            transform: [
              { perspective: 1000 },
              { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              { rotateX: enter.interpolate({ inputRange: [0, 1], outputRange: ["18deg", "0deg"] }) },
              { scale: press },
            ],
          },
        ]}
      >
        <LinearGradient colors={["#1E1A17", colors.night, "#0B0908"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {/* marca d'água com a logo oficial */}
        <View style={[styles.watermark, { right: -h * 0.12, top: -h * 0.1 }]} pointerEvents="none">
          <BrandLogo height={h * 1.25} variant="light" opacity={0.07} />
        </View>
        {/* filete interno champanhe */}
        <View style={styles.inner} pointerEvents="none" />

        <View style={[styles.content, { padding: h * 0.1 }]}>
          <View style={styles.top}>
            <View style={styles.brand}>
              <BrandLogo height={h * 0.26} variant="light" />
              <View>
                <Text style={styles.club}>SANTO CLUB</Text>
                <Text style={styles.member}>CARTÃO DE MEMBRO</Text>
              </View>
            </View>
            <Chip size={h * 0.15} />
          </View>

          <View>
            <View style={styles.ptsRow}>
              <Text style={[styles.pts, { fontSize: h * 0.2, lineHeight: h * 0.23 }]}>{num(shown)}</Text>
              <Text style={styles.ptsLbl}>{preview ? "pontos de boas-vindas" : "pontos"}</Text>
            </View>
            <Text style={styles.value}>
              {preview ? "Seu cartão é criado no cadastro" : `Equivalem a ${money(value)} em descontos`}
            </Text>
          </View>

          <View style={styles.bottom}>
            <View style={{ flex: 1 }}>
              <Text style={styles.number}>{user ? user.loyalty.card.number : "•••• •••• ••••"}</Text>
              <Text style={styles.holder} numberOfLines={1}>{(user?.loyalty.card.holder || "SEU NOME AQUI").toUpperCase()}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.sinceLbl}>MEMBRO DESDE</Text>
              <Text style={styles.since}>{user ? sinceLabel(user.loyalty.card.member_since) : "--/--"}</Text>
            </View>
          </View>
        </View>

        {/* reflexo de luz */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sheen,
            { height: h * 2, top: -h * 0.5, width: width * 0.35 },
            { transform: [{ translateX: sheen.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.6, width * 1.3] }) }, { rotate: "20deg" }] },
          ]}
        >
          <LinearGradient
            colors={["rgba(255,255,255,0)", "rgba(255,248,230,0.10)", "rgba(255,255,255,0)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </Animated.View>
      {rules && (
        <Text style={styles.rule}>
          {String(rules.points_per_real).replace(".", ",")} ponto por real · {rules.min_redeem} pontos = {money(rules.min_redeem * rules.point_value_cents)}
        </Text>
      )}
    </Pressable>
  );
}

/** Chip do cartão em champanhe. */
function Chip({ size }: { size: number }) {
  return (
    <LinearGradient colors={["#E8DAB8", colors.gold2, "#B89E6E"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.chip, { width: size * 1.35, height: size }]}>
      <View style={[styles.chipLine, { top: size * 0.33 }]} />
      <View style={[styles.chipLine, { top: size * 0.66 }]} />
      <View style={[styles.chipV, { left: size * 0.45 }]} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.night },
  watermark: { position: "absolute" },
  inner: { position: "absolute", top: 8, left: 8, right: 8, bottom: 8, borderRadius: radius.lg - 6, borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(217,200,164,0.45)" },
  content: { flex: 1, justifyContent: "space-between" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  club: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3.5, color: colors.gold2 },
  member: { fontFamily: fonts.medium, fontSize: 8.5, letterSpacing: 2, color: "rgba(245,240,228,0.55)", marginTop: 3 },
  ptsRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  pts: { fontFamily: fonts.display, color: colors.onDark },
  ptsLbl: { fontFamily: fonts.medium, fontSize: 12, color: "rgba(245,240,228,0.7)" },
  value: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.gold2, marginTop: 2 },
  bottom: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  number: { fontFamily: fonts.semibold, fontSize: 14, letterSpacing: 2.5, color: colors.onDark },
  holder: { fontFamily: fonts.medium, fontSize: 10, letterSpacing: 2, color: "rgba(245,240,228,0.7)", marginTop: 4 },
  sinceLbl: { fontFamily: fonts.medium, fontSize: 7.5, letterSpacing: 1.5, color: "rgba(245,240,228,0.5)" },
  since: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1.5, color: colors.onDark, marginTop: 2 },
  chip: { borderRadius: 6, overflow: "hidden" },
  chipLine: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: "rgba(20,17,16,0.35)" },
  chipV: { position: "absolute", top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: "rgba(20,17,16,0.35)" },
  sheen: { position: "absolute", left: 0 },
  rule: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, textAlign: "center", marginTop: 12 },
});

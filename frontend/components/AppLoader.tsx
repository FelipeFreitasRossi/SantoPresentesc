/*
 * Tela de carregamento com a logo oficial.
 * 1) a logo é revelada de cima para baixo com um leve crescimento, direto sobre o creme do fundo (sem moldura);
 * 2) uma linha terracota cresce do centro conforme o carregamento real;
 * 3) ao terminar, a logo se aproxima suavemente e a tela se dissolve na página inicial.
 * Todas as animações usam o driver nativo (fluidas mesmo em celulares modestos).
 */
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { colors, fonts, LOGO } from "@/constants/theme";
import { BrandLogo } from "./Logo";

const EASE = Easing.bezier(0.22, 1, 0.36, 1);

export function AppLoader({ progress, onDone, fontsReady }: { progress: number; onDone: () => void; fontsReady: boolean }) {
  const { width, height } = useWindowDimensions();
  const logoH = Math.min(270, height * 0.32, (width * 0.62) / LOGO.ratio);
  const logoW = logoH * LOGO.ratio;
  const lineW = Math.min(220, width * 0.5);

  const reveal = useRef(new Animated.Value(0)).current; // cortina sobre a logo
  const intro = useRef(new Animated.Value(0)).current; // escala/opacidade da logo
  const tagline = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current; // 0..1
  const exit = useRef(new Animated.Value(0)).current;
  const introDone = useRef(false);
  const leaving = useRef(false);
  const latest = useRef(progress);
  latest.current = progress;

  const tryExit = () => {
    if (leaving.current || !introDone.current || latest.current < 100) return;
    leaving.current = true;
    Animated.sequence([
      Animated.delay(80),
      Animated.timing(exit, { toValue: 1, duration: 450, easing: EASE, useNativeDriver: true }),
    ]).start(() => onDone());
  };

  useEffect(() => {
    Animated.parallel([
      Animated.timing(reveal, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(intro, { toValue: 1, duration: 800, easing: EASE, useNativeDriver: true }),
      Animated.timing(tagline, { toValue: 1, duration: 500, delay: 350, easing: EASE, useNativeDriver: true }),
    ]).start(() => {
      introDone.current = true;
      tryExit();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Animated.timing(bar, { toValue: progress / 100, duration: 300, easing: EASE, useNativeDriver: true }).start(() => tryExit());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, { opacity: exit.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }) }]}
      pointerEvents="auto"
    >
      <Animated.View
        style={{
          opacity: Animated.multiply(intro.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
          transform: [
            { scale: Animated.add(intro.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }), exit.interpolate({ inputRange: [0, 1], outputRange: [0, 0.08] })) },
          ],
        }}
      >
        <View style={{ width: logoW, height: logoH, overflow: "hidden" }}>
          <BrandLogo height={logoH} />
          {/* cortina creme que desliza para baixo revelando a logo */}
          <Animated.View
            style={[
              styles.curtain,
              { height: logoH * 1.4, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [-logoH * 0.4, logoH] }) }] },
            ]}
          >
            <LinearGradient colors={["rgba(245,245,239,0)", colors.cream]} style={{ height: logoH * 0.4 }} />
            <View style={{ flex: 1, backgroundColor: colors.cream }} />
          </Animated.View>
        </View>
      </Animated.View>

      <Animated.View
        style={{
          alignItems: "center",
          marginTop: 34,
          opacity: Animated.multiply(tagline, exit.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" })),
          transform: [{ translateY: tagline.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }}
      >
        <View style={[styles.track, { width: lineW }]}>
          <Animated.View style={[styles.fill, { width: lineW, transform: [{ scaleX: bar }] }]} />
        </View>
        <Text style={[styles.tag, !fontsReady && { fontFamily: undefined }]}>MODA CATÓLICA  ·  VISTA SUA FÉ</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.cream, alignItems: "center", justifyContent: "center", zIndex: 100 },
  curtain: { position: "absolute", left: 0, right: 0, top: 0 },
  track: { height: 1.5, backgroundColor: "rgba(143,48,19,0.12)", overflow: "hidden", alignItems: "center" },
  fill: { height: "100%", backgroundColor: colors.primary },
  tag: { fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 4, color: colors.primary, marginTop: 16, opacity: 0.85 },
});

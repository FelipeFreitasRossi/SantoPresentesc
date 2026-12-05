/* Componentes básicos de interface reutilizáveis. */
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, TextInput, View,
  type ImageStyle, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from "react-native";

import { colors, fonts, radius } from "@/constants/theme";
import { resolveImage } from "@/services/config";
import { haptic } from "@/services/haptics";
import { Icon, type IconName } from "./Icon";
import { BrandLogo } from "./Logo";

/* ---------- Pressable com efeito de "afundar" ---------- */
export function PressableScale({
  children, style, scaleTo = 0.96, haptics = true, onPress, ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; haptics?: boolean; children: ReactNode }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, friction: 6, tension: 220, useNativeDriver: true }).start();
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        to(scaleTo);
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptics) haptic.light();
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ---------- Botão ---------- */
type ButtonVariant = "primary" | "gold" | "outline" | "ghost" | "light";
export function Button({
  title, onPress, variant = "primary", loading, disabled, icon, style, small,
}: {
  title: string; onPress?: () => void; variant?: ButtonVariant; loading?: boolean; disabled?: boolean;
  icon?: IconName; style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const palette: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
    primary: { bg: colors.primary, fg: colors.onDark },
    gold: { bg: colors.gold2, fg: colors.night },
    outline: { bg: "transparent", fg: colors.ink, border: colors.ink },
    ghost: { bg: "transparent", fg: colors.white, border: "rgba(255,255,255,0.6)" },
    light: { bg: colors.paper, fg: colors.ink },
  };
  const p = palette[variant];
  const inactive = disabled || loading;
  return (
    <PressableScale
      onPress={inactive ? undefined : onPress}
      disabled={inactive}
      style={[
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: p.bg, borderColor: p.border ?? p.bg, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      {variant === "gold" && (
        <LinearGradient colors={[colors.gold2, "#EDE3CC", colors.gold2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <View style={styles.btnRow}>
          {icon && <Icon name={icon} size={18} color={p.fg} />}
          <Text style={[styles.btnTxt, small && { fontSize: 11 }, { color: p.fg }]}>{title}</Text>
        </View>
      )}
    </PressableScale>
  );
}

/* ---------- Imagem com reserva elegante ---------- */
export function SmartImage({ uri, style, rounded = 0 }: { uri?: string | null; style?: StyleProp<ImageStyle>; rounded?: number }) {
  const [failed, setFailed] = useState(!uri);
  useEffect(() => setFailed(!uri), [uri]);
  if (failed) {
    return (
      <View style={[style as StyleProp<ViewStyle>, { borderRadius: rounded, overflow: "hidden" }]}>
        <LinearGradient colors={[colors.sand, "#E2DCCF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.center]}>
          <BrandLogo height={84} opacity={0.35} />
        </LinearGradient>
      </View>
    );
  }
  return (
    <ExpoImage
      source={{ uri: resolveImage(uri)! }}
      style={[style, { borderRadius: rounded }]}
      contentFit="cover"
      transition={350}
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

/* ---------- Skeleton com brilho ---------- */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ backgroundColor: "#E6E1D5", borderRadius: radius.sm, opacity: pulse }, style]} />;
}

/* ---------- Títulos ---------- */
export function Eyebrow({ children, light }: { children: string; light?: boolean }) {
  return <Text style={[styles.eyebrow, light && { color: colors.gold2 }]}>{children.toUpperCase()}</Text>;
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.title, style]}>{children}</Text>;
}

export function SectionHeader({ eyebrow, title, action, light }: { eyebrow: string; title: string; action?: { label: string; onPress: () => void }; light?: boolean }) {
  return (
    <View style={styles.sectionHead}>
      <View style={{ flex: 1 }}>
        <Eyebrow light={light}>{eyebrow}</Eyebrow>
        <Title style={light ? { color: colors.cream } : undefined}>{title}</Title>
      </View>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={10} style={styles.linkRow}>
          <Text style={styles.link}>{action.label}</Text>
          <Icon name="chevron-right" size={16} color={colors.primary} />
        </Pressable>
      )}
    </View>
  );
}

/* ---------- Chip ---------- */
export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <PressableScale onPress={onPress} style={[styles.chip, active && styles.chipOn]} scaleTo={0.94}>
      <Text style={[styles.chipTxt, active && { color: colors.cream }]}>{label}</Text>
    </PressableScale>
  );
}

/* ---------- Seletor de quantidade ---------- */
export function QtyStepper({ value, onChange, min = 1, max = 20, big }: { value: number; onChange: (v: number) => void; min?: number; max?: number; big?: boolean }) {
  const bump = useRef(new Animated.Value(1)).current;
  const change = (d: number) => {
    const next = value + d;
    if (next < min || next > max) {
      haptic.error();
      return;
    }
    haptic.select();
    onChange(next);
    bump.setValue(1.35);
    Animated.spring(bump, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  };
  const h = big ? 52 : 34;
  return (
    <View style={[styles.qty, { height: h }]}>
      <Pressable onPress={() => change(-1)} style={[styles.qtyBtn, { width: h }]} hitSlop={6} accessibilityLabel="Diminuir">
        <Icon name="minus" size={16} />
      </Pressable>
      <Animated.Text style={[styles.qtyTxt, { transform: [{ scale: bump }] }]}>{value}</Animated.Text>
      <Pressable onPress={() => change(1)} style={[styles.qtyBtn, { width: h }]} hitSlop={6} accessibilityLabel="Aumentar">
        <Icon name="plus" size={16} />
      </Pressable>
    </View>
  );
}

/* ---------- Campo com rótulo flutuante ---------- */
export function Field({ label, error, style, ...props }: TextInputProps & { label: string; error?: boolean; style?: StyleProp<ViewStyle> }) {
  const [focused, setFocused] = useState(false);
  const up = useRef(new Animated.Value(props.value ? 1 : 0)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const raised = focused || !!props.value;

  useEffect(() => {
    Animated.timing(up, { toValue: raised ? 1 : 0, duration: 180, useNativeDriver: false }).start();
  }, [raised, up]);

  useEffect(() => {
    if (!error) return;
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }, [error, shake]);

  return (
    <Animated.View
      style={[
        styles.field,
        props.multiline && { height: 100, justifyContent: "flex-start", paddingTop: 26 },
        focused && styles.fieldFocus,
        error && { borderColor: colors.err },
        { transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-6, 6] }) }] },
        style,
      ]}
    >
      <Animated.Text
        style={[
          styles.fieldLabel,
          {
            top: up.interpolate({ inputRange: [0, 1], outputRange: [17, 7] }),
            fontSize: up.interpolate({ inputRange: [0, 1], outputRange: [14, 11] }),
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Animated.Text>
      <TextInput
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={colors.muted}
        style={[styles.fieldInput, props.multiline && { height: 64, textAlignVertical: "top" }]}
      />
    </Animated.View>
  );
}

/* ---------- Controle segmentado ---------- */
export function Segmented<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string; hint?: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale key={o.value} onPress={() => onChange(o.value)} style={[styles.segItem, on && styles.segOn]} scaleTo={0.97}>
            <Text style={[styles.segLabel, on && { color: colors.primary }]}>{o.label}</Text>
            {o.hint ? <Text style={styles.segHint}>{o.hint}</Text> : null}
          </PressableScale>
        );
      })}
    </View>
  );
}

/* ---------- Estado vazio ---------- */
export function EmptyState({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: { label: string; onPress: () => void } }) {
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [float]);
  return (
    <View style={styles.empty}>
      <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }}>
        <Icon name={icon} size={60} color={colors.gold} strokeWidth={1.2} />
      </Animated.View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyTxt}>{text}</Text>
      {action && <Button title={action.label} onPress={action.onPress} style={{ marginTop: 18 }} />}
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 12 }} />;
}

export const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  btn: {
    height: 52, borderRadius: radius.pill, paddingHorizontal: 26, alignItems: "center", justifyContent: "center",
    borderWidth: 1, overflow: "hidden",
  },
  btnSmall: { height: 40, paddingHorizontal: 18 },
  btnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  btnTxt: { fontFamily: fonts.bold, fontSize: 12.5, letterSpacing: 1.4, textTransform: "uppercase" },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold, marginBottom: 6 },
  title: { fontFamily: fonts.display, fontSize: 34, lineHeight: 38, color: colors.ink },
  sectionHead: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 20, marginBottom: 18 },
  linkRow: { flexDirection: "row", alignItems: "center", gap: 2, paddingBottom: 6 },
  link: { fontFamily: fonts.bold, fontSize: 13, color: colors.primary },
  chip: { paddingHorizontal: 16, height: 38, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, justifyContent: "center", backgroundColor: colors.paper },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipTxt: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  qty: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, backgroundColor: colors.paper },
  qtyBtn: { height: "100%", alignItems: "center", justifyContent: "center" },
  qtyTxt: { minWidth: 24, textAlign: "center", fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  field: { height: 58, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.paper, paddingHorizontal: 16, justifyContent: "flex-end", paddingBottom: 8 },
  fieldFocus: { borderColor: colors.gold },
  fieldLabel: { position: "absolute", left: 16, right: 16, color: colors.muted, fontFamily: fonts.medium },
  fieldInput: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink, padding: 0, height: 26 },
  seg: { flexDirection: "row", gap: 8 },
  segItem: { flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: colors.paper },
  segOn: { borderColor: colors.primary, backgroundColor: "rgba(143,48,19,0.05)", borderWidth: 1.5 },
  segLabel: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  segHint: { fontFamily: fonts.body, fontSize: 12, color: colors.muted, marginTop: 2 },
  empty: { alignItems: "center", paddingVertical: 70, paddingHorizontal: 30 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 28, color: colors.ink, marginTop: 14 },
  emptyTxt: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, textAlign: "center", marginTop: 6, lineHeight: 20 },
});

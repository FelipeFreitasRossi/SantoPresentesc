/* Setinha de voltar (canto superior esquerdo). Sem histórico (link aberto direto), vai para `fallback`. */
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { colors } from "@/constants/theme";
import { haptic } from "@/services/haptics";
import { Icon } from "./Icon";

export function BackButton({
  fallback = "/",
  onPress,
  light,
  style,
}: {
  fallback?: Href;
  onPress?: () => void;
  light?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const go = () => {
    haptic.select();
    if (onPress) return onPress();
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  };
  return (
    <Pressable
      onPress={go}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      style={({ pressed }) => [styles.btn, light ? styles.light : styles.dark, pressed && { opacity: 0.6 }, style]}
    >
      <Icon name="chevron-left" size={22} color={light ? colors.cream : colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  dark: { backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  light: { backgroundColor: "rgba(255,255,255,0.12)" },
});

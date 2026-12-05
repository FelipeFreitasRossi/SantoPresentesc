import { Image as ExpoImage } from "expo-image";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Dimensions, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { colors, fonts, shadow } from "@/constants/theme";
import { resolveImage } from "@/services/config";
import { haptic } from "@/services/haptics";

export interface Rect { x: number; y: number; width: number; height: number }

interface ToastOptions {
  type?: "ok" | "err";
  image?: string;
  action?: { label: string; onPress: () => void };
}

interface FxContextValue {
  toast(message: string, opts?: ToastOptions): void;
  flyToCart(image: string | undefined, from: Rect): Promise<void>;
  setCartTarget(rect: Rect): void;
  /** Muda a cada item que chega na sacola: a barra de abas usa para animar o ícone. */
  cartPulse: number;
  favPulse: number;
  pulseFav(): void;
}

const FxContext = createContext<FxContextValue | null>(null);

interface ToastItem extends ToastOptions { id: number; message: string }
interface Flyer { id: number; image?: string; from: Rect; to: Rect; progress: Animated.Value }

export function FxProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toastItem, setToastItem] = useState<ToastItem | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const cartTarget = useRef<Rect | null>(null);
  const [cartPulse, setCartPulse] = useState(0);
  const [favPulse, setFavPulse] = useState(0);
  const seq = useRef(0);

  const hideToast = useCallback(() => {
    Animated.timing(toastAnim, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => setToastItem(null));
  }, [toastAnim]);

  const toast = useCallback(
    (message: string, opts: ToastOptions = {}) => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (opts.type === "err") haptic.error();
      setToastItem({ id: ++seq.current, message, ...opts });
      toastAnim.setValue(0);
      Animated.spring(toastAnim, { toValue: 1, friction: 7, tension: 80, useNativeDriver: true }).start();
      toastTimer.current = setTimeout(hideToast, opts.type === "err" ? 4500 : 3000);
    },
    [toastAnim, hideToast],
  );

  const setCartTarget = useCallback((rect: Rect) => {
    cartTarget.current = rect;
  }, []);

  const flyToCart = useCallback((image: string | undefined, from: Rect) => {
    const { width, height } = Dimensions.get("window");
    const to = cartTarget.current ?? { x: width * 0.7 - 20, y: height - insets.bottom - 50, width: 40, height: 40 };
    const progress = new Animated.Value(0);
    const id = ++seq.current;
    setFlyers((f) => [...f, { id, image, from, to, progress }]);
    return new Promise<void>((resolve) => {
      Animated.timing(progress, {
        toValue: 1,
        duration: 850,
        easing: Easing.bezier(0.5, 0, 0.3, 1),
        useNativeDriver: true,
      }).start(() => {
        setFlyers((f) => f.filter((x) => x.id !== id));
        setCartPulse((n) => n + 1);
        haptic.success();
        resolve();
      });
    });
  }, [insets.bottom]);

  const pulseFav = useCallback(() => setFavPulse((n) => n + 1), []);

  const value = useMemo(
    () => ({ toast, flyToCart, setCartTarget, cartPulse, favPulse, pulseFav }),
    [toast, flyToCart, setCartTarget, cartPulse, favPulse, pulseFav],
  );

  return (
    <FxContext.Provider value={value}>
      {children}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {flyers.map((f) => <FlyingItem key={f.id} flyer={f} />)}
      </View>
      {toastItem && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.toastWrap,
            { bottom: insets.bottom + 92 },
            {
              opacity: toastAnim,
              transform: [
                { translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
                { scale: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
              ],
            },
          ]}
        >
          <View style={styles.toast}>
            {toastItem.image ? (
              <ExpoImage source={{ uri: resolveImage(toastItem.image) }} style={styles.toastImg} contentFit="cover" />
            ) : (
              <View style={[styles.toastIc, toastItem.type === "err" && { backgroundColor: colors.err }]}>
                {toastItem.type === "err" ? <Text style={styles.bang}>!</Text> : <Icon name="check" size={16} color={colors.ink} strokeWidth={2.6} />}
              </View>
            )}
            <Text style={styles.toastTxt} numberOfLines={2}>{toastItem.message}</Text>
            {toastItem.action && (
              <Pressable
                hitSlop={10}
                onPress={() => {
                  toastItem.action?.onPress();
                  hideToast();
                }}
              >
                <Text style={styles.toastAction}>{toastItem.action.label}</Text>
              </Pressable>
            )}
          </View>
        </Animated.View>
      )}
    </FxContext.Provider>
  );
}

function FlyingItem({ flyer }: { flyer: Flyer }) {
  const { from, to, progress } = flyer;
  const size = Math.min(from.width, 140);
  const startX = from.x + from.width / 2 - size / 2;
  const startY = from.y + from.height / 2 - size / 2;
  const dx = to.x + to.width / 2 - (startX + size / 2);
  const dy = to.y + to.height / 2 - (startY + size / 2);
  return (
    <Animated.View
      style={[
        styles.flyer,
        { left: startX, top: startY, width: size, height: size * 1.2 },
        {
          opacity: progress.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 0.9, 0.2] }),
          transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
            { translateY: progress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, dy * 0.25 - 140, dy] }) },
            { scale: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.55, 0.1] }) },
            { rotate: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "-12deg", "14deg"] }) },
          ],
        },
      ]}
    >
      {flyer.image ? (
        <ExpoImage source={{ uri: resolveImage(flyer.image) }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.primary }]} />
      )}
    </Animated.View>
  );
}

export function useFx() {
  const ctx = useContext(FxContext);
  if (!ctx) throw new Error("useFx precisa estar dentro de FxProvider");
  return ctx;
}

const styles = StyleSheet.create({
  toastWrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  toast: {
    flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.ink, borderRadius: 40,
    paddingVertical: 8, paddingLeft: 8, paddingRight: 18, maxWidth: 520, ...shadow,
  },
  toastImg: { width: 38, height: 38, borderRadius: 19 },
  toastIc: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" },
  bang: { color: colors.white, fontFamily: fonts.bold, fontSize: 16 },
  toastTxt: { color: colors.cream, fontFamily: fonts.medium, fontSize: 14, flexShrink: 1 },
  toastAction: { color: colors.gold2, fontFamily: fonts.bold, fontSize: 14, marginLeft: 4 },
  flyer: { position: "absolute", borderRadius: 16, overflow: "hidden", ...shadow },
});

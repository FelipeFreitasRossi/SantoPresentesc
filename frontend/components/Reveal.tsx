/* Revelar ao rolar: elementos sobem e aparecem quando entram na tela. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Animated, Dimensions, Easing, type StyleProp, View, type ViewStyle } from "react-native";

type Check = () => void;
interface RevealCtx {
  subscribe(fn: Check): () => void;
  notify(): void;
}
const Ctx = createContext<RevealCtx | null>(null);

/** Envolva a tela rolável. Chame `notify` no onScroll (já é throttled aqui). */
export function useRevealRoot() {
  const subs = useRef(new Set<Check>()).current;
  const last = useRef(0);
  const notify = useCallback(() => {
    const now = Date.now();
    if (now - last.current < 80) return;
    last.current = now;
    subs.forEach((fn) => fn());
  }, [subs]);
  const value = useMemo<RevealCtx>(
    () => ({
      subscribe(fn) {
        subs.add(fn);
        return () => subs.delete(fn);
      },
      notify,
    }),
    [subs, notify],
  );
  const Provider = useCallback(({ children }: { children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>, [value]);
  return { RevealProvider: Provider, notify };
}

export function Reveal({
  children, delay = 0, style, from = 20,
}: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle>; from?: number }) {
  const ctx = useContext(Ctx);
  const ref = useRef<View>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const shown = useRef(false);

  useEffect(() => {
    const show = () => {
      if (shown.current) return;
      shown.current = true;
      Animated.timing(anim, { toValue: 1, duration: 620, delay, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true }).start();
    };
    const check = () => {
      if (shown.current || !ref.current) return;
      ref.current.measureInWindow((_x, y, _w, h) => {
        const vh = Dimensions.get("window").height;
        if (h === 0 && y === 0) return; // ainda sem layout
        if (y < vh * 0.94) show();
      });
    };
    const t = setTimeout(check, 120);
    const unsub = ctx ? ctx.subscribe(check) : (show(), () => {});
    return () => {
      clearTimeout(t);
      unsub();
    };
  }, [ctx, anim, delay]);

  return (
    <View ref={ref} collapsable={false} style={style}>
      <Animated.View
        style={{
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

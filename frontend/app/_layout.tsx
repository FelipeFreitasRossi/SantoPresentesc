import {
  CormorantGaramond_500Medium,
  CormorantGaramond_500Medium_Italic,
  CormorantGaramond_600SemiBold,
} from "@expo-google-fonts/cormorant-garamond";
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold } from "@expo-google-fonts/manrope";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppLoader } from "@/components/AppLoader";
import { colors } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CartProvider, useCart } from "@/contexts/CartContext";
import { FavoritesProvider } from "@/contexts/FavoritesContext";
import { FxProvider } from "@/contexts/FxContext";
import { markBooted } from "@/services/boot";
import { getCategories } from "@/services/cache";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_500Medium,
    CormorantGaramond_500Medium_Italic,
    CormorantGaramond_600SemiBold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    // A tela de carregamento animada assume no lugar da splash nativa.
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <FavoritesProvider>
          <CartProvider>
            <FxProvider>
              <StatusBar style="dark" />
              <View style={{ flex: 1, backgroundColor: colors.cream }}>
                {fontsReady && (
                  <Stack
                    screenOptions={{
                      headerShown: false,
                      contentStyle: { backgroundColor: colors.cream },
                      animation: "slide_from_right",
                    }}
                  >
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="product/[slug]" options={{ animation: "fade_from_bottom" }} />
                    <Stack.Screen name="checkout" />
                    <Stack.Screen name="order-success" options={{ animation: "fade", gestureEnabled: false }} />
                    <Stack.Screen name="auth" options={{ presentation: "modal", animation: "slide_from_bottom" }} />
                  </Stack>
                )}
                <Boot fontsReady={fontsReady} />
              </View>
            </FxProvider>
          </CartProvider>
        </FavoritesProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** Calcula o progresso real da abertura: fontes, sessão, sacola salva e catálogo. */
function Boot({ fontsReady }: { fontsReady: boolean }) {
  const { ready: authReady } = useAuth();
  const { ready: cartReady } = useCart();
  const [catalogDone, setCatalogDone] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // Não prende a abertura se o servidor demorar: depois de 4 s a loja abre e mostra o erro com "Tentar de novo".
    const limit = setTimeout(() => setCatalogDone(true), 4000);
    getCategories()
      .catch(() => {})
      .finally(() => {
        clearTimeout(limit);
        setCatalogDone(true);
      });
    return () => clearTimeout(limit);
  }, []);

  const progress = 10 + (fontsReady ? 30 : 0) + (authReady ? 25 : 0) + (cartReady ? 10 : 0) + (catalogDone ? 25 : 0);
  const onDone = useCallback(() => {
    setVisible(false);
    markBooted();
  }, []);

  if (!visible) return null;
  return <AppLoader progress={progress} onDone={onDone} fontsReady={fontsReady} />;
}

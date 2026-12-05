import { router } from "expo-router";
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/BackButton";
import { ProductCard } from "@/components/ProductCard";
import { Reveal } from "@/components/Reveal";
import { Button, EmptyState } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFavorites } from "@/contexts/FavoritesContext";

export default function FavoritesScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { items } = useFavorites();
  const { user } = useAuth();
  const cols = width >= 900 ? 4 : width >= 640 ? 3 : 2;
  const cardW = (Math.min(width, 1200) - 40 - 14 * (cols - 1)) / cols;

  return (
    <FlatList
      key={cols}
      style={{ backgroundColor: colors.cream }}
      data={items}
      numColumns={cols}
      keyExtractor={(p) => p.id}
      columnWrapperStyle={{ gap: 14, paddingHorizontal: 20 }}
      contentContainerStyle={{ paddingBottom: 30, rowGap: 26, flexGrow: 1 }}
      ListHeaderComponent={
        <View style={{ paddingTop: insets.top + 14, paddingHorizontal: 20, marginBottom: 14 }}>
          <BackButton style={{ marginBottom: 10 }} />
          <Text style={styles.eyebrow}>SUA LISTA</Text>
          <Text style={styles.title}>Favoritos</Text>
          {!user && items.length > 0 && (
            <View style={styles.banner}>
              <Text style={styles.bannerTxt}>Seus favoritos estão salvos só neste aparelho. Crie sua conta para guardá-los e ganhar 100 pontos.</Text>
              <Button title="Criar conta" small variant="primary" onPress={() => router.push({ pathname: "/auth", params: { tab: "register" } })} />
            </View>
          )}
        </View>
      }
      renderItem={({ item, index }) => (
        <Reveal delay={(index % cols) * 80}>
          <ProductCard product={item} width={cardW} />
        </Reveal>
      )}
      ListEmptyComponent={
        <EmptyState
          icon="heart"
          title="Nenhum favorito ainda"
          text="Toque no coração das peças que você ama para guardá-las aqui."
          action={{ label: "Explorar a loja", onPress: () => router.navigate("/shop") }}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: colors.ink },
  banner: {
    marginTop: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold,
    backgroundColor: "rgba(168,132,79,0.07)", gap: 10, alignItems: "flex-start",
  },
  bannerTxt: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink, lineHeight: 19 },
});

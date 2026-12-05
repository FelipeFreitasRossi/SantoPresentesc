import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackButton } from "@/components/BackButton";
import { Icon } from "@/components/Icon";
import { MemberCard } from "@/components/MemberCard";
import { OrderTimeline } from "@/components/OrderTimeline";
import { Button, EmptyState, Field, SmartImage } from "@/components/ui";
import { colors, fonts, radius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFx } from "@/contexts/FxContext";
import { useOrderUpdates } from "@/contexts/RealtimeContext";
import { currentPushToken, pushSupportMessage, registerForPush } from "@/services/push";
import { api } from "@/services/api";
import { confirmAction } from "@/services/confirm";
import { money, num, shortDate } from "@/services/format";
import { haptic } from "@/services/haptics";
import type { LedgerEntry, Order } from "@/types";

type Tab = "club" | "orders" | "profile";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, refresh } = useAuth();
  const params = useLocalSearchParams<{ tab?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.tab ?? "club");
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (params.tab) setTab(params.tab);
  }, [params.tab]);

  // Atualiza saldo de pontos sempre que a aba é aberta
  useFocusEffect(
    useCallback(() => {
      if (user) refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]),
  );

  if (!user) return <GuestProfile />;

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setReloadKey((k) => k + 1);
    setRefreshing(false);
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.cream }}
      contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 14 }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} />}
    >
      <BackButton style={{ marginBottom: 10 }} />
      <Text style={styles.eyebrow}>MINHA CONTA</Text>
      <Text style={styles.title}>Olá, {user.name.split(" ")[0]}</Text>
      {user.role === "admin" && (
        <View style={styles.adminCard}>
          <Icon name="grid" size={20} color={colors.gold2} />
          <View style={{ flex: 1 }}>
            <Text style={styles.adminT}>Você é administrador</Text>
            <Text style={styles.adminD}>O painel da loja fica no computador, num endereço separado (pasta admin).</Text>
          </View>
        </View>
      )}

      <View style={styles.tabs}>
        {([["club", "Santo Club"], ["orders", "Pedidos"], ["profile", "Meus dados"]] as [Tab, string][]).map(([k, label]) => (
          <Pressable key={k} onPress={() => { haptic.select(); setTab(k); }} style={[styles.tab, tab === k && styles.tabOn]}>
            <Text style={[styles.tabTxt, tab === k && { color: colors.primary }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === "club" && (
        <View>
          <View style={{ alignItems: "center" }}>
            <MemberCard user={user} width={Math.min(width - 40, 460)} />
          </View>
          <Pressable onPress={() => router.push("/rewards")} style={styles.rewardsCta} accessibilityRole="button">
            <Icon name="gift" size={22} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rewardsT}>Trocar pontos por peças</Text>
              <Text style={styles.rewardsD}>Veja as peças disponíveis para resgate</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.primary} />
          </Pressable>
          <Text style={styles.section}>Extrato de pontos</Text>
          <PointsTab key={`p${reloadKey}`} />
        </View>
      )}
      {tab === "orders" && <OrdersTab key={`o${reloadKey}`} />}
      {tab === "profile" && <ProfileTab />}
    </ScrollView>
  );
}

/* ---------- Visitante ---------- */
function GuestProfile() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <ScrollView style={{ backgroundColor: colors.cream }} contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 14 }]}>
      <BackButton style={{ marginBottom: 10 }} />
      <Text style={styles.eyebrow}>MINHA CONTA</Text>
      <Text style={styles.title}>Santo Club</Text>
      <Text style={styles.guestLead}>
        Crie sua conta e receba na hora o seu cartão Santo Club, com 100 pontos de boas-vindas. Um cartão único e exclusivo para todos os clientes.
      </Text>
      <View style={{ alignItems: "center", marginTop: 18 }}>
        <MemberCard width={Math.min(width - 40, 460)} />
      </View>
      <View style={{ marginTop: 22 }}>
        {["1 ponto a cada R$ 1 em compras", "Troque pontos por peças da loja", "Acompanhe seus pedidos em tempo real", "Favoritos salvos na sua conta"].map((t) => (
          <View key={t} style={styles.guestRow}>
            <Icon name="check" size={16} color={colors.primary} strokeWidth={2.4} />
            <Text style={styles.guestTxt}>{t}</Text>
          </View>
        ))}
      </View>
      <Button title="Criar conta e receber meu cartão" onPress={() => router.push({ pathname: "/auth", params: { tab: "register" } })} style={{ marginTop: 22 }} />
      <Button title="Já tenho conta" variant="outline" onPress={() => router.push("/auth")} style={{ marginTop: 10 }} />
      <LegalLinks />
    </ScrollView>
  );
}

/* ---------- Pedidos ---------- */
function OrdersTab() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { refresh } = useAuth();
  const fx = useFx();

  const load = useCallback(async () => {
    try {
      const o = await api.orders();
      setOrders(o);
      setOpen((cur) => cur ?? o[0]?.id ?? null);
      setError("");
    } catch (e: any) {
      setError(e?.message ?? "Erro ao carregar pedidos");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // A loja mudou um pedido (pagamento, envio, entrega…): a lista se atualiza sozinha
  useOrderUpdates((m) => {
    if (m.type === "resync") return load();
    setOrders((list) => {
      if (!list) return list;
      const i = list.findIndex((x) => x.id === m.order.id);
      if (i < 0) return [m.order, ...list];
      const next = [...list];
      next[i] = { ...next[i], ...m.order };
      return next;
    });
  });

  const cancel = async (o: Order) => {
    const ok = await confirmAction("Cancelar pedido?", "O estoque, o cupom e os pontos usados serão devolvidos.", "Cancelar pedido");
    if (!ok) return;
    try {
      await api.cancelOrder(o.id);
      fx.toast("Pedido cancelado");
      load();
      refresh();
    } catch (e: any) {
      fx.toast(e?.message ?? "Não foi possível cancelar", { type: "err" });
    }
  };

  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!orders) return <ActivityIndicator color={colors.gold} style={{ marginTop: 30 }} />;
  if (!orders.length) {
    return <EmptyState icon="bag" title="Nenhum pedido ainda" text="Quando você comprar, poderá acompanhar tudo por aqui." action={{ label: "Ver coleção", onPress: () => router.navigate("/shop") }} />;
  }
  return (
    <View style={{ gap: 12 }}>
      {orders.map((o) => (
        <OrderCard key={o.id} order={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} onCancel={() => cancel(o)} />
      ))}
    </View>
  );
}

function OrderCard({ order: o, open, onToggle, onCancel }: { order: Order; open: boolean; onToggle: () => void; onCancel: () => void }) {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(rot, { toValue: open ? 1 : 0, duration: 250, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, rot]);
  const pillStyle = o.status === "cancelado" ? styles.pillErr : o.status === "entregue" ? styles.pillOk : null;
  return (
    <View style={styles.order}>
      <Pressable onPress={onToggle} style={styles.orderHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.orderNum}>{o.number}</Text>
          <Text style={styles.orderMeta}>{shortDate(o.created_at)} · {money(o.total_cents)}</Text>
        </View>
        <Text style={[styles.pill, pillStyle]}>{o.status_label}</Text>
        <Animated.View style={{ transform: [{ rotate: rot.interpolate({ inputRange: [0, 1], outputRange: ["90deg", "270deg"] }) }] }}>
          <Icon name="chevron-right" size={18} color={colors.muted} />
        </Animated.View>
      </Pressable>
      {open && (
        <View style={{ marginTop: 12 }}>
          {o.items.map((l, i) => (
            <View key={i} style={styles.item}>
              <SmartImage uri={l.image} style={{ width: 44, height: 54 }} rounded={8} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName} numberOfLines={1}>{l.name}</Text>
                <Text style={styles.orderMeta}>
                  {l.quantity}× {l.reward ? `resgate · ${num(l.points_cost ?? 0)} pts` : money(l.unit_price_cents)}{l.variant ? ` · Tam. ${l.variant}` : ""}
                </Text>
              </View>
            </View>
          ))}
          {o.payment_status === "pendente" && o.status !== "cancelado" ? (
            <View>
              <Text style={styles.notice}>Aguardando pagamento. Os +{num(o.points_to_earn)} pontos entram após a aprovação.</Text>
              <Button title="Pagar agora" small onPress={() => router.push({ pathname: "/order-success", params: { id: o.id } })} style={{ marginTop: 10, alignSelf: "flex-start" }} />
            </View>
          ) : o.points_earned ? (
            <Text style={styles.notice}>+{num(o.points_earned)} pontos creditados por este pedido.</Text>
          ) : null}
          <View style={{ marginTop: 14 }}><OrderTimeline order={o} /></View>
          {o.tracking_code ? <Text style={styles.orderMeta}>Código de rastreio: <Text style={{ fontFamily: fonts.bold, color: colors.ink }}>{o.tracking_code}</Text></Text> : null}
          {o.status === "pedido_recebido" && o.payment_status === "pendente" && (
            <Pressable onPress={onCancel} hitSlop={8}>
              <Text style={styles.cancel}>Cancelar pedido</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

/* ---------- Pontos ---------- */
function PointsTab() {
  const [data, setData] = useState<{ history: LedgerEntry[] } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.loyalty().then(setData).catch((e) => setError(e?.message ?? "Erro"));
  }, []);
  if (error) return <Text style={styles.err}>{error}</Text>;
  if (!data) return <ActivityIndicator color={colors.gold} style={{ marginTop: 30 }} />;
  return (
    <View>
      {data.history.map((h) => (
        <View key={h.id} style={styles.ledger}>
          <View style={{ flex: 1 }}>
            <Text style={styles.ledgerT}>{h.description}</Text>
            <Text style={styles.orderMeta}>{shortDate(h.created_at)}</Text>
          </View>
          <Text style={[styles.ledgerPts, { color: h.points >= 0 ? colors.ok : colors.err }]}>
            {h.points >= 0 ? "+" : ""}{num(h.points)}
          </Text>
        </View>
      ))}
      <Text style={styles.notice}>
        Seus pontos são trocados apenas por peças da loja — não viram desconto nem dinheiro. Pontos de compras entram quando o pagamento é aprovado.
      </Text>
    </View>
  );
}

/* ---------- Notificações ---------- */
function NotificationsCard() {
  const { user, refresh } = useAuth();
  const fx = useFx();
  const [busy, setBusy] = useState(false);
  const on = !!user?.notify_orders;
  const unsupported = pushSupportMessage();

  const toggle = async () => {
    if (busy) return;
    haptic.select();
    setBusy(true);
    try {
      if (!on) {
        const { token, platform } = await registerForPush();
        await api.setPush({ enabled: true, token, platform });
        fx.toast("Pronto! Você vai receber os avisos dos seus pedidos.");
      } else {
        const token = await currentPushToken();
        await api.setPush({ enabled: false, token });
        fx.toast("Notificações desativadas neste celular");
      }
      await refresh();
    } catch (e: any) {
      fx.toast(e?.message ?? "Não foi possível alterar as notificações", { type: "err" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.notifCard}>
      <View style={styles.notifIcon}><Icon name="bell" size={20} color={colors.primary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.notifT}>Notificações dos pedidos</Text>
        <Text style={styles.notifD}>
          {unsupported ?? "Aviso no celular quando o pagamento for aprovado, o pedido for enviado e entregue — mesmo com o app fechado."}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <Pressable
          onPress={toggle}
          disabled={!!unsupported && !on}
          accessibilityRole="switch"
          accessibilityState={{ checked: on, disabled: !!unsupported && !on }}
          hitSlop={8}
          style={[styles.switch, on && styles.switchOn, !!unsupported && !on && { opacity: 0.4 }]}
        >
          <View style={[styles.knob, on && { transform: [{ translateX: 20 }] }]} />
        </Pressable>
      )}
    </View>
  );
}

/* ---------- Dados ---------- */
function ProfileTab() {
  const { user, updateProfile, logout } = useAuth();
  const fx = useFx();
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (name.trim().length < 2) {
      fx.toast("Informe seu nome", { type: "err" });
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ name: name.trim(), phone: phone.trim() || null });
      fx.toast("Dados atualizados");
    } catch (e: any) {
      fx.toast(e?.message ?? "Erro ao salvar", { type: "err" });
    } finally {
      setSaving(false);
    }
  };

  const doLogout = async () => {
    const ok = await confirmAction("Sair da conta?", "Sua sacola continua salva neste aparelho.", "Sair");
    if (!ok) return;
    await logout();
    fx.toast("Você saiu da sua conta");
  };

  return (
    <View style={{ gap: 12 }}>
      <Field label="Nome" value={name} onChangeText={setName} />
      <NotificationsCard />
      <Field label="E-mail" value={user?.email ?? ""} editable={false} />
      <Field
        label={user?.cpf_verified_by === "receita" ? "CPF (conferido na Receita)" : "CPF"}
        value={user?.cpf ?? "Será pedido na finalização da compra"}
        editable={false}
      />
      <Field label="Celular" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Button title="Salvar alterações" onPress={save} loading={saving} />
      <Button title="Sair da conta" variant="outline" onPress={doLogout} />
      <LegalLinks />
    </View>
  );
}

function LegalLinks() {
  return (
    <View style={styles.legal}>
      {[["termos", "Termos de uso"], ["privacidade", "Privacidade"], ["trocas", "Trocas e devoluções"]].map(([k, l]) => (
        <Pressable key={k} onPress={() => router.push(`/legal/${k}`)} hitSlop={6}>
          <Text style={styles.legalLink}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  notifCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  notifIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(143,48,19,0.08)", alignItems: "center", justifyContent: "center" },
  notifT: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.ink },
  notifD: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.muted, marginTop: 2 },
  switch: { width: 46, height: 26, borderRadius: 13, backgroundColor: "rgba(28,24,21,0.18)", padding: 3, justifyContent: "center" },
  switchOn: { backgroundColor: colors.primary },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white },
  rewardsCta: {
    flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, padding: 16, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper,
  },
  rewardsT: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  rewardsD: { fontFamily: fonts.body, fontSize: 12.5, color: colors.muted, marginTop: 2 },
  adminCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.night, borderRadius: radius.md, padding: 16, marginTop: 14 },
  adminT: { fontFamily: fonts.bold, fontSize: 15, color: colors.onDark },
  adminD: { fontFamily: fonts.body, fontSize: 12.5, color: "rgba(245,240,228,0.7)", marginTop: 2 },
  legal: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 18, marginTop: 28 },
  legalLink: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, textDecorationLine: "underline" },
  wrap: { paddingHorizontal: 20, paddingBottom: 40, maxWidth: 700, width: "100%", alignSelf: "center" },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: colors.ink },
  tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.line, marginTop: 24, marginBottom: 16 },
  tab: { paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 2, borderBottomColor: "transparent", marginBottom: -1 },
  tabOn: { borderBottomColor: colors.primary },
  tabTxt: { fontFamily: fonts.bold, fontSize: 13, color: colors.muted },
  guestLead: { fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21, color: colors.muted, marginTop: 6 },
  guestRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  guestTxt: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  section: { fontFamily: fonts.display, fontSize: 26, color: colors.ink, marginTop: 28, marginBottom: 4 },
  err: { fontFamily: fonts.medium, color: colors.err, marginTop: 20 },
  order: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 16, backgroundColor: colors.paper },
  orderHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  orderNum: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  orderMeta: { fontFamily: fonts.body, fontSize: 12.5, color: colors.muted },
  pill: { fontFamily: fonts.bold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, overflow: "hidden", backgroundColor: colors.sand, color: colors.ink },
  pillErr: { backgroundColor: "#f6dcda", color: colors.err },
  pillOk: { backgroundColor: "#dcefe3", color: colors.ok },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 5 },
  itemName: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.ink },
  notice: { fontFamily: fonts.body, fontSize: 12.5, color: colors.muted, backgroundColor: colors.sand, borderRadius: 12, padding: 12, marginTop: 12, lineHeight: 18 },
  cancel: { fontFamily: fonts.bold, fontSize: 13, color: colors.err, textDecorationLine: "underline", marginTop: 4 },
  ledger: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  ledgerT: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  ledgerPts: { fontFamily: fonts.bold, fontSize: 15 },
});

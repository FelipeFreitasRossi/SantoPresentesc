import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { BrandLogo } from "@/components/Logo";
import { Button, Field } from "@/components/ui";
import { colors, fonts } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFx } from "@/contexts/FxContext";
import { birthError, birthToIso, cpfError, maskCpf, maskDate, onlyDigits } from "@/services/cpf";
import { firstName } from "@/services/format";
import { haptic } from "@/services/haptics";

type Tab = "login" | "register";

function strength(v: string) {
  if (!v) return 0;
  let s = 0;
  if (v.length >= 8) s++;
  if (/[a-zA-Z]/.test(v) && /\d/.test(v)) s++;
  if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
  if (/[^a-zA-Z0-9]/.test(v) || v.length >= 12) s++;
  return Math.max(1, s);
}
const STRENGTH = ["", "Fraca", "Razoável", "Boa", "Forte"];
const STRENGTH_COLOR = ["", colors.err, "#d98b2b", colors.gold, colors.ok];

export default function AuthScreen() {
  const params = useLocalSearchParams<{ tab?: Tab; next?: string; note?: string }>();
  const insets = useSafeAreaInsets();
  const { login, register } = useAuth();
  const fx = useFx();
  const [tab, setTab] = useState<Tab>(params.tab === "register" ? "register" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");
  const [birth, setBirth] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState(params.note ?? "");
  const [bad, setBad] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const ink = useRef(new Animated.Value(tab === "login" ? 0 : 1)).current;
  const pane = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(ink, { toValue: tab === "login" ? 0 : 1, friction: 8, useNativeDriver: true }).start();
    pane.setValue(0);
    Animated.timing(pane, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [tab, ink, pane]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const submit = async () => {
    setError("");
    const b = new Set<string>();
    if (tab === "register" && name.trim().split(/\s+/).length < 2) b.add("name");
    if (tab === "register" && cpfError(cpf)) b.add("cpf");
    if (tab === "register" && birthError(birth)) b.add("birth");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) b.add("email");
    if (tab === "register" ? password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password) : !password) b.add("password");
    setBad(b);
    if (b.size) {
      setError(
        b.has("cpf") ? cpfError(cpf)! :
        b.has("birth") ? birthError(birth)! :
        b.has("name") ? "Informe seu nome completo, como no documento." :
        tab === "register" && b.has("password") ? "A senha precisa ter 8+ caracteres, com letras e números." : "Confira os campos destacados.",
      );
      haptic.error();
      return;
    }
    setLoading(true);
    try {
      const user = tab === "login" ? await login(email, password) : await register({ name, email, password, phone: phone.trim() || null, cpf: onlyDigits(cpf), birth_date: birthToIso(birth)! });
      haptic.success();
      fx.toast(
        tab === "register"
          ? `Bem-vindo(a) ao Santo Club, ${firstName(user.name)}! +${user.loyalty.rules.welcome_bonus} pontos`
          : `Que bom te ver, ${firstName(user.name)}!`,
      );
      if (params.next === "checkout") router.replace("/checkout");
      else close();
    } catch (e: any) {
      setError(e?.message ?? "Não foi possível entrar");
      haptic.error();
    } finally {
      setLoading(false);
    }
  };

  const s = strength(password);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <View style={[styles.hero, { paddingTop: Platform.OS === "ios" ? 26 : insets.top + 20 }]}>
          <LinearGradient colors={[colors.night2, colors.night]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.heroMark} pointerEvents="none"><BrandLogo height={140} variant="light" /></View>
          <Pressable onPress={close} style={styles.close} hitSlop={10} accessibilityLabel="Fechar">
            <Icon name="close" size={20} color={colors.cream} />
          </Pressable>
          <Text style={styles.eyebrow}>SANTO CLUB</Text>
          <Text style={styles.heroTitle}>
            Ganhe <Text style={styles.heroEm}>100 pontos</Text>{"\n"}ao criar sua conta
          </Text>
        </View>

        <View style={styles.body}>
          <View style={styles.tabs}>
            {(["login", "register"] as Tab[]).map((t) => (
              <Pressable key={t} onPress={() => { setTab(t); setError(""); setBad(new Set()); haptic.select(); }} style={styles.tab}>
                <Text style={[styles.tabTxt, tab === t && styles.tabOn]}>{t === "login" ? "Entrar" : "Criar conta"}</Text>
              </Pressable>
            ))}
            <Animated.View style={[styles.ink, { transform: [{ translateX: ink.interpolate({ inputRange: [0, 1], outputRange: [0, 110] }) }] }]} />
          </View>

          <Animated.View style={{ gap: 12, opacity: pane, transform: [{ translateY: pane.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
            {tab === "register" && (
              <>
                <Field label="Nome completo (como no documento)" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={bad.has("name")} />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Field label="CPF" value={cpf} onChangeText={(v) => setCpf(maskCpf(v))} keyboardType="number-pad" maxLength={14} error={bad.has("cpf")} style={{ flex: 1 }} />
                  <Field label="Nascimento" value={birth} onChangeText={(v) => setBirth(maskDate(v))} keyboardType="number-pad" maxLength={10} error={bad.has("birth")} style={{ flex: 1 }} />
                </View>
                <Text style={styles.cpfNote}>Seu CPF é conferido e só pode estar em uma conta. Usamos para a nota fiscal e o pagamento.</Text>
              </>
            )}
            <Field
              label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
              autoComplete="email" textContentType="emailAddress" error={bad.has("email")}
            />
            {tab === "register" && (
              <Field label="Celular (opcional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
            )}
            <View>
              <Field
                label={tab === "register" ? "Senha (8+ com letras e números)" : "Senha"}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!show}
                autoCapitalize="none"
                autoComplete={tab === "register" ? "new-password" : "current-password"}
                textContentType={tab === "register" ? "newPassword" : "password"}
                error={bad.has("password")}
                onSubmitEditing={submit}
              />
              <Pressable onPress={() => setShow((v) => !v)} style={styles.eye} hitSlop={10}>
                <Text style={styles.eyeTxt}>{show ? "Ocultar" : "Mostrar"}</Text>
              </Pressable>
            </View>
            {tab === "register" && (
              <View>
                <View style={styles.meter}>
                  {[1, 2, 3, 4].map((i) => (
                    <View key={i} style={[styles.bar, { backgroundColor: i <= s ? STRENGTH_COLOR[s] : colors.line }]} />
                  ))}
                </View>
                <Text style={styles.meterTxt}>{STRENGTH[s]}</Text>
              </View>
            )}
            {tab === "login" && (
              <Pressable onPress={() => router.push({ pathname: "/forgot-password", params: { email: email.trim() } })} style={{ alignSelf: "flex-end" }} hitSlop={8}>
                <Text style={styles.forgot}>Esqueci minha senha</Text>
              </Pressable>
            )}
            {!!error && <Text style={styles.error}>{error}</Text>}
            <Button
              title={tab === "login" ? "Entrar" : "Criar conta e ganhar 100 pontos"}
              onPress={submit}
              loading={loading}
              style={{ marginTop: 6 }}
            />
            {tab === "register" && (
              <Text style={styles.consent}>
                Ao criar a conta você concorda com os{" "}
                <Text style={styles.consentLink} onPress={() => router.push("/legal/termos")}>Termos de uso</Text> e a{" "}
                <Text style={styles.consentLink} onPress={() => router.push("/legal/privacidade")}>Política de privacidade</Text>.
              </Text>
            )}
          </Animated.View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  cpfNote: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.muted, marginTop: -4 },
  hero: { paddingHorizontal: 24, paddingBottom: 30, overflow: "hidden", minHeight: 250 },
  heroMark: { position: "absolute", right: 24, bottom: 22 },
  close: { alignSelf: "flex-start", width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 3, color: colors.gold2 },
  heroTitle: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, color: colors.onDark, marginTop: 6, maxWidth: "62%" },
  heroEm: { fontFamily: fonts.displayItalic, color: colors.gold2 },
  body: { padding: 24, maxWidth: 520, width: "100%", alignSelf: "center" },
  tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: 22 },
  tab: { width: 110, paddingVertical: 10 },
  tabTxt: { fontFamily: fonts.display, fontSize: 24, color: colors.muted },
  tabOn: { color: colors.ink },
  ink: { position: "absolute", bottom: -1, left: 0, width: 80, height: 2, backgroundColor: colors.primary },
  eye: { position: "absolute", right: 16, top: 0, bottom: 0, justifyContent: "center" },
  eyeTxt: { fontFamily: fonts.bold, fontSize: 12, color: colors.primary },
  meter: { flexDirection: "row", gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 4 },
  meterTxt: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 4, minHeight: 16 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.err },
  forgot: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary },
  consent: { fontFamily: fonts.body, fontSize: 12, lineHeight: 18, color: colors.muted, textAlign: "center" },
  consentLink: { fontFamily: fonts.semibold, color: colors.primary, textDecorationLine: "underline" },
});

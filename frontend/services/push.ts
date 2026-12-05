/*
 * Notificações no celular (push) para os pedidos.
 * O módulo expo-notifications só é carregado quando necessário: no Expo Go (Android, SDK 53+) o push
 * não existe, e no navegador também não. Nesses casos avisamos o motivo em vez de quebrar o app.
 */
import Constants from "expo-constants";
import { router } from "expo-router";
import { Platform } from "react-native";

export class PushUnavailable extends Error {}

const isExpoGo = Constants.executionEnvironment === "storeClient";
const PREF_TOKEN_KEY = "sp_push_token";

export function pushSupportMessage(): string | null {
  if (Platform.OS === "web") return "As notificações funcionam no app instalado no celular.";
  if (isExpoGo) return "No Expo Go as notificações não funcionam. Elas chegam no app instalado (versão de teste ou da loja).";
  return null;
}

async function mod() {
  return await import("expo-notifications");
}

/** Pede permissão, cria o canal (Android) e devolve o token deste celular. */
export async function registerForPush(): Promise<{ token: string; platform: "ios" | "android" }> {
  const unsupported = pushSupportMessage();
  if (unsupported) throw new PushUnavailable(unsupported);
  const N = await mod();
  if (Platform.OS === "android") {
    await N.setNotificationChannelAsync("pedidos", {
      name: "Pedidos",
      importance: N.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 200, 120, 200],
      lightColor: "#8F3013",
    });
  }
  let { status } = await N.getPermissionsAsync();
  if (status !== "granted") status = (await N.requestPermissionsAsync()).status;
  if (status !== "granted") {
    throw new PushUnavailable("Permissão negada. Libere as notificações do SantoPresentesc nas configurações do celular.");
  }
  const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
  if (!projectId) throw new PushUnavailable("Notificações ainda não configuradas neste app (falta o projectId do EAS).");
  try {
    const token = (await N.getExpoPushTokenAsync({ projectId })).data;
    try {
      globalThis.localStorage?.setItem?.(PREF_TOKEN_KEY, token);
    } catch {
      /* só no web */
    }
    return { token, platform: Platform.OS === "ios" ? "ios" : "android" };
  } catch {
    throw new PushUnavailable("Não foi possível ativar as notificações neste celular agora. Tente de novo mais tarde.");
  }
}

/** Token atual (para desativar só este celular). */
export async function currentPushToken(): Promise<string | null> {
  if (pushSupportMessage()) return null;
  try {
    const N = await mod();
    const { status } = await N.getPermissionsAsync();
    if (status !== "granted") return null;
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    return projectId ? (await N.getExpoPushTokenAsync({ projectId })).data : null;
  } catch {
    return null;
  }
}

/** Ao tocar na notificação, abre "Meus pedidos". Com o app aberto, não mostra o alerta do sistema (já aparece o aviso no app). */
export async function setupPushHandlers(): Promise<() => void> {
  if (pushSupportMessage()) return () => {};
  const N = await mod();
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  const open = () => router.navigate({ pathname: "/profile", params: { tab: "orders" } });
  const sub = N.addNotificationResponseReceivedListener((r) => {
    if ((r.notification.request.content.data as any)?.type === "order") open();
  });
  // App aberto a partir de uma notificação (estava fechado)
  N.getLastNotificationResponseAsync()
    .then((r) => {
      if (r && (r.notification.request.content.data as any)?.type === "order") open();
    })
    .catch(() => {});
  return () => sub.remove();
}

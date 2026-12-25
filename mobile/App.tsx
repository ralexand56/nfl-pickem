// The Pick'em Club app: the site (thepickemclub.com) in a web view, plus what
// a website can't do well on a phone: a native tab bar, Google and Apple
// sign-in, push notifications for pick reminders, and opening invite and
// group links straight in the app.
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import type { WebViewNavigation } from "react-native-webview";
import { signInWithApple, signInWithGoogle } from "./src/auth";
import { PUSH_TOKEN_KEY, parseMessage, type AppTab } from "./src/bridge";
import { SITE_URL, isSiteUrl } from "./src/config";
import { getPushToken, pathFromNotification } from "./src/push";
import TabBar, { activeTab } from "./src/TabBar";
import { useColors } from "./src/theme";
import { AppWebView, type WebViewHandle } from "./src/web-view";

const START_URL = `${SITE_URL}/app`;
const VERSION = Constants.expoConfig?.version ?? "1.0.0";
// The site looks for this to switch to app mode (lib/in-app.ts).
const USER_AGENT_SUFFIX = `PickemClubApp/${VERSION} (${Platform.OS})`;

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

// A universal link or notification path, as a full site URL.
function siteUrlFor(target: string | null | undefined): string | null {
  if (!target) return null;
  if (target.startsWith("/") && !target.startsWith("//")) return `${SITE_URL}${target}`;
  return isSiteUrl(target) ? target : null;
}

function Main() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const web = useRef<WebViewHandle>(null);
  // Where the web view starts: a link or notification that opened the app,
  // else the app's home. null while we find out.
  const [startUrl, setStartUrl] = useState<string | null>(null);
  const [currentUrl, setCurrentUrl] = useState("");
  const [canGoBack, setCanGoBack] = useState(false);
  const [tabs, setTabs] = useState<AppTab[]>([]);
  const [failed, setFailed] = useState(false);
  const pushRegistered = useRef(false);
  const signingIn = useRef(false);

  const navigate = useCallback((url: string) => {
    if (!web.current) {
      setStartUrl(url);
      return;
    }
    web.current.injectJavaScript(`window.location.assign(${JSON.stringify(url)}); true;`);
  }, []);

  // Cold start: was the app opened by a link or by tapping a notification?
  useEffect(() => {
    (async () => {
      const response = Notifications.getLastNotificationResponse();
      const fromNotification = response ? siteUrlFor(pathFromNotification(response.notification)) : null;
      if (response) Notifications.clearLastNotificationResponse();
      const fromLink = siteUrlFor(await Linking.getInitialURL());
      setStartUrl(fromNotification ?? fromLink ?? START_URL);
    })();
  }, []);

  // While running: links (invites, group pages, email sign-in links) and
  // notification taps.
  useEffect(() => {
    const linkSub = Linking.addEventListener("url", ({ url }) => {
      const target = siteUrlFor(url);
      if (target) navigate(target);
    });
    const tapSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const target = siteUrlFor(pathFromNotification(response.notification));
      if (target) navigate(target);
      Notifications.clearLastNotificationResponse();
    });
    return () => {
      linkSub.remove();
      tapSub.remove();
    };
  }, [navigate]);

  // Android back button goes back in the site first.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const registerPush = useCallback(async () => {
    if (pushRegistered.current) return;
    pushRegistered.current = true;
    const token = await getPushToken();
    if (!token) {
      pushRegistered.current = false;
      return;
    }
    // Runs in the page so the request carries the session cookie.
    const t = JSON.stringify(token);
    web.current?.injectJavaScript(`(function () {
      try { localStorage.setItem(${JSON.stringify(PUSH_TOKEN_KEY)}, ${t}); } catch (e) {}
      fetch("/api/mobile/push-token", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: ${t}, platform: ${JSON.stringify(Platform.OS)} })
      }).catch(function () {});
    })(); true;`);
  }, []);

  const signIn = useCallback(
    async (provider: "google" | "apple", next: string) => {
      if (signingIn.current) return;
      signingIn.current = true;
      try {
        const result =
          provider === "apple" ? await signInWithApple(next) : await signInWithGoogle(next);
        if (result.ok) navigate(result.url);
        else if (!result.cancelled) Alert.alert("Couldn't sign in", result.message ?? "Please try again.");
      } finally {
        signingIn.current = false;
      }
    },
    [navigate]
  );

  function onMessage(raw: string) {
    const msg = parseMessage(raw);
    if (!msg) return;
    if (msg.type === "signin") signIn(msg.provider, msg.next);
    else if (msg.type === "tabs") setTabs(Array.isArray(msg.tabs) ? msg.tabs : []);
    else if (msg.type === "ready") {
      if (msg.signedIn) registerPush();
      else {
        pushRegistered.current = false;
        setTabs([]);
      }
    }
  }

  // Our pages stay in the app; everything else opens outside it.
  function openOutside(url: string) {
    if (/^https?:/i.test(url)) WebBrowser.openBrowserAsync(url).catch(() => {});
    else Linking.openURL(url).catch(() => {});
  }

  function onShouldStart(req: { url: string; isTopFrame?: boolean }) {
    const { url } = req;
    if (isSiteUrl(url) || /^(about|data|blob):/i.test(url)) return true;
    if (req.isTopFrame === false) return true; // embedded content, e.g. videos
    openOutside(url);
    return false;
  }

  function onNavigationStateChange(nav: WebViewNavigation) {
    setCanGoBack(nav.canGoBack);
    if (isSiteUrl(nav.url)) setCurrentUrl(nav.url);
  }

  const showTabs = tabs.length > 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      {startUrl === null ? (
        <Loading color={colors.muted} />
      ) : failed ? (
        <Offline
          colors={colors}
          onRetry={() => {
            setFailed(false);
            web.current?.reload();
          }}
        />
      ) : null}
      {startUrl !== null && (
        <AppWebView
          ref={web}
          style={[styles.web, failed && styles.hidden, { backgroundColor: colors.bg }]}
          source={{ uri: startUrl }}
          applicationNameForUserAgent={USER_AGENT_SUFFIX}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled={false}
          allowsBackForwardNavigationGestures
          pullToRefreshEnabled
          setSupportMultipleWindows={false}
          contentInsetAdjustmentBehavior="never"
          startInLoadingState
          renderLoading={() => <Loading color={colors.muted} overlay background={colors.bg} />}
          onMessage={(e) => onMessage(e.nativeEvent.data)}
          onShouldStartLoadWithRequest={onShouldStart}
          onOpenWindow={(e) => {
            const url = e.nativeEvent.targetUrl;
            if (isSiteUrl(url)) navigate(url);
            else openOutside(url);
          }}
          onNavigationStateChange={onNavigationStateChange}
          onError={() => setFailed(true)}
          onLoadEnd={() => setFailed(false)}
          // iOS can kill a backgrounded web view's process; reload instead of
          // leaving a blank screen.
          onContentProcessDidTerminate={() => web.current?.reload()}
          onRenderProcessGone={() => web.current?.reload()}
          webviewDebuggingEnabled={__DEV__}
        />
      )}
      {showTabs ? (
        <TabBar
          tabs={tabs}
          active={activeTab(tabs, currentUrl)}
          bottomInset={insets.bottom}
          onPress={(tab) => navigate(`${SITE_URL}${tab.href}`)}
        />
      ) : (
        <View style={{ height: insets.bottom, backgroundColor: colors.bg }} />
      )}
    </View>
  );
}

function Loading({ color, overlay, background }: { color: string; overlay?: boolean; background?: string }) {
  return (
    <View style={[styles.center, overlay && StyleSheet.absoluteFill, background ? { backgroundColor: background } : null]}>
      <ActivityIndicator color={color} />
    </View>
  );
}

function Offline({ colors, onRetry }: { colors: ReturnType<typeof useColors>; onRetry: () => void }) {
  return (
    <View style={[styles.center, { backgroundColor: colors.bg, padding: 24, gap: 12 }]}>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: "600" }}>Can’t reach The Pick’em Club</Text>
      <Text style={{ color: colors.muted, textAlign: "center" }}>
        Check your connection and try again.
      </Text>
      <Pressable
        onPress={onRetry}
        style={{ backgroundColor: colors.active, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}
      >
        <Text style={{ color: colors.surface, fontWeight: "600" }}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  web: { flex: 1 },
  hidden: { display: "none" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});

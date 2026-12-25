// Push notifications: ask once someone is signed in, and hand the Expo push
// token to the site (which sends reminders to it).
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// Show reminders even while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let cached: Promise<string | null> | null = null;

// The device's Expo push token, or null if notifications aren't allowed or
// available (simulators, no project ID). Asks for permission the first time.
export function getPushToken(): Promise<string | null> {
  cached ??= fetchToken().then((t) => {
    if (!t) cached = null; // try again next time (they may allow it later)
    return t;
  });
  return cached;
}

async function fetchToken(): Promise<string | null> {
  if (!Device.isDevice) return null;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Pick reminders",
      // Re-exported through a `export *` the import plugin can't follow.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== "granted") return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  try {
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch {
    return null;
  }
}

// The site path a tapped notification should open, if any.
export function pathFromNotification(n: Notifications.Notification): string | null {
  const path = n.request.content.data?.path;
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") ? path : null;
}

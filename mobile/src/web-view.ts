// react-native-webview's class typings don't accept a ref under React 19.3's
// types (the generic props param collapses to never). Same component, with
// the handle we use typed directly.
import type { ComponentType, Ref } from "react";
import { WebView, type WebViewProps } from "react-native-webview";

export type WebViewHandle = {
  goBack(): void;
  reload(): void;
  injectJavaScript(script: string): void;
};

export const AppWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

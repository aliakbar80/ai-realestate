import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The app is the site itself, opened full screen: nothing is duplicated here,
 * and every fix that lands on the website reaches the installed app too.
 */
const config: CapacitorConfig = {
  appId: "ir.melkara.app",
  appName: "ملک‌آرا",
  webDir: "www",
  server: {
    url: "https://ai-realestate-psi.vercel.app",
    androidScheme: "https",
    cleartext: false,
  },
  android: {
    backgroundColor: "#151835",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;

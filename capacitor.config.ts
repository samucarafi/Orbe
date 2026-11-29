import type { CapacitorConfig } from "@capacitor/cli";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "com.orbe.financeiro",
  appName: "ORBE",
  webDir: "capacitor-shell",
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: serverUrl.startsWith("http://"),
        androidScheme: "https",
      }
    : undefined,
  android: {
    allowMixedContent: false,
  },
};

export default config;

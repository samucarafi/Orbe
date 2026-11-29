import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

function getAdminApp() {
  const existing = getApps().find((app) => app.name === "orbe-admin");
  if (existing) return existing;

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const base64Json = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!rawJson && !base64Json) {
    throw new Error("Configure FIREBASE_SERVICE_ACCOUNT_JSON ou FIREBASE_SERVICE_ACCOUNT_BASE64 no servidor.");
  }

  let credentials: { project_id?: string; client_email?: string; private_key?: string };
  try {
    const rawCredentials = rawJson || Buffer.from(base64Json!, "base64").toString("utf8");
    credentials = JSON.parse(rawCredentials);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON precisa conter o JSON válido da conta de serviço.");
  }

  if (!credentials.project_id || !credentials.client_email || !credentials.private_key) {
    throw new Error("A conta de serviço Firebase está incompleta.");
  }

  return initializeApp({
    credential: cert({
      projectId: credentials.project_id,
      clientEmail: credentials.client_email,
      privateKey: credentials.private_key.replace(/\\n/g, "\n"),
    }),
  }, "orbe-admin");
}

export function getFirebaseAdminMessaging() {
  return getMessaging(getAdminApp());
}

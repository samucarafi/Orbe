import { Types } from "mongoose";
import { connectMongo } from "@/lib/mongodb";
import NotificationDevice from "@/models/NotificationDevice";
import { getFirebaseAdminMessaging } from "@/lib/firebase/admin";

export async function sendPushToUser(
  userId: string,
  notification: { title: string; body: string; url?: string },
) {
  if (!Types.ObjectId.isValid(userId)) throw new Error("Usuário inválido.");
  await connectMongo();
  const devices = await NotificationDevice.find({ userId }).select("_id token").lean();
  if (!devices.length) return { sent: 0, failed: 0 };

  const messaging = getFirebaseAdminMessaging();
  let sent = 0;
  let failed = 0;
  const invalidTokens: string[] = [];

  // FCM aceita no máximo 500 tokens por chamada multicast.
  for (let offset = 0; offset < devices.length; offset += 500) {
    const batch = devices.slice(offset, offset + 500);
    const result = await messaging.sendEachForMulticast({
      tokens: batch.map((device) => device.token),
      notification: { title: notification.title, body: notification.body },
      data: { url: notification.url || "/" },
      webpush: { fcmOptions: { link: notification.url || "/" } },
    });
    sent += result.successCount;
    failed += result.failureCount;
    result.responses.forEach((response, index) => {
      if (!response.success && (
        response.error?.code === "messaging/registration-token-not-registered" ||
        response.error?.code === "messaging/invalid-registration-token"
      )) invalidTokens.push(batch[index].token);
    });
  }

  if (invalidTokens.length) {
    await NotificationDevice.deleteMany({ userId, token: { $in: invalidTokens } });
  }
  return { sent, failed };
}

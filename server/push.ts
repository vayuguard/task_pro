import { getDb } from './db.ts';

export type PushPayload = {
  title: string;
  body: string;
  data?: Record<string, string>;
};

/** Store / refresh an Expo push token for a user. */
export async function savePushToken(opts: {
  userId: string;
  email: string;
  token: string;
  platform?: string;
}): Promise<void> {
  const token = opts.token.trim();
  if (!token) return;
  await getDb().collection('device_tokens').updateOne(
    { userId: opts.userId, token },
    {
      $set: {
        userId: opts.userId,
        email: opts.email.toLowerCase(),
        token,
        platform: opts.platform || 'unknown',
        updatedAt: new Date()
      }
    },
    { upsert: true }
  );
}

export async function removePushToken(userId: string, token?: string): Promise<void> {
  if (token) {
    await getDb().collection('device_tokens').deleteMany({ userId, token });
    return;
  }
  await getDb().collection('device_tokens').deleteMany({ userId });
}

async function sendExpoMessages(
  messages: Array<{
    to: string;
    title: string;
    body: string;
    data?: Record<string, string>;
    sound: string;
    channelId?: string;
    priority?: string;
  }>
): Promise<void> {
  if (messages.length === 0) return;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(messages)
    });
  } catch {
    /* push is best-effort */
  }
}

/** Push a notification to all registered devices for a user. */
export async function notifyUser(userId: string, payload: PushPayload): Promise<void> {
  await getDb().collection('user_notifications').insertOne({
    id: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    userId,
    title: payload.title,
    body: payload.body,
    data: payload.data || {},
    createdAt: new Date(),
    readAt: null
  });

  const docs = await getDb().collection('device_tokens').find({ userId }).toArray();
  const expoTokens = [
    ...new Set(
      docs
        .filter((d) => String(d.platform || '') !== 'flutter' && String(d.token || '').startsWith('ExponentPushToken'))
        .map((d) => String(d.token || ''))
        .filter(Boolean)
    )
  ];
  if (expoTokens.length === 0) return;
  await sendExpoMessages(
    expoTokens.map((to) => ({
      to,
      title: payload.title,
      body: payload.body,
      data: payload.data,
      sound: 'default',
      channelId: 'office',
      priority: 'high'
    }))
  );
}

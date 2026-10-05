import { getDb } from './db.ts';
import { notifyUser } from './push.ts';

export type ReminderDoc = {
  id: string;
  userId: string;
  email: string;
  title: string;
  body: string;
  remindAt: Date;
  createdAt: Date;
  notifiedAt: Date | null;
  dismissedAt: Date | null;
};

export function toReminderClient(doc: ReminderDoc) {
  return {
    id: doc.id,
    title: doc.title,
    body: doc.body,
    remindAt: doc.remindAt instanceof Date ? doc.remindAt.toISOString() : String(doc.remindAt),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
    notifiedAt: doc.notifiedAt
      ? doc.notifiedAt instanceof Date
        ? doc.notifiedAt.toISOString()
        : String(doc.notifiedAt)
      : null,
    dismissedAt: doc.dismissedAt
      ? doc.dismissedAt instanceof Date
        ? doc.dismissedAt.toISOString()
        : String(doc.dismissedAt)
      : null
  };
}

/** Find due reminders, push to mobile once, mark notifiedAt. */
export async function fireDueReminders(): Promise<number> {
  const now = new Date();
  const due = await getDb()
    .collection('reminders')
    .find({
      remindAt: { $lte: now },
      notifiedAt: null,
      dismissedAt: null
    })
    .limit(100)
    .toArray();

  let fired = 0;
  for (const raw of due) {
    const doc = raw as unknown as ReminderDoc;
    const at = new Date();
    await getDb().collection('reminders').updateOne(
      { id: doc.id, notifiedAt: null },
      { $set: { notifiedAt: at } }
    );
    void notifyUser(doc.userId, {
      title: doc.title || 'Reminder',
      body: doc.body || 'You have a reminder.',
      data: { kind: 'reminder', id: doc.id }
    }).catch(() => {});
    fired += 1;
  }
  return fired;
}

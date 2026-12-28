import * as account from "@/services/api/account";
import type { AdminSettings, Preferences } from "@/server/defaults";
import type { AppNotification, ConsultRequest, Conversation, FinancialProfile, Order, Report, SupportTicket } from "@/types";

const quiet = (work: Promise<unknown>) => {
  void work.catch(() => {
    /* the screen already shows the change; a failed write must not raise a dialog */
  });
};

export const syncProfile = (profile: FinancialProfile) => quiet(account.saveProfile(profile));
export const syncPreferences = (patch: Partial<Preferences>) => quiet(account.patchPreferences(patch));
export const syncSavedArea = (slug: string, saved: boolean) => quiet(account.saveArea(slug, saved));
export const syncCart = (slug: string | null) => quiet(account.saveCart(slug));
export const syncOrder = (order: Order) => quiet(account.saveOrder(order));
export const syncConsult = (consult: ConsultRequest) => quiet(account.saveConsult(consult));
export const syncCancelConsult = (id: string) => quiet(account.cancelConsult(id));
export const syncTicket = (ticket: SupportTicket) => quiet(account.saveTicket(ticket));
export const syncNotification = (item: AppNotification) => quiet(account.saveNotification(item));
export const syncReadNotifications = (id?: string) => quiet(account.readNotifications(id));
export const syncReport = (report: Report) => quiet(account.saveReport(report));
export const syncPlan = (plan: string) => quiet(account.choosePlan(plan as "free" | "plus" | "pro"));
export const syncSentMessage = () => quiet(account.countMessage());
export const syncAdmin = (patch: Partial<AdminSettings>) => quiet(account.saveAdminSettings(patch));

const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** The newest version of each conversation that the server has not seen yet. */
const queued = new Map<string, Conversation>();

/** A stream updates the message many times a second; the server only needs the last state. */
export function queueConversationSave(conversation: Conversation) {
  queued.set(conversation.id, conversation);
  const running = timers.get(conversation.id);
  if (running) clearTimeout(running);
  timers.set(
    conversation.id,
    setTimeout(() => {
      timers.delete(conversation.id);
      const latest = queued.get(conversation.id);
      queued.delete(conversation.id);
      if (latest) quiet(account.saveConversation(latest));
    }, 400),
  );
}

export function flushConversationSave(conversation: Conversation) {
  const running = timers.get(conversation.id);
  if (running) clearTimeout(running);
  timers.delete(conversation.id);
  queued.delete(conversation.id);
  quiet(account.saveConversation(conversation));
}

/** A reload or a closed tab must not lose the last change. */
export function flushPendingSaves() {
  for (const [id, conversation] of queued) {
    const running = timers.get(id);
    if (running) clearTimeout(running);
    // `keepalive` keeps the write alive while the page goes away.
    quiet(account.saveConversation(conversation, true));
  }
  queued.clear();
  timers.clear();
}

export const removeConversationRemote = (id: string) => {
  const running = timers.get(id);
  if (running) clearTimeout(running);
  timers.delete(id);
  queued.delete(id);
  quiet(account.removeConversation(id));
};

export const clearConversationsRemote = () => quiet(account.clearConversations());

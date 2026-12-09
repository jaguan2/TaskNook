import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api';
import { readStored, removeStored, writeStored } from '../services/storage';
import { toISO } from '../lib/dates';
import { BOND_POINTS } from '../lib/friendship';
import { useEventCallback } from './useEventCallback';
import { createChatSignals } from "../lib/chatSignals";
import {
  MESSAGE_MAX,
  botReply,
  breakNudgeLine,
  dailyCheckIn,
  groupResponders,
  nudgeSpeaker,
  replyDelayMs,
  replyToOption,
} from '../lib/chat';
// One unprompted message a day, marked per device. See `deliverCheckIn`.
const CHECKIN_KEY = "tasknook.chat.checkin";

/** Owns transcripts, reply scheduling and device check-ins. The surrounding
 * social controller supplies friendship rewards and current room neighbours. */
export function useChatController({ user, friends, booting, language,
  showToast, addBond, bondLevelOf, recordNeighbour, recordChallengeEvent }) {
  const userRef = useRef(user);
  const friendsRef = useRef(friends);
  useEffect(() => { userRef.current = user; friendsRef.current = friends; }, [user, friends]);
  // ---- chat ------------------------------------------------------------ //
  //
  // The bots' replies are SCHEDULED, and — like room-arrival callbacks — the
  // timers live here rather than in the panel. A reply owed by a drawer that
  // has since closed never arrives, and "the bots always answer" is the whole
  // illusion. Every pending timer is tracked so the provider can clear them on
  // unmount instead of setting state into a dead tree.
  const [chats, setChats] = useState([]);
  const [chatsError, setChatsError] = useState(false);
  const [chatsLoading, setChatsLoading] = useState(false);
  const chatReadVersion = useRef(0);
  const replyTimers = useRef(new Set());
  // Listeners belong to the currently mounted thread, never to a past send.
  const chatSignals = useRef(null);
  if (!chatSignals.current) chatSignals.current = createChatSignals();
  const subscribeChat = useCallback((chatId, listener) => chatSignals.current.subscribe(chatId, listener), []);
  const notifyChat = useCallback((chatId) => chatSignals.current.publish(chatId), []);
  useEffect(() => {
    const timers = replyTimers.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const refreshChats = useCallback(async () => {
    const request = ++chatReadVersion.current;
    setChatsLoading(true);
    try {
      const rows = await api.listChats();
      if (request !== chatReadVersion.current) return;
      setChats(rows);
      setChatsError(false);
    } catch (err) {
      // Keep the last good list, but let the panel offer an explicit retry.
      console.error("Couldn't load chats:", err);
      if (request === chatReadVersion.current) setChatsError(true);
    } finally {
      if (request === chatReadVersion.current) setChatsLoading(false);
    }
  }, []);

  const rememberChat = (chat) => {
    chatReadVersion.current += 1;
    setChats((previous) => [chat, ...previous.filter((row) => row.id !== chat.id)]);
  };

  /** Open (or reopen) the thread with one friend. Idempotent server-side. */
  const openChatWith = async (friend) => {
    try {
      const chat = await api.openChat([friend.id]);
      rememberChat(chat);
      refreshChats();
      return chat;
    } catch (err) {
      showToast(`Couldn't open the chat — ${err.message}`);
      return null;
    }
  };

  const openGroupChat = async (friendIds, title) => {
    try {
      const chat = await api.openChat(friendIds, {
        isGroup: true,
        title: title?.trim() || undefined,
      });
      rememberChat(chat);
      refreshChats();
      return chat;
    } catch (err) {
      showToast(`Couldn't start the group — ${err.message}`);
      return null;
    }
  };

  /**
   * Say something, then let whoever is around answer.
   *
   * Notify the current subscriber after each successful write. A transcript
   * read failing must never turn a successful send into a retry/duplicate.
   */
  const sendChatMessage = async (chat, body, optionId = null) => {
    const text = body.trim().slice(0, MESSAGE_MAX);
    if (!text || !chat) return false;
    let outgoing;
    try {
      outgoing = await api.sendMessage(chat.id, text);
      if ((chat.members || []).some((member) => member.id !== userRef.current?.id)) {
        recordChallengeEvent("friend-message");
      }
      notifyChat(chat.id);
      refreshChats();
    } catch (err) {
      showToast(`Couldn't send — ${err.message}`);
      return false;
    }

    // Who replies: the one friend, or a couple of the group who are free.
    const others = (chat.members || []).filter((m) => m.id !== userRef.current?.id);
    if (!others.length) return true;
    // Saying something to someone is the cheapest brick in the friendship —
    // everyone who heard you gets it, which makes a group line worth more in
    // total but no more per person.
    others.forEach((m) => addBond(m.username, BOND_POINTS.message));
    others.forEach((m) => recordNeighbour(m.username));
    const now = Date.now();
    // The persisted message id is a stable conversation turn. Using the
    // current millisecond made an identical saved transcript produce a
    // different NPC reply after a reload or a test retry.
    const persistedId = Number(outgoing?.id);
    const seed = Number.isSafeInteger(persistedId) && persistedId > 0
      ? persistedId
      : now % 1000;
    const speaking = chat.isGroup
      ? groupResponders(others.map((m) => m.username), text, now, seed)
      : [others[0].username];

    speaking.forEach((username, i) => {
      const friend = others.find((m) => m.username === username);
      if (!friend) return;
      // Stagger a group so two people don't answer in the same instant.
      const delay = replyDelayMs(username, now, seed + i) + i * 900;
      const timer = setTimeout(async () => {
        try {
          // A picked option answers the OPTION, not the words on the button:
          // the intent is already known, so there's nothing to infer from the
          // text and no chance of the regexes reading it differently. The bond
          // level is read at FIRE time, not send time — the message that's
          // being answered may itself have tipped a level.
          const bond = bondLevelOf(username);
          const reply = optionId
            ? replyToOption(username, optionId, Date.now(), seed + i, bond, language)
            : botReply(username, text, Date.now(), seed + i, bond, language);
          await api.sendMessage(chat.id, reply, friend.id);
          notifyChat(chat.id);
          refreshChats();
        } catch {
          // A reply that fails is a bot who didn't answer — no toast for a
          // message the user never asked to send.
        } finally {
          replyTimers.current.delete(timer);
          chatSignals.current.finish(timer);
        }
      }, delay);
      replyTimers.current.add(timer);
      chatSignals.current.start(chat.id, timer, friend);
    });
    return true;
  };

  /**
   * A bot opens a thread and says something you didn't prompt.
   *
   * The one place an unprompted message is written, shared by the daily
   * check-in and the break nudge. Opening the thread is idempotent server-side,
   * so "message you" works whether or not you've ever spoken.
   */
  const botSays = useCallback(
    async (friend, body) => {
      try {
        const chat = await api.openChat([friend.id]);
        await api.sendMessage(chat.id, body, friend.id);
        notifyChat(chat.id);
        refreshChats();
        return true;
      } catch {
        // Unprompted and cosmetic: a failure here is a friend who didn't
        // happen to message, not something to interrupt anyone about.
        return false;
      }
    },
    [refreshChats, notifyChat]
  );

  /**
   * A friend noticing you've been at it too long.
   *
   * Deliberately IN ADDITION to the toast, not instead of it: a chat message
   * can sit unread behind a closed drawer, and a health nudge that's easy to
   * miss isn't one. The toast interrupts; this is the warm version that's
   * still there when you come back.
   */
  const nudgeFromFriend = useCallback(
    async (spanLabel) => {
      const list = friendsRef.current || [];
      if (!list.length) return;
      const speaker = nudgeSpeaker(list.map((f) => f.username), Date.now());
      const friend = list.find((f) => f.username === speaker);
      if (friend) await botSays(friend, breakNudgeLine(speaker, spanLabel, Date.now() % 997, language));
    },
    [botSays, language, friendsRef]
  );

  /**
   * The day's unprompted hello, delivered once.
   *
   * `dailyCheckIn` decides who and when from the date alone; this only decides
   * whether it has HAPPENED, which is the one part that can't be pure. The
   * marker is per-device localStorage rather than a DB flag: the message itself
   * is already a durable row, and a second device would rightly get its own.
   *
   * Nothing fires before the appointed minute, so opening the app at 08:00
   * doesn't collect a message timed for the afternoon — it arrives while you're
   * there, which is the whole point of it being unprompted.
   */
  const deliverCheckIn = useCallback(async () => {
    const list = friendsRef.current || [];
    if (!list.length) return;
    const today = toISO(new Date());
    if (readStored(CHECKIN_KEY) === today) return;
    const plan = dailyCheckIn(list.map((f) => f.username), today, language);
    if (!plan) return;
    const nowDate = new Date();
    if (nowDate.getHours() * 60 + nowDate.getMinutes() < plan.minute) return;
    const friend = list.find((f) => f.username === plan.username);
    if (!friend) return;
    // Claim the day BEFORE the write: two ticks overlapping on a slow request
    // would otherwise both send it.
    writeStored(CHECKIN_KEY, today);
    const ok = await botSays(friend, plan.text);
    if (!ok) removeStored(CHECKIN_KEY); // let a failed day try again
  }, [botSays, language, friendsRef]);

  // Checked on a slow timer as well as on arrival: the app is left open for
  // hours at a time (it's half ambient furniture), so the appointed minute
  // usually passes while you're already looking at it.
  //
  // Waits for the FRIENDS, not just for boot. `setBooting(false)` fires the
  // moment the local account is authenticated, which is several requests before
  // `refreshAll` has loaded anyone to hear from — so this ran against an empty
  // list, bailed, and (having no dependency on `friends`) never re-ran. The
  // check-in then had to wait out the 5-minute interval, and a launch shorter
  // than that dropped the day's message entirely. Found by driving the real app
  // with the clock shifted past the scheduled minute; the unit tests couldn't
  // see it, because the bug was in WHEN the pure function gets called.
  // `friends.length` rather than `friends`: refreshAll hands back a new array
  // every time, which would tear down and rebuild the interval on every tick.
  useEffect(() => {
    if (booting || !user || !friends.length) return undefined;
    deliverCheckIn();
    const id = setInterval(deliverCheckIn, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [booting, user, friends.length, deliverCheckIn]);

  const markChatRead = useCallback(
    async (chatId) => {
      try {
        await api.markChatRead(chatId);
        refreshChats();
      } catch {
        /* unread badges are not worth a toast */
      }
    },
    [refreshChats]
  );

  const deleteChat = async (chatId) => {
    try {
      await api.deleteChat(chatId);
      chatReadVersion.current += 1;
      setChats((previous) => previous.filter((chat) => chat.id !== chatId));
      for (const timer of chatSignals.current.cancel(chatId)) {
        clearTimeout(timer);
        replyTimers.current.delete(timer);
      }
      refreshChats();
      return true;
    } catch (err) {
      showToast(`Couldn't delete the chat — ${err.message}`);
      return false;
    }
  };

  // Chats load on their own rather than inside refreshAll: the list is only
  // read by the Friends panel and its unread badge, and every task tick would
  // otherwise pay for it — the same reasoning that split refreshTasks out.
  useEffect(() => {
    if (user?.id) refreshChats();
  }, [user?.id, refreshChats]);
  const stableOpenChatWith = useEventCallback(openChatWith);
  const stableOpenGroupChat = useEventCallback(openGroupChat);
  const stableSendChatMessage = useEventCallback(sendChatMessage);
  const stableDeleteChat = useEventCallback(deleteChat);
  return useMemo(() => ({
    chats, chatsError, chatsLoading, refreshChats, subscribeChat, markChatRead,
    nudgeFromFriend, openChatWith: stableOpenChatWith, openGroupChat: stableOpenGroupChat,
    sendChatMessage: stableSendChatMessage, deleteChat: stableDeleteChat,
  }), [
    chats, chatsError, chatsLoading, refreshChats, subscribeChat, markChatRead,
    nudgeFromFriend, stableOpenChatWith, stableOpenGroupChat, stableSendChatMessage, stableDeleteChat,
  ]);
}

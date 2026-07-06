import { createContext, useContext, useReducer, useEffect, useRef, ReactNode } from 'react';
import Taro from '@tarojs/taro';
import { Conversation, Message } from '../types/message';
import { User } from '../types/user';
import * as cloud from '../services/cloud';

interface ChatState {
  conversations: Conversation[];
}

type Action =
  | { type: 'SET_CONVERSATIONS'; payload: Conversation[] }
  | { type: 'ADD_CONVERSATION'; payload: Conversation }
  | { type: 'UPDATE_CONVERSATION'; payload: Conversation }
  | { type: 'REMOVE_CONVERSATION'; payload: string }
  | { type: 'APPEND_MESSAGE'; payload: { conversationId: string; message: Message } }
  | { type: 'REMOVE_MESSAGE'; payload: { conversationId: string; messageId: string } };

const initialState: ChatState = {
  conversations: [],
};

function chatReducer(state: ChatState, action: Action): ChatState {
  switch (action.type) {
    case 'SET_CONVERSATIONS':
      return { conversations: action.payload };
    case 'ADD_CONVERSATION': {
      if (state.conversations.some((c) => c.id === action.payload.id)) return state;
      return { conversations: [action.payload, ...state.conversations] };
    }
    case 'UPDATE_CONVERSATION':
      return {
        conversations: state.conversations.map((c) =>
          c.id === action.payload.id ? action.payload : c,
        ),
      };
    case 'REMOVE_CONVERSATION':
      return {
        conversations: state.conversations.filter((c) => c.id !== action.payload),
      };
    case 'APPEND_MESSAGE':
      return {
        conversations: state.conversations.map((c) =>
          c.id === action.payload.conversationId
            ? { ...c, messages: [...c.messages, action.payload.message], lastMessage: action.payload.message.content, lastMessageTime: action.payload.message.createdAt }
            : c,
        ),
      };
    case 'REMOVE_MESSAGE':
      return {
        conversations: state.conversations.map((c) =>
          c.id === action.payload.conversationId
            ? { ...c, messages: c.messages.filter((m) => m.id !== action.payload.messageId) }
            : c,
        ),
      };
    default:
      return state;
  }
}

export function hasUnread(conv: Conversation): boolean {
  if (!conv.lastMessageTime) return false;
  if (!conv.lastReadAt) return true;
  const msgTime = new Date(conv.lastMessageTime).getTime();
  const readTime = new Date(conv.lastReadAt).getTime();
  if (isNaN(msgTime)) return conv.messages.length > 0;
  if (isNaN(readTime)) return true;
  return msgTime > readTime;
}

function makeSystemMsg(content: string): Message {
  return {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    senderId: 'system',
    type: 'system',
    content,
    createdAt: new Date().toISOString(),
  };
}

interface ChatContextValue extends ChatState {
  refresh: () => Promise<void>;
  sendMessage: (conversationId: string, senderId: string, content: string) => Promise<void>;
  markRead: (conversationId: string) => Promise<void>;
  findOrCreateDM: (myId: string, otherUser: User) => Promise<Conversation | null>;
  createGroupChat: (activityId: string, activityTitle: string, activityEmoji: string, organizerId: string) => Promise<Conversation | null>;
  joinGroupChat: (activityId: string, userId: string, userName: string) => Promise<void>;
  leaveGroupChat: (activityId: string, userId: string, userName: string) => Promise<void>;
  dissolveGroupChat: (activityId: string, reason: string) => Promise<void>;
  deleteConversation: (conversationId: string) => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(chatReducer, initialState);
  // In-flight deletes: prevents race where refresh runs before cloud function completes
  const pendingDeleteIds = useRef<Set<string>>(new Set());

  useEffect(() => {
    refresh();
  }, []);

  async function refresh() {
    const storedUserId = Taro.getStorageSync('currentUserId');
    if (!storedUserId) return;

    try {
      const conversations = await cloud.query<Conversation>('conversations', {
        participantIds: storedUserId,
      }, {
        orderBy: { field: 'lastMessageTime', order: 'desc' },
        limit: 50,
      });

      // Filter out: (1) cloud-deleted by current user, (2) in-flight pending deletes
      const visible = conversations.filter((c) =>
        !(c.deletedBy || []).includes(storedUserId) && !pendingDeleteIds.current.has(c.id),
      );

      // Clean up pendingDeleteIds for conversations confirmed deleted in cloud
      for (const id of pendingDeleteIds.current) {
        const conv = conversations.find((c) => c.id === id);
        if (conv && (conv.deletedBy || []).includes(storedUserId)) {
          pendingDeleteIds.current.delete(id);
        }
      }

      const convsWithMessages = await Promise.all(
        visible.map(async (conv) => {
          try {
            const messages = await cloud.query<Message>('messages', {
              conversationId: conv.id,
            }, {
              orderBy: { field: 'createdAt', order: 'asc' },
              limit: 100,
            });
            return { ...conv, messages };
          } catch {
            return { ...conv, messages: [] };
          }
        }),
      );

      dispatch({ type: 'SET_CONVERSATIONS', payload: convsWithMessages });
    } catch (e) {
      console.warn('ChatContext refresh failed:', e);
    }
  }

  async function sendMessage(conversationId: string, senderId: string, content: string) {
    const now = new Date().toISOString();
    const msg: Message = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      senderId,
      type: 'text',
      content,
      createdAt: now,
    };

    // Optimistic update: append message immediately via reducer (no stale state issue)
    dispatch({ type: 'APPEND_MESSAGE', payload: { conversationId, message: msg } });

    // Content check + cloud write (non-blocking)
    cloud.checkContent(content, 2).then((ok) => {
      if (!ok) {
        // Content risky: remove the message
        dispatch({ type: 'REMOVE_MESSAGE', payload: { conversationId, messageId: msg.id } });
        return;
      }
      // Content safe: persist to cloud
      cloud.addDoc('messages', { ...msg, conversationId }).catch((e) => console.warn('sendMessage addDoc failed:', e));
      cloud.updateDoc('conversations', conversationId, {
        lastMessage: content,
        lastMessageTime: now,
        lastReadAt: now,
      }).catch((e) => console.warn('sendMessage updateDoc failed:', e));
    });
  }

  async function markRead(conversationId: string) {
    const now = new Date().toISOString();
    try {
      await cloud.updateDoc('conversations', conversationId, { lastReadAt: now });
    } catch (e) {
      console.warn('markRead failed:', e);
    }

    const conv = state.conversations.find((c) => c.id === conversationId);
    if (conv) {
      dispatch({
        type: 'UPDATE_CONVERSATION',
        payload: { ...conv, lastReadAt: now },
      });
    }
  }

  async function findOrCreateDM(myId: string, otherUser: User): Promise<Conversation | null> {
    try {
      const ids = [myId, otherUser.id].sort();
      const convId = `dm_${ids[0]}_${ids[1]}`;

      const existing = state.conversations.find((c) => c.id === convId);
      if (existing) return existing;

      const cloudConv = await cloud.getDoc<Conversation>('conversations', convId);
      if (cloudConv) {
        // Re-entering a previously deleted conversation: remove user from deletedBy
        const storedUserId = Taro.getStorageSync('currentUserId');
        if ((cloudConv.deletedBy || []).includes(storedUserId)) {
          const updatedDeletedBy = (cloudConv.deletedBy || []).filter((id) => id !== storedUserId);
          await cloud.updateDoc('conversations', convId, { deletedBy: updatedDeletedBy });
          cloudConv.deletedBy = updatedDeletedBy;
        }
        pendingDeleteIds.current.delete(convId);
        const messages = await cloud.query<Message>('messages', {
          conversationId: convId,
        }, {
          orderBy: { field: 'createdAt', order: 'asc' },
          limit: 100,
        });
        const fullConv = { ...cloudConv, messages };
        dispatch({ type: 'ADD_CONVERSATION', payload: fullConv });
        return fullConv;
      }

      const newConv: Conversation = {
        id: convId,
        type: 'direct',
        name: otherUser.name,
        emoji: otherUser.emoji,
        avatarUrl: otherUser.avatarUrl,
        tag: { label: '搭子', type: 'buddy' as const },
        lastMessage: '',
        lastMessageTime: new Date().toISOString(),
        unread: 0,
        participantIds: [myId, otherUser.id],
        messages: [],
      };

      const { messages, ...convData } = newConv;
      await cloud.addDoc('conversations', { ...convData, _id: convId });
      dispatch({ type: 'ADD_CONVERSATION', payload: newConv });
      return newConv;
    } catch (e) {
      console.warn('findOrCreateDM failed:', e);
      return null;
    }
  }

  async function createGroupChat(
    activityId: string,
    activityTitle: string,
    activityEmoji: string,
    organizerId: string,
  ): Promise<Conversation | null> {
    try {
      const convId = `group_${activityId}`;

      const existing = state.conversations.find((c) => c.id === convId);
      if (existing) return existing;

      const cloudConv = await cloud.getDoc<Conversation>('conversations', convId);
      if (cloudConv) {
        // Re-entering a previously deleted conversation: remove user from deletedBy
        const storedUserId = Taro.getStorageSync('currentUserId');
        if ((cloudConv.deletedBy || []).includes(storedUserId)) {
          const updatedDeletedBy = (cloudConv.deletedBy || []).filter((id) => id !== storedUserId);
          await cloud.updateDoc('conversations', convId, { deletedBy: updatedDeletedBy });
          cloudConv.deletedBy = updatedDeletedBy;
        }
        pendingDeleteIds.current.delete(convId);
        const messages = await cloud.query<Message>('messages', {
          conversationId: convId,
        }, {
          orderBy: { field: 'createdAt', order: 'asc' },
          limit: 100,
        });
        const fullConv = { ...cloudConv, messages };
        dispatch({ type: 'ADD_CONVERSATION', payload: fullConv });
        return fullConv;
      }

      const newConv: Conversation = {
        id: convId,
        type: 'group',
        name: activityTitle,
        emoji: activityEmoji,
        tag: { label: '群聊', type: 'group' as const },
        lastMessage: '',
        lastMessageTime: new Date().toISOString(),
        unread: 0,
        participantIds: [organizerId],
        activityId,
        dissolved: false,
        messages: [],
      };

      const { messages, ...convData } = newConv;
      await cloud.addDoc('conversations', { ...convData, _id: convId });
      dispatch({ type: 'ADD_CONVERSATION', payload: newConv });
      return newConv;
    } catch (e) {
      console.warn('createGroupChat failed:', e);
      return null;
    }
  }

  async function joinGroupChat(activityId: string, userId: string, userName: string): Promise<void> {
    try {
      const convId = `group_${activityId}`;
      let conv = state.conversations.find((c) => c.id === convId);

      if (!conv) {
        const cloudConv = await cloud.getDoc<Conversation>('conversations', convId);
        if (cloudConv) {
          const messages = await cloud.query<Message>('messages', {
            conversationId: convId,
          }, {
            orderBy: { field: 'createdAt', order: 'asc' },
            limit: 100,
          });
          conv = { ...cloudConv, messages };
          dispatch({ type: 'ADD_CONVERSATION', payload: conv });
        }
      }

      if (!conv) return;
      if (conv.participantIds.includes(userId)) return;

      const ok = await cloud.joinGroupChatCloud(convId, userId, userName);
      if (!ok) return;

      const updatedParticipantIds = [...conv.participantIds, userId];
      const sysMsg = makeSystemMsg(`${userName} 加入了群聊`);

      dispatch({
        type: 'UPDATE_CONVERSATION',
        payload: {
          ...conv,
          participantIds: updatedParticipantIds,
          lastMessage: `${userName} 加入了群聊`,
          lastMessageTime: sysMsg.createdAt,
          messages: [...conv.messages, sysMsg],
        },
      });
    } catch (e) {
      console.warn('joinGroupChat failed:', e);
    }
  }

  async function leaveGroupChat(activityId: string, userId: string, userName: string): Promise<void> {
    try {
      const convId = `group_${activityId}`;
      const conv = state.conversations.find((c) => c.id === convId);
      if (!conv) return;

      const ok = await cloud.leaveGroupChatCloud(convId, userId, userName);
      if (!ok) return;

      const updatedParticipantIds = conv.participantIds.filter((id) => id !== userId);
      const sysMsg = makeSystemMsg(`${userName} 退出了群聊`);

      dispatch({
        type: 'UPDATE_CONVERSATION',
        payload: {
          ...conv,
          participantIds: updatedParticipantIds,
          lastMessage: `${userName} 退出了群聊`,
          lastMessageTime: sysMsg.createdAt,
          messages: [...conv.messages, sysMsg],
        },
      });
    } catch (e) {
      console.warn('leaveGroupChat failed:', e);
    }
  }

  async function dissolveGroupChat(activityId: string, reason: string): Promise<void> {
    try {
      const convId = `group_${activityId}`;
      const conv = state.conversations.find((c) => c.id === convId);
      if (!conv) return;

      const sysMsg = makeSystemMsg(`群聊已解散：${reason}`);

      await cloud.addDoc('messages', { ...sysMsg, conversationId: convId });
      await cloud.updateDoc('conversations', convId, {
        dissolved: true,
        lastMessage: `群聊已解散：${reason}`,
        lastMessageTime: sysMsg.createdAt,
      });

      dispatch({
        type: 'UPDATE_CONVERSATION',
        payload: {
          ...conv,
          dissolved: true,
          lastMessage: `群聊已解散：${reason}`,
          lastMessageTime: sysMsg.createdAt,
          messages: [...conv.messages, sysMsg],
        },
      });
    } catch (e) {
      console.warn('dissolveGroupChat failed:', e);
    }
  }

  async function deleteConversation(conversationId: string) {
    pendingDeleteIds.current.add(conversationId);
    dispatch({ type: 'REMOVE_CONVERSATION', payload: conversationId });
    const storedUserId = Taro.getStorageSync('currentUserId');
    if (!storedUserId) return;
    try {
      // Delete messages
      const messages = await cloud.query<Message>('messages', { conversationId }, { limit: 100 });
      await Promise.all(messages.map((msg) => cloud.removeDocCloud('messages', msg.id).catch(() => {})));

      // Read current deletedBy, append current user, write back
      const conv = await cloud.getDoc<Conversation>('conversations', conversationId);
      if (conv) {
        const deletedBy = [...(conv.deletedBy || [])];
        if (!deletedBy.includes(storedUserId)) {
          deletedBy.push(storedUserId);
        }
        await cloud.updateDoc('conversations', conversationId, { deletedBy });
      }
    } catch (e) {
      console.warn('deleteConversation cloud failed:', e);
    }
  }

  return (
    <ChatContext.Provider value={{
      ...state, refresh, sendMessage, markRead,
      findOrCreateDM, createGroupChat, joinGroupChat, leaveGroupChat, dissolveGroupChat,
      deleteConversation,
    }}>
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within ChatProvider');
  return ctx;
}

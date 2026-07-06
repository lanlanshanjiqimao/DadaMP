import { View, Text, Input } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useChat } from '../../contexts/ChatContext';
import { useActivities } from '../../contexts/ActivityContext';
import Avatar from '../../components/Avatar';
import './index.scss';

export default function ChatPage() {
  const router = useRouter();
  const rawId = router.params.id;
  const { user, getUserById, blockUser, unblockUser } = useAuth();
  const { conversations, sendMessage, markRead, findOrCreateDM, createGroupChat } = useChat();
  const { activities } = useActivities();
  const [inputText, setInputText] = useState('');
  const [resolvedConvId, setResolvedConvId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(true);
  const [otherAvatarUrl, setOtherAvatarUrl] = useState<string | undefined>(undefined);
  const [otherUserName, setOtherUserName] = useState<string | undefined>(undefined);
  const [otherUserId, setOtherUserId] = useState<string | undefined>(undefined);
  const [otherBlockedUsers, setOtherBlockedUsers] = useState<string[]>([]);
  const [senderInfo, setSenderInfo] = useState<Record<string, { avatarUrl?: string; name?: string }>>({});
  const [showMenu, setShowMenu] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);

  // Resolve conversation ID
  useEffect(() => {
    async function resolve() {
      if (!rawId || !user) {
        setResolving(false);
        return;
      }

      if (rawId.startsWith('dm_') && !rawId.includes('_', 3)) {
        // dm_userId format — find or create DM
        const otherUserId = rawId.slice(3);
        const otherUser = await getUserById(otherUserId);
        if (otherUser) {
          const conv = await findOrCreateDM(user.id, otherUser);
          if (conv) {
            setResolvedConvId(conv.id);
            markRead(conv.id);
          }
        }
      } else if (rawId.startsWith('group_')) {
        // group_activityId — find or create group chat
        const activityId = rawId.slice(6);
        const activity = activities.find((a) => a.id === activityId);
        const conv = await createGroupChat(
          activityId,
          activity?.title || '群聊',
          activity?.emoji || '🎯',
          activity?.organizerId || '',
        );
        if (conv) {
          setResolvedConvId(conv.id);
          markRead(conv.id);
        }
      } else {
        setResolvedConvId(rawId);
        markRead(rawId);
      }
      setResolving(false);
    }
    resolve();
  }, [rawId, user]);

  const conversation = resolvedConvId
    ? conversations.find((c) => c.id === resolvedConvId)
    : null;

  useEffect(() => {
    if (!conversation || !user) return;

    if (conversation.type === 'direct') {
      const otherId = conversation.participantIds.find((pid) => pid !== user.id);
      if (!otherId) return;
      setOtherUserId(otherId);
      getUserById(otherId).then((u) => {
        if (u?.avatarUrl) setOtherAvatarUrl(u.avatarUrl);
        if (u?.name) setOtherUserName(u.name);
        if (u?.blockedUsers) setOtherBlockedUsers(u.blockedUsers);
      });
    } else if (conversation.type === 'group') {
      const senderIds = [...new Set(
        conversation.messages
          .filter((m) => m.type !== 'system' && m.senderId !== user.id)
          .map((m) => m.senderId),
      )];
      Promise.all(
        senderIds.map(async (sid) => {
          const u = await getUserById(sid);
          return [sid, u] as const;
        }),
      ).then((entries) => {
        const map: Record<string, { avatarUrl?: string; name?: string }> = {};
        entries.forEach(([sid, u]) => {
          if (u) map[sid] = { avatarUrl: u.avatarUrl, name: u.name };
        });
        setSenderInfo(map);
      });
    }
  }, [conversation?.id, conversation?.messages?.length, user?.id]);

  // Auto-scroll to bottom using page scroll (reliable native API)
  useEffect(() => {
    if (conversation?.messages?.length) {
      setTimeout(() => {
        Taro.pageScrollTo({ scrollTop: 999999, duration: 0 });
      }, 100);
    }
  }, [conversation?.messages?.length, resolvedConvId]);

  async function handleSend() {
    if (!inputText.trim() || !user || !resolvedConvId) return;
    if (conversation?.dissolved) return;
    if (isBlockedByMe || isBlockedByOther) return;
    const text = inputText.trim();
    setInputText('');
    sendMessage(resolvedConvId, user.id, text);
  }

  if (resolving) {
    return (
      <View className="chat-page">
        <View className="empty-chat">
          <Text className="empty-text">加载中...</Text>
        </View>
      </View>
    );
  }

  if (!conversation) {
    return (
      <View className="chat-page">
        <View className="empty-chat">
          <Text className="empty-text">对话不存在</Text>
        </View>
      </View>
    );
  }

  const isDissolved = conversation.dissolved;

  const isBlockedByMe = !!(otherUserId && user?.blockedUsers?.includes(otherUserId));
  const isBlockedByOther = !!(otherUserId && otherBlockedUsers?.includes(user?.id ?? ''));
  const isBlocked = isBlockedByMe || isBlockedByOther;

  const chatTitle = conversation.type === 'direct'
    ? (otherUserName || '私聊')
    : (conversation.name || '群聊');

  const groupActivity = conversation.type === 'group' && conversation.activityId
    ? activities.find((a) => a.id === conversation.activityId)
    : null;

  async function handleBlock() {
    if (!otherUserId) return;
    setShowBlockConfirm(false);
    setShowMenu(false);
    Taro.showToast({ title: '已拉黑', icon: 'none' });
    blockUser(otherUserId);
  }

  async function handleUnblock() {
    if (!otherUserId) return;
    setShowMenu(false);
    Taro.showToast({ title: '已取消拉黑', icon: 'none' });
    unblockUser(otherUserId);
  }

  function handleAvatarPress(senderId: string) {
    if (senderId === user?.id) {
      Taro.switchTab({ url: '/pages/profile/index' });
    } else {
      Taro.navigateTo({ url: `/pages/user/index?id=${senderId}` });
    }
  }

  return (
    <View className="chat-page">
      {/* Fixed top section */}
      <View className="chat-top-fixed">
        <View className="chat-header">
          {conversation.type === 'direct' && otherUserId && (
            <View className="chat-header-avatar" onClick={() => handleAvatarPress(otherUserId)}>
              <Avatar avatarUrl={otherAvatarUrl} size="sm" />
            </View>
          )}
          <Text className="chat-header-title">{chatTitle}</Text>
          {conversation.type === 'direct' && otherUserId && (
            <View className="chat-header-menu" onClick={() => setShowMenu(!showMenu)}>
              <Text className="chat-header-menu-text">···</Text>
            </View>
          )}
        </View>

        {groupActivity && (
          <View
            className="activity-info-card"
            onClick={() => Taro.navigateTo({ url: `/pages/activity-detail/index?id=${groupActivity.id}` })}
          >
            <Text className="activity-info-emoji">{groupActivity.emoji}</Text>
            <View className="activity-info-content">
              <Text className="activity-info-title">{groupActivity.title}</Text>
              <View className="activity-info-meta">
                <Text className="activity-info-meta-text">📅 {groupActivity.date} {groupActivity.time}</Text>
                <Text className="activity-info-meta-text">📍 {groupActivity.location}</Text>
              </View>
            </View>
            <Text className="activity-info-arrow">›</Text>
          </View>
        )}

        {isDissolved && (
          <View className="dissolved-banner">
            <Text className="dissolved-text">群聊已解散，无法发送消息</Text>
          </View>
        )}
        {isBlockedByMe && (
          <View className="dissolved-banner">
            <Text className="dissolved-text">你已拉黑该用户，无法发送消息</Text>
          </View>
        )}
        {!isBlockedByMe && isBlockedByOther && (
          <View className="dissolved-banner">
            <Text className="dissolved-text">对方已拉黑你，无法发送消息</Text>
          </View>
        )}
      </View>

      {/* Block menu dropdown */}
      {showMenu && conversation.type === 'direct' && (
        <View className="menu-overlay" onClick={() => setShowMenu(false)}>
          <View className="menu-dropdown" onClick={(e) => e.stopPropagation()}>
            {isBlockedByMe ? (
              <View className="menu-item" onClick={handleUnblock}>
                <Text className="menu-item-text">取消拉黑</Text>
              </View>
            ) : (
              <View className="menu-item danger" onClick={() => { setShowMenu(false); setShowBlockConfirm(true); }}>
                <Text className="menu-item-text danger">拉黑用户</Text>
              </View>
            )}
          </View>
        </View>
      )}

      {/* Messages — regular View, page scroll handles scrolling */}
      <View className="chat-messages">
        {conversation.messages.length === 0 ? (
          <View className="chat-empty">
            <Text className="chat-empty-text">开始聊天吧 👋</Text>
          </View>
        ) : (
          conversation.messages.map((msg) => {
            const isMine = msg.senderId === user?.id;
            const sender = senderInfo[msg.senderId];
            const avatarUrl = conversation.type === 'direct'
              ? otherAvatarUrl
              : sender?.avatarUrl;
            return (
              <View key={msg.id} className={`msg-row ${isMine ? 'mine' : ''}`}>
                {!isMine && msg.type !== 'system' && (
                  <View className="msg-avatar" onClick={() => handleAvatarPress(msg.senderId)}>
                    <Avatar avatarUrl={avatarUrl} size="sm" />
                  </View>
                )}
                <View className="msg-bubble-wrap">
                  {!isMine && msg.type !== 'system' && conversation.type === 'group' && (
                    <Text className="msg-sender-name">{sender?.name || '成员'}</Text>
                  )}
                  {msg.type === 'text' ? (
                    <View className={`msg-bubble ${isMine ? 'mine' : 'other'}`}>
                      <Text className={`msg-text ${isMine ? 'mine' : 'other'}`}>{msg.content}</Text>
                    </View>
                  ) : msg.type === 'activity_card' ? (
                    <View className="msg-card" onClick={() => Taro.navigateTo({ url: `/pages/activity-detail/index?id=${msg.activityId}` })}>
                      <Text className="msg-card-title">🎯 活动卡片</Text>
                      <Text className="msg-card-content">{msg.content}</Text>
                    </View>
                  ) : (
                    <View className="msg-bubble system">
                      <Text className="msg-text system">{msg.content}</Text>
                    </View>
                  )}
                  {msg.type !== 'system' && (
                    <Text className="msg-time">{formatMsgTime(msg.createdAt)}</Text>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Fixed input bar */}
      {!isDissolved && !isBlocked && (
        <View className="input-bar">
          <Input
            className="chat-input"
            value={inputText}
            onInput={(e) => setInputText(e.detail.value)}
            placeholder="输入消息..."
            confirmType="send"
            onConfirm={handleSend}
          />
          <View
            className={`send-btn ${inputText.trim() ? 'active' : ''}`}
            onClick={handleSend}
          >
            <Text className="send-btn-text">发送</Text>
          </View>
        </View>
      )}

      {/* Block confirm modal */}
      {showBlockConfirm && (
        <View className="modal-overlay" onClick={() => setShowBlockConfirm(false)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">拉黑用户</Text>
            <Text className="modal-text">拉黑后双方将无法继续发送消息，确定要拉黑「{otherUserName || '该用户'}」吗？</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => setShowBlockConfirm(false)}>
                <Text className="modal-cancel-text">取消</Text>
              </View>
              <View className="modal-confirm danger" onClick={handleBlock}>
                <Text className="modal-confirm-text">拉黑</Text>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function formatMsgTime(timeStr: string): string {
  if (!timeStr) return '';
  const d = new Date(timeStr);
  const h = d.getHours().toString().padStart(2, '0');
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

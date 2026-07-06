import { View, Text, ScrollView } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useChat, hasUnread } from '../../contexts/ChatContext';
import { getStatusBarHeight } from '../../hooks/useStatusBarHeight';
import Avatar from '../../components/Avatar';
import './index.scss';

export default function MessagesPage() {
  const { user, getUserById } = useAuth();
  const statusBarHeight = getStatusBarHeight();
  const { conversations, deleteConversation, refresh } = useChat();
  const [otherUserInfo, setOtherUserInfo] = useState<Record<string, { avatarUrl?: string; name?: string }>>({});
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [hasLogin, setHasLogin] = useState(!!user);

  useDidShow(() => {
    setHasLogin(!!user || !!Taro.getStorageSync('currentUserId'));
    if (user || Taro.getStorageSync('currentUserId')) refresh();
  });

  if (!hasLogin) {
    return (
      <View className="messages-page">
        <View className="header" style={{ paddingTop: `${statusBarHeight + 24}px` }}>
          <Text className="header-title">私信</Text>
        </View>
        <View className="empty">
          <Text className="empty-emoji">💬</Text>
          <Text className="empty-title">欢迎使用搭搭</Text>
          <Text className="empty-subtitle" onClick={() => Taro.navigateTo({ url: '/pages/auth/index' })}>点击登录</Text>
        </View>
      </View>
    );
  }

  const myConversations = conversations.filter(
    (c) => c.participantIds?.includes(user?.id ?? ''),
  );

  useEffect(() => {
    async function resolveOtherUsers() {
      const map: Record<string, { avatarUrl?: string; name?: string }> = {};
      for (const conv of myConversations) {
        if (conv.type !== 'direct') continue;
        const otherId = conv.participantIds.find((pid) => pid !== user?.id);
        if (!otherId) continue;
        const otherUser = await getUserById(otherId);
        if (otherUser) map[conv.id] = { avatarUrl: otherUser.avatarUrl, name: otherUser.name };
      }
      setOtherUserInfo(map);
    }
    resolveOtherUsers();
  }, [myConversations.length, user?.id]);

  function handleConversationPress(convId: string) {
    Taro.navigateTo({ url: `/pages/chat/index?id=${convId}` });
  }

  function handleLongPress(convId: string, convName: string) {
    setDeleteTarget({ id: convId, name: convName });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const { id, name } = deleteTarget;
    setDeleteTarget(null);
    deleteConversation(id);
    Taro.showToast({ title: '已删除', icon: 'none' });
  }

  return (
    <View className="messages-page">
      <View className="header" style={{ paddingTop: `${statusBarHeight + 24}px` }}>
        <Text className="header-title">私信</Text>
      </View>
      <ScrollView scrollY className="conv-list">
        {myConversations.length === 0 ? (
          <View className="empty">
            <Text className="empty-emoji">💬</Text>
            <Text className="empty-title">暂无私信</Text>
            <Text className="empty-subtitle">加入活动后可以和搭子聊天</Text>
          </View>
        ) : (
          myConversations.map((conv) => {
            const unread = hasUnread(conv);
            const otherInfo = conv.type === 'direct' ? otherUserInfo[conv.id] : undefined;
            const otherId = conv.type === 'direct' ? conv.participantIds.find((pid) => pid !== user?.id) : undefined;
            const avatarUrl = conv.type === 'direct' ? otherInfo?.avatarUrl : conv.avatarUrl;
            const displayName = conv.type === 'direct' ? (otherInfo?.name || conv.name) : conv.name;
            return (
              <View
                key={conv.id}
                className={`conv-item ${conv.dissolved ? 'dissolved' : ''}`}
                onClick={() => handleConversationPress(conv.id)}
                onLongPress={() => handleLongPress(conv.id, displayName)}
              >
                <View
                  className="conv-avatar-wrap"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (otherId) Taro.navigateTo({ url: `/pages/user/index?id=${otherId}` });
                  }}
                >
                  <Avatar avatarUrl={avatarUrl} size="md" />
                </View>
                <View className="conv-info">
                  <View className="conv-top">
                    <Text className="conv-name">{displayName}</Text>
                    {conv.dissolved && (
                      <View className="conv-tag system">
                        <Text className="conv-tag-text">已解散</Text>
                      </View>
                    )}
                    {!conv.dissolved && conv.tag && (
                      <View className={`conv-tag ${conv.tag.type}`}>
                        <Text className="conv-tag-text">{conv.tag.label}</Text>
                      </View>
                    )}
                  </View>
                  <Text className="conv-last-msg">{conv.lastMessage}</Text>
                </View>
                <View className="conv-right">
                  <Text className="conv-time">{formatTime(conv.lastMessageTime)}</Text>
                  {unread && <View className="unread-dot" />}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Delete confirm modal */}
      {deleteTarget && (
        <View className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">删除会话</Text>
            <Text className="modal-text">确定要删除与「{deleteTarget.name}」的会话吗？删除后不可恢复。</Text>
            <View className="modal-btns">
              <View className="modal-cancel" onClick={() => setDeleteTarget(null)}>
                <Text className="modal-cancel-text">取消</Text>
              </View>
              <View className="modal-confirm danger" onClick={handleDelete}>
                <Text className="modal-confirm-text">删除</Text>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

function formatTime(timeStr: string): string {
  if (!timeStr) return '';
  const d = new Date(timeStr);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}天前`;
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

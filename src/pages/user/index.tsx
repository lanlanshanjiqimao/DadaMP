import { View, Text, ScrollView, Button } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { useChat } from '../../contexts/ChatContext';
import { User } from '../../types/user';
import Avatar from '../../components/Avatar';
import { getTopTags } from '../../utils/helpers';
import './index.scss';

function renderStars(rating: number) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5 ? 1 : 0;
  const empty = 5 - full - half;
  return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(empty);
}

const TABS = ['评价', '组织的活动'] as const;
type UserTab = (typeof TABS)[number];

export default function UserPage() {
  const router = useRouter();
  const userId = router.params.id;
  const { getUserById, user: currentUser, blockUser, unblockUser } = useAuth();
  const { activities } = useActivities();
  const { findOrCreateDM } = useChat();
  const [user, setUser] = useState<User | null>(null);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [activeTab, setActiveTab] = useState<UserTab>('评价');

  useEffect(() => {
    if (userId) {
      getUserById(userId, true).then((u) => setUser(u));
    }
  }, [userId]);

  const topTags = useMemo(() => getTopTags(user?.reviews ?? []), [user?.reviews]);
  const avgRating = useMemo(() => {
    const reviews = user?.reviews ?? [];
    if (reviews.length === 0) return null;
    return Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10;
  }, [user?.reviews]);

  const organizedActivities = useMemo(
    () => activities.filter((a) => a.organizerId === userId),
    [activities, userId],
  );

  async function handleDM() {
    if (!userId || !currentUser || !user) return;
    const conv = await findOrCreateDM(currentUser.id, user);
    if (conv) {
      Taro.navigateTo({ url: `/pages/chat/index?id=${conv.id}` });
    }
  }

  const isBlocked = useMemo(
    () => !!currentUser?.blockedUsers?.includes(userId ?? ''),
    [currentUser?.blockedUsers, userId],
  );

  async function handleBlock() {
    if (!userId) return;
    setShowBlockConfirm(false);
    Taro.showToast({ title: '已拉黑', icon: 'none' });
    blockUser(userId);
  }

  async function handleUnblock() {
    if (!userId) return;
    Taro.showToast({ title: '已取消拉黑', icon: 'none' });
    unblockUser(userId);
  }

  function handleActivityPress(id: string) {
    Taro.navigateTo({ url: `/pages/activity-detail/index?id=${id}` });
  }

  if (!user) {
    return (
      <View className="user-page">
        <Text className="loading">加载中...</Text>
      </View>
    );
  }

  return (
    <View className="user-page">
      <ScrollView scrollY className="user-scroll">
        {/* Profile header */}
        <View className="profile-header">
          <Avatar avatarUrl={user.avatarUrl} size="lg" />
          <View className="profile-info">
            <Text className="profile-name">{user.name}</Text>
            {user.bio ? <Text className="profile-bio">{user.bio}</Text> : null}
            <View className="profile-stats">
              <View className="stat">
                <Text className="stat-value">{user.activityCount}</Text>
                <Text className="stat-label">已参加</Text>
              </View>
              <View className="stat">
                <Text className="stat-value rating-stars">{avgRating !== null ? renderStars(avgRating) : '暂无'}</Text>
                <Text className="stat-label">评分 {avgRating !== null ? avgRating : ''}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Interest tags */}
        {user.tags && user.tags.length > 0 && (
          <View className="tag-row">
            {user.tags.map((tag, i) => (
              <View key={i} className="profile-tag">
                <Text className="profile-tag-text">{tag.label}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Hot review tags */}
        {topTags.length > 0 && (
          <View className="review-tags-section">
            <Text className="section-label">热门评价</Text>
            <View className="hot-tag-row">
              {topTags.map((tag) => (
                <View key={tag} className="hot-tag">
                  <Text className="hot-tag-text">{tag}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Action buttons */}
        <View className="action-area">
          {!isBlocked && (
            <Button className="dm-btn" onClick={handleDM}>发私信</Button>
          )}
          {isBlocked ? (
            <Button className="unblock-btn" onClick={handleUnblock}>取消拉黑</Button>
          ) : (
            <Button className="block-btn" onClick={() => setShowBlockConfirm(true)}>拉黑</Button>
          )}
        </View>

        {isBlocked && (
          <View className="blocked-hint">
            <Text className="blocked-hint-text">你已拉黑该用户，无法发送私信</Text>
          </View>
        )}

        <View className="divider" />

        {/* Tab segment */}
        <View className="segment">
          {TABS.map((tab) => (
            <View
              key={tab}
              className={`segment-tab ${activeTab === tab ? 'active' : ''}`}
              onClick={() => setActiveTab(tab)}
            >
              <Text className={`segment-text ${activeTab === tab ? 'active' : ''}`}>{tab}</Text>
            </View>
          ))}
        </View>

        {/* Tab content */}
        {activeTab === '评价' ? (
          user.reviews && user.reviews.length > 0 ? (
            <View className="reviews-section">
              {user.reviews.map((review, i) => (
                <View key={i} className="review-card">
                  <View className="review-header">
                    <Text className="review-rating">{'⭐'.repeat(Math.round(review.rating))}</Text>
                  </View>
                  {review.tags && review.tags.length > 0 && (
                    <View className="review-tags">
                      {review.tags.map((tag, j) => (
                        <View key={j} className="review-tag">
                          <Text className="review-tag-text">{tag}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                  {review.content && <Text className="review-content">{review.content}</Text>}
                </View>
              ))}
            </View>
          ) : (
            <View className="empty">
              <Text className="empty-text">暂无评价</Text>
            </View>
          )
        ) : (
          organizedActivities.length > 0 ? (
            organizedActivities.map((a) => (
              <View key={a.id} className="activity-card" onClick={() => handleActivityPress(a.id)}>
                <Text className="card-emoji">{a.emoji}</Text>
                <View className="card-content">
                  <Text className="card-title">{a.title}</Text>
                  <Text className="card-info">{a.date} · {a.location}</Text>
                </View>
              </View>
            ))
          ) : (
            <View className="empty">
              <Text className="empty-text">暂无组织的活动</Text>
            </View>
          )
        )}
      </ScrollView>

      {/* Block confirm modal */}
      {showBlockConfirm && (
        <View className="modal-overlay" onClick={() => setShowBlockConfirm(false)}>
          <View className="modal-content" onClick={(e) => e.stopPropagation()}>
            <Text className="modal-title">拉黑用户</Text>
            <Text className="modal-text">拉黑后双方将无法继续发送消息，确定要拉黑「{user?.name}」吗？</Text>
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

import { View, Text } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { useState, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { ActivityStatus } from '../../constants/status';
import Avatar from '../../components/Avatar';
import { getTopTags } from '../../utils/helpers';
import { getStatusBarHeight } from '../../hooks/useStatusBarHeight';
import './index.scss';

function renderStars(rating: number) {
  const full = Math.floor(rating);
  const half = rating - full >= 0.5 ? 1 : 0;
  const empty = 5 - full - half;
  return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(empty);
}

const TABS = ['我参加的', '我组织的', '我收藏的'] as const;
type ProfileTab = (typeof TABS)[number];

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const { activities } = useActivities();
  const statusBarHeight = getStatusBarHeight();
  const [activeTab, setActiveTab] = useState<ProfileTab>('我参加的');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [hasLogin, setHasLogin] = useState(!!user);

  useDidShow(() => {
    setHasLogin(!!user || !!Taro.getStorageSync('currentUserId'));
  });

  const topTags = useMemo(() => getTopTags(user?.reviews ?? []), [user?.reviews]);
  const avgRating = useMemo(() => {
    const reviews = user?.reviews ?? [];
    if (reviews.length === 0) return null;
    return Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10;
  }, [user?.reviews]);

  const joinedActivities = useMemo(
    () => (user ? activities.filter((a) => a.memberIds?.includes(user.id)) : []),
    [activities, user],
  );

  const organizedActivities = useMemo(
    () => (user ? activities.filter((a) => a.organizerId === user.id) : []),
    [activities, user],
  );

  const completedCount = useMemo(
    () => (user ? activities.filter(
      (a) => a.status === ActivityStatus.COMPLETED && (a.memberIds?.includes(user.id) || a.organizerId === user.id),
    ).length : 0),
    [activities, user],
  );

  const displayedActivities =
    activeTab === '我参加的'
      ? joinedActivities
      : activeTab === '我组织的'
        ? organizedActivities
        : activities.filter((a) => user?.favorites?.includes(a.id));

  function handleActivityPress(id: string) {
    Taro.navigateTo({ url: `/pages/activity-detail/index?id=${id}` });
  }

  function handleLogout() {
    logout();
  }

  if (!hasLogin) {
    return (
      <View className="profile-page">
        <View className="profile-header" style={{ paddingTop: `${statusBarHeight + 24}px` }}>
          <Text className="profile-name">我的</Text>
        </View>
        <View className="empty">
          <Text className="empty-emoji">🍻</Text>
          <Text className="empty-title">欢迎使用搭搭</Text>
          <Text className="empty-subtitle" onClick={() => Taro.navigateTo({ url: '/pages/auth/index' })}>点击登录</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="profile-page">
        {/* Profile header */}
        <View className="profile-header" style={{ paddingTop: `${statusBarHeight + 24}px` }}>
          <Avatar avatarUrl={user.avatarUrl} size="lg" />
          <View className="profile-info">
            <Text className="profile-name">{user.name}</Text>
            {user.bio ? <Text className="profile-bio">{user.bio}</Text> : null}
            <View className="profile-stats">
              <View className="stat">
                <Text className="stat-value">{completedCount}</Text>
                <Text className="stat-label">已完成</Text>
              </View>
              <View className="stat">
                <Text className="stat-value rating-stars">{avgRating !== null ? renderStars(avgRating) : '暂无'}</Text>
                <Text className="stat-label">评分 {avgRating !== null ? avgRating : ''}</Text>
              </View>
            </View>
          </View>
          <View className="edit-btn" onClick={() => Taro.navigateTo({ url: '/pages/profile-edit/index' })}>
            <Text className="edit-btn-text">编辑</Text>
          </View>
        </View>

        {/* Tags */}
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
            <Text className="review-section-label">热门评价</Text>
            <View className="hot-tag-row">
              {topTags.map((tag) => (
                <View key={tag} className="hot-tag">
                  <Text className="hot-tag-text">{tag}</Text>
                </View>
              ))}
            </View>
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

        {/* Activity list */}
        {displayedActivities.length === 0 ? (
          <View className="empty">
            <Text className="empty-text">暂无活动</Text>
          </View>
        ) : (
          displayedActivities.map((a) => (
            <View key={a.id} className="activity-card" onClick={() => handleActivityPress(a.id)}>
              <Text className="card-emoji">{a.emoji}</Text>
              <View className="card-content">
                <Text className="card-title">{a.title}</Text>
                <Text className="card-info">{a.date} · {a.location}</Text>
              </View>
            </View>
          ))
        )}

        {/* Privacy & Logout */}
        <View className="profile-footer">
          <Text className="profile-footer-link" onClick={() => Taro.navigateTo({ url: '/pages/privacy/index' })}>隐私政策</Text>
        </View>
        {!showLogoutConfirm ? (
          <View className="logout-btn" onClick={() => setShowLogoutConfirm(true)}>
            <Text className="logout-text">退出登录</Text>
          </View>
        ) : (
          <View className="logout-confirm">
            <Text className="logout-confirm-text">确定要退出登录吗？</Text>
            <View className="logout-btns">
              <View className="cancel-btn" onClick={() => setShowLogoutConfirm(false)}>
                <Text className="cancel-text">取消</Text>
              </View>
              <View className="confirm-btn" onClick={handleLogout}>
                <Text className="confirm-text">退出</Text>
              </View>
            </View>
          </View>
        )}
    </View>
  );
}

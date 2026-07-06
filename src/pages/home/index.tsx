import { View, Text, ScrollView, Input, Image } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { getStatusBarHeight } from '../../hooks/useStatusBarHeight';
import { ActivityStatus, StatusLabels, getStatusColors, getStatusLabel } from '../../constants/status';
import Avatar from '../../components/Avatar';
import './index.scss';

// Filter types
type TimeFilter = '3d' | '7d' | '1m' | '3m' | '3m+';
type CostFilter = 'free' | '1-50' | '50-100' | '100-500' | '500+';
interface FilterState {
  time?: TimeFilter;
  status?: ActivityStatus;
  category?: string;
  cost?: CostFilter;
}

const CATEGORIES = ['运动', '美食', '娱乐', '户外', '社交', '旅行', '其他'];

const CATEGORY_COVER: Record<string, { emoji: string; color: string }> = {
  '运动': { emoji: '🏃', color: '#B8CBF8' },
  '美食': { emoji: '🍜', color: '#F8B8B8' },
  '娱乐': { emoji: '🎮', color: '#D4B8F8' },
  '户外': { emoji: '🏔️', color: '#A8E8D0' },
  '社交': { emoji: '🥂', color: '#FDE8B0' },
  '旅行': { emoji: '✈️', color: '#A8E0F0' },
  '其他': { emoji: '🎯', color: '#B8BEC3' },
};

function getDefaultCover(category: string) {
  return CATEGORY_COVER[category] || CATEGORY_COVER['其他'];
}

const FILTERS = [
  {
    key: 'time',
    label: '时间',
    options: [
      { value: '3d', label: '近3天' },
      { value: '7d', label: '近7天' },
      { value: '1m', label: '近1月' },
      { value: '3m', label: '近3月' },
      { value: '3m+', label: '3月以后' },
    ],
  },
  {
    key: 'status',
    label: '状态',
    options: Object.values(ActivityStatus).map((s) => ({
      value: s,
      label: getStatusLabel(s),
    })),
  },
  {
    key: 'category',
    label: '分类',
    options: CATEGORIES.map((c) => ({ value: c, label: c })),
  },
  {
    key: 'cost',
    label: '费用',
    options: [
      { value: 'free', label: '免费' },
      { value: '1-50', label: '1-50元' },
      { value: '50-100', label: '50-100元' },
      { value: '100-500', label: '100-500元' },
      { value: '500+', label: '500元以上' },
    ],
  },
];

export default function HomePage() {
  const { user, getUserById } = useAuth();
  const { activities, refresh } = useActivities();
  const statusBarHeight = getStatusBarHeight();
  const [filters, setFilters] = useState<FilterState>({});
  const [searchText, setSearchText] = useState('');
  const [organizerMap, setOrganizerMap] = useState<Record<string, { name?: string; avatarUrl?: string }>>({});
  const [hasLogin, setHasLogin] = useState(false);

  useEffect(() => {
    const storedUserId = Taro.getStorageSync('currentUserId');
    if (storedUserId) setHasLogin(true);
  }, []);

  useDidShow(() => {
    const loggedIn = !!user || !!Taro.getStorageSync('currentUserId');
    setHasLogin(loggedIn);
    refresh();
  });

  useEffect(() => {
    if (user) setHasLogin(true);
  }, [user]);
  const [openKey, setOpenKey] = useState<string | null>(null);

  // Resolve organizer info
  useEffect(() => {
    const ids = [...new Set(activities.map((a) => a.organizerId))];
    ids.forEach(async (oid) => {
      if (organizerMap[oid]) return;
      const u = await getUserById(oid);
      if (u) {
        setOrganizerMap((prev) => ({ ...prev, [oid]: { name: u.name, avatarUrl: u.avatarUrl } }));
      }
    });
  }, [activities]);

  // Compute completed activity count per user
  const completedCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    activities.forEach((a) => {
      if (a.status !== ActivityStatus.COMPLETED) return;
      const ids = [a.organizerId, ...a.memberIds];
      ids.forEach((uid) => {
        map[uid] = (map[uid] || 0) + 1;
      });
    });
    return map;
  }, [activities]);

  // Apply filters
  const filteredActivities = useMemo(() => {
    let result = activities;
    if (searchText.trim()) {
      const keyword = searchText.trim().toLowerCase();
      result = result.filter((a) =>
        a.title.toLowerCase().includes(keyword) ||
        (a.description && a.description.toLowerCase().includes(keyword)) ||
        (a.location && a.location.toLowerCase().includes(keyword)),
      );
    }
    if (filters.status) {
      result = result.filter((a) => a.status === filters.status);
    }
    if (filters.category) {
      result = result.filter((a) => a.category === filters.category);
    }
    if (filters.cost) {
      result = result.filter((a) => {
        const cost = a.costPerPerson ?? 0;
        switch (filters.cost) {
          case 'free': return cost === 0;
          case '1-50': return cost > 0 && cost <= 50;
          case '50-100': return cost > 50 && cost <= 100;
          case '100-500': return cost > 100 && cost <= 500;
          case '500+': return cost > 500;
          default: return true;
        }
      });
    }
    if (filters.time) {
      const now = new Date();
      result = result.filter((a) => {
        const d = new Date(a.date);
        const diff = d.getTime() - now.getTime();
        const days = diff / (1000 * 60 * 60 * 24);
        switch (filters.time) {
          case '3d': return days <= 3 && days >= 0;
          case '7d': return days <= 7 && days >= 0;
          case '1m': return days <= 30 && days >= 0;
          case '3m': return days <= 90 && days >= 0;
          case '3m+': return days > 90;
          default: return true;
        }
      });
    }
    // Sort: completed/cancelled to the end, then by createdAt desc
    result = [...result].sort((a, b) => {
      const aEnded = a.status === ActivityStatus.COMPLETED || a.status === ActivityStatus.CANCELLED;
      const bEnded = b.status === ActivityStatus.COMPLETED || b.status === ActivityStatus.CANCELLED;
      if (aEnded !== bEnded) return aEnded ? 1 : -1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return result;
  }, [activities, filters, searchText]);

  function handleSelect(key: string, value: string) {
    const filterKey = key as keyof FilterState;
    setFilters((prev) => ({
      ...prev,
      [filterKey]: prev[filterKey] === value ? undefined : value,
    }));
    setOpenKey(null);
  }

  function toggleFilter(key: string) {
    setOpenKey((prev) => (prev === key ? null : key));
  }

  function isFilterActive(key: string) {
    return !!filters[key as keyof FilterState];
  }

  return (
    <View className="page">
      <View className="header" style={{ paddingTop: `${statusBarHeight + 24}px` }}>
        <Text className="app-title">搭搭</Text>
        <Text className="greeting">{hasLogin ? `Hi, ${user?.name} 👋` : 'Hi, 搭子 👋'}</Text>
      </View>

      {!hasLogin ? (
        <View className="empty">
          <Text className="empty-emoji">🍻</Text>
          <Text className="empty-title">欢迎使用搭搭</Text>
          <Text className="empty-subtitle" onClick={() => Taro.navigateTo({ url: '/pages/auth/index' })}>点击登录</Text>
        </View>
      ) : (
      <>

      {/* Search */}
      <View className="search-bar">
        <Input
          className="search-input"
          value={searchText}
          onInput={(e) => setSearchText(e.detail.value)}
          placeholder="搜索活动标题、内容、地点..."
          confirmType="search"
        />
        {searchText ? (
          <View className="search-clear" onClick={() => setSearchText('')}>
            <Text className="search-clear-text">✕</Text>
          </View>
        ) : null}
      </View>

      {/* Filter bar */}
      <View className="filter-bar">
        {FILTERS.map((f) => (
          <View
            key={f.key}
            className={`filter-btn ${isFilterActive(f.key) ? 'active' : ''} ${openKey === f.key ? 'open' : ''}`}
            onClick={() => toggleFilter(f.key)}
          >
            <Text className="filter-btn-text">{f.label}</Text>
            <Text className="filter-arrow">{openKey === f.key ? '▲' : '▼'}</Text>
          </View>
        ))}
      </View>

      {/* Filter panel */}
      {openKey && (
        <View className="filter-panel">
          {FILTERS.find((f) => f.key === openKey)?.options.map((opt) => (
            <View
              key={opt.value}
              className={`filter-option ${filters[openKey as keyof FilterState] === opt.value ? 'selected' : ''}`}
              onClick={() => handleSelect(openKey, opt.value)}
            >
              <Text className={`filter-option-text ${filters[openKey as keyof FilterState] === opt.value ? 'selected' : ''}`}>
                {opt.label}
              </Text>
            </View>
          ))}
        </View>
      )}

      <ScrollView scrollY className="list" onScrollToLower={() => refresh()}>
        {filteredActivities.length === 0 ? (
          <View className="empty">
            <Text className="empty-emoji">🔍</Text>
            <Text className="empty-title">暂无活动</Text>
            <Text className="empty-subtitle">点击下方 + 发布一个活动吧</Text>
          </View>
        ) : (
          <View className="card-grid">
            <View className="card-col">
              {filteredActivities.filter((_, i) => i % 2 === 0).map((a) => {
                const colors = getStatusColors(a.status);
                const hasImage = a.images && a.images.length > 0;
                const defaultCover = getDefaultCover(a.category);
                const timeLabel = formatPublishTime(a.createdAt);
                const org = organizerMap[a.organizerId];
                return (
                  <View
                    key={a.id}
                    className="card"
                    onClick={() => Taro.navigateTo({ url: `/pages/activity-detail/index?id=${a.id}` })}
                  >
                    <View className="card-cover">
                      {hasImage ? (
                        <Image className="card-cover-img" src={a.images![0]} mode="aspectFill" />
                      ) : (
                        <View className="card-cover-default" style={{ backgroundColor: defaultCover.color }}>
                          <Text className="card-cover-emoji">{defaultCover.emoji}</Text>
                        </View>
                      )}
                      <View
                        className="status-badge"
                        style={{ backgroundColor: colors.bg }}
                      >
                        <Text className="status-badge-text" style={{ color: colors.text }}>
                          {getStatusLabel(a.status)} · {a.currentPeople}/{a.maxPeople}人
                        </Text>
                      </View>
                    </View>
                    <View className="card-body">
                      <Text className="card-title">{a.title}</Text>
                      <View className="card-tags">
                        <View className="card-category">
                          <Text className="card-category-text">{a.category}</Text>
                        </View>
                        {timeLabel && (
                          <View className="card-time-tag">
                            <Text className="card-time-tag-text">{timeLabel}发布</Text>
                          </View>
                        )}
                      </View>
                      <View className="card-info-row">
                        <Text className="card-info">{a.date}</Text>
                        <Text className="card-cost">{a.cost}</Text>
                      </View>
                      <Text className="card-info-sub">{a.location}</Text>
                      <View className="card-divider" />
                      <View className="card-organizer-row">
                        <Avatar avatarUrl={org?.avatarUrl} size="xs" />
                        <Text className="card-organizer-name">{a.organizerId === user?.id ? '我' : (org?.name || '组织者')}</Text>
                        <Text className="card-organizer-count">活动{completedCountMap[a.organizerId] ?? 0}次</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
            <View className="card-col">
              {filteredActivities.filter((_, i) => i % 2 === 1).map((a) => {
                const colors = getStatusColors(a.status);
                const hasImage = a.images && a.images.length > 0;
                const defaultCover = getDefaultCover(a.category);
                const timeLabel = formatPublishTime(a.createdAt);
                const org = organizerMap[a.organizerId];
                return (
                  <View
                    key={a.id}
                    className="card"
                    onClick={() => Taro.navigateTo({ url: `/pages/activity-detail/index?id=${a.id}` })}
                  >
                    <View className="card-cover">
                      {hasImage ? (
                        <Image className="card-cover-img" src={a.images![0]} mode="aspectFill" />
                      ) : (
                        <View className="card-cover-default" style={{ backgroundColor: defaultCover.color }}>
                          <Text className="card-cover-emoji">{defaultCover.emoji}</Text>
                        </View>
                      )}
                      <View
                        className="status-badge"
                        style={{ backgroundColor: colors.bg }}
                      >
                        <Text className="status-badge-text" style={{ color: colors.text }}>
                          {getStatusLabel(a.status)} · {a.currentPeople}/{a.maxPeople}人
                        </Text>
                      </View>
                    </View>
                    <View className="card-body">
                      <Text className="card-title">{a.title}</Text>
                      <View className="card-tags">
                        <View className="card-category">
                          <Text className="card-category-text">{a.category}</Text>
                        </View>
                        {timeLabel && (
                          <View className="card-time-tag">
                            <Text className="card-time-tag-text">{timeLabel}发布</Text>
                          </View>
                        )}
                      </View>
                      <View className="card-info-row">
                        <Text className="card-info">{a.date}</Text>
                        <Text className="card-cost">{a.cost}</Text>
                      </View>
                      <Text className="card-info-sub">{a.location}</Text>
                      <View className="card-divider" />
                      <View className="card-organizer-row">
                        <Avatar avatarUrl={org?.avatarUrl} size="xs" />
                        <Text className="card-organizer-name">{a.organizerId === user?.id ? '我' : (org?.name || '组织者')}</Text>
                        <Text className="card-organizer-count">活动{completedCountMap[a.organizerId] ?? 0}次</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
      </>
      )}
    </View>
  );
}

function formatPublishTime(iso: string): string {
  if (!iso) return '';
  const now = new Date();
  const d = new Date(iso);
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return '刚刚';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days <= 3) return '近3天';
  if (days <= 7) return '近7天';
  if (days <= 30) return '近1月';
  if (days <= 90) return '近3月';
  return '3月前';
}

import { View, Text, ScrollView, Input } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { useState, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { ActivityStatus, StatusLabels, getStatusColors, getStatusLabel } from '../../constants/status';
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
  const { user } = useAuth();
  const { activities, refresh } = useActivities();
  const [filters, setFilters] = useState<FilterState>({});
  const [searchText, setSearchText] = useState('');

  useDidShow(() => { refresh(); });
  const [openKey, setOpenKey] = useState<string | null>(null);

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

  if (!user) {
    return (
      <View className="page">
        <View className="header">
          <Text className="greeting">Hi, 搭子 👋</Text>
          <Text className="app-title">搭搭</Text>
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
    <View className="page">
      <View className="header">
        <Text className="greeting">Hi, {user.name} 👋</Text>
        <Text className="app-title">搭搭</Text>
      </View>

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
                return (
                  <View
                    key={a.id}
                    className="card"
                    onClick={() => Taro.navigateTo({ url: `/pages/activity-detail/index?id=${a.id}` })}
                  >
                    <View className="card-header">
                      <Text className="card-emoji">{a.emoji}</Text>
                      <View
                        className="status-badge"
                        style={{ backgroundColor: colors.bg }}
                      >
                        <Text style={{ color: colors.text, fontSize: '18px' }}>
                          {getStatusLabel(a.status)}
                        </Text>
                      </View>
                    </View>
                    <Text className="card-title">{a.title}</Text>
                    <View className="card-tags">
                      <View className="card-category">
                        <Text className="card-category-text">{a.category}</Text>
                      </View>
                    </View>
                    <Text className="card-info">{a.date}</Text>
                    <Text className="card-info-sub">{a.location}</Text>
                    <View className="card-footer">
                      <Text className="card-people">{a.currentPeople}/{a.maxPeople}人</Text>
                      <Text className="card-cost">{a.cost}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <View className="card-col">
              {filteredActivities.filter((_, i) => i % 2 === 1).map((a) => {
                const colors = getStatusColors(a.status);
                return (
                  <View
                    key={a.id}
                    className="card"
                    onClick={() => Taro.navigateTo({ url: `/pages/activity-detail/index?id=${a.id}` })}
                  >
                    <View className="card-header">
                      <Text className="card-emoji">{a.emoji}</Text>
                      <View
                        className="status-badge"
                        style={{ backgroundColor: colors.bg }}
                      >
                        <Text style={{ color: colors.text, fontSize: '18px' }}>
                          {getStatusLabel(a.status)}
                        </Text>
                      </View>
                    </View>
                    <Text className="card-title">{a.title}</Text>
                    <View className="card-tags">
                      <View className="card-category">
                        <Text className="card-category-text">{a.category}</Text>
                      </View>
                    </View>
                    <Text className="card-info">{a.date}</Text>
                    <Text className="card-info-sub">{a.location}</Text>
                    <View className="card-footer">
                      <Text className="card-people">{a.currentPeople}/{a.maxPeople}人</Text>
                      <Text className="card-cost">{a.cost}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

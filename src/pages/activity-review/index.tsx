import { View, Text, Input, ScrollView } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { REVIEW_TAG_PRESETS, MAX_TAGS_PER_REVIEW, MAX_TAG_LENGTH, tagDisplayLength } from '../../constants/reviewTags';
import Avatar from '../../components/Avatar';
import './index.scss';

export default function ActivityReviewPage() {
  const router = useRouter();
  const activityId = router.params.id;
  const { user, addReview, getUserById } = useAuth();
  const { activities, markReviewed } = useActivities();

  const activity = activities.find((a) => a.id === activityId);
  const otherMembers = useMemo(
    () => activity?.memberIds.filter((m) => m !== user?.id) ?? [],
    [activity, user],
  );

  const [currentMemberIdx, setCurrentMemberIdx] = useState(0);
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [content, setContent] = useState('');
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [currentMemberInfo, setCurrentMemberInfo] = useState<any>(null);

  const category = activity?.category ?? '其他';
  const tagPresets = REVIEW_TAG_PRESETS[category] ?? REVIEW_TAG_PRESETS['其他'];
  const currentMemberId = otherMembers[currentMemberIdx];

  useEffect(() => {
    if (currentMemberId) {
      getUserById(currentMemberId).then((u) => setCurrentMemberInfo(u));
    }
  }, [currentMemberId]);

  function toggleTag(tag: string) {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= MAX_TAGS_PER_REVIEW) return prev;
      return [...prev, tag];
    });
  }

  function handleAddCustomTag() {
    const trimmed = customTagInput.trim();
    if (!trimmed || tagDisplayLength(trimmed) > MAX_TAG_LENGTH) return;
    if (selectedTags.includes(trimmed)) return;
    if (selectedTags.length >= MAX_TAGS_PER_REVIEW) return;
    setSelectedTags((prev) => [...prev, trimmed]);
    setCustomTagInput('');
  }

  function handleRemoveTag(tag: string) {
    setSelectedTags((prev) => prev.filter((t) => t !== tag));
  }

  async function handleSubmitReview() {
    if (!currentMemberId || !activityId || !user) return;
    addReview({
      activityId,
      revieweeId: currentMemberId,
      rating,
      tags: selectedTags,
      content,
    });
    const newReviewedIds = [...reviewedIds, currentMemberId];
    setReviewedIds(newReviewedIds);

    if (currentMemberIdx < otherMembers.length - 1) {
      setCurrentMemberIdx((prev) => prev + 1);
      setRating(5);
      setSelectedTags([]);
      setCustomTagInput('');
      setContent('');
      setCurrentMemberInfo(null);
    } else {
      markReviewed(activityId, user.id, newReviewedIds);
      Taro.showToast({ title: '评价完成', icon: 'success' });
      setTimeout(() => Taro.navigateBack(), 1500);
    }
  }

  if (!activity || otherMembers.length === 0) {
    return (
      <View className="review-page">
        <View className="empty-review">
          <Text className="empty-text">没有需要评价的搭子</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="review-page">
      <View className="review-scroll">
        {/* Progress */}
        <View className="progress">
          <Text className="progress-text">
            评价搭子 {currentMemberIdx + 1}/{otherMembers.length}
          </Text>
        </View>

        {/* Current member being reviewed */}
        <View
          className="member-card"
          onClick={() => {
            if (currentMemberId) {
              if (currentMemberId === user?.id) {
                Taro.switchTab({ url: '/pages/profile/index' });
              } else {
                Taro.navigateTo({ url: `/pages/user/index?id=${currentMemberId}` });
              }
            }
          }}
        >
          <Avatar avatarUrl={currentMemberInfo?.avatarUrl} size="md" />
          <View className="member-info">
            <Text className="member-name">{currentMemberInfo?.name || '加载中...'}</Text>
            {currentMemberInfo?.tags && currentMemberInfo.tags.length > 0 && (
              <View className="member-tags">
                {currentMemberInfo.tags.slice(0, 3).map((t, i) => (
                  <Text key={i} className="member-tag-text">{t.label}</Text>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Rating */}
        <View className="rating-section">
          <Text className="section-label">评分</Text>
          <View className="stars">
            {[1, 2, 3, 4, 5].map((i) => (
              <View key={i} className="star" onClick={() => setRating(i)}>
                <Text className={`star-text ${i <= rating ? 'active' : ''}`}>⭐</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Tags */}
        <View className="tags-section">
          <Text className="section-label">标签（最多{MAX_TAGS_PER_REVIEW}个）</Text>

          {/* Selected tags */}
          {selectedTags.length > 0 && (
            <View className="selected-tags">
              {selectedTags.map((tag) => (
                <View key={tag} className="selected-tag" onClick={() => handleRemoveTag(tag)}>
                  <Text className="selected-tag-text">{tag} ×</Text>
                </View>
              ))}
            </View>
          )}

          {/* Preset tags */}
          <View className="tag-row">
            {tagPresets.map((tag) => (
              <View
                key={tag}
                className={`tag-pill ${selectedTags.includes(tag) ? 'selected' : ''}`}
                onClick={() => toggleTag(tag)}
              >
                <Text className={`tag-pill-text ${selectedTags.includes(tag) ? 'selected' : ''}`}>{tag}</Text>
              </View>
            ))}
          </View>

          {/* Custom tag input */}
          <View className="custom-tag-row">
            <Input
              className="custom-tag-input"
              value={customTagInput}
              onInput={(e) => setCustomTagInput(e.detail.value)}
              placeholder="自定义标签"
              maxlength={7}
            />
            <View
              className={`custom-tag-add ${customTagInput.trim() && selectedTags.length < MAX_TAGS_PER_REVIEW ? 'active' : ''}`}
              onClick={handleAddCustomTag}
            >
              <Text className="custom-tag-add-text">添加</Text>
            </View>
          </View>
        </View>

        {/* Content */}
        <View className="content-section">
          <Text className="section-label">评价内容</Text>
          <View className="content-input-wrap">
            <Text
              className={`content-display ${!content ? 'placeholder' : ''}`}
              onClick={() => Taro.showModal({
                title: '输入评价',
                editable: true,
                placeholderText: '说点什么...',
                content,
                success: (res) => {
                  if (res.confirm) setContent(res.content || '');
                },
              })}
            >
              {content || '点击输入评价内容...'}
            </Text>
          </View>
        </View>

        {/* Submit */}
        <View className="submit-area">
          <View className="submit-btn" onClick={handleSubmitReview}>
            <Text className="submit-btn-text">
              {currentMemberIdx < otherMembers.length - 1 ? '下一个' : '完成'}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

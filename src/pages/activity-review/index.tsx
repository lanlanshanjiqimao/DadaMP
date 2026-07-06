import { View, Text, Textarea } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { getPresetTags, shuffleTags, TAG_OPTIONS_DISPLAY_COUNT, MAX_TAGS_PER_REVIEW } from '../../constants/reviewTags';
import { getCustomTags, addCustomTag } from '../../utils/customTagLibrary';
import Avatar from '../../components/Avatar';
import './index.scss';

const MAX_CONTENT_LENGTH = 30;
const MAX_CUSTOM_TAG_LENGTH = 5;

export default function ActivityReviewPage() {
  const router = useRouter();
  const activityId = router.params.id;
  const { user, addReview, getUserById } = useAuth();
  const { activities, markReviewed } = useActivities();

  const activity = activities.find((a) => a.id === activityId);
  const otherMembers = useMemo(
    () => (activity?.memberIds || []).filter((m) => m !== user?.id),
    [activity, user],
  );

  const [currentMemberIdx, setCurrentMemberIdx] = useState(0);
  const [rating, setRating] = useState(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  const [currentMemberInfo, setCurrentMemberInfo] = useState<any>(null);
  const [displayedTagOptions, setDisplayedTagOptions] = useState<string[]>([]);
  const [tagInputValue, setTagInputValue] = useState('');

  // Use refs for text inputs to avoid controlled-input IME issues
  const tagInputRef = useRef('');
  const contentRef = useRef('');
  const [tagInputKey, setTagInputKey] = useState(0);
  const [contentKey, setContentKey] = useState(0);

  const category = activity?.category ?? '其他';
  const currentMemberId = otherMembers[currentMemberIdx];

  useEffect(() => {
    if (currentMemberId) {
      getUserById(currentMemberId).then((u) => setCurrentMemberInfo(u));
    }
  }, [currentMemberIdx]);

  function refreshTagOptions() {
    const presets = getPresetTags(category, rating);
    const custom = getCustomTags(category);
    const allOptions = [...custom, ...presets.filter((t) => !custom.includes(t))];
    const shuffled = shuffleTags(allOptions).slice(0, TAG_OPTIONS_DISPLAY_COUNT);
    setDisplayedTagOptions(shuffled);
  }

  useEffect(() => {
    refreshTagOptions();
    const presets = getPresetTags(category, rating);
    const custom = getCustomTags(category);
    const validTags = new Set([...presets, ...custom]);
    setSelectedTags((prev) => prev.filter((t) => validTags.has(t)));
  }, [category, rating]);

  function toggleTag(tag: string) {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= MAX_TAGS_PER_REVIEW) return prev;
      return [...prev, tag];
    });
  }

  function handleAddCustomTag() {
    const trimmed = tagInputRef.current.trim();
    if (!trimmed || trimmed.length > MAX_CUSTOM_TAG_LENGTH) return;
    if (selectedTags.includes(trimmed)) return;
    if (selectedTags.length >= MAX_TAGS_PER_REVIEW) return;
    setSelectedTags((prev) => [...prev, trimmed]);
    addCustomTag(category, trimmed);
    tagInputRef.current = '';
    setTagInputKey((k) => k + 1);
    setTagInputValue('');
    refreshTagOptions();
  }

  function handleRemoveTag(tag: string) {
    setSelectedTags((prev) => prev.filter((t) => t !== tag));
  }

  async function handleSubmitReview() {
    if (!currentMemberId || !activityId || !user) return;

    const presetSet = new Set(getPresetTags(category, rating));
    const customTagsInSelection = selectedTags.filter((t) => !presetSet.has(t));
    const content = contentRef.current.trim();

    addReview({
      activityId,
      revieweeId: currentMemberId,
      rating,
      tags: selectedTags,
      customTags: customTagsInSelection,
      content,
    });
    const newReviewedIds = [...reviewedIds, currentMemberId];
    setReviewedIds(newReviewedIds);

    if (currentMemberIdx < otherMembers.length - 1) {
      setCurrentMemberIdx((prev) => prev + 1);
      setRating(5);
      setSelectedTags([]);
      tagInputRef.current = '';
      setTagInputKey((k) => k + 1);
      setTagInputValue('');
      contentRef.current = '';
      setContentKey((k) => k + 1);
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

          {/* Tag options */}
          <View className="tag-row">
            {displayedTagOptions.map((tag) => (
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
            <Textarea
              key={tagInputKey}
              className="custom-tag-input"
              onInput={(e) => {
                tagInputRef.current = e.detail.value;
                setTagInputValue(e.detail.value);
              }}
              placeholder={`自定义标签（最多${MAX_CUSTOM_TAG_LENGTH}字）`}
              maxlength={20}
              autoHeight
              style={{ height: '60px', minHeight: '60px' }}
            />
            <View
              className={`custom-tag-add ${tagInputValue.trim() && tagInputValue.trim().length <= MAX_CUSTOM_TAG_LENGTH ? 'active' : ''}`}
              onClick={handleAddCustomTag}
            >
              <Text className="custom-tag-add-text">添加</Text>
            </View>
          </View>
        </View>

        {/* Content */}
        <View className="content-section">
          <Text className="section-label">评价内容（最多{MAX_CONTENT_LENGTH}字）</Text>
          <Textarea
            key={contentKey}
            className="content-textarea"
            onInput={(e) => { contentRef.current = e.detail.value; }}
            placeholder="说点什么..."
            maxlength={MAX_CONTENT_LENGTH}
            autoHeight
            style={{ minHeight: '80px' }}
          />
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

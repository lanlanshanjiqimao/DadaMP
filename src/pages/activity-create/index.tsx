import { View, Text, Input, Textarea, ScrollView, Button, Picker, Image } from '@tarojs/components';
import Taro, { useRouter } from '@tarojs/taro';
import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useActivities } from '../../contexts/ActivityContext';
import { useChat } from '../../contexts/ChatContext';
import { ActivityStatus } from '../../constants/status';
import * as cloud from '../../services/cloud';
import './index.scss';

const CATEGORIES = ['运动', '美食', '娱乐', '户外', '社交', '旅行', '其他'];
const MAX_DESCRIPTION_LENGTH = 100;
const MAX_REQUIREMENTS_LENGTH = 50;
const MAX_TITLE_LENGTH = 15;
const MAX_IMAGES = 6;

interface FormState {
  title: string;
  category: string;
  date: string;
  time: string;
  location: string;
  maxPeople: string;
  cost: string;
  requirements: string;
  description: string;
  images: string[];
}

const initialForm: FormState = {
  title: '',
  category: '',
  date: '',
  time: '',
  location: '',
  maxPeople: '6',
  cost: '',
  requirements: '',
  description: '',
  images: [],
};

export default function ActivityCreatePage() {
  const router = useRouter();
  const editId = router.params.editId;
  const { user } = useAuth();
  const { activities, createActivity, updateActivity } = useActivities();
  const { createGroupChat } = useChat();
  const [form, setForm] = useState<FormState>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const existingActivity = editId ? activities.find((a) => a.id === editId) : null;
  const isEditing = !!existingActivity;

  useEffect(() => {
    if (existingActivity) {
      setForm({
        title: existingActivity.title,
        category: existingActivity.category,
        date: existingActivity.date,
        time: existingActivity.time || '',
        location: existingActivity.location,
        maxPeople: String(existingActivity.maxPeople),
        cost: existingActivity.costPerPerson ? String(existingActivity.costPerPerson) : '',
        requirements: existingActivity.requirements || '',
        description: existingActivity.description || '',
        images: existingActivity.images ?? [],
      });
    }
  }, [editId]);

  function updateField(field: keyof FormState, value: string | string[]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleChooseImage() {
    const remaining = MAX_IMAGES - form.images.length;
    if (remaining <= 0) return;

    try {
      const res = await Taro.chooseImage({
        count: remaining,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera'],
      });

      setUploading(true);
      const newFileIDs: string[] = [];
      await Promise.all(
        res.tempFilePaths.map(async (filePath) => {
          const cloudPath = `activities/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
          const fileID = await cloud.uploadFile(cloudPath, filePath);
          newFileIDs.push(fileID);
        }),
      );

      const updatedImages = [...form.images, ...newFileIDs];
      updateField('images', updatedImages);
    } catch (e) {
      console.warn('chooseImage failed:', e);
    } finally {
      setUploading(false);
    }
  }

  function handleRemoveImage(index: number) {
    const updated = form.images.filter((_, i) => i !== index);
    updateField('images', updated);
  }

  function handlePreviewImage(index: number) {
    Taro.previewImage({ current: form.images[index], urls: form.images });
  }

  async function handlePublish() {
    if (!user) {
      Taro.showToast({ title: '请先登录', icon: 'none' });
      return;
    }

    if (!form.title || !form.category || !form.date || !form.location || !form.requirements.trim()) {
      Taro.showToast({ title: '请填写必填项', icon: 'none' });
      return;
    }

    setSubmitting(true);
    try {
      const costPerPerson = form.cost ? parseInt(form.cost, 10) : 0;
      const costText = costPerPerson > 0 ? `¥${costPerPerson}/人` : '免费';

      if (isEditing && existingActivity) {
        updateActivity({
          ...existingActivity,
          title: form.title,
          category: form.category,
          tags: [form.category],
          date: form.date,
          time: form.time,
          location: form.location,
          maxPeople: parseInt(form.maxPeople, 10) || 6,
          cost: costText,
          costPerPerson,
          requirements: form.requirements,
          description: form.description,
          images: form.images,
        });
        Taro.showToast({ title: '保存成功', icon: 'success' });
      } else {
        const created = await createActivity({
          title: form.title,
          emoji: '🎯',
          status: ActivityStatus.ENROLLING,
          category: form.category,
          tags: [form.category],
          date: form.date,
          time: form.time,
          location: form.location,
          currentPeople: 1,
          maxPeople: parseInt(form.maxPeople, 10) || 6,
          cost: costText,
          costPerPerson,
          requirements: form.requirements,
          description: form.description,
          organizerId: user.id,
          memberIds: [user.id],
          comments: [],
          reviewedUserIds: {},
          images: form.images,
        });

        createGroupChat(created.id, form.title, '🎯', user.id);
        Taro.showToast({ title: '发布成功', icon: 'success' });
      }

      setTimeout(() => Taro.navigateBack(), 1500);
    } catch {
      Taro.showToast({ title: isEditing ? '保存失败' : '发布失败', icon: 'none' });
    } finally {
      setSubmitting(false);
    }
  }

  const isPublishDisabled = !form.title || !form.category || !form.date || !form.location || !form.requirements.trim();

  function onDateChange(e) {
    updateField('date', e.detail.value);
  }

  function onTimeChange(e) {
    updateField('time', e.detail.value);
  }

  return (
    <View className="create-page">
      <ScrollView scrollY className="create-scroll">
        {/* Nav title */}
        <View className="create-nav">
          <View className="nav-back" onClick={() => Taro.navigateBack()}>
            <Text className="nav-back-text">← 返回</Text>
          </View>
          <Text className="nav-title">{isEditing ? '编辑活动' : '发布活动'}</Text>
          <View className="nav-placeholder" />
        </View>

        {/* Images */}
        <View className="field-group">
          <Text className="field-label">活动图片（最多{MAX_IMAGES}张）</Text>
          <View className="image-grid">
            {form.images.map((fileID, idx) => (
              <View key={fileID} className="image-item">
                <Image
                  className="image-thumb"
                  src={fileID}
                  mode="aspectFill"
                  onClick={() => handlePreviewImage(idx)}
                />
                <View className="image-remove" onClick={() => handleRemoveImage(idx)}>
                  <Text className="image-remove-text">×</Text>
                </View>
              </View>
            ))}
            {form.images.length < MAX_IMAGES && (
              <View className="image-add" onClick={uploading ? undefined : handleChooseImage}>
                <Text className="image-add-icon">+</Text>
                <Text className="image-add-text">{uploading ? '上传中' : '添加图片'}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Title */}
        <View className="field-group">
          <Text className="field-label">活动标题 *</Text>
          <Input
            className="field-input"
            value={form.title}
            onInput={(e) => updateField('title', e.detail.value)}
            placeholder="输入活动标题"
            maxlength={MAX_TITLE_LENGTH}
          />
          <Text className="char-counter">{form.title.length}/{MAX_TITLE_LENGTH}</Text>
        </View>

        {/* Category */}
        <View className="field-group">
          <Text className="field-label">活动分类 *</Text>
          <View className="category-row">
            {CATEGORIES.map((cat) => (
              <View
                key={cat}
                className={`category-pill ${form.category === cat ? 'selected' : ''}`}
                onClick={() => updateField('category', cat)}
              >
                <Text className={`category-text ${form.category === cat ? 'selected' : ''}`}>{cat}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Date */}
        <View className="field-group">
          <Text className="field-label">活动日期 *</Text>
          <Picker mode="date" onChange={onDateChange} value={form.date}>
            <View className="picker-display">
              <Text className={form.date ? 'picker-text' : 'picker-placeholder'}>
                {form.date || '选择日期'}
              </Text>
            </View>
          </Picker>
        </View>

        {/* Time */}
        <View className="field-group">
          <Text className="field-label">活动时间</Text>
          <Picker mode="time" onChange={onTimeChange} value={form.time}>
            <View className="picker-display">
              <Text className={form.time ? 'picker-text' : 'picker-placeholder'}>
                {form.time || '选择时间'}
              </Text>
            </View>
          </Picker>
        </View>

        {/* Location */}
        <View className="field-group">
          <Text className="field-label">活动地点 *</Text>
          <Input
            className="field-input"
            value={form.location}
            onInput={(e) => updateField('location', e.detail.value)}
            placeholder="输入活动地点"
          />
        </View>

        {/* Max people */}
        <View className="field-group">
          <Text className="field-label">人数上限</Text>
          <Input
            className="field-input"
            type="number"
            value={form.maxPeople}
            onInput={(e) => updateField('maxPeople', e.detail.value)}
            placeholder="6"
          />
        </View>

        {/* Cost */}
        <View className="field-group">
          <Text className="field-label">费用（元/人）</Text>
          <Input
            className="field-input"
            type="digit"
            value={form.cost}
            onInput={(e) => updateField('cost', e.detail.value.replace(/[^\d]/g, ''))}
            placeholder="0 表示免费"
          />
        </View>

        {/* Requirements */}
        <View className="field-group">
          <Text className="field-label">报名要求 *</Text>
          <Input
            className="field-input"
            value={form.requirements}
            onInput={(e) => {
              if (e.detail.value.length <= MAX_REQUIREMENTS_LENGTH) {
                updateField('requirements', e.detail.value);
              }
            }}
            placeholder="如：自带装备、有基础经验"
            maxlength={MAX_REQUIREMENTS_LENGTH}
          />
          <Text className="char-counter">{form.requirements.length}/{MAX_REQUIREMENTS_LENGTH}</Text>
        </View>

        {/* Description */}
        <View className="field-group">
          <Text className="field-label">活动描述</Text>
          <Textarea
            className="field-textarea"
            value={form.description}
            onInput={(e) => {
              if (e.detail.value.length <= MAX_DESCRIPTION_LENGTH) {
                updateField('description', e.detail.value);
              }
            }}
            placeholder="详细描述一下活动..."
            maxlength={MAX_DESCRIPTION_LENGTH}
            autoHeight
          />
          <Text className="char-counter">{form.description.length}/{MAX_DESCRIPTION_LENGTH}</Text>
        </View>
      </ScrollView>

      {/* Bottom bar */}
      <View className="bottom-bar">
        <Button
          className={`publish-btn ${isPublishDisabled ? 'disabled' : ''}`}
          onClick={handlePublish}
          disabled={isPublishDisabled || submitting || uploading}
          loading={submitting}
        >
          {isEditing ? '保存' : '发布活动'}
        </Button>
      </View>
    </View>
  );
}

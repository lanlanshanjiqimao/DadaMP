import { View, Text, Input, ScrollView, Image } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { useState, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { UserTag } from '../../types/user';
import Avatar from '../../components/Avatar';
import * as cloud from '../../services/cloud';
import './index.scss';

const TAG_PRESETS: { type: UserTag['type']; label: string }[] = [
  { type: 'sport', label: '运动搭子' }, { type: 'sport', label: '羽毛球' },
  { type: 'sport', label: '篮球' }, { type: 'sport', label: '跑步' },
  { type: 'sport', label: '健身' }, { type: 'food', label: '美食搭子' },
  { type: 'food', label: '火锅' }, { type: 'food', label: '探店' },
  { type: 'food', label: '日料' }, { type: 'drink', label: '酒搭子' },
  { type: 'drink', label: '精酿' }, { type: 'drink', label: '鸡尾酒' },
  { type: 'drink', label: '微醺' }, { type: 'music', label: '音乐搭子' },
  { type: 'music', label: 'KTV' }, { type: 'music', label: '演唱会' },
  { type: 'music', label: '乐器' }, { type: 'travel', label: '旅行搭子' },
  { type: 'travel', label: '周边游' }, { type: 'travel', label: '自驾' },
  { type: 'travel', label: '徒步' }, { type: 'game', label: '游戏搭子' },
  { type: 'game', label: 'Switch' }, { type: 'game', label: '桌游' },
  { type: 'game', label: '剧本杀' }, { type: 'social', label: '社交搭子' },
  { type: 'social', label: '读书会' }, { type: 'social', label: '咖啡' },
  { type: 'social', label: '电影' }, { type: 'outdoor', label: '户外搭子' },
  { type: 'outdoor', label: '登山' }, { type: 'outdoor', label: '骑行' },
  { type: 'outdoor', label: '露营' },
];

const MAX_TAGS = 8;
const MAX_BIO_LENGTH = 100;

export default function ProfileEditPage() {
  const { user, updateProfile } = useAuth();
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [avatarTempUrl, setAvatarTempUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [selectedTags, setSelectedTags] = useState<UserTag[]>(user?.tags ?? []);

  const toggleTag = useCallback((preset: typeof TAG_PRESETS[number]) => {
    setSelectedTags((prev) => {
      const exists = prev.find((t) => t.label === preset.label);
      if (exists) return prev.filter((t) => t.label !== preset.label);
      if (prev.length >= MAX_TAGS) return prev;
      return [...prev, { label: preset.label, type: preset.type }];
    });
  }, []);

  const handleChooseAvatar = useCallback(async () => {
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'] });
      const tempFilePath = res.tempFilePaths[0];
      setUploading(true);
      const cloudPath = `avatars/${user?.id || Date.now()}_${Date.now()}.jpg`;
      const fileID = await cloud.uploadFile(cloudPath, tempFilePath);
      setAvatarUrl(fileID);
      setAvatarTempUrl(tempFilePath);
    } catch (e) {
      console.warn('chooseImage failed:', e);
    } finally {
      setUploading(false);
    }
  }, [user?.id]);

  const handleSave = useCallback(async () => {
    const trimmedName = name.trim() || (user?.name ?? '');
    // Check nickname uniqueness if name changed
    if (trimmedName !== user?.name) {
      const existing = await cloud.query('users', { name: trimmedName }, { limit: 1 });
      if (existing.length > 0) {
        Taro.showToast({ title: '该昵称已被使用', icon: 'none' });
        return;
      }
    }
    updateProfile({
      avatarUrl,
      name: trimmedName,
      bio: bio.trim(),
      tags: selectedTags,
    });
    Taro.navigateBack();
  }, [avatarUrl, name, bio, selectedTags, updateProfile, user?.name]);

  if (!user) return null;

  return (
    <View className="edit-page">
      <View className="edit-nav">
        <View className="nav-back" onClick={() => Taro.navigateBack()}>
          <Text className="nav-back-text">← 返回</Text>
        </View>
        <Text className="nav-title">编辑资料</Text>
        <View className="nav-save" onClick={handleSave}>
          <Text className="nav-save-text">保存</Text>
        </View>
      </View>

      <ScrollView scrollY className="edit-scroll">
        {/* Avatar upload */}
        <View className="field-group">
          <Text className="field-label">头像</Text>
          <View className="avatar-upload-area" onClick={handleChooseAvatar}>
            {avatarTempUrl ? (
              <Image className="avatar-preview" src={avatarTempUrl} mode="aspectFill" />
            ) : (
              <Avatar avatarUrl={avatarUrl} size="lg" />
            )}
            <Text className="avatar-hint">{uploading ? '上传中...' : '点击更换头像'}</Text>
          </View>
        </View>

        {/* Nickname */}
        <View className="field-group">
          <Text className="field-label">昵称</Text>
          <Input
            className="field-input"
            value={name}
            onInput={(e) => setName(e.detail.value)}
            placeholder="输入昵称"
            maxlength={20}
          />
          <Text className="char-counter">{name.length}/20</Text>
        </View>

        {/* Bio */}
        <View className="field-group">
          <Text className="field-label">简介</Text>
          <Input
            className="field-input field-textarea"
            value={bio}
            onInput={(e) => { if (e.detail.value.length <= MAX_BIO_LENGTH) setBio(e.detail.value); }}
            placeholder="介绍一下自己吧..."
            maxlength={MAX_BIO_LENGTH}
          />
          <Text className="char-counter">{bio.length}/{MAX_BIO_LENGTH}</Text>
        </View>

        {/* Tags */}
        <View className="field-group">
          <Text className="field-label">个人标签（最多{MAX_TAGS}个）</Text>
          <View className="tag-grid">
            {TAG_PRESETS.map((preset) => {
              const isSelected = selectedTags.some((t) => t.label === preset.label);
              return (
                <View
                  key={preset.label}
                  className={`tag-pill ${isSelected ? 'selected' : ''}`}
                  onClick={() => toggleTag(preset)}
                >
                  <Text className={`tag-pill-text ${isSelected ? 'selected' : ''}`}>
                    {preset.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

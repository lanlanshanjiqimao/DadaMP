import { View, Text, Input, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useChat } from '../../contexts/ChatContext';
import * as cloud from '../../services/cloud';
import { checkContent } from '../../services/cloud';
import Avatar from '../../components/Avatar';
import './index.scss';

export default function AuthPage() {
  const { loginWithOpenid, signupWithOpenid } = useAuth();
  const { refresh: refreshChat } = useChat();
  const [step, setStep] = useState<'login' | 'register'>('login');
  const [openid, setOpenid] = useState('');
  const [nickname, setNickname] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [privacyAgreed, setPrivacyAgreed] = useState(false);

  async function getOpenid(): Promise<string | null> {
    try {
      const res = await Taro.cloud.callFunction({ name: 'login' });
      const result = res.result as any;
      return result?.openid || result?.event?.userInfo?.openId || null;
    } catch (e) {
      console.warn('getOpenid failed:', e);
      return null;
    }
  }

  async function handleWechatLogin() {
    if (!privacyAgreed) {
      Taro.showToast({ title: '请先同意隐私政策', icon: 'none' });
      return;
    }
    setLoading(true);
    setError('');
    try {
      const id = await getOpenid();
      if (!id) {
        setError('获取微信信息失败，请确认已部署 login 云函数');
        return;
      }
      const user = await loginWithOpenid(id);
      if (user) {
        await refreshChat();
        Taro.switchTab({ url: '/pages/home/index' });
      } else {
        setOpenid(id);
        setStep('register');
      }
    } catch (e) {
      setError('登录失败: ' + (e as any)?.message || '请重试');
    } finally {
      setLoading(false);
    }
  }

  async function handleSignup() {
    if (!nickname.trim()) {
      setError('请输入昵称');
      return;
    }
    if (!privacyAgreed) {
      Taro.showToast({ title: '请先同意隐私政策', icon: 'none' });
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (!(await checkContent(nickname.trim(), 1))) {
        setLoading(false);
        return;
      }
      // Check nickname uniqueness
      const existing = await cloud.query('users', { name: nickname.trim() }, { limit: 1 });
      if (existing.length > 0) {
        setError('该昵称已被使用，请换一个');
        setLoading(false);
        return;
      }

      let id = openid;
      if (!id) {
        id = (await getOpenid()) || '';
      }
      if (!id) {
        setError('获取微信信息失败');
        return;
      }
      await signupWithOpenid(id, nickname.trim());
      await refreshChat();
      Taro.switchTab({ url: '/pages/home/index' });
    } catch (e) {
      setError('注册失败: ' + (e as any)?.message || '请重试');
    } finally {
      setLoading(false);
    }
  }

  if (step === 'register') {
    return (
      <View className="auth-page">
        <View className="auth-logo">
          <Text className="auth-emoji">🍻</Text>
          <Text className="auth-title">搭搭</Text>
          <Text className="auth-subtitle">新用户注册</Text>
        </View>
        <View className="auth-form">
          <View className="auth-field">
            <Text className="auth-label">头像</Text>
            <View className="auth-avatar-preview">
              <Avatar size="lg" />
            </View>
            <Text className="auth-hint-inline">注册后可在「我的-编辑」中上传头像</Text>
          </View>
          <View className="auth-field">
            <Text className="auth-label">昵称</Text>
            <Input
              className="auth-input"
              value={nickname}
              onInput={(e) => setNickname(e.detail.value)}
              placeholder="输入昵称"
              maxlength={20}
            />
            <Text className="auth-counter">{nickname.length}/20</Text>
          </View>
          <Button
            className="auth-submit"
            onClick={handleSignup}
            loading={loading}
            disabled={loading}
          >
            完成注册
          </Button>
          <View className="auth-privacy" onClick={() => setPrivacyAgreed(!privacyAgreed)}>
            <View className={`auth-privacy-check ${privacyAgreed ? 'checked' : ''}`}>
              {privacyAgreed && <Text className="auth-privacy-check-icon">✓</Text>}
            </View>
            <Text className="auth-privacy-text">我已阅读并同意</Text>
            <Text className="auth-privacy-link" onClick={(e) => { e.stopPropagation(); Taro.navigateTo({ url: '/pages/privacy/index' }); }}>《隐私政策》</Text>
          </View>
          {error ? <Text className="auth-error">{error}</Text> : null}
        </View>
      </View>
    );
  }

  return (
    <View className="auth-page">
      <View className="auth-logo">
        <Text className="auth-emoji">🍻</Text>
        <Text className="auth-title">搭搭</Text>
        <Text className="auth-subtitle">生活不落单</Text>
      </View>
      <View className="auth-form">
        <View className="auth-hint">
          <Text className="auth-hint-text">使用微信账号一键登录</Text>
        </View>
        <Button
          className="auth-submit"
          onClick={handleWechatLogin}
          loading={loading}
          disabled={loading}
        >
          微信一键登录
        </Button>
        <View className="auth-privacy" onClick={() => setPrivacyAgreed(!privacyAgreed)}>
          <View className={`auth-privacy-check ${privacyAgreed ? 'checked' : ''}`}>
            {privacyAgreed && <Text className="auth-privacy-check-icon">✓</Text>}
          </View>
          <Text className="auth-privacy-text">我已阅读并同意</Text>
          <Text className="auth-privacy-link" onClick={(e) => { e.stopPropagation(); Taro.navigateTo({ url: '/pages/privacy/index' }); }}>《隐私政策》</Text>
        </View>
        {error ? <Text className="auth-error">{error}</Text> : null}
      </View>
    </View>
  );
}

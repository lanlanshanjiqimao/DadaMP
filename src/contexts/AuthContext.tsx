import { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import Taro from '@tarojs/taro';
import { User } from '../types/user';
import * as cloud from '../services/cloud';

interface AuthState {
  user: User | null;
  usersMap: Record<string, User>;
  loading: boolean;
}

type Action =
  | { type: 'SET_USER'; payload: User | null }
  | { type: 'SET_USERS_MAP'; payload: Record<string, User> }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'UPDATE_PROFILE'; payload: Partial<User> };

const initialState: AuthState = {
  user: null,
  usersMap: {},
  loading: false,
};

function authReducer(state: AuthState, action: Action): AuthState {
  switch (action.type) {
    case 'SET_USER':
      return { ...state, user: action.payload };
    case 'SET_USERS_MAP':
      return { ...state, usersMap: action.payload };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    case 'UPDATE_PROFILE':
      if (!state.user) return state;
      return { ...state, user: { ...state.user, ...action.payload } };
    default:
      return state;
  }
}

interface AuthContextValue extends AuthState {
  loginWithOpenid: (openid: string) => Promise<User | null>;
  signupWithOpenid: (openid: string, nickname: string) => Promise<void>;
  logout: () => void;
  updateProfile: (updates: Partial<User>) => Promise<void>;
  getUserById: (id: string, forceRefresh?: boolean) => Promise<User | null>;
  addReview: (params: { activityId: string; revieweeId: string; rating: number; tags: string[]; customTags: string[]; content: string }) => Promise<void>;
  blockUser: (targetUserId: string) => Promise<void>;
  unblockUser: (targetUserId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        const storedUserId = Taro.getStorageSync('currentUserId');
        if (storedUserId) {
          const user = await cloud.getDoc<User>('users', storedUserId);
          if (mounted && user) {
            dispatch({ type: 'SET_USER', payload: user });
          } else if (mounted) {
            Taro.removeStorageSync('currentUserId');
          }
        }
      } catch (e) {
        console.warn('AuthContext init failed:', e);
      }
    }
    init();
    return () => { mounted = false; };
  }, []);

  /** 用 openid 登录，返回用户或 null（新用户） */
  async function loginWithOpenid(openid: string): Promise<User | null> {
    try {
      const user = await cloud.getDoc<User>('users', openid);
      if (user) {
        dispatch({ type: 'SET_USER', payload: user });
        Taro.setStorageSync('currentUserId', openid);
        return user;
      }
      return null;
    } catch (e) {
      console.warn('loginWithOpenid failed:', e);
      return null;
    }
  }

  /** 用 openid 注册新用户，openid 作为文档 id */
  async function signupWithOpenid(openid: string, nickname: string): Promise<void> {
    const newUser: User = {
      id: openid,
      avatarUrl: '',
      emoji: '😊',
      emojiBg: '#E8FBF5',
      name: nickname,
      bio: '',
      rating: 5,
      activityCount: 0,
      online: true,
      tags: [],
      reviews: [],
      blockedUsers: [],
    };
    // 用 openid 作为文档 id 写入
    await cloud.addDoc('users', { ...newUser, _id: openid });
    dispatch({ type: 'SET_USER', payload: newUser });
    Taro.setStorageSync('currentUserId', openid);
  }

  function logout() {
    dispatch({ type: 'SET_USER', payload: null });
    Taro.removeStorageSync('currentUserId');
    Taro.reLaunch({ url: '/pages/auth/index' });
  }

  async function updateProfile(updates: Partial<User>) {
    if (!state.user) return;
    dispatch({ type: 'UPDATE_PROFILE', payload: updates });
    cloud.updateDoc('users', state.user.id, updates).catch((e) => console.warn('updateProfile cloud failed:', e));
  }

  async function getUserById(id: string, forceRefresh = false): Promise<User | null> {
    if (!forceRefresh && state.user?.id === id) return state.user;
    if (!forceRefresh && state.usersMap[id]) return state.usersMap[id];
    try {
      const user = await cloud.getDoc<User>('users', id);
      if (user) {
        dispatch({ type: 'SET_USERS_MAP', payload: { ...state.usersMap, [id]: user } });
      }
      return user;
    } catch {
      return null;
    }
  }

  async function addReview(params: { activityId: string; revieweeId: string; rating: number; tags: string[]; customTags: string[]; content: string }) {
    const { revieweeId, rating, tags, customTags, content, activityId } = params;
    const reviewerId = state.user?.id;
    if (!reviewerId) return;

    const reviewee = await getUserById(revieweeId);
    if (!reviewee) return;

    const newReview = {
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      reviewerId,
      revieweeId,
      activityId,
      rating,
      tags,
      customTags,
      content,
      createdAt: new Date().toISOString(),
    };

    const updatedReviews = [...(reviewee.reviews || []), newReview];
    const avgRating = updatedReviews.length > 0
      ? updatedReviews.reduce((sum, r) => sum + (r.rating || 5), 0) / updatedReviews.length
      : 5;

    await cloud.updateDoc('users', revieweeId, {
      reviews: updatedReviews,
      rating: Math.round(avgRating * 10) / 10,
    });
  }

  async function blockUser(targetUserId: string) {
    if (!state.user) return;
    const updated = [...(state.user.blockedUsers || []), targetUserId];
    dispatch({ type: 'UPDATE_PROFILE', payload: { blockedUsers: updated } });
    try {
      await cloud.blockUserCloud(state.user.id, targetUserId, 'block');
    } catch (e) {
      console.warn('blockUser cloud failed:', e);
    }
  }

  async function unblockUser(targetUserId: string) {
    if (!state.user) return;
    const updated = (state.user.blockedUsers || []).filter((id) => id !== targetUserId);
    dispatch({ type: 'UPDATE_PROFILE', payload: { blockedUsers: updated } });
    try {
      await cloud.blockUserCloud(state.user.id, targetUserId, 'unblock');
    } catch (e) {
      console.warn('unblockUser cloud failed:', e);
    }
  }

  return (
    <AuthContext.Provider value={{ ...state, loginWithOpenid, signupWithOpenid, logout, updateProfile, getUserById, addReview, blockUser, unblockUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

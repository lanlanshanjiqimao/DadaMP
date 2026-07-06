import Taro from '@tarojs/taro';

let cached = -1;

export function getStatusBarHeight(): number {
  if (cached >= 0) return cached;
  try {
    const { statusBarHeight } = Taro.getSystemInfoSync();
    cached = statusBarHeight || 44;
  } catch {
    cached = 44;
  }
  return cached;
}

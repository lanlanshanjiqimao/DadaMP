import { Image } from '@tarojs/components';
import defaultAvatarUrl from '../../assets/default-avatar.jpg';
import './index.scss';

interface AvatarProps {
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_MAP = { xs: 24, sm: 32, md: 48, lg: 64 };

export default function Avatar({ avatarUrl, size = 'md' }: AvatarProps) {
  const px = SIZE_MAP[size];

  if (avatarUrl) {
    return <Image className={`avatar avatar-${size}`} src={avatarUrl} mode="aspectFill" style={{ width: px, height: px }} />;
  }

  return <Image className={`avatar avatar-${size} avatar-default`} src={defaultAvatarUrl} mode="aspectFill" style={{ width: px, height: px }} />;
}

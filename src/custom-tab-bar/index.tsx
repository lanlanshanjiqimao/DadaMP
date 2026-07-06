import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { useState, useEffect } from 'react';
import { useChat, hasUnread } from '../contexts/ChatContext';
import './index.scss';

const TAB_LIST = [
  {
    pagePath: '/pages/home/index',
    text: '首页',
    icon: '🏠',
    activeIcon: '🏠',
  },
  {
    pagePath: '/pages/messages/index',
    text: '私信',
    icon: '💬',
    activeIcon: '💬',
  },
  {
    pagePath: '/pages/activity-create/index',
    text: '发布',
    icon: '✏️',
    activeIcon: '✏️',
  },
  {
    pagePath: '/pages/profile/index',
    text: '我的',
    icon: '👤',
    activeIcon: '👤',
  },
];

function getSelectedIndex(): number {
  const pages = Taro.getCurrentPages();
  const current = pages[pages.length - 1];
  const idx = TAB_LIST.findIndex((t) => t.pagePath === `/${current?.route}`);
  return idx >= 0 ? idx : 0;
}

export default function CustomTabBar() {
  const [selected, setSelected] = useState(getSelectedIndex);
  const { conversations } = useChat();

  const hasUnreadMsg = conversations.some((c) => hasUnread(c));

  useEffect(() => {
    const onShow = () => setSelected(getSelectedIndex());
    Taro.eventCenter.on('onShow', onShow);
    return () => { Taro.eventCenter.off('onShow', onShow); };
  }, []);

  function switchTab(index: number, url: string) {
    Taro.switchTab({ url });
  }

  return (
    <View className="tab-bar">
      <View
        className={`tab-item ${selected === 0 ? 'active' : ''}`}
        onClick={() => switchTab(0, TAB_LIST[0].pagePath)}
      >
        <Text className="tab-icon-emoji">{selected === 0 ? TAB_LIST[0].activeIcon : TAB_LIST[0].icon}</Text>
        <Text className={`tab-text ${selected === 0 ? 'active' : ''}`}>首页</Text>
      </View>

      <View
        className={`tab-item ${selected === 1 ? 'active' : ''}`}
        onClick={() => switchTab(1, TAB_LIST[1].pagePath)}
      >
        <Text className="tab-icon-emoji">{selected === 1 ? TAB_LIST[1].activeIcon : TAB_LIST[1].icon}</Text>
        {hasUnreadMsg && <View className="tab-badge" />}
        <Text className={`tab-text ${selected === 1 ? 'active' : ''}`}>私信</Text>
      </View>

      <View
        className={`tab-item ${selected === 2 ? 'active' : ''}`}
        onClick={() => switchTab(2, TAB_LIST[2].pagePath)}
      >
        <Text className="tab-icon-emoji">{selected === 2 ? TAB_LIST[2].activeIcon : TAB_LIST[2].icon}</Text>
        <Text className={`tab-text ${selected === 2 ? 'active' : ''}`}>发布</Text>
      </View>

      <View
        className={`tab-item ${selected === 3 ? 'active' : ''}`}
        onClick={() => switchTab(3, TAB_LIST[3].pagePath)}
      >
        <Text className="tab-icon-emoji">{selected === 3 ? TAB_LIST[3].activeIcon : TAB_LIST[3].icon}</Text>
        <Text className={`tab-text ${selected === 3 ? 'active' : ''}`}>我的</Text>
      </View>
    </View>
  );
}

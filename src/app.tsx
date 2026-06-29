import { PropsWithChildren } from 'react';
import Taro from '@tarojs/taro';
import { AuthProvider } from './contexts/AuthContext';
import { ActivityProvider } from './contexts/ActivityContext';
import { ChatProvider } from './contexts/ChatContext';
import './app.scss';

// 模块顶层初始化云开发，用 try-catch 防止阻断应用启动
try {
  Taro.cloud.init({ env: 'cloud1-d4gx9aucr0055c236', traceUser: true });
} catch (e) {
  console.warn('cloud init failed:', e);
}

function App({ children }: PropsWithChildren) {
  return (
    <AuthProvider>
      <ActivityProvider>
        <ChatProvider>
          {children}
        </ChatProvider>
      </ActivityProvider>
    </AuthProvider>
  );
}

export default App;

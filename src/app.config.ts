export default defineAppConfig({
  pages: [
    'pages/home/index',
    'pages/messages/index',
    'pages/profile/index',
    'pages/auth/index',
    'pages/activity-detail/index',
    'pages/activity-create/index',
    'pages/chat/index',
    'pages/user/index',
    'pages/profile-edit/index',
    'pages/activity-review/index',
  ],
  tabBar: {
    custom: true,
    color: '#B2BEC3',
    selectedColor: '#4A7CF7',
    backgroundColor: '#FFFFFF',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/home/index',
        text: '首页',
        iconPath: 'assets/tab-home.png',
        selectedIconPath: 'assets/tab-home-active.png',
      },
      {
        pagePath: 'pages/messages/index',
        text: '私信',
        iconPath: 'assets/tab-message.png',
        selectedIconPath: 'assets/tab-message-active.png',
      },
      {
        pagePath: 'pages/profile/index',
        text: '我的',
        iconPath: 'assets/tab-profile.png',
        selectedIconPath: 'assets/tab-profile-active.png',
      },
    ],
  },
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#FFFFFF',
    navigationBarTitleText: '搭搭',
    navigationBarTextStyle: 'black',
  },
});

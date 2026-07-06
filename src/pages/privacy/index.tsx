import { View, Text, ScrollView } from '@tarojs/components';
import './index.scss';

export default function PrivacyPage() {
  return (
    <View className="privacy-page">
      <ScrollView scrollY className="privacy-scroll">
        <Text className="privacy-title">隐私政策</Text>
        <Text className="privacy-update">更新日期：2026年7月2日</Text>
        <Text className="privacy-update">生效日期：2026年7月2日</Text>

        <Text className="privacy-heading">一、我们收集的信息</Text>
        <Text className="privacy-para">为了向您提供「搭搭」小程序的服务，我们会收集以下信息：</Text>
        <Text className="privacy-para">1. 微信账号信息：当您使用微信登录时，我们会获取您的微信OpenID用于身份识别。</Text>
        <Text className="privacy-para">2. 个人资料信息：您注册时填写的昵称，以及在「编辑资料」中主动提供的头像、个人简介、兴趣标签等。</Text>
        <Text className="privacy-para">3. 您发布的内容：包括活动标题、描述、图片、评论、聊天消息等您主动产生的内容。</Text>
        <Text className="privacy-para">4. 交互数据：您加入/退出活动、收藏活动、评价搭子等操作产生的记录。</Text>

        <Text className="privacy-heading">二、我们如何使用信息</Text>
        <Text className="privacy-para">我们收集的信息将用于：</Text>
        <Text className="privacy-para">1. 为您提供活动发布、浏览、搜索、筛选等核心功能；</Text>
        <Text className="privacy-para">2. 实现用户之间的私信、群聊等社交功能；</Text>
        <Text className="privacy-para">3. 展示您的个人主页、活动记录、评价信息；</Text>
        <Text className="privacy-para">4. 保障平台安全，防止违规内容和恶意行为；</Text>
        <Text className="privacy-para">5. 改善产品体验，优化功能设计。</Text>

        <Text className="privacy-heading">三、信息的存储</Text>
        <Text className="privacy-para">您的信息存储于微信云开发服务器（位于中国境内）。我们采用微信云开发的安全机制保护您的数据。在您删除账号或主动要求删除数据后，我们将在合理期限内删除您的个人信息。</Text>

        <Text className="privacy-heading">四、信息的共享</Text>
        <Text className="privacy-para">我们不会将您的个人信息出售或共享给任何第三方，以下情况除外：</Text>
        <Text className="privacy-para">1. 获得您的明确同意后；</Text>
        <Text className="privacy-para">2. 根据法律法规或政府主管部门的强制性要求；</Text>
        <Text className="privacy-para">3. 您在平台上公开的活动信息、评价信息，其他用户可见。</Text>

        <Text className="privacy-heading">五、您的权利</Text>
        <Text className="privacy-para">您对您的个人信息享有以下权利：</Text>
        <Text className="privacy-para">1. 查询和访问：您可随时在「我的」页面查看您的个人资料；</Text>
        <Text className="privacy-para">2. 更正和修改：您可在「编辑资料」页面修改您的昵称、头像、简介等信息；</Text>
        <Text className="privacy-para">3. 删除：您可删除您发布的活动、评论，也可联系我们删除您的账号；</Text>
        <Text className="privacy-para">4. 撤回同意：您可随时停止使用小程序，并联系我们删除相关信息。</Text>

        <Text className="privacy-heading">六、未成年人保护</Text>
        <Text className="privacy-para">「搭搭」不面向14周岁以下的未成年人。我们不会故意收集未成年人的个人信息。如果我们发现在未获得可证实的监护人同意的情况下收集了未成年人的个人信息，将设法尽快删除相关数据。</Text>

        <Text className="privacy-heading">七、隐私政策的变更</Text>
        <Text className="privacy-para">我们可能会适时修订本隐私政策。政策变更后，我们会在小程序内以弹窗或公告方式通知您。若您在政策变更后继续使用本小程序，即视为您同意受修订后的隐私政策约束。</Text>

        <Text className="privacy-heading">八、联系我们</Text>
        <Text className="privacy-para">如您对本隐私政策有任何疑问、意见或建议，请通过小程序内反馈渠道与我们联系。</Text>
      </ScrollView>
    </View>
  );
}

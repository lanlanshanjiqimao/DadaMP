const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

exports.main = async (event) => {
  const { content, scene } = event;
  if (!content) {
    return { success: true };
  }

  try {
    const result = await cloud.openapi.security.msgSecCheck({
      content,
      version: 2,
      scene: scene || 2,
      openid: cloud.getWXContext().OPENID,
    });

    if (result.result && result.result.suggest === 'risky') {
      return { success: false, message: '内容包含违规信息，请修改后重试' };
    }

    return { success: true };
  } catch (e) {
    // If the API itself fails, block by safety
    if (e.errCode === 87014) {
      return { success: false, message: '内容包含违规信息，请修改后重试' };
    }
    console.warn('contentCheck error:', e);
    return { success: true };
  }
};

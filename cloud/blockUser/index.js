const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  const { userId, targetUserId, action } = event;
  if (!userId || !targetUserId || !action) {
    return { success: false, message: 'missing userId, targetUserId or action' };
  }
  if (action !== 'block' && action !== 'unblock') {
    return { success: false, message: 'invalid action' };
  }

  try {
    const { data: user } = await db.collection('users').doc(userId).get();
    if (!user) {
      return { success: false, message: 'user not found' };
    }

    const current = user.blockedUsers || [];

    if (action === 'block') {
      if (current.includes(targetUserId)) {
        return { success: true };
      }
      await db.collection('users').doc(userId).update({
        data: {
          blockedUsers: [...current, targetUserId],
        },
      });
    } else {
      if (!current.includes(targetUserId)) {
        return { success: true };
      }
      await db.collection('users').doc(userId).update({
        data: {
          blockedUsers: current.filter((id) => id !== targetUserId),
        },
      });
    }
    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

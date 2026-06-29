const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  const { conversationId, userId, userName } = event;
  if (!conversationId || !userId) {
    return { success: false, message: 'missing params' };
  }

  try {
    const { data: conv } = await db.collection('conversations').doc(conversationId).get();
    if (!conv) {
      return { success: false, message: 'conversation not found' };
    }

    if (conv.participantIds && conv.participantIds.includes(userId)) {
      return { success: true, message: 'already joined' };
    }

    const sysMsg = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
      senderId: 'system',
      type: 'system',
      content: (userName || '成员') + ' 加入了群聊',
      conversationId,
      createdAt: new Date().toISOString(),
    };

    await db.collection('messages').add({ data: sysMsg });

    await db.collection('conversations').doc(conversationId).update({
      data: {
        participantIds: _.push(userId),
        lastMessage: (userName || '成员') + ' 加入了群聊',
        lastMessageTime: sysMsg.createdAt,
      },
    });

    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

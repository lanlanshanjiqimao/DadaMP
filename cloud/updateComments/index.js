const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  const { activityId, action, comment } = event;
  if (!activityId || !action) {
    return { success: false, message: 'missing activityId or action' };
  }

  try {
    const { data: activity } = await db.collection('activities').doc(activityId).get();
    if (!activity) {
      return { success: false, message: 'activity not found' };
    }

    let comments = activity.comments || [];

    if (action === 'add') {
      if (!comment || !comment.id || !comment.userId || !comment.content) {
        return { success: false, message: 'invalid comment data' };
      }
      comments.push(comment);
    } else if (action === 'delete') {
      const { commentId } = event;
      if (!commentId) {
        return { success: false, message: 'missing commentId' };
      }
      comments = comments.filter((c) => c.id !== commentId);
    } else if (action === 'pin') {
      const { commentId } = event;
      if (!commentId) {
        return { success: false, message: 'missing commentId' };
      }
      comments = comments.map((c) =>
        c.id === commentId ? { ...c, pinned: !c.pinned } : c,
      );
    } else {
      return { success: false, message: 'unknown action' };
    }

    await db.collection('activities').doc(activityId).update({
      data: { comments },
    });

    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

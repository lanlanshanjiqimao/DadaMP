const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event) => {
  const { activityId, userId } = event;
  if (!activityId || !userId) {
    return { success: false, message: 'missing activityId or userId' };
  }

  try {
    const { data: activity } = await db.collection('activities').doc(activityId).get();

    if (!activity) {
      return { success: false, message: 'activity not found' };
    }

    if (!activity.memberIds || !activity.memberIds.includes(userId)) {
      return { success: true, message: 'not joined' };
    }

    // Count how many times userId appears (handle duplicates from prior bugs)
    const count = activity.memberIds.filter(id => id === userId).length;
    const updatedMemberIds = activity.memberIds.filter(id => id !== userId);
    const updatedCurrentPeople = Math.max(1, activity.currentPeople - count);

    await db.collection('activities').doc(activityId).update({
      data: {
        memberIds: updatedMemberIds,
        currentPeople: updatedCurrentPeople,
      },
    });

    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

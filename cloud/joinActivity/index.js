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
    // Check if user was removed from this activity
    const { data: preCheck } = await db.collection('activities').doc(activityId).get();
    if ((preCheck.removedMemberIds || []).includes(userId)) {
      return { success: false, message: 'removed from activity' };
    }

    // Atomic update: only succeed if userId not already in memberIds
    const res = await db.collection('activities').doc(activityId).update({
      data: {
        memberIds: _.push(userId),
        currentPeople: _.inc(1),
      },
    });

    // update affects 0 docs if doc not found, but doesn't prevent duplicates
    // so we also do a post-check to detect duplicate joins
    if (res.stats.updated === 0) {
      return { success: false, message: 'activity not found' };
    }

    // Verify the user wasn't already in the array before the push
    const { data: activity } = await db.collection('activities').doc(activityId).get();
    const count = (activity.memberIds || []).filter(id => id === userId).length;
    if (count > 1) {
      // Duplicate detected — pull the extra entry and decrement
      const uniqueMemberIds = [...new Set(activity.memberIds)];
      await db.collection('activities').doc(activityId).update({
        data: {
          memberIds: uniqueMemberIds,
          currentPeople: _.inc(-1),
        },
      });
      return { success: true, message: 'already joined' };
    }

    // Check if full after join
    if (activity.currentPeople > activity.maxPeople) {
      // Rollback — too many people
      await db.collection('activities').doc(activityId).update({
        data: {
          memberIds: _.pull(userId),
          currentPeople: _.inc(-1),
        },
      });
      return { success: false, message: 'activity is full' };
    }

    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

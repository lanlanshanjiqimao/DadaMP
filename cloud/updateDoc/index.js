const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  const { collection, id, data } = event;
  if (!collection || !id || !data) {
    return { success: false, message: 'missing params' };
  }

  try {
    await db.collection(collection).doc(id).update({ data });
    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

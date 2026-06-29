const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event) => {
  const { collection, id } = event;
  if (!collection || !id) {
    return { success: false, message: 'missing collection or id' };
  }

  try {
    await db.collection(collection).doc(id).remove();
    return { success: true };
  } catch (e) {
    return { success: false, message: e.message || String(e) };
  }
};

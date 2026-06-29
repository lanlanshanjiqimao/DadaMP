const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const COLLECTIONS = [
  'users',
  'activities',
  'conversations',
  'messages',
  'reviews',
  'favorites',
  'comments',
  'credentials',
];

exports.main = async (event, context) => {
  const results = [];

  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name);
      results.push({ name, status: 'created' });
    } catch (e) {
      // 集合已存在会报错，忽略
      if (e.errCode === -1 || e.message?.includes('already exists')) {
        results.push({ name, status: 'already_exists' });
      } else {
        results.push({ name, status: 'error', message: e.message });
      }
    }
  }

  return { results };
};

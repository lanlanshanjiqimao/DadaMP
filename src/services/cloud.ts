import Taro from '@tarojs/taro';

function getDb() {
  return Taro.cloud.database();
}

/** 将云数据库文档的 _id 映射为 id */
function normalizeDoc(doc: any) {
  if (!doc) return doc;
  const { _id, _openid, ...rest } = doc;
  return { ...rest, id: _id || rest.id };
}

/** Get a collection reference */
export function collection(name: string) {
  return getDb().collection(name);
}

/** Get a document by ID */
export async function getDoc<T = any>(collectionName: string, id: string): Promise<T | null> {
  try {
    const { data } = await getDb().collection(collectionName).doc(id).get();
    return normalizeDoc(data) as T;
  } catch {
    return null;
  }
}

/** Query documents where an array field contains a value */
export async function queryArrayContains<T = any>(
  collectionName: string,
  field: string,
  value: any,
  options?: { limit?: number; orderBy?: { field: string; order: 'asc' | 'desc' } },
): Promise<T[]> {
  try {
    const db = getDb();
    const _ = db.command;
    let q = db.collection(collectionName).where({ [field]: _.elemMatch(_.eq(value)) });
    if (options?.orderBy) {
      q = q.orderBy(options.orderBy.field, options.orderBy.order) as any;
    }
    if (options?.limit) {
      q = q.limit(options.limit) as any;
    }
    const { data } = await q.get();
    return data.map(normalizeDoc) as T[];
  } catch {
    return [];
  }
}

/** Query documents */
export async function query<T = any>(
  collectionName: string,
  condition: Record<string, any>,
  options?: { limit?: number; orderBy?: { field: string; order: 'asc' | 'desc' } },
): Promise<T[]> {
  try {
    let q = getDb().collection(collectionName).where(condition);
    if (options?.orderBy) {
      q = q.orderBy(options.orderBy.field, options.orderBy.order) as any;
    }
    if (options?.limit) {
      q = q.limit(options.limit) as any;
    }
    const { data } = await q.get();
    return data.map(normalizeDoc) as T[];
  } catch {
    return [];
  }
}

/** Add a document */
export async function addDoc(collectionName: string, data: Record<string, any>): Promise<string> {
  const { _id } = await getDb().collection(collectionName).add({ data });
  return _id;
}

/** Update a document — calls cloud function to bypass client-side permission restrictions */
export async function updateDoc(collectionName: string, id: string, data: Record<string, any>): Promise<void> {
  const { id: _ignoredId, _id, _openid, ...safeData } = data;
  try {
    const res = await Taro.cloud.callFunction({
      name: 'updateDoc',
      data: { collection: collectionName, id, data: safeData },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('updateDoc cloud function failed:', result?.message);
    }
  } catch (e) {
    console.warn('updateDoc failed:', e);
  }
}

/** Delete a document */
export async function removeDoc(collectionName: string, id: string): Promise<void> {
  await getDb().collection(collectionName).doc(id).remove();
}

/** Delete a document via cloud function (bypasses client-side permission restrictions) */
export async function removeDocCloud(collectionName: string, id: string): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'deleteDoc',
      data: { collection: collectionName, id },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('removeDocCloud failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('removeDocCloud failed:', e);
    return false;
  }
}

/** Count documents */
export async function countDocs(collectionName: string, condition: Record<string, any>): Promise<number> {
  try {
    const { total } = await getDb().collection(collectionName).where(condition).count();
    return total;
  } catch {
    return 0;
  }
}

/** Call a cloud function */
export async function callFunction<T = any>(name: string, data?: Record<string, any>): Promise<T> {
  const res = await Taro.cloud.callFunction({ name, data });
  return res.result as T;
}

/** Check text content for security violations */
export async function checkContent(text: string, scene: number = 2): Promise<boolean> {
  if (!text || !text.trim()) return true;
  try {
    const res = await Taro.cloud.callFunction({
      name: 'contentCheck',
      data: { content: text, scene },
    });
    const result = res.result as any;
    if (!result?.success) {
      Taro.showToast({ title: result?.message || '内容违规，请修改', icon: 'none' });
      return false;
    }
    return true;
  } catch (e) {
    console.warn('contentCheck failed:', e);
    return true;
  }
}

/** Join an activity via cloud function (atomic push + inc) */
export async function joinActivity(activityId: string, userId: string): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'joinActivity',
      data: { activityId, userId },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('joinActivity failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('joinActivity failed:', e);
    return false;
  }
}

/** Leave an activity via cloud function (atomic pull + dec) */
export async function leaveActivity(activityId: string, userId: string): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'leaveActivity',
      data: { activityId, userId },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('leaveActivity failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('leaveActivity failed:', e);
    return false;
  }
}

/** Join a group chat via cloud function */
export async function joinGroupChatCloud(conversationId: string, userId: string, userName: string): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'joinGroupChat',
      data: { conversationId, userId, userName },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('joinGroupChat failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('joinGroupChat failed:', e);
    return false;
  }
}

/** Leave a group chat via cloud function */
export async function leaveGroupChatCloud(conversationId: string, userId: string, userName: string): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'leaveGroupChat',
      data: { conversationId, userId, userName },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('leaveGroupChat failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('leaveGroupChat failed:', e);
    return false;
  }
}

/** Block or unblock a user via cloud function */
export async function blockUserCloud(
  userId: string,
  targetUserId: string,
  action: 'block' | 'unblock',
): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'blockUser',
      data: { userId, targetUserId, action },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('blockUser failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('blockUser failed:', e);
    return false;
  }
}

/** Update activity comments via cloud function (add / delete / pin) */
export async function updateComments(
  activityId: string,
  action: 'add' | 'delete' | 'pin',
  data: Record<string, any>,
): Promise<boolean> {
  try {
    const res = await Taro.cloud.callFunction({
      name: 'updateComments',
      data: { activityId, action, ...data },
    });
    const result = res.result as any;
    if (!result?.success) {
      console.warn('updateComments failed:', result?.message);
    }
    return !!result?.success;
  } catch (e) {
    console.warn('updateComments failed:', e);
    return false;
  }
}

/** Upload file to cloud storage */
export async function uploadFile(cloudPath: string, filePath: string): Promise<string> {
  const { fileID } = await Taro.cloud.uploadFile({ cloudPath, filePath });
  return fileID;
}

/** Get temp file URL */
export async function getTempFileURL(fileID: string): Promise<string> {
  try {
    const { fileList } = await Taro.cloud.getTempFileURL({ fileList: [fileID] });
    return fileList[0]?.tempFileURL ?? '';
  } catch {
    return '';
  }
}

/** Watch a collection for real-time updates */
export function watchCollection(
  collectionName: string,
  condition: Record<string, any>,
  onChange: (snapshot: any) => void,
  onError?: (err: any) => void,
) {
  try {
    return getDb().collection(collectionName).where(condition).watch({
      onChange,
      onError: onError ?? (() => {}),
    });
  } catch (e) {
    console.warn('watchCollection failed:', e);
    return { close: () => {} };
  }
}

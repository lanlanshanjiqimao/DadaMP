export const REVIEW_TAG_PRESETS: Record<string, string[]> = {
  '运动': ['靠谱', '守时', '体力好', '热情', '好沟通'],
  '美食': ['口味合', '好聊天', '大方', '会选店', '不挑食'],
  '娱乐': ['有趣', '配合好', '脑洞大', '不冷场', '守规则'],
  '户外': ['靠谱', '守时', '体力好', '会拍照', '好沟通'],
  '社交': ['好聊天', '真诚', '有趣', '热情', '不冷场'],
  '旅行': ['靠谱', '会拍照', '好沟通', '随和', '守时'],
  '其他': ['靠谱', '好沟通', '守时', '有趣', '随和'],
};

export const MAX_TAGS_PER_REVIEW = 2;
export const MAX_TAG_LENGTH = 14; // 7个中文字的等价长度（1中文=2，1英文=1）

/** 计算标签显示长度：中文算2，英文算1 */
export function tagDisplayLength(str: string): number {
  let len = 0;
  for (const ch of str) {
    len += ch.charCodeAt(0) > 127 ? 2 : 1;
  }
  return len;
}

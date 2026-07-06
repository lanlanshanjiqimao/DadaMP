import Taro from '@tarojs/taro';

const STORAGE_KEY = 'customTagLibrary';
const MAX_TAGS_PER_CATEGORY = 20;

interface CustomTagLibrary {
  [category: string]: string[];
}

function loadLibrary(): CustomTagLibrary {
  try {
    return Taro.getStorageSync(STORAGE_KEY) || {};
  } catch {
    return {};
  }
}

function saveLibrary(lib: CustomTagLibrary): void {
  try {
    Taro.setStorageSync(STORAGE_KEY, lib);
  } catch (e) {
    console.warn('Failed to save custom tag library:', e);
  }
}

export function getCustomTags(category: string): string[] {
  const lib = loadLibrary();
  return lib[category] ?? [];
}

export function addCustomTag(category: string, tag: string): void {
  const lib = loadLibrary();
  if (!lib[category]) lib[category] = [];
  const tags = lib[category];
  if (!tags.includes(tag)) {
    tags.push(tag);
    if (tags.length > MAX_TAGS_PER_CATEGORY) tags.shift();
    saveLibrary(lib);
  }
}

import pages from './publicPages.json';

/** Send Chinese readers to the Chinese URL when a page has one. */
export function localizePath(path, language) {
  const zhPath = '/zh' + path;
  return language === 'zh' && pages[zhPath] ? zhPath : path;
}

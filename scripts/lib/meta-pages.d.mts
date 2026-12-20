// Types for meta-pages.mjs (imported by vite.config.ts).
export interface MetaPage {
  path: string
  lang: string
  ogLocale: string
  title: string
  description: string
  image: string
  imageAlt: string
  robots?: string
}
export declare const SITE: string
export declare const META_PAGES: Record<'et' | 'en' | 'ru' | 'w' | 'c', MetaPage>
export declare function metaBlock(page: MetaPage): string
export declare function pageHtml(indexHtml: string, page: MetaPage): string

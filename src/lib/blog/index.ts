import generatedArticles from '../../generated/blog-articles.json';
import type { BlogArticle } from './markdown';

export const articles = (generatedArticles as BlogArticle[])
  .filter(article => article.published)
  .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

export function getArticle(slug: string): BlogArticle | undefined {
  return articles.find(article => article.slug === slug);
}

export function getRelatedArticles(article: BlogArticle, limit = 3): BlogArticle[] {
  return articles
    .filter(candidate => candidate.slug !== article.slug)
    .sort((a, b) => {
      const aSharedTags = a.tags.filter(tag => article.tags.includes(tag)).length;
      const bSharedTags = b.tags.filter(tag => article.tags.includes(tag)).length;
      return bSharedTags - aSharedTags || Date.parse(b.date) - Date.parse(a.date);
    })
    .slice(0, limit);
}

export type { BlogArticle } from './markdown';

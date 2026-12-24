import React from 'react';
import { Helmet } from 'react-helmet-async';

// FAQPage structured data built only from the FAQ items visibly rendered on the page.
export function faqPageData(questions, lang) {
  const key = lang === 'zh' ? 'zh' : 'en';
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: key === 'zh' ? 'zh-Hans' : 'en',
    mainEntity: questions.map(q => ({
      '@type': 'Question',
      name: q[key][0],
      acceptedAnswer: { '@type': 'Answer', text: q[key][1] },
    })),
  };
}

export default function FaqJsonLd({ questions, lang }) {
  if (!questions || questions.length === 0) return null;
  const json = JSON.stringify(faqPageData(questions, lang)).replace(/</g, '\\u003c');
  return <Helmet><script data-rh="true" type="application/ld+json">{json}</script></Helmet>;
}

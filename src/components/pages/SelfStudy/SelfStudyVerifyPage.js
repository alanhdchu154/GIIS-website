import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import SelfStudyShell from './SelfStudyShell';
import { Verify } from './Learning';

export default function SelfStudyVerifyPage({ language, toggleLanguage }) {
  const lang = language === 'zh' ? 'zh' : 'en';
  const t = (en, zh) => (lang === 'en' ? en : zh);
  const { code } = useParams();

  return (
    <SelfStudyShell language={lang} toggleLanguage={toggleLanguage}>
      <Helmet>
        <title>
          {lang === 'en'
            ? 'GIIS Learning · Verify Non-Credit Completion Receipt'
            : 'GIIS Learning · 查验非学分结业证明'}
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Verify id={code || ''} t={t} />
      <div className="narrow" style={{ marginTop: 18, textAlign: 'center' }}>
        <Link className="text" to="/self-study/algebra">
          {t('Learn more about GIIS non-credit self-study', '了解 GIIS 非学分自学单元')}
        </Link>
      </div>
    </SelfStudyShell>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import './study.css';

export default function SelfStudyShell({
  language,
  toggleLanguage,
  nav = null,
  children,
}) {
  const lang = language === 'zh' ? 'zh' : 'en';
  const t = (en, zh) => (lang === 'en' ? en : zh);

  return (
    <div className="giis-self-study">
      <header>
        <div className="wrap top">
          <Link className="brand" to="/">
            <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
              <path fill="#2b3d6d" d="M2 7Q10 6 17 11V31Q10 26 2 27ZM34 7Q26 6 19 11V31Q26 26 34 27Z" />
              <path fill="#d5a836" d="M10 2Q18 3 22 6L18 9L10 5Z" />
            </svg>
            <strong>GIIS</strong> Learning
          </Link>
          {nav}
          <button
            type="button"
            className="lang"
            data-testid="language"
            onClick={toggleLanguage}
          >
            {t('中文', 'English')}
          </button>
        </div>
      </header>
      <div className="ss-scope-strip">
        {t(
          'Non-credit, non-accredited automated self-study  ·  No school enrollment, transcript, or diploma',
          '非学分、非认证自动化自学单元  ·  不办理入学，不含成绩单或文凭'
        )}
      </div>
      <div className="ss-main wrap">{children}</div>
      <footer className="wrap">
        <span>GIIS Learning · {t('Non-Credit Self-Study', '非学分自学')}</span>
        <span>
          {t(
            'Progress is stored securely for your active access window. Use email recovery to switch devices.',
            '学习进度安全保存于有效学习期内，可通过邮箱链接跨设备接续。'
          )}
        </span>
      </footer>
    </div>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import dashboardScreen from '../../../../img/Hero/dashboard-screen.jpg';

/**
 * Homepage hero — leads with GIIS's signature misconception-driven diagnostic wedge
 * alongside our Florida-registered 100% online US high school diploma identity.
 *
 * Two-column on desktop:
 *   LEFT  — eyebrow + bilingual misconception headline + sub + diagnostic & school CTAs
 *   RIGHT — real Learn Portal dashboard screenshot (browser-chrome framed)
 *
 * Below: a single-row trust strip (Florida-registered · 24-credit diploma · family-reported outcomes · parent visibility).
 */
function HeroSection({ language }) {
  const isEn = language === 'en';
  const algebraHref = isEn ? '/try/algebra/?src=home#try-en' : '/try/algebra/?src=home#try-zh';

  return (
    <section className="giis-hero" style={{
      background: 'linear-gradient(160deg, #081122 0%, #0f1d38 52%, #182e59 100%)',
      color: '#f1f5f9',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      paddingTop: '36px',
      paddingBottom: '0',
      position: 'relative',
      overflow: 'hidden',
    }}>
      <div style={{
        maxWidth: '1180px', margin: '0 auto',
        padding: '0 6%',
        display: 'grid',
        gridTemplateColumns: 'minmax(320px, 1.08fr) minmax(400px, 1fr)',
        gap: '52px',
        alignItems: 'center',
        position: 'relative',
        zIndex: 1,
      }}
        className="giis-hero-grid"
      >
        {/* ── LEFT: copy ── */}
        <div>
          <p style={{
            color: '#38bdf8',
            fontSize: '12px',
            fontWeight: 700,
            letterSpacing: '2px',
            textTransform: 'uppercase',
            margin: '0 0 16px',
          }}>
            {isEn
              ? 'Florida-Registered Online Private High School · Misconception-Driven Learning'
              : 'Florida 注册线上私立高中 · 错因驱动学习'}
          </p>

          <h1 style={{
            fontSize: 'clamp(30px, 3.6vw, 46px)',
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: '-0.015em',
            color: '#ffffff',
            margin: '0 0 18px',
          }}>
            {isEn ? (
              <>We don&apos;t just mark answers wrong — we show you <span style={{ color: '#e0b03b' }}>why you missed them.</span></>
            ) : (
              <>我们不只改对错——直接指出<span style={{ color: '#e0b03b' }}>你为什么错。</span></>
            )}
          </h1>

          <p style={{
            fontSize: 'clamp(15px, 1.45vw, 17.5px)',
            color: 'rgba(241,245,249,0.84)',
            lineHeight: 1.65,
            margin: '0 0 20px',
            maxWidth: '560px',
          }}>
            {isEn
              ? 'Free 3-minute diagnostics pinpoint the exact reasoning step that broke. Backed by a Florida-registered private online high school with a 24-credit US diploma path, 820 free video lessons, transcript records, and parent progress visibility.'
              : '免费 3 分钟错因诊断，直接定位卡住的推理步骤。由 Florida 注册线上私立高中打造，提供 24 学分美国高中文凭路径、820 堂免费公开课、成绩记录与家长进度可视化。'}
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
            <a href={algebraHref} referrerPolicy="no-referrer" style={ctaPrimary} className="giis-hero-cta-primary">
              {isEn ? 'Free 3-Min Algebra Check →' : '免费 3 分钟代数诊断 →'}
            </a>
            <a href="/try/microwave-sparks/?src=home" referrerPolicy="no-referrer" style={ctaScience}>
              {isEn ? 'Try 3-Question Science Check' : '3 题科学错因体验'}
            </a>
            <Link to="/lessons" style={ctaSecondary}>
              {isEn ? 'Browse 820 Free Lessons' : '浏览 820 堂免费公开课'}
            </Link>
          </div>
          <p style={{ fontSize: '13px', color: 'rgba(241,245,249,0.68)', lineHeight: 1.5, margin: '0 0 12px' }}>
            {isEn
              ? 'No account required for diagnostics. Ready for full-time or credit-transfer enrollment? Talk to the school before you apply — no payment until review.'
              : '免费错因诊断无需注册。准备规划全职或转学分入学？申请前可先与学校确认路径，招生审核完成前不会收取学费。'}
          </p>
          <p style={{ fontSize: '13.5px', color: 'rgba(241,245,249,0.6)', margin: '0 0 14px', lineHeight: 1.8 }}>
            <Link to="/consultation" style={{ color: '#f6d57a', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}>
              {isEn ? 'Request a Free Consultation' : '提交免费咨询请求'}
            </Link>
            <span style={{ margin: '0 8px' }}>·</span>
            <Link to="/apply" style={{ color: 'rgba(241,245,249,0.82)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
              {isEn ? 'Start Your Application' : '开始申请'}
            </Link>
            <span style={{ margin: '0 8px' }}>·</span>
            <a href="#demo" style={{ color: 'rgba(241,245,249,0.82)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
              {isEn ? 'Watch a sample lesson' : '试看一节课'}
            </a>
            <span style={{ margin: '0 8px' }}>·</span>
            <Link to="/trust-center" style={{ color: 'rgba(241,245,249,0.82)', textDecoration: 'underline', textUnderlineOffset: '3px' }}>
              {isEn ? 'Open Trust Center' : '打开信任中心'}
            </Link>
          </p>
          <p style={{ fontSize: '13px', color: 'rgba(241,245,249,0.52)', margin: '0 0 22px' }}>
            {isEn ? (
              <>Already enrolled?{' '}
                <Link to="/login" style={{ color: 'rgba(241,245,249,0.78)', textDecoration: 'underline', textUnderlineOffset: '2px' }}>Sign in →</Link>
              </>
            ) : (
              <>已登记？{' '}
                <Link to="/login" style={{ color: 'rgba(241,245,249,0.78)', textDecoration: 'underline', textUnderlineOffset: '2px' }}>登入 →</Link>
              </>
            )}
          </p>

          {/* Multi-tier pricing — entry plan plus higher-touch advising options */}
          <p style={{
            fontSize: '14px',
            color: 'rgba(241,245,249,0.88)',
            margin: 0,
            display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap',
          }}>
            <span style={{
              background: '#e0b03b',
              color: '#081122',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '10px',
              fontWeight: 800,
              letterSpacing: '1px',
              textTransform: 'uppercase',
            }}>
              {isEn ? 'From' : '起'}
            </span>
            <span>
              <span style={{ color: '#e0b03b', fontWeight: 800, fontSize: '18px' }}>$49</span>
              <span style={{ color: 'rgba(241,245,249,0.62)' }}>{isEn ? ' / month · ' : ' / 月 · '}</span>
              <span style={{ color: 'rgba(241,245,249,0.7)' }}>{isEn ? 'guided plans available' : '可升级顾问方案'}</span>
            </span>
          </p>
          <p style={{
            fontSize: '12px',
            color: 'rgba(241,245,249,0.56)',
            margin: '6px 0 0',
          }}>
            {isEn
              ? 'Self-paced, guided, and college-pathway support options'
              : '自主学习、顾问指导、升学路径三种支持层级'}
          </p>
        </div>

        {/* ── RIGHT: real product screenshot ── */}
        <div style={{
          position: 'relative',
          transform: 'perspective(1400px) rotateY(-4deg) rotateX(2deg)',
        }}>
          <img
            src={dashboardScreen}
            alt={isEn ? 'GIIS Student Portal — track credits, GPA, and total-credit progress' : 'GIIS 学生平台 — 追踪学分、GPA 与总学分进度'}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              borderRadius: '14px',
              boxShadow: '0 28px 60px -12px rgba(0, 0, 0, 0.58), 0 12px 26px -8px rgba(0, 0, 0, 0.38)',
              border: '1px solid rgba(56,189,248,0.18)',
              position: 'relative',
            }}
          />
          {/* floating "live" badge — subtle hint that this is a real screenshot */}
          <div style={{
            position: 'absolute',
            top: '14px', left: '14px',
            background: 'rgba(46, 125, 50, 0.95)',
            color: '#fff',
            fontSize: '10px',
            fontWeight: 700,
            letterSpacing: '1.5px',
            padding: '4px 10px',
            borderRadius: '4px',
            display: 'flex', alignItems: 'center', gap: '6px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          }}>
            <span style={{
              display: 'inline-block', width: '6px', height: '6px',
              borderRadius: '50%', background: '#a5d6a7',
              boxShadow: '0 0 0 0 rgba(165,214,167,0.7)',
              animation: 'giis-pulse 2s infinite',
            }} />
            {isEn ? 'LIVE PRODUCT' : '真实产品'}
          </div>
        </div>
      </div>

      {/* ── TRUST STRIP ── */}
      <div style={{
        marginTop: '64px',
        background: 'rgba(8,17,34,0.65)',
        borderTop: '1px solid rgba(56,189,248,0.14)',
        padding: '24px 6%',
      }}>
        <div style={{
          maxWidth: '1180px', margin: '0 auto',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          gap: '32px', flexWrap: 'wrap',
        }}>
          <div style={trustBlock}>
            <svg className="giis-trust-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e0b03b" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M3 21h18"/><path d="M5 21V10"/><path d="M9.5 21V10"/><path d="M14.5 21V10"/><path d="M19 21V10"/><path d="M3 10h18"/><path d="M12 3 21 7.5H3z"/></svg>
            <div>
              <p style={trustLabel}>{isEn ? 'Florida Statute 1002.42' : 'Florida 法规 1002.42'}</p>
              <p style={trustValue}>{isEn ? 'Registered private school' : '注册私立学校'}</p>
            </div>
          </div>

          <div style={trustBlock}>
            <svg className="giis-trust-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e0b03b" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
            <div>
              <p style={trustLabel}>{isEn ? 'Weekly parent reports' : '每周家长报告'}</p>
              <p style={trustValue}>{isEn ? 'Progress visibility after enrollment' : '入学后持续看见进度'}</p>
            </div>
          </div>

          <div style={trustBlock}>
            <svg className="giis-trust-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e0b03b" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M22 10 12 5 2 10l10 5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 10v6"/></svg>
            <div>
              <p style={trustLabel}>{isEn ? 'Family-reported outcomes' : '家庭回报成果'}</p>
              <p style={trustValue}>
                {isEn
                  ? 'Reported offers include UC Santa Barbara, The Ohio State University, UC Davis, Syracuse University, and New Jersey Institute of Technology'
                  : '家庭回报成果包括 UC Santa Barbara、The Ohio State University、UC Davis、Syracuse University 与 New Jersey Institute of Technology'}
              </p>
            </div>
          </div>

          <div style={trustBlock}>
            <svg className="giis-trust-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e0b03b" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M8 21h11a2 2 0 0 0 2-2v-2h-4"/><path d="M17 17V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v3h4"/><path d="M7 8v11a2 2 0 0 1-4 0V8z"/><path d="M10 8h4"/><path d="M10 12h4"/></svg>
            <div>
              <p style={trustLabel}>{isEn ? '24-credit diploma' : '24 学分文凭'}</p>
              <p style={trustValue}>{isEn ? 'Same as US private HS' : '与美国私立高中同标准'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* keyframes + responsive — inlined to keep this self-contained */}
      <style>{`
        @keyframes giis-pulse {
          0%   { box-shadow: 0 0 0 0 rgba(165,214,167,0.7); }
          70%  { box-shadow: 0 0 0 8px rgba(165,214,167,0); }
          100% { box-shadow: 0 0 0 0 rgba(165,214,167,0); }
        }
        /* Bleed the navy hero edge-to-edge past the Bootstrap container-fluid gutter */
        .giis-hero {
          margin-left: calc(-0.5 * var(--bs-gutter-x, 1.5rem));
          margin-right: calc(-0.5 * var(--bs-gutter-x, 1.5rem));
        }
        .giis-hero-cta-primary {
          text-align: center;
          white-space: nowrap;
        }
        .giis-trust-icon {
          flex: 0 0 24px;
          display: block;
        }
        @media (max-width: 420px) {
          .giis-hero-cta-primary {
            padding: 12px 16px !important;
            font-size: 15px;
          }
        }
        @media (max-width: 880px) {
          .giis-hero-grid {
            grid-template-columns: 1fr !important;
            gap: 36px !important;
            text-align: left;
          }
          .giis-hero-grid > div:last-child {
            transform: none !important;
          }
        }
      `}</style>
    </section>
  );
}

const ctaPrimary = {
  padding: '12px 22px',
  borderRadius: '10px',
  background: '#e0b03b',
  color: '#081122',
  fontWeight: 800,
  fontSize: '15px',
  textDecoration: 'none',
  letterSpacing: '0.2px',
  boxShadow: '0 8px 22px -4px rgba(224,176,59,0.45)',
  transition: 'transform 0.15s, box-shadow 0.15s',
  display: 'inline-block',
};
const ctaScience = {
  padding: '12px 18px',
  borderRadius: '10px',
  background: 'rgba(56,189,248,0.12)',
  border: '1.5px solid #38bdf8',
  color: '#e0f2fe',
  fontWeight: 700,
  fontSize: '15px',
  textDecoration: 'none',
  letterSpacing: '0.2px',
  display: 'inline-block',
};
const ctaSecondary = {
  padding: '12px 18px',
  borderRadius: '10px',
  background: 'transparent',
  border: '1.5px solid rgba(241,245,249,0.32)',
  color: '#f1f5f9',
  fontWeight: 700,
  fontSize: '15px',
  textDecoration: 'none',
  letterSpacing: '0.2px',
  display: 'inline-block',
};
const trustBlock = {
  display: 'flex', alignItems: 'center', gap: '14px',
  flex: '1 1 200px', minWidth: '200px',
};
const trustLabel = {
  margin: 0,
  fontSize: '12px',
  fontWeight: 700,
  color: '#e0b03b',
  letterSpacing: '1px',
  textTransform: 'uppercase',
};
const trustValue = {
  margin: '2px 0 0',
  fontSize: '13px',
  color: 'rgba(241,245,249,0.78)',
  lineHeight: 1.4,
};

export default HeroSection;

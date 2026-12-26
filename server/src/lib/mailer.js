/**
 * Resend email helper.
 * All outbound email goes through this module.
 * If RESEND_EMAIL_API_KEY / RESEND_API_KEY is missing, emails are skipped with a warning.
 */
const { Resend } = require('resend');

const RESEND_KEY = process.env.RESEND_EMAIL_API_KEY || process.env.RESEND_API_KEY;

const resend = RESEND_KEY
  ? new Resend(RESEND_KEY)
  : null;

// NOTE: the FROM address domain must be VERIFIED in Resend. Only the
// `updates.genesisideas.school` subdomain is verified; the root
// `genesisideas.school` is NOT, so sending from `@genesisideas.school` returns
// 403 "domain not verified". Default to the verified subdomain; override via
// RESEND_FROM_EMAIL once the root domain is also verified.
const FROM = process.env.RESEND_FROM_EMAIL || 'GIIS Admissions <admissions@updates.genesisideas.school>';
const ADMIN_EMAIL = 'alanhdchu@genesisideas.school';
const ADMISSIONS_EMAIL = 'admissions@genesisideas.school';
const FALLBACK_PARENT_EMAIL = 'admin@genesisideas.school';
const DEFAULT_PRINCIPAL_EMAIL = 'shiyu.zhang@genesisideas.school';
const SITE = process.env.CORS_ORIGIN?.split(',')[0]?.trim() || 'https://genesisideas.school';

// Confirmed-application alerts always land in ADMIN_EMAIL and CC the President
// & Principal so transfer/credit judgment reaches academic leadership at the
// start of review. PRINCIPAL_EMAIL is read at call time so operators can swap
// recipients via env without a code deploy; an empty/duplicate value quietly
// falls back to admin-only to prevent double-sending.
function applicationAlertRecipients() {
  const principal = String(process.env.PRINCIPAL_EMAIL ?? DEFAULT_PRINCIPAL_EMAIL).trim();
  if (!principal || principal.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
    return { to: ADMIN_EMAIL };
  }
  return { to: ADMIN_EMAIL, cc: principal };
}

async function send({ to, cc, replyTo, subject, html, text, attachments }) {
  if (!resend) {
    console.warn(`[mailer] RESEND_EMAIL_API_KEY / RESEND_API_KEY not set — skipping email to ${to}: ${subject}`);
    return { ok: false, skipped: true, reason: 'resend_api_key_missing' };
  }
  try {
    const payload = { from: FROM, to, subject, html, text };
    if (cc) payload.cc = cc;
    if (replyTo) payload.replyTo = replyTo;
    if (attachments) payload.attachments = attachments;
    const result = await resend.emails.send(payload);
    if (result?.error) {
      const message = result.error.message || JSON.stringify(result.error);
      console.error(`[mailer] Resend rejected "${subject}" to ${to}:`, message);
      return { ok: false, skipped: false, error: message, provider: result };
    }
    return {
      ok: true,
      id: result?.data?.id || result?.id || null,
      provider: result,
    };
  } catch (err) {
    console.error(`[mailer] Failed to send "${subject}" to ${to}:`, err.message);
    return { ok: false, skipped: false, error: err.message };
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function normalizeCommunicationLanguage(value, preferredLanguage = 'en') {
  if (['en', 'zh', 'bilingual'].includes(value)) return value;
  return preferredLanguage === 'zh' ? 'zh' : 'en';
}

// ── Templates ──────────────────────────────────────────────────────────────

function buildApplicationInterestConfirmation({
  parentName,
  studentName,
  preferredLanguage,
  communicationLanguage,
  confirmationUrl,
  expiresHours = 72,
  statusUrl = null,
}) {
  const language = normalizeCommunicationLanguage(communicationLanguage, preferredLanguage);
  const safeParentName = escapeHtml(parentName);
  const safeStudentName = escapeHtml(studentName);
  const safeUrl = escapeHtml(confirmationUrl);
  const safeStatusUrl = statusUrl ? escapeHtml(statusUrl) : null;
  const statusLinkEn = safeStatusUrl
    ? `<p style="font-size:13px;color:#5c6578;margin-top:16px">You can also <a href="${safeStatusUrl}" style="color:#2b3d6d">check your application status</a> at any time using the link in this email.</p>`
    : '';
  const statusLinkZh = safeStatusUrl
    ? `<p style="font-size:13px;color:#5c6578;margin-top:16px">您也可以随时通过此邮件中的链接<a href="${safeStatusUrl}" style="color:#2b3d6d">查看申请进度</a>。</p>`
    : '';
  const statusTextEn = statusUrl ? `\n\nCheck application status anytime: ${statusUrl}` : '';
  const statusTextZh = statusUrl ? `\n\n随时查看申请进度：${statusUrl}` : '';
  const english = {
    heading: 'Confirm and continue application',
    greeting: `Dear ${safeParentName},`,
    intro: `We received the application for <strong>${safeStudentName}</strong>. Please confirm that you would like the GIIS admissions team to continue the review.`,
    boundary: 'Confirmation does not create a fee or guarantee admission, transfer credit, grade placement, or a graduation date.',
    expiry: `This link expires in ${expiresHours} hours. If you did not submit an application, you can ignore this email.`,
    statusBlock: statusLinkEn,
    fallback: 'If the button does not work, open this link:',
    text: `Dear ${parentName},\n\nWe received the application for ${studentName}. Confirm that you would like GIIS to continue the review:\n${confirmationUrl}\n\nConfirmation does not guarantee admission, transfer credit, grade placement, or a graduation date. This link expires in ${expiresHours} hours.${statusTextEn}`,
  };
  const chinese = {
    heading: '确认继续申请',
    greeting: `${safeParentName} 家长，您好：`,
    intro: `我们已收到 <strong>${safeStudentName}</strong> 的入学申请。请确认您希望 GIIS 招生团队继续审核。`,
    boundary: '确认申请不会产生费用，也不代表学分、年级安排、毕业日期或录取结果已经获得批准。',
    expiry: `此链接将在 ${expiresHours} 小时后失效。若您没有提交申请，可以忽略此邮件。`,
    statusBlock: statusLinkZh,
    fallback: '如果按钮无法打开，请复制此链接：',
    text: `${parentName} 家长，您好：\n\n我们已收到 ${studentName} 的入学申请。请确认继续申请：\n${confirmationUrl}\n\n确认不代表录取、转学分、年级安排或毕业日期已经获得批准。链接将在 ${expiresHours} 小时后失效。${statusTextZh}`,
  };
  const sections = language === 'bilingual' ? [english, chinese] : [language === 'zh' ? chinese : english];
  const subject = language === 'bilingual'
    ? 'Confirm your GIIS application / 请确认继续 GIIS 入学申请'
    : language === 'zh' ? '请确认继续 GIIS 入学申请' : 'Confirm your GIIS application interest';
  const sectionHtml = sections.map((section, index) => `
    ${index ? '<hr style="border:none;border-top:1px solid #e8ecf5;margin:28px 0">' : ''}
    <p>${section.greeting}</p>
    <p>${section.intro}</p>
    <p style="margin:24px 0"><a href="${safeUrl}" style="background:#2b3d6d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:800;display:inline-block">${section.heading}</a></p>
    <p style="font-size:13px;color:#5c6578">${section.boundary}</p>
    <p style="font-size:13px;color:#5c6578">${section.expiry}</p>
    ${section.statusBlock || ''}
    <p style="font-size:12px;color:#9aa0ad;margin-top:24px">${section.fallback}<br><a href="${safeUrl}" style="color:#2b3d6d">${safeUrl}</a></p>
  `).join('');

  return {
    subject,
    html: `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:28px 32px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px">Genesis of Ideas International School</p>
    <h1 style="color:#fff;font-size:24px;font-weight:800;margin:0">${sections.map((section) => section.heading).join(' / ')}</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:28px 32px;border-radius:0 0 12px 12px">
    ${sectionHtml}
  </div>
</div>
    `.trim(),
    text: sections.map((section) => section.text).join('\n\n---\n\n'),
  };
}

async function sendApplicationInterestConfirmation(details) {
  const content = buildApplicationInterestConfirmation(details);
  return send({
    to: details.parentEmail,
    replyTo: ADMISSIONS_EMAIL,
    ...content,
  });
}

/**
 * Notify Alan when a new application arrives.
 */
function buildNewApplicationAlert({
  studentName,
  gradeLevel,
  parentName,
  parentEmail,
  currentSchool,
  targetUniversities,
  preferredLanguage,
  communicationLanguage,
  applicantType,
  previousCredits,
  transcriptAvailable,
  graduationTiming,
  currentEnrollmentStatus,
  priorSchoolsJson,
  recordsSituation,
  recordsHelpNeeded,
  transcriptExpectedTiming,
  graduationTargetDate,
  parentRelationship,
  contactPreference,
  mainConcern,
}) {
  const isTransfer = applicantType === 'transfer';
  const subject = isTransfer
    ? `[Transfer] New GIIS Application — ${studentName} (${gradeLevel})`
    : `New GIIS Application — ${studentName} (${gradeLevel})`;
  const adminUrl = `${SITE}/admin/applications`;
  const typeLabel = isTransfer ? 'Transfer student' : 'New student';
  let priorSchools = [];
  try {
    const parsed = JSON.parse(priorSchoolsJson || '[]');
    if (Array.isArray(parsed)) priorSchools = parsed.filter((row) => row?.schoolName).slice(0, 5);
  } catch {}
  const schoolHistory = priorSchools
    .map((row) => `${row.schoolName}${row.attendancePeriod ? ` (${row.attendancePeriod})` : ''}`)
    .join('; ');
  const rows = [
    ['Student', `<strong>${escapeHtml(studentName)}</strong> · ${escapeHtml(gradeLevel)}`],
    ['Applicant type', `<strong>${escapeHtml(typeLabel)}</strong>`],
    ['Parent', `${escapeHtml(parentName)} · <a href="mailto:${escapeHtml(parentEmail)}">${escapeHtml(parentEmail)}</a>`],
    ...(currentSchool ? [['Current school', escapeHtml(currentSchool)]] : []),
    ...(targetUniversities ? [['Target unis', escapeHtml(targetUniversities)]] : []),
    ['Instruction language', preferredLanguage === 'zh' ? 'Chinese' : 'English'],
    ['Family communication', normalizeCommunicationLanguage(communicationLanguage, preferredLanguage) === 'bilingual'
      ? 'Bilingual (English / Chinese)'
      : normalizeCommunicationLanguage(communicationLanguage, preferredLanguage) === 'zh' ? 'Chinese' : 'English'],
    ...(isTransfer ? [
      ['Current status', escapeHtml(currentEnrollmentStatus || 'Not provided')],
      ['School history', escapeHtml(schoolHistory || currentSchool || 'Not provided')],
      ['Previous credits', escapeHtml(previousCredits || 'Not provided')],
      ['Transcript', escapeHtml(transcriptAvailable || 'Not provided')],
      ['Records situation', escapeHtml(recordsSituation || 'Not provided')],
      ['Records help', escapeHtml(recordsHelpNeeded || 'Not provided')],
      ['Records ETA', escapeHtml(transcriptExpectedTiming || 'Not provided')],
      ['Graduation timing', escapeHtml(graduationTiming || 'Not provided')],
      ...(graduationTargetDate ? [['Family target date', escapeHtml(graduationTargetDate)]] : []),
      ['Contact', escapeHtml(`${parentRelationship || 'Not provided'} · ${contactPreference || 'Not provided'}`)],
    ] : []),
    ['Main concern', escapeHtml(mainConcern || 'Not provided')],
  ];
  const textRows = [
    `New application: ${studentName} (${gradeLevel})`,
    `Applicant type: ${typeLabel}`,
    `Parent: ${parentName} <${parentEmail}>`,
    currentSchool ? `Current school: ${currentSchool}` : '',
    targetUniversities ? `Target universities: ${targetUniversities}` : '',
    `Instruction language: ${preferredLanguage === 'zh' ? 'Chinese' : 'English'}`,
    `Family communication: ${normalizeCommunicationLanguage(communicationLanguage, preferredLanguage) === 'bilingual'
      ? 'Bilingual (English / Chinese)'
      : normalizeCommunicationLanguage(communicationLanguage, preferredLanguage) === 'zh' ? 'Chinese' : 'English'}`,
    isTransfer ? `Previous credits: ${previousCredits || 'Not provided'}` : '',
    isTransfer ? `Current status: ${currentEnrollmentStatus || 'Not provided'}` : '',
    isTransfer ? `School history: ${schoolHistory || currentSchool || 'Not provided'}` : '',
    isTransfer ? `Transcript: ${transcriptAvailable || 'Not provided'}` : '',
    isTransfer ? `Records situation: ${recordsSituation || 'Not provided'}` : '',
    isTransfer ? `Records help: ${recordsHelpNeeded || 'Not provided'}` : '',
    isTransfer ? `Records ETA: ${transcriptExpectedTiming || 'Not provided'}` : '',
    isTransfer ? `Graduation timing: ${graduationTiming || 'Not provided'}` : '',
    isTransfer && graduationTargetDate ? `Family target date: ${graduationTargetDate}` : '',
    isTransfer ? `Contact: ${parentRelationship || 'Not provided'} · ${contactPreference || 'Not provided'}` : '',
    `Main concern: ${mainConcern || 'Not provided'}`,
    `Review: ${adminUrl}`,
  ].filter(Boolean);

  return {
    subject,
    replyTo: parentEmail,
    html: `
<p>A new application has been submitted.</p>
<table style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
  ${rows.map(([label, value]) => `<tr><td style="padding:6px 16px 6px 0;color:#888;white-space:nowrap">${label}</td><td style="padding:6px 0">${value}</td></tr>`).join('\n  ')}
</table>
<p style="margin-top:20px"><a href="${adminUrl}" style="background:#2b3d6d;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:700">Review in Admin →</a></p>
    `.trim(),
    text: textRows.join('\n'),
  };
}

async function sendNewApplicationAlert(details) {
  const content = buildNewApplicationAlert(details);
  return send({
    ...applicationAlertRecipients(),
    ...content,
  });
}

/**
 * Welcome email sent to parent when admin creates their accounts.
 * Replaces the manual copy-paste step.
 */
function buildWelcomeEmail({
  parentEmail,
  studentName,
  tempPassword,
  loginUrl,
  studentCode,
  parentLoginEmail,
  parentPassword,
  studentLoginEmail,
  studentPassword,
  communicationLanguage,
}) {
  const language = normalizeCommunicationLanguage(communicationLanguage);
  const parentPortalEmail = parentLoginEmail || parentEmail;
  const parentPortalPassword = parentPassword || tempPassword;
  const bilingual = language === 'bilingual';
  const isZh = language === 'zh';
  const subject = bilingual
    ? 'Your GIIS accounts are ready — course setup pending / GIIS 帐号已建立 — 等待排课'
    : isZh ? 'GIIS 帐号已建立 — 等待排课' : 'Your GIIS accounts are ready — course setup pending';
  const heading = bilingual ? 'Account access is ready / 帐号已可使用' : isZh ? '帐号已可使用' : 'Account access is ready';
  const intro = bilingual
    ? `<p>Your child <strong>${escapeHtml(studentName)}</strong>'s parent and student accounts have been created. Course setup is still pending; account creation does not by itself mean that the student is enrolled in courses or ready to begin.</p><p>您孩子 <strong>${escapeHtml(studentName)}</strong> 的家长与学生帐号已经建立。排课仍在进行中；建立帐号本身不代表学生已完成选课或已经可以开始上课。</p>`
    : isZh
      ? `<p>您孩子 <strong>${escapeHtml(studentName)}</strong> 的家长与学生帐号已经建立。排课仍在进行中；建立帐号本身不代表学生已完成选课或已经可以开始上课。</p>`
      : `<p>Your child <strong>${escapeHtml(studentName)}</strong>'s parent and student accounts have been created. Course setup is still pending; account creation does not by itself mean that the student is enrolled in courses or ready to begin.</p>`;
  const label = (en, zh) => bilingual ? `${en} / ${zh}` : isZh ? zh : en;
  const activationNote = bilingual
    ? `You may verify that both logins work now. Please wait for GIIS to send the approved first-term courses, first due date, and reviewer before beginning coursework. If the dashboard is empty, that means course setup is still pending; contact admissions rather than adding courses yourself.<br>您现在可以确认两个帐号都能登入。请等待 GIIS 确认核准的第一学期课程、第一次作业日期与审核老师后再开始学习。如果页面暂时没有课程，表示排课尚未完成；请联系招生部门，不要自行加课。`
    : isZh
      ? `您现在可以确认两个帐号都能登入。请等待 GIIS 确认核准的第一学期课程、第一次作业日期与审核老师后再开始学习。如果页面暂时没有课程，表示排课尚未完成；请联系招生部门，不要自行加课。`
      : `You may verify that both logins work now. Please wait for GIIS to send the approved first-term courses, first due date, and reviewer before beginning coursework. If the dashboard is empty, that means course setup is still pending; contact admissions rather than adding courses yourself.`;
  const cta = label('Verify account access', '确认帐号登入');
  const textIntro = bilingual
    ? `Your GIIS accounts are ready; course setup is still pending. Account creation does not mean the student is enrolled in courses or ready to begin.\n\nGIIS 帐号已建立；排课仍在进行中。建立帐号不代表学生已完成选课或已经可以开始上课。`
    : isZh
      ? 'GIIS 帐号已建立；排课仍在进行中。建立帐号不代表学生已完成选课或已经可以开始上课。'
      : 'Your GIIS accounts are ready; course setup is still pending. Account creation does not mean the student is enrolled in courses or ready to begin.';
  return {
    subject,
    html: `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:28px 32px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px">Genesis of Ideas International School</p>
    <h1 style="color:#fff;font-size:24px;font-weight:800;margin:0">${heading}</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:28px 32px;border-radius:0 0 12px 12px">
    ${intro}

    <div style="background:#f4f6fa;border-radius:8px;padding:16px 20px;margin:20px 0;font-size:14px;line-height:2">
      <div><strong>${label('Login URL', '登入链接')}:</strong> <a href="${escapeHtml(loginUrl)}" style="color:#1a73e8">${escapeHtml(loginUrl)}</a></div>
      <div><strong>${label('Parent Portal email', '家长入口邮箱')}:</strong> ${escapeHtml(parentPortalEmail)}</div>
      <div><strong>${label('Parent temporary password', '家长临时密码')}:</strong> <code style="background:#e8ecf5;padding:2px 8px;border-radius:4px;font-weight:700">${escapeHtml(parentPortalPassword)}</code></div>
      ${studentLoginEmail ? `<div><strong>${label('Student Portal email', '学生入口邮箱')}:</strong> ${escapeHtml(studentLoginEmail)}</div>` : ''}
      ${studentPassword ? `<div><strong>${label('Student temporary password', '学生临时密码')}:</strong> <code style="background:#e8ecf5;padding:2px 8px;border-radius:4px;font-weight:700">${escapeHtml(studentPassword)}</code></div>` : ''}
      <div><strong>${label('Student code', '学生编号')}:</strong> ${escapeHtml(studentCode)}</div>
    </div>

    <p style="font-size:13px;color:#5c6578">${activationNote}</p>

    <p style="margin-top:24px"><a href="${escapeHtml(loginUrl)}" style="background:#d5a836;color:#1a1a2e;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:800;font-size:15px">${cta} →</a></p>

    <hr style="border:none;border-top:1px solid #e8ecf5;margin:28px 0">
    <p style="font-size:12px;color:#9aa0ad;margin:0">${label('Questions? Reply to this email or contact', '如有问题，请回复此邮件或联系')} <a href="mailto:admissions@genesisideas.school" style="color:#2b3d6d">admissions@genesisideas.school</a></p>
  </div>
</div>
    `.trim(),
    text: `${textIntro}\n\n${label('Login URL', '登入链接')}: ${loginUrl}\n${label('Parent Portal email', '家长入口邮箱')}: ${parentPortalEmail}\n${label('Parent temporary password', '家长临时密码')}: ${parentPortalPassword}${studentLoginEmail ? `\n${label('Student Portal email', '学生入口邮箱')}: ${studentLoginEmail}` : ''}${studentPassword ? `\n${label('Student temporary password', '学生临时密码')}: ${studentPassword}` : ''}\n${label('Student code', '学生编号')}: ${studentCode}\n\n${bilingual ? 'Please wait for GIIS to confirm the approved first-term courses, first due date, and reviewer before beginning coursework. If the dashboard is empty, course setup is still pending. / 请等待 GIIS 确认核准的第一学期课程、第一次作业日期与审核老师后再开始学习。若页面没有课程，表示排课仍在进行中。' : isZh ? '请等待 GIIS 确认核准的第一学期课程、第一次作业日期与审核老师后再开始学习。若页面没有课程，表示排课仍在进行中。' : 'Please wait for GIIS to confirm the approved first-term courses, first due date, and reviewer before beginning coursework. If the dashboard is empty, course setup is still pending.'}`,
  };
}

async function sendWelcomeEmail(details) {
  const content = buildWelcomeEmail(details);
  return send({
    to: details.parentEmail,
    replyTo: ADMISSIONS_EMAIL,
    ...content,
  });
}

/**
 * Rejection email with tailored reason text.
 */
async function sendRejectionEmail({ parentEmail, parentName, studentName, reason }) {
  const REASON_DETAILS = {
    grade_mismatch: 'We currently serve students in Grades 9–12 only.',
    capacity_full:  'We have reached our current enrollment limit.',
    language_needs: 'We are unable to adequately support the preferred instruction language at this time.',
    incomplete:     'The application was missing required information. You are welcome to resubmit.',
    other:          '',
  };
  const detail = REASON_DETAILS[reason] || '';
  const subject = `Your GIIS Application — Update`;
  await send({
    to: parentEmail,
    subject,
    html: `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:28px 32px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0">Genesis of Ideas International School</p>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:28px 32px;border-radius:0 0 12px 12px">
    <p>Dear ${parentName},</p>
    <p>Thank you for your interest in GIIS and for submitting an application on behalf of <strong>${studentName}</strong>.</p>
    <p>After careful review, we are unfortunately unable to move forward with this application at this time.${detail ? ` <em>${detail}</em>` : ''}</p>
    <p>We appreciate your consideration of GIIS and wish ${studentName} the very best in their academic journey.</p>
    <p>If you have questions or believe this decision was made in error, please reply to this email.</p>
    <p style="margin-top:24px">Warm regards,<br><strong>The GIIS Admissions Team</strong></p>
    <hr style="border:none;border-top:1px solid #e8ecf5;margin:24px 0">
    <p style="font-size:12px;color:#9aa0ad;margin:0"><a href="mailto:admissions@genesisideas.school" style="color:#2b3d6d">admissions@genesisideas.school</a> · genesisideas.school</p>
  </div>
</div>
    `.trim(),
    text: `Dear ${parentName},\n\nThank you for your interest in GIIS. After review, we are unable to move forward with the application for ${studentName} at this time.${detail ? '\n\n' + detail : ''}\n\nWarm regards,\nThe GIIS Admissions Team`,
  });
}

/**
 * Weekly progress digest sent to a parent.
 * Call once per parent; build the data before calling.
 */
async function sendWeeklyProgressEmail({ parentEmail, studentName, creditsEarned, gpa, inProgressCourses, completedCount, gradPercent, weeklyActivity = null, advisorNote = null, dashboardUrl }) {
  const subject = `${studentName}'s weekly progress — GIIS`;
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const courseList = inProgressCourses.length
    ? inProgressCourses.map(c => `<li style="margin-bottom:6px"><strong>${esc(c.name)}</strong> — ${c.completedModules}/${c.totalModules} modules</li>`).join('')
    : '<li style="color:#9aa0ad">No active courses.</li>';

  const activityBlock = weeklyActivity ? `
    <p style="font-size:11px;font-weight:700;color:#888;letter-spacing:1px;text-transform:uppercase;margin:0 0 10px">This Week</p>
    <div style="display:flex;gap:16px;margin-bottom:24px;flex-wrap:wrap">
      ${[
        ['Modules Done', weeklyActivity.modulesCompleted],
        ['Study Hours (est.)', weeklyActivity.estimatedStudyHours],
        ['Active Days', weeklyActivity.activeDays],
        ['Quiz Attempts', weeklyActivity.quizAttempts],
      ].map(([label, val]) => `
        <div style="flex:1;min-width:100px;background:#f8f5ec;border-radius:8px;padding:14px 16px;text-align:center">
          <p style="font-size:11px;font-weight:700;color:#8a6d1f;letter-spacing:1px;text-transform:uppercase;margin:0 0 4px">${label}</p>
          <p style="font-size:22px;font-weight:800;margin:0;color:#1a1a2e">${val}</p>
        </div>`).join('')}
    </div>` : '';

  const advisorBlock = advisorNote && advisorNote.summary ? `
    <div style="background:#f4f6fa;border-left:4px solid #d5a836;border-radius:0 8px 8px 0;padding:16px 18px;margin:0 0 24px">
      <p style="font-size:11px;font-weight:700;color:#888;letter-spacing:1px;text-transform:uppercase;margin:0 0 6px">From the Advisor</p>
      ${advisorNote.title ? `<p style="font-size:14px;font-weight:700;color:#1a1a2e;margin:0 0 6px">${esc(advisorNote.title)}</p>` : ''}
      <p style="font-size:14px;line-height:1.7;color:#3a3f4c;margin:0">${esc(advisorNote.summary)}</p>
    </div>` : '';

  return send({
    to: parentEmail,
    cc: ADMISSIONS_EMAIL,
    subject,
    html: `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:28px 32px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px">Weekly Update</p>
    <h1 style="color:#fff;font-size:22px;font-weight:800;margin:0">${studentName}'s progress</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:28px 32px;border-radius:0 0 12px 12px">

    <div style="display:flex;gap:16px;margin-bottom:24px;flex-wrap:wrap">
      ${[
        ['Credits Earned', `${creditsEarned} / 24`],
        ['GPA (UW)', gpa ?? '—'],
        ['Graduation', `${gradPercent}%`],
        ['Completed', `${completedCount} courses`],
      ].map(([label, val]) => `
        <div style="flex:1;min-width:100px;background:#f4f6fa;border-radius:8px;padding:14px 16px;text-align:center">
          <p style="font-size:11px;font-weight:700;color:#888;letter-spacing:1px;text-transform:uppercase;margin:0 0 4px">${label}</p>
          <p style="font-size:22px;font-weight:800;margin:0;color:#2b3d6d">${val}</p>
        </div>`).join('')}
    </div>

    ${activityBlock}

    ${advisorBlock}

    <p style="font-size:11px;font-weight:700;color:#888;letter-spacing:1px;text-transform:uppercase;margin:0 0 10px">Active Courses</p>
    <ul style="padding-left:20px;font-size:14px;line-height:1.8;margin:0 0 24px">${courseList}</ul>

    <a href="${dashboardUrl}" style="background:#2b3d6d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;display:inline-block">View full dashboard →</a>

    <hr style="border:none;border-top:1px solid #e8ecf5;margin:28px 0">
    <p style="font-size:12px;color:#9aa0ad;margin:0">Genesis of Ideas International School · <a href="mailto:admissions@genesisideas.school" style="color:#2b3d6d">admissions@genesisideas.school</a></p>
  </div>
</div>
    `.trim(),
    text: `${studentName}'s weekly progress\nCredits: ${creditsEarned}/24 · GPA: ${gpa ?? '—'} · Graduation: ${gradPercent}%${weeklyActivity ? `\nThis week: ${weeklyActivity.modulesCompleted} modules · ${weeklyActivity.estimatedStudyHours} study hours · ${weeklyActivity.activeDays} active days` : ''}${advisorNote && advisorNote.summary ? `\n\nFrom the advisor: ${advisorNote.summary}` : ''}\n\nView dashboard: ${dashboardUrl}`,
  });
}

async function sendPasswordResetEmail({ email, role, resetUrl, expiresMinutes = 60 }) {
  const subject = role === 'parent'
    ? 'Reset your GIIS Parent Portal password'
    : 'Reset your GIIS Student Portal password';
  const portalName = role === 'parent' ? 'Parent Portal' : 'Student Portal';
  return send({
    to: email,
    subject,
    html: `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:26px 30px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px">Genesis of Ideas International School</p>
    <h1 style="color:#fff;font-size:22px;font-weight:800;margin:0">Password reset</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:28px 30px;border-radius:0 0 12px 12px">
    <p>We received a request to reset the password for your GIIS ${portalName} account.</p>
    <p><a href="${resetUrl}" style="background:#2b3d6d;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700;display:inline-block">Reset password →</a></p>
    <p style="font-size:13px;color:#5c6578">This link expires in ${expiresMinutes} minutes. If you did not request this, you can ignore this email.</p>
    <p style="font-size:12px;color:#9aa0ad;margin-top:24px">If the button does not work, open this link: <br><a href="${resetUrl}" style="color:#2b3d6d">${resetUrl}</a></p>
  </div>
</div>
    `.trim(),
    text: `Reset your GIIS ${portalName} password:\n${resetUrl}\n\nThis link expires in ${expiresMinutes} minutes. If you did not request this, ignore this email.`,
  });
}

async function sendPrincipalAppointmentLetter({
  principalEmail = 'shiyu.zhang@genesisideas.school',
  cc = ADMIN_EMAIL,
  appointmentDate = 'May 19, 2026',
  effectiveDate = 'May 19, 2026',
} = {}) {
  const subject = 'Formal Letter of Appointment — President & Principal';
  const html = `
<div style="font-family:Georgia,'Times New Roman',serif;max-width:680px;margin:0 auto;color:#1a1d24;line-height:1.65">
  <div style="border-bottom:3px double #1a2d5a;padding:0 0 18px;margin:0 0 24px">
    <p style="font-family:Inter,Arial,sans-serif;color:#b8962e;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px">Genesis of Ideas International School</p>
    <h1 style="font-size:24px;color:#1a2d5a;margin:0">Formal Letter of Appointment</h1>
    <p style="font-family:Inter,Arial,sans-serif;font-size:12px;color:#5c6578;margin:6px 0 0">Florida-registered private school · Operating under Florida Statute 1002.42</p>
  </div>

  <p style="margin:0 0 18px"><strong>Date:</strong> ${appointmentDate}</p>
  <p style="margin:0 0 18px">Dear <strong>Shiyu Zhang, Ph.D.</strong>,</p>

  <p>
    On behalf of Genesis of Ideas International School, this letter formally confirms
    your appointment as <strong>President &amp; Principal</strong> of Genesis of Ideas
    International School, effective <strong>${effectiveDate}</strong>.
  </p>

  <p>
    In this role, you are authorized to provide academic and administrative leadership
    for the school, including oversight of academic standards, student records, graduation
    verification, school profile documentation, official transcript certification, and
    diploma issuance in accordance with the school's policies and Florida private school
    registration framework.
  </p>

  <p>
    You are further authorized to serve as the certifying school official for official
    academic records issued by Genesis of Ideas International School, including transcripts,
    school profile documents, diploma verification records, and related academic
    documentation used for college admissions, transfer review, and family records.
  </p>

  <p>
    Genesis of Ideas International School is grateful for your leadership and professional
    service. This appointment is issued for institutional recordkeeping and may be retained
    in the school's governance, accreditation-readiness, and academic documentation files.
  </p>

  <div style="margin:34px 0 24px">
    <p style="margin:0 0 28px">Sincerely,</p>
    <p style="margin:0;color:#1a2d5a;font-size:18px"><strong>Alan Hwader Chu</strong></p>
    <p style="font-family:Inter,Arial,sans-serif;font-size:13px;color:#5c6578;margin:2px 0 0">Founder &amp; Head of School<br>Genesis of Ideas International School</p>
  </div>

  <hr style="border:none;border-top:1px solid #e8ecf5;margin:26px 0">
  <p style="font-family:Inter,Arial,sans-serif;font-size:12px;color:#5c6578;margin:0">
    School address: 7901 4th St N STE 300, St. Petersburg, FL 33702<br>
    Website: <a href="https://genesisideas.school" style="color:#1a2d5a">https://genesisideas.school</a> · Email: <a href="mailto:admissions@genesisideas.school" style="color:#1a2d5a">admissions@genesisideas.school</a>
  </p>

  <div style="margin-top:24px;padding:14px 16px;background:#f8f9fc;border-left:4px solid #b8962e;font-family:Inter,Arial,sans-serif;font-size:13px;color:#333">
    <strong>中文摘要：</strong>本函正式确认章诗雨博士担任 Genesis of Ideas International School 的 President &amp; Principal，并授权其负责学校学术管理、学生记录、成绩单认证与文凭签发等职责。
  </div>
</div>
  `.trim();

  const text = [
    'Genesis of Ideas International School',
    'Formal Letter of Appointment',
    '',
    `Date: ${appointmentDate}`,
    '',
    'Dear Shiyu Zhang, Ph.D.,',
    '',
    `On behalf of Genesis of Ideas International School, this letter formally confirms your appointment as President & Principal of Genesis of Ideas International School, effective ${effectiveDate}.`,
    '',
    "In this role, you are authorized to provide academic and administrative leadership for the school, including oversight of academic standards, student records, graduation verification, school profile documentation, official transcript certification, and diploma issuance in accordance with the school's policies and Florida private school registration framework.",
    '',
    'You are further authorized to serve as the certifying school official for official academic records issued by Genesis of Ideas International School, including transcripts, school profile documents, diploma verification records, and related academic documentation used for college admissions, transfer review, and family records.',
    '',
    'Sincerely,',
    'Alan Hwader Chu',
    'Founder & Head of School',
    'Genesis of Ideas International School',
    '',
    '中文摘要：本函正式确认章诗雨博士担任 Genesis of Ideas International School 的 President & Principal，并授权其负责学校学术管理、学生记录、成绩单认证与文凭签发等职责。',
  ].join('\n');

  return send({ to: principalEmail, cc, subject, html, text });
}

async function sendGraduationIssuanceRequest({
  principalEmail = 'shiyu.zhang@genesisideas.school',
  cc = [ADMIN_EMAIL, ADMISSIONS_EMAIL],
  student,
} = {}) {
  if (!student) throw new Error('student is required');
  const subject = `Graduation Document Issuance Request — ${student.code} ${student.name}`;
  const html = `
<div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;color:#1a1d24;line-height:1.65">
  <div style="border-bottom:3px solid #1a2d5a;padding:0 0 16px;margin:0 0 22px">
    <p style="color:#b8962e;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px">Genesis of Ideas International School</p>
    <h1 style="font-size:22px;color:#1a2d5a;margin:0">Graduation Document Issuance Request</h1>
  </div>

  <p>Dear <strong>Shiyu Zhang, Ph.D.</strong>,</p>
  <p>
    Please review and prepare the official graduation document package for
    <strong>${student.name}</strong> (<strong>${student.code}</strong>).
    The package should include the student's official transcript and GIIS high school diploma,
    subject to final administrative review and school records policy.
  </p>

  <table style="border-collapse:collapse;width:100%;font-size:14px;margin:18px 0">
    ${[
      ['Student', `${student.name} (${student.code})`],
      ['Graduation date on record', student.graduationDate],
      ['Transcript date on record', student.transcriptDate],
      ['Credits completed', `${student.totalCredits} credits`],
      ['Transcript semesters', `${student.semesters} semesters`],
      ['G12 Spring coursework', `${student.g12SpringCourses} courses completed with module quizzes, midterm, and final exam records`],
      ['G12 Spring grade release', student.g12SpringReleaseDate],
    ].map(([label, value]) => `
      <tr>
        <td style="padding:8px 14px 8px 0;color:#5c6578;border-bottom:1px solid #e8ecf5;white-space:nowrap">${label}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e8ecf5"><strong>${value}</strong></td>
      </tr>
    `).join('')}
  </table>

  <p>
    Internal audit status: <strong>PASS</strong>. The transcript record has eight semesters,
    all semester rows contain grades and GPA values, total credits exceed the GIIS 24-credit
    graduation threshold, and current G12 Spring Learn Portal completion/exam data matches
    the transcript letter grades.
  </p>

  <p>
    Please confirm once the transcript and diploma have been prepared for issuance.
  </p>

  <p style="margin-top:26px">Sincerely,<br><strong>GIIS Academic Operations</strong></p>

  <hr style="border:none;border-top:1px solid #e8ecf5;margin:24px 0">
  <p style="font-size:12px;color:#5c6578;margin:0">
    Genesis of Ideas International School · Florida-registered private school · admissions@genesisideas.school
  </p>
</div>
  `.trim();

  const text = [
    'Genesis of Ideas International School',
    'Graduation Document Issuance Request',
    '',
    'Dear Shiyu Zhang, Ph.D.,',
    '',
    `Please review and prepare the official graduation document package for ${student.name} (${student.code}). The package should include the student's official transcript and GIIS high school diploma, subject to final administrative review and school records policy.`,
    '',
    `Graduation date on record: ${student.graduationDate}`,
    `Transcript date on record: ${student.transcriptDate}`,
    `Credits completed: ${student.totalCredits} credits`,
    `Transcript semesters: ${student.semesters}`,
    `G12 Spring coursework: ${student.g12SpringCourses} courses completed with module quizzes, midterm, and final exam records`,
    `G12 Spring grade release: ${student.g12SpringReleaseDate}`,
    '',
    'Internal audit status: PASS. The transcript record has eight semesters, all semester rows contain grades and GPA values, total credits exceed the GIIS 24-credit graduation threshold, and current G12 Spring Learn Portal completion/exam data matches the transcript letter grades.',
    '',
    'Please confirm once the transcript and diploma have been prepared for issuance.',
    '',
    'Sincerely,',
    'GIIS Academic Operations',
  ].join('\n');

  return send({ to: principalEmail, cc, subject, html, text });
}

async function sendGraduationDocumentPackage({
  principalEmail = 'shiyu.zhang@genesisideas.school',
  cc = ADMIN_EMAIL,
  student,
  transcriptPdf,
  diplomaPdf,
} = {}) {
  if (!student) throw new Error('student is required');
  if (!transcriptPdf || !diplomaPdf) throw new Error('transcriptPdf and diplomaPdf are required');

  const subject = `GIIS Official Transcript and Diploma — ${student.code} ${student.name}`;
  const html = `
<div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;color:#1a1d24;line-height:1.65">
  <p>Dear <strong>Shiyu Zhang, Ph.D.</strong>,</p>
  <p>
    Attached are the PDF transcript and diploma package for
    <strong>${student.name}</strong> (<strong>${student.code}</strong>) for your review and records.
  </p>
  <table style="border-collapse:collapse;width:100%;font-size:14px;margin:18px 0">
    ${[
      ['Student', `${student.name} (${student.code})`],
      ['Graduation date', student.graduationDate],
      ['Transcript date', student.transcriptDate],
      ['Credits completed', `${student.totalCredits} credits`],
      ['Audit status', 'PASS'],
    ].map(([label, value]) => `
      <tr>
        <td style="padding:8px 14px 8px 0;color:#5c6578;border-bottom:1px solid #e8ecf5;white-space:nowrap">${label}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e8ecf5"><strong>${value}</strong></td>
      </tr>
    `).join('')}
  </table>
  <p>
    The attached transcript uses the corrected credit values and current senior audit output.
    Letter grades were not changed during the latest credit correction.
  </p>
  <p>Sincerely,<br><strong>GIIS Academic Operations</strong></p>
</div>
  `.trim();

  const text = [
    `Dear Shiyu Zhang, Ph.D.,`,
    '',
    `Attached are the PDF transcript and diploma package for ${student.name} (${student.code}) for your review and records.`,
    '',
    `Graduation date: ${student.graduationDate}`,
    `Transcript date: ${student.transcriptDate}`,
    `Credits completed: ${student.totalCredits} credits`,
    'Audit status: PASS',
    '',
    'The attached transcript uses the corrected credit values and current senior audit output. Letter grades were not changed during the latest credit correction.',
    '',
    'Sincerely,',
    'GIIS Academic Operations',
  ].join('\n');

  return send({
    to: principalEmail,
    cc,
    subject,
    html,
    text,
    attachments: [
      {
        filename: transcriptPdf.filename,
        content: transcriptPdf.content,
      },
      {
        filename: diplomaPdf.filename,
        content: diplomaPdf.content,
      },
    ],
  });
}

function buildStatusLinkEmail({
  parentName,
  studentName,
  preferredLanguage,
  communicationLanguage,
  statusUrl,
}) {
  const language = normalizeCommunicationLanguage(communicationLanguage, preferredLanguage);
  const safeParentName = escapeHtml(parentName);
  const safeStudentName = escapeHtml(studentName);
  const safeStatusUrl = escapeHtml(statusUrl);

  const english = {
    subject: 'Your GIIS application status link',
    heading: 'Check your application status',
    greeting: `Dear ${safeParentName},`,
    intro: `You can check the current status of the application for <strong>${safeStudentName}</strong> at any time using the link below.`,
    note: 'This link is personal to your application. Do not share it publicly.',
    cta: 'View application status',
    fallback: 'If the button does not work, open this link:',
    text: `Dear ${parentName},\n\nYou can check the status of the application for ${studentName} here:\n${statusUrl}\n\nThis link is personal to your application. Do not share it publicly.`,
  };
  const chinese = {
    subject: '您的 GIIS 申请进度链接',
    heading: '查看申请进度',
    greeting: `${safeParentName} 家长，您好：`,
    intro: `您可以随时通过以下链接查看 <strong>${safeStudentName}</strong> 的申请进度。`,
    note: '此链接仅限您本人使用，请勿公开分享。',
    cta: '查看申请进度',
    fallback: '如果按钮无法打开，请复制此链接：',
    text: `${parentName} 家长，您好：\n\n点击以下链接查看 ${studentName} 的申请进度：\n${statusUrl}\n\n此链接仅限您本人使用，请勿公开分享。`,
  };

  const sections = language === 'bilingual' ? [english, chinese] : [language === 'zh' ? chinese : english];
  const subject = language === 'bilingual'
    ? `${english.subject} / ${chinese.subject}`
    : language === 'zh' ? chinese.subject : english.subject;

  const sectionHtml = sections.map((section, index) => `
    ${index ? '<hr style="border:none;border-top:1px solid #e8ecf5;margin:28px 0">' : ''}
    <p>${section.greeting}</p>
    <p>${section.intro}</p>
    <p style="margin:24px 0"><a href="${safeStatusUrl}" style="background:#2b3d6d;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:800;display:inline-block">${section.cta}</a></p>
    <p style="font-size:13px;color:#5c6578">${section.note}</p>
    <p style="font-size:12px;color:#9aa0ad;margin-top:24px">${section.fallback}<br><a href="${safeStatusUrl}" style="color:#2b3d6d">${safeStatusUrl}</a></p>
  `).join('');

  return {
    subject,
    html: `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:28px 32px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px">Genesis of Ideas International School</p>
    <h1 style="color:#fff;font-size:24px;font-weight:800;margin:0">${sections.map((s) => s.heading).join(' / ')}</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:28px 32px;border-radius:0 0 12px 12px">
    ${sectionHtml}
  </div>
</div>
    `.trim(),
    text: sections.map((s) => s.text).join('\n\n---\n\n'),
  };
}

async function sendStatusLinkEmail(details) {
  const content = buildStatusLinkEmail(details);
  return send({
    to: details.parentEmail,
    replyTo: ADMISSIONS_EMAIL,
    ...content,
  });
}

function staffAccessExpiryLabel(expiresMinutes) {
  if (expiresMinutes >= 1440 && expiresMinutes % 1440 === 0) {
    const days = expiresMinutes / 1440;
    return `${days} day${days === 1 ? '' : 's'}`;
  }
  return `${expiresMinutes} minute${expiresMinutes === 1 ? '' : 's'}`;
}

async function sendStaffAccessEmail({ email, displayName, accessUrl, purpose = 'invite', expiresMinutes = 60 }) {
  if (!['invite', 'password_reset', 'owner_bootstrap'].includes(purpose)) {
    throw new Error('Unsupported staff access email purpose.');
  }
  const reset = purpose === 'password_reset';
  const ownerBootstrap = purpose === 'owner_bootstrap';
  const action = reset ? 'Reset staff password' : ownerBootstrap ? 'Set up Owner account' : 'Set up staff account';
  const setupDescription = reset ? 'reset your password'
    : ownerBootstrap ? 'finish setting up your named GIIS Owner account' : 'finish setting up your staff account';
  const safeName = escapeHtml(displayName || 'GIIS staff member');
  const safeUrl = escapeHtml(accessUrl);
  const expiryLabel = staffAccessExpiryLabel(expiresMinutes);
  return send({
    to: email,
    subject: `GIIS staff access — ${action}`,
    html: `<p>Dear ${safeName},</p><p>Use this one-time link to ${setupDescription}:</p><p><a href="${safeUrl}">${action}</a></p><p>This link expires in ${expiryLabel}. If you were not expecting it, do not use it and contact the school owner.</p>`,
    text: `Dear ${displayName || 'GIIS staff member'},\n\n${action}: ${accessUrl}\n\nThis one-time link expires in ${expiryLabel}. If you were not expecting it, do not use it and contact the school owner.`,
  });
}


function sendSelfStudyRecoveryEmail({ email, verifyUrl, expiresMinutes = 15, lang = 'en' }) {
  const safeUrl = escapeHtml(verifyUrl);
  const mins = Number(expiresMinutes) || 15;
  const isZh = lang === 'zh';
  const subject = isZh
    ? 'GIIS 代數 I 自主學習 — 跨裝置復原連結'
    : 'GIIS Algebra I Self-Study — Cross-Device Recovery Link';
  const html = isZh
    ? `<p>您好，</p><p>請點擊下方一次性連結，將您的 GIIS 非學分代數 I 自主學習存取權移轉到此裝置：</p><p><a href="${safeUrl}">復原自主學習存取權</a></p><p>此連結將於 ${mins} 分鐘後失效且僅能使用一次。如果您沒有申請此連結，請直接忽略這封郵件。</p>`
    : `<p>Hello,</p><p>Use this single-use link to transfer your GIIS non-credit Algebra I self-study access to this device:</p><p><a href="${safeUrl}">Restore Self-Study Access</a></p><p>This link expires in ${mins} minutes and can only be used once. If you did not request it, you can safely ignore this email.</p>`;
  const text = isZh
    ? `您好，\n\n請開啟此一次性連結以復原您的 GIIS 非學分代數 I 自主學習存取權：\n${verifyUrl}\n\n此連結將於 ${mins} 分鐘後失效且僅能使用一次。`
    : `Hello,\n\nOpen this single-use link to transfer your GIIS non-credit Algebra I self-study access to this device:\n${verifyUrl}\n\nThis link expires in ${mins} minutes and can only be used once.`;
  return send({ to: email, subject, html, text });
}

function sendSelfStudyDisputeAlert({ orderId, disputeId, amountCents, currency = 'usd', reason = 'unspecified', purchaserEmail = '' }) {
  const amountStr = `${String(currency || 'usd').toUpperCase()} ${(Number(amountCents || 0) / 100).toFixed(2)}`;
  const safeOrder = escapeHtml(orderId || 'unknown');
  const safeDispute = escapeHtml(disputeId || 'unknown');
  const safeReason = escapeHtml(reason || 'unspecified');
  const safeEmail = escapeHtml(purchaserEmail || 'n/a');
  return send({
    to: ADMIN_EMAIL,
    subject: `[GIIS Alert] Stripe dispute opened on self-study order ${orderId || 'unknown'}`,
    html: `<p>A Stripe charge dispute was opened for a non-credit self-study order. Access has been automatically suspended.</p><ul><li>Order ID: ${safeOrder}</li><li>Dispute ID: ${safeDispute}</li><li>Amount: ${escapeHtml(amountStr)}</li><li>Reason: ${safeReason}</li><li>Purchaser email: ${safeEmail}</li></ul>`,
    text: `Stripe dispute opened for self-study order ${orderId || 'unknown'} (dispute ${disputeId || 'unknown'}, ${amountStr}, reason: ${reason || 'unspecified'}, purchaser: ${purchaserEmail || 'n/a'}). Entitlement has been automatically suspended.`,
  });
}


function sendTryMisconceptionReportEmail({
  email,
  lang = 'en',
  misconceptionIds = [],
  scoreCorrect = null,
  scoreTotal = null,
  videoAnchors = [],
  handoffUrl = 'https://genesisideas.school/self-study/algebra',
  unsubscribeUrl = '',
}) {
  const isZh = lang === 'zh';
  const safeHandoffUrl = escapeHtml(handoffUrl);
  const safeUnsubUrl = escapeHtml(unsubscribeUrl);
  const hasScore = Number.isFinite(scoreCorrect) && Number.isFinite(scoreTotal) && scoreTotal > 0;
  const scoreLine = hasScore
    ? (isZh ? `新题得分：${scoreCorrect} / ${scoreTotal}` : `Transfer score: ${scoreCorrect} / ${scoreTotal}`)
    : '';

  const anchorsHtml = (videoAnchors || [])
    .filter((a) => a && a.url)
    .map((a) => {
      const label = isZh ? (a.label?.zh || a.title || a.misconceptionId) : (a.label?.en || a.title || a.misconceptionId);
      const sec = a.durationSec ? ` (${a.durationSec}s)` : '';
      return `<li style="margin:6px 0"><a href="${escapeHtml(a.url)}" style="color:#1b365d;font-weight:600">${escapeHtml(label)}${escapeHtml(sec)} ↗</a></li>`;
    })
    .join('');

  const anchorsText = (videoAnchors || [])
    .filter((a) => a && a.url)
    .map((a) => {
      const label = isZh ? (a.label?.zh || a.title || a.misconceptionId) : (a.label?.en || a.title || a.misconceptionId);
      return `- ${label}: ${a.url}`;
    })
    .join('\n');

  const count = Array.isArray(misconceptionIds) ? misconceptionIds.length : 0;
  const subject = isZh
    ? 'GIIS 代数 I 错因地图与 30 秒补救影片'
    : 'Your GIIS Algebra I Misconception Map + 30s Video Fixes';

  const html = `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:24px 28px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 6px">Genesis of Ideas International School</p>
    <h1 style="color:#fff;font-size:20px;font-weight:800;margin:0">${isZh ? '你的代数 I 错因地图' : 'Your Algebra I Misconception Map'}</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:24px 28px;border-radius:0 0 12px 12px">
    ${scoreLine ? `<p style="font-weight:700;margin-top:0">${escapeHtml(scoreLine)}</p>` : ''}
    <p>${isZh
      ? `本次免费诊断已为你标记 ${count} 个核心错因，并整理了对应的 30 秒教学补救片段。48 小时后我们也会寄出 1 道换新数字的验证题，帮你确认是否真正掌握。`
      : `Your free diagnostic pinpointed ${count} core misconception${count === 1 ? '' : 's'} with targeted 30-second video fixes below. In 48 hours, we will also send a 1-question fresh-number check to verify retention.`}</p>
    ${anchorsHtml ? `<h2 style="font-size:15px;margin:18px 0 8px">${isZh ? '30 秒精准补救片段' : 'Targeted 30-Second Video Fixes'}</h2><ul style="padding-left:18px;margin:0 0 18px">${anchorsHtml}</ul>` : ''}
    <p style="margin:20px 0"><a href="${safeHandoffUrl}" style="display:inline-block;background:#1b365d;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:700">${isZh ? '带着这份错因地图继续自主学习 →' : 'Continue with Your Misconception Map →'}</a></p>
    ${safeUnsubUrl ? `<p style="font-size:12px;color:#6b7280;margin-top:22px"><a href="${safeUnsubUrl}" style="color:#6b7280">${isZh ? '一键退订后续提醒邮件' : 'Unsubscribe from future study reminders'}</a></p>` : ''}
  </div>
</div>`.trim();

  const text = [
    isZh ? 'GIIS 代数 I 错因地图' : 'GIIS Algebra I Misconception Map',
    scoreLine,
    anchorsText ? (isZh ? '30 秒精准补救片段：\n' : 'Targeted 30-second video fixes:\n') + anchorsText : '',
    `${isZh ? '继续自主学习：' : 'Continue self-study: '}${handoffUrl}`,
    unsubscribeUrl ? `${isZh ? '退订提醒：' : 'Unsubscribe: '}${unsubscribeUrl}` : '',
  ].filter(Boolean).join('\n\n');

  return send({ to: email, subject, html, text });
}

function sendSelfStudyReviewReminderEmail({
  email,
  lang = 'en',
  dueItems = [],
  returnUrl = 'https://genesisideas.school/self-study/algebra',
  unsubscribeUrl = '',
  kind = 'review_due',
}) {
  const isZh = lang === 'zh';
  const safeReturnUrl = escapeHtml(returnUrl);
  const safeUnsubUrl = escapeHtml(unsubscribeUrl);
  const is48h = kind === 'try_48h_check';
  const labels = (dueItems || [])
    .map((item) => (isZh ? (item.labelZh || item.labelEn || item.misconceptionId) : (item.labelEn || item.labelZh || item.misconceptionId)))
    .filter(Boolean);
  const primaryLabel = labels[0] || (isZh ? '线性费用应用题' : 'Linear cost word problems');

  const subject = is48h
    ? (isZh ? `48 小时 1 题验证：${primaryLabel}` : `48-Hour 1-Question Check: ${primaryLabel}`)
    : (isZh ? `今日待复习：${primaryLabel}（1 分钟清除错因）` : `Due Today: ${primaryLabel} (1-Min Mastery Check)`);

  const listHtml = labels.length
    ? `<ul style="padding-left:18px;margin:12px 0">${labels.map((l) => `<li style="margin:4px 0">${escapeHtml(l)}</li>`).join('')}</ul>`
    : '';

  const html = `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:22px 26px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 6px">GIIS Algebra I Self-Study</p>
    <h1 style="color:#fff;font-size:19px;font-weight:800;margin:0">${is48h
      ? (isZh ? '48 小时快速验证题已准备好' : 'Your 48-Hour Verification Check Is Ready')
      : (isZh ? '今日错因间隔复习提醒' : 'Time for Your Misconception Review')}</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:22px 26px;border-radius:0 0 12px 12px">
    <p>${isZh
      ? '系统已为你换上全新数字与生活情境。连续在不同情境下答对 2 次，该错因就会正式标记为「已清除」：'
      : 'We generated a fresh question with new numbers and a new scenario. Two correct answers in different contexts mark this misconception as cleared:'}</p>
    ${listHtml}
    <p style="margin:18px 0"><a href="${safeReturnUrl}" style="display:inline-block;background:#1b365d;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:700">${isZh ? '一键开始 1 分钟复习 →' : 'Start 1-Minute Review →'}</a></p>
    ${safeUnsubUrl ? `<p style="font-size:12px;color:#6b7280;margin-top:20px"><a href="${safeUnsubUrl}" style="color:#6b7280">${isZh ? '退订复习提醒邮件' : 'Unsubscribe from study reminders'}</a></p>` : ''}
  </div>
</div>`.trim();

  const text = [
    subject,
    labels.length ? labels.map((l) => `- ${l}`).join('\n') : '',
    `${isZh ? '一键复习链接：' : 'Open review: '}${returnUrl}`,
    unsubscribeUrl ? `${isZh ? '退订：' : 'Unsubscribe: '}${unsubscribeUrl}` : '',
  ].filter(Boolean).join('\n\n');

  return send({ to: email, subject, html, text });
}

function sendSelfStudyWeeklyParentDigest({
  email,
  lang = 'en',
  masteryDelta = {},
  returnUrl = 'https://genesisideas.school/self-study/algebra',
  unsubscribeUrl = '',
}) {
  const isZh = lang === 'zh';
  const safeReturnUrl = escapeHtml(returnUrl);
  const safeUnsubUrl = escapeHtml(unsubscribeUrl);
  const initialCount = Number(masteryDelta.initialMisconceptionCount || 0);
  const clearedCount = Number(masteryDelta.clearedCount || 0);
  const remainingCount = Number(masteryDelta.activeCount || 0) + Number(masteryDelta.clearingCount || 0);

  const subject = isZh
    ? `GIIS 家长周报：已清除 ${clearedCount} 个错因，剩余 ${remainingCount} 个待巩固`
    : `GIIS Weekly Parent Summary: ${clearedCount} Misconception${clearedCount === 1 ? '' : 's'} Cleared`;

  const clearedChipsHtml = (masteryDelta.clearedItems || []).length
    ? `<ul style="padding-left:18px;margin:10px 0">${masteryDelta.clearedItems.map((it) => `<li style="margin:4px 0">${escapeHtml(isZh ? it.labelZh : it.labelEn)}</li>`).join('')}</ul>`
    : '';

  const scoreCompare = masteryDelta.initialIndependentScore && masteryDelta.latestIndependentScore
    ? (isZh
        ? `独立解题率：${masteryDelta.initialIndependentScore.percent}% → ${masteryDelta.latestIndependentScore.percent}%`
        : `Independent check accuracy: ${masteryDelta.initialIndependentScore.percent}% → ${masteryDelta.latestIndependentScore.percent}%`)
    : '';

  const nextStep = remainingCount > 0
    ? (isZh ? `建议本周完成剩余 ${remainingCount} 个错因的 1 分钟间隔复习题。` : `Recommended next step: complete the 1-minute spaced review for the remaining ${remainingCount} misconception${remainingCount === 1 ? '' : 's'}.`)
    : (isZh ? '目前检出的错因已全部清除，可随时打开家长实证报告打印留存。' : 'All diagnosed misconceptions are cleared — open the family mastery proof card anytime to print or save as PDF.');

  const html = `
<div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;color:#1a1d24">
  <div style="background:#1a1a2e;padding:22px 26px;border-radius:12px 12px 0 0">
    <p style="color:#d5a836;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;margin:0 0 6px">GIIS Family Learning Digest</p>
    <h1 style="color:#fff;font-size:19px;font-weight:800;margin:0">${isZh ? '30 秒家长进度摘要' : '30-Second Parent Progress Summary'}</h1>
  </div>
  <div style="background:#fff;border:1px solid #e8ecf5;border-top:none;padding:22px 26px;border-radius:0 0 12px 12px">
    <p style="font-weight:700;margin-top:0">${isZh
      ? `起始检出：${initialCount} 个错因 · 已清除：${clearedCount} 个 · 待巩固：${remainingCount} 个`
      : `Diagnosed: ${initialCount} · Cleared: ${clearedCount} · Remaining: ${remainingCount}`}</p>
    ${scoreCompare ? `<p>${escapeHtml(scoreCompare)}</p>` : ''}
    ${clearedChipsHtml ? `<p style="margin-bottom:4px"><b>${isZh ? '已清除的根因：' : 'Cleared root causes:'}</b></p>${clearedChipsHtml}` : ''}
    <p>${escapeHtml(nextStep)}</p>
    <p style="margin:18px 0"><a href="${safeReturnUrl}" style="display:inline-block;background:#1b365d;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:700">${isZh ? '查看完整前后对比实证报告 →' : 'View Before vs. After Mastery Proof →'}</a></p>
    ${safeUnsubUrl ? `<p style="font-size:12px;color:#6b7280;margin-top:20px"><a href="${safeUnsubUrl}" style="color:#6b7280">${isZh ? '退订每周家长摘要' : 'Unsubscribe from weekly parent digests'}</a></p>` : ''}
  </div>
</div>`.trim();

  const text = [
    subject,
    isZh
      ? `起始检出：${initialCount} · 已清除：${clearedCount} · 待巩固：${remainingCount}`
      : `Diagnosed: ${initialCount} · Cleared: ${clearedCount} · Remaining: ${remainingCount}`,
    scoreCompare,
    nextStep,
    `${isZh ? '查看报告：' : 'Open report: '}${returnUrl}`,
    unsubscribeUrl ? `${isZh ? '退订：' : 'Unsubscribe: '}${unsubscribeUrl}` : '',
  ].filter(Boolean).join('\n\n');

  return send({ to: email, subject, html, text });
}

module.exports = {
  ADMIN_EMAIL,
  ADMISSIONS_EMAIL,
  FALLBACK_PARENT_EMAIL,
  DEFAULT_PRINCIPAL_EMAIL,
  applicationAlertRecipients,
  buildNewApplicationAlert,
  buildApplicationInterestConfirmation,
  buildStatusLinkEmail,
  buildWelcomeEmail,
  normalizeCommunicationLanguage,
  sendNewApplicationAlert,
  sendApplicationInterestConfirmation,
  sendStatusLinkEmail,
  sendWelcomeEmail,
  sendRejectionEmail,
  sendWeeklyProgressEmail,
  sendPasswordResetEmail,
  sendPrincipalAppointmentLetter,
  sendGraduationIssuanceRequest,
  sendGraduationDocumentPackage,
  sendStaffAccessEmail,
  staffAccessExpiryLabel,
  sendSelfStudyRecoveryEmail,
  sendSelfStudyDisputeAlert,
  sendTryMisconceptionReportEmail,
  sendSelfStudyReviewReminderEmail,
  sendSelfStudyWeeklyParentDigest,
};

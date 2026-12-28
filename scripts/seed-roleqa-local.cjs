#!/usr/bin/env node
'use strict';

/**
 * GIIS Role QA Local Isolated Seed Script (Roles 2–5: Student, Parent, Teacher, Admin)
 *
 * Strictly for local isolated PostgreSQL databases ONLY.
 * Protected by scripts/lib/roleqaGuard.cjs (fail-closed prod guard).
 *
 * Usage:
 *   ROLEQA_SEED_ALLOW=1 DATABASE_URL="postgresql://.../giis_roleqa_local?schema=public" npm run seed:roleqa
 *   ROLEQA_SEED_ALLOW=1 DATABASE_URL="postgresql://.../giis_roleqa_local?schema=public" npm run seed:roleqa:reset
 *
 * Flags:
 *   --reset             Remove existing Role QA records first, then re-seed cleanly
 *   --clean-only        Remove existing Role QA records and exit
 *   --rotate-passwords  Generate fresh random passwords and rewrite the local credentials file
 *   --creds-file=<path> Override local git-ignored credentials file (default: server/.env.roleqa.local)
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');
const { assertRoleQaLocalSeedAllowed } = require('./lib/roleqaGuard.cjs');

const REPO_ROOT = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(REPO_ROOT, 'server');
const serverRequire = createRequire(path.join(SERVER_DIR, 'package.json'));

const DEFAULT_CREDS_FILE = path.join(SERVER_DIR, '.env.roleqa.local');

const ROLEQA_ACCOUNTS = Object.freeze({
  student: {
    email: 'test-student@roleqa.local',
    studentCode: 'QA-999',
    name: 'Alex Rivera (RoleQA Student)',
    envPasswordKey: 'ROLEQA_STUDENT_PASSWORD',
  },
  parent: {
    email: 'test-parent@roleqa.local',
    name: 'Morgan Rivera (RoleQA Parent)',
    envPasswordKey: 'ROLEQA_PARENT_PASSWORD',
  },
  teacher: {
    email: 'test-teacher@roleqa.local',
    displayName: 'Jordan Lee (RoleQA Teacher)',
    role: 'academic_staff',
    envPasswordKey: 'ROLEQA_TEACHER_PASSWORD',
  },
  admin: {
    email: 'test-admin@roleqa.local',
    displayName: 'Casey Morgan (RoleQA Admin)',
    role: 'owner',
    envPasswordKey: 'ROLEQA_ADMIN_PASSWORD',
  },
});

const ROLEQA_COURSE_FILES = Object.freeze([
  path.join(SERVER_DIR, 'prisma', 'courses', 'math', 'algebra-i.json'),
  path.join(SERVER_DIR, 'prisma', 'courses', 'science', 'biology.json'),
]);

const ROLEQA_SELF_STUDY_ORDER_ID = 'roleqa-order-algebra-i';
const ROLEQA_MISCONCEPTION_ITEM_PREFIX = 'roleqa-alg-lin-';
const ROLEQA_CARE_LOG_TITLE = '[RoleQA] Weekly Learning Check-In';

function parseArgs(argv) {
  const flags = {
    reset: false,
    cleanOnly: false,
    rotatePasswords: false,
    credsFile: DEFAULT_CREDS_FILE,
  };
  for (const arg of argv) {
    if (arg === '--reset') flags.reset = true;
    else if (arg === '--clean-only') flags.cleanOnly = true;
    else if (arg === '--rotate-passwords') flags.rotatePasswords = true;
    else if (arg.startsWith('--creds-file=')) {
      const target = arg.slice('--creds-file='.length).trim();
      if (target) flags.credsFile = path.resolve(REPO_ROOT, target);
    }
  }
  return flags;
}

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

function generateStrongPassword() {
  // 18 chars URL-safe + deterministic complexity suffix to satisfy >=12 char staff policy
  return `Qa!${crypto.randomBytes(12).toString('base64url')}9x`;
}

function resolvePasswords(existingCreds, rotatePasswords) {
  const passwords = {};
  for (const [roleKey, cfg] of Object.entries(ROLEQA_ACCOUNTS)) {
    const fromEnv = (process.env[cfg.envPasswordKey] || '').trim();
    const fromFile = !rotatePasswords ? (existingCreds[cfg.envPasswordKey] || '').trim() : '';
    passwords[roleKey] = fromEnv || fromFile || generateStrongPassword();
  }
  return passwords;
}

function writeCredentialsFile(credsFile, databaseUrl, passwords) {
  const dir = path.dirname(credsFile);
  fs.mkdirSync(dir, { recursive: true });
  const lines = [
    '# GIIS Role QA Local Isolated Credentials (GIT-IGNORED — DO NOT COMMIT)',
    `# Generated at: ${new Date().toISOString()}`,
    '# Safe for local isolated Postgres ONLY. Never use against production.',
    '',
    'ROLEQA_SEED_ALLOW=1',
    'SELF_STUDY_SALES_ENABLED=0',
    `DATABASE_URL="${databaseUrl}"`,
    '',
    '# Role 2: Student (/login -> /learn)',
    `ROLEQA_STUDENT_EMAIL="${ROLEQA_ACCOUNTS.student.email}"`,
    `ROLEQA_STUDENT_PASSWORD="${passwords.student}"`,
    '',
    '# Role 3: Parent (/parent/login -> /parent/dashboard)',
    `ROLEQA_PARENT_EMAIL="${ROLEQA_ACCOUNTS.parent.email}"`,
    `ROLEQA_PARENT_PASSWORD="${passwords.parent}"`,
    '',
    '# Role 4: Teacher / Academic Staff (/admin/login -> /admin/assignments)',
    `ROLEQA_TEACHER_EMAIL="${ROLEQA_ACCOUNTS.teacher.email}"`,
    `ROLEQA_TEACHER_PASSWORD="${passwords.teacher}"`,
    '',
    '# Role 5: Admin / Owner (/admin/login -> /admin, /admin/staff)',
    `ROLEQA_ADMIN_EMAIL="${ROLEQA_ACCOUNTS.admin.email}"`,
    `ROLEQA_ADMIN_PASSWORD="${passwords.admin}"`,
    '',
  ];
  fs.writeFileSync(credsFile, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(credsFile, 0o600);
  } catch {
    // Ignore chmod error on non-POSIX filesystems
  }
}

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function utcDayString(daysBack = 0) {
  return daysAgo(daysBack).toISOString().slice(0, 10);
}

async function ensurePublishedCourse(prisma, courseJsonPath) {
  const data = JSON.parse(fs.readFileSync(courseJsonPath, 'utf8'));
  const { modules = [], questions = [], quizQuestions = [], ...meta } = data;
  const cleanQuizQuestions = quizQuestions.map(({ type: _t, ...q }) => q);

  const existing = await prisma.course.findUnique({
    where: { slug: meta.slug },
    include: {
      _count: { select: { modules: true, questions: true, quizQuestions: true } },
    },
  });

  if (existing) {
    // Ensure course is published and has modules/questions without duplicating or breaking FKs
    if (!existing.isPublished) {
      await prisma.course.update({ where: { id: existing.id }, data: { isPublished: true } });
    }
    if (existing._count.modules === 0 && modules.length > 0) {
      await prisma.courseModule.createMany({
        data: modules.map((m) => ({ ...m, courseId: existing.id })),
      });
    }
    if (existing._count.questions === 0 && questions.length > 0) {
      await prisma.examQuestion.createMany({
        data: questions.map((q) => ({ ...q, courseId: existing.id })),
      });
    }
    if (existing._count.quizQuestions === 0 && cleanQuizQuestions.length > 0) {
      await prisma.moduleQuizQuestion.createMany({
        data: cleanQuizQuestions.map((q) => ({ ...q, courseId: existing.id })),
      });
    }
    return existing;
  }

  return prisma.course.create({
    data: {
      ...meta,
      isPublished: true,
      modules: { create: modules },
      questions: { create: questions },
      quizQuestions: { create: cleanQuizQuestions },
    },
  });
}

async function cleanRoleQaData(prisma) {
  const emails = [
    ROLEQA_ACCOUNTS.student.email,
    ROLEQA_ACCOUNTS.parent.email,
    ROLEQA_ACCOUNTS.teacher.email,
    ROLEQA_ACCOUNTS.admin.email,
  ];

  await prisma.loginSession.deleteMany({ where: { email: { in: emails } } });

  await prisma.selfStudyOrder.deleteMany({
    where: { id: ROLEQA_SELF_STUDY_ORDER_ID },
  });

  await prisma.misconceptionStatsDaily.deleteMany({
    where: { itemId: { startsWith: ROLEQA_MISCONCEPTION_ITEM_PREFIX } },
  });

  const existingStudent = await prisma.student.findUnique({
    where: { studentCode: ROLEQA_ACCOUNTS.student.studentCode },
    select: { id: true },
  });

  if (existingStudent) {
    await prisma.parentAccount.deleteMany({
      where: {
        OR: [
          { email: ROLEQA_ACCOUNTS.parent.email },
          { studentId: existingStudent.id },
        ],
      },
    });
    await prisma.studentAccount.deleteMany({
      where: {
        OR: [
          { email: ROLEQA_ACCOUNTS.student.email },
          { studentId: existingStudent.id },
        ],
      },
    });
    await prisma.student.delete({ where: { id: existingStudent.id } });
  } else {
    await prisma.parentAccount.deleteMany({ where: { email: ROLEQA_ACCOUNTS.parent.email } });
    await prisma.studentAccount.deleteMany({ where: { email: ROLEQA_ACCOUNTS.student.email } });
  }

  // Delete QA staff accounts (clean audit logs / invites referencing them if any)
  const qaAdmins = await prisma.adminUser.findMany({
    where: { email: { in: [ROLEQA_ACCOUNTS.teacher.email, ROLEQA_ACCOUNTS.admin.email] } },
    select: { id: true },
  });
  if (qaAdmins.length > 0) {
    const adminIds = qaAdmins.map((a) => a.id);
    await prisma.staffAuditLog.deleteMany({
      where: { OR: [{ actorAdminId: { in: adminIds } }, { targetAdminId: { in: adminIds } }] },
    });
    await prisma.staffInvite.deleteMany({ where: { invitedById: { in: adminIds } } });
    await prisma.adminUser.deleteMany({ where: { id: { in: adminIds } } });
  }
}

async function seedRoleQaData(prisma, bcrypt, computeRowGpa, passwords) {
  const [adminHash, teacherHash, studentHash, parentHash] = await Promise.all([
    bcrypt.hash(passwords.admin, 10),
    bcrypt.hash(passwords.teacher, 10),
    bcrypt.hash(passwords.student, 10),
    bcrypt.hash(passwords.parent, 10),
  ]);

  // 1. Ensure 2 published courses exist (Algebra I + Biology) with modules & questions
  const [algebraCourse, biologyCourse] = await Promise.all(
    ROLEQA_COURSE_FILES.map((filePath) => ensurePublishedCourse(prisma, filePath))
  );

  // 2. Role 5: test-admin (owner — full admin permissions)
  const adminUser = await prisma.adminUser.upsert({
    where: { email: ROLEQA_ACCOUNTS.admin.email },
    update: {
      passwordHash: adminHash,
      displayName: ROLEQA_ACCOUNTS.admin.displayName,
      role: ROLEQA_ACCOUNTS.admin.role,
      isActive: true,
    },
    create: {
      email: ROLEQA_ACCOUNTS.admin.email,
      passwordHash: adminHash,
      displayName: ROLEQA_ACCOUNTS.admin.displayName,
      role: ROLEQA_ACCOUNTS.admin.role,
      isActive: true,
    },
  });

  // 3. Role 4: test-teacher (academic_staff — assignment grading, NO admin settings)
  const teacherUser = await prisma.adminUser.upsert({
    where: { email: ROLEQA_ACCOUNTS.teacher.email },
    update: {
      passwordHash: teacherHash,
      displayName: ROLEQA_ACCOUNTS.teacher.displayName,
      role: ROLEQA_ACCOUNTS.teacher.role,
      isActive: true,
    },
    create: {
      email: ROLEQA_ACCOUNTS.teacher.email,
      passwordHash: teacherHash,
      displayName: ROLEQA_ACCOUNTS.teacher.displayName,
      role: ROLEQA_ACCOUNTS.teacher.role,
      isActive: true,
    },
  });

  // 4. Role 2: test-student (active, not soft-locked, paidThroughDate in future)
  const student = await prisma.student.upsert({
    where: { studentCode: ROLEQA_ACCOUNTS.student.studentCode },
    update: {
      name: ROLEQA_ACCOUNTS.student.name,
      parentGuardian: ROLEQA_ACCOUNTS.parent.name,
      parentEmail: ROLEQA_ACCOUNTS.parent.email,
      entryDate: new Date('2025-09-01T00:00:00.000Z'),
      paidThroughDate: new Date('2027-12-31T00:00:00.000Z'),
      paymentPlan: 'guided',
      paymentNote: 'Role QA isolated local seed — non-billable test record',
    },
    create: {
      studentCode: ROLEQA_ACCOUNTS.student.studentCode,
      name: ROLEQA_ACCOUNTS.student.name,
      parentGuardian: ROLEQA_ACCOUNTS.parent.name,
      parentEmail: ROLEQA_ACCOUNTS.parent.email,
      entryDate: new Date('2025-09-01T00:00:00.000Z'),
      paidThroughDate: new Date('2027-12-31T00:00:00.000Z'),
      paymentPlan: 'guided',
      paymentNote: 'Role QA isolated local seed — non-billable test record',
    },
  });

  await prisma.studentAccount.upsert({
    where: { email: ROLEQA_ACCOUNTS.student.email },
    update: {
      passwordHash: studentHash,
      isActive: true,
      softLocked: false,
      lockReason: '',
      studentId: student.id,
    },
    create: {
      email: ROLEQA_ACCOUNTS.student.email,
      passwordHash: studentHash,
      isActive: true,
      softLocked: false,
      lockReason: '',
      studentId: student.id,
    },
  });

  // 5. Role 3: test-parent linked to test-student
  await prisma.parentAccount.upsert({
    where: { email: ROLEQA_ACCOUNTS.parent.email },
    update: {
      passwordHash: parentHash,
      studentId: student.id,
    },
    create: {
      email: ROLEQA_ACCOUNTS.parent.email,
      passwordHash: parentHash,
      studentId: student.id,
    },
  });

  // 6. Transcript Semesters & CourseRows (for Credits & GPA on Parent Portal & Transcript)
  const transcriptSpec = [
    {
      key: 'Grade 9 - Fall Semester',
      sortOrder: 0,
      rows: [
        { sortOrder: 0, courseName: 'English I', courseType: 'Core', credits: 1.0, letterGrade: 'A-' },
        { sortOrder: 1, courseName: 'Algebra I Foundations', courseType: 'Core', credits: 1.0, letterGrade: 'A' },
        { sortOrder: 2, courseName: 'Biology Foundations', courseType: 'Core', credits: 1.0, letterGrade: 'B+' },
        { sortOrder: 3, courseName: 'World History', courseType: 'Core', credits: 0.5, letterGrade: 'A-' },
      ],
    },
    {
      key: 'Grade 9 - Spring Semester',
      sortOrder: 1,
      rows: [
        { sortOrder: 0, courseName: 'English I - Writing', courseType: 'Core', credits: 1.0, letterGrade: 'A-' },
        { sortOrder: 1, courseName: 'Geometry', courseType: 'Core', credits: 1.0, letterGrade: 'A-' },
        { sortOrder: 2, courseName: 'Environmental Science', courseType: 'Core', credits: 1.0, letterGrade: 'A' },
      ],
    },
  ];

  for (const semSpec of transcriptSpec) {
    const sem = await prisma.semester.upsert({
      where: { studentId_key: { studentId: student.id, key: semSpec.key } },
      update: { sortOrder: semSpec.sortOrder, releaseDate: null },
      create: { studentId: student.id, key: semSpec.key, sortOrder: semSpec.sortOrder, releaseDate: null },
    });
    // Replace courseRows deterministically so re-runs never duplicate rows
    await prisma.courseRow.deleteMany({ where: { semesterId: sem.id } });
    await prisma.courseRow.createMany({
      data: semSpec.rows.map((r) => {
        const gp = computeRowGpa(r);
        return {
          semesterId: sem.id,
          sortOrder: r.sortOrder,
          courseName: r.courseName,
          courseType: r.courseType,
          credits: r.credits,
          letterGrade: r.letterGrade,
          weightedGpa: gp.weightedGpa,
          unweightedGpa: gp.unweightedGpa,
        };
      }),
    });
  }

  // 7. Enrollments + Read/Write Progress + Quizzes + Graded & Pending Assignments
  const algebraEnrollment = await prisma.enrollment.upsert({
    where: { studentId_courseId: { studentId: student.id, courseId: algebraCourse.id } },
    update: {
      semesterLabel: '2026-2027 Fall',
      completedModules: [1, 2],
      creditEarned: false,
    },
    create: {
      studentId: student.id,
      courseId: algebraCourse.id,
      semesterLabel: '2026-2027 Fall',
      completedModules: [1, 2],
      creditEarned: false,
    },
  });

  const biologyEnrollment = await prisma.enrollment.upsert({
    where: { studentId_courseId: { studentId: student.id, courseId: biologyCourse.id } },
    update: {
      semesterLabel: '2026-2027 Fall',
      completedModules: [1],
      creditEarned: false,
    },
    create: {
      studentId: student.id,
      courseId: biologyCourse.id,
      semesterLabel: '2026-2027 Fall',
      completedModules: [1],
      creditEarned: false,
    },
  });

  // Algebra I ModuleProgress (modules 1-2 completed recently for weeklyInsights; module 3 in progress)
  const algProgressRows = [
    {
      moduleOrder: 1,
      readingCompletedAt: daysAgo(5),
      videoCompletedAt: daysAgo(5),
      practiceCompletedAt: daysAgo(4),
      quizCompletedAt: daysAgo(4),
      assignmentSubmittedAt: daysAgo(4),
      assignmentGradedAt: daysAgo(3),
      moduleCompletedAt: daysAgo(3),
      lastActivityAt: daysAgo(3),
    },
    {
      moduleOrder: 2,
      readingCompletedAt: daysAgo(2),
      videoCompletedAt: daysAgo(2),
      practiceCompletedAt: daysAgo(2),
      quizCompletedAt: daysAgo(2),
      assignmentSubmittedAt: daysAgo(1),
      assignmentGradedAt: null,
      moduleCompletedAt: daysAgo(1),
      lastActivityAt: daysAgo(1),
    },
    {
      moduleOrder: 3,
      readingCompletedAt: daysAgo(1),
      videoCompletedAt: daysAgo(1),
      practiceCompletedAt: null,
      quizCompletedAt: null,
      assignmentSubmittedAt: null,
      assignmentGradedAt: null,
      moduleCompletedAt: null,
      lastActivityAt: daysAgo(1),
    },
  ];

  for (const row of algProgressRows) {
    await prisma.moduleProgress.upsert({
      where: { enrollmentId_moduleOrder: { enrollmentId: algebraEnrollment.id, moduleOrder: row.moduleOrder } },
      update: row,
      create: { enrollmentId: algebraEnrollment.id, ...row },
    });
  }

  // Biology ModuleProgress (module 1 completed recently; module 2 in progress)
  const bioProgressRows = [
    {
      moduleOrder: 1,
      readingCompletedAt: daysAgo(3),
      videoCompletedAt: daysAgo(3),
      practiceCompletedAt: daysAgo(2),
      quizCompletedAt: daysAgo(2),
      assignmentSubmittedAt: daysAgo(2),
      assignmentGradedAt: null,
      moduleCompletedAt: daysAgo(2),
      lastActivityAt: daysAgo(2),
    },
    {
      moduleOrder: 2,
      readingCompletedAt: daysAgo(1),
      videoCompletedAt: null,
      practiceCompletedAt: null,
      quizCompletedAt: null,
      assignmentSubmittedAt: null,
      assignmentGradedAt: null,
      moduleCompletedAt: null,
      lastActivityAt: daysAgo(1),
    },
  ];

  for (const row of bioProgressRows) {
    await prisma.moduleProgress.upsert({
      where: { enrollmentId_moduleOrder: { enrollmentId: biologyEnrollment.id, moduleOrder: row.moduleOrder } },
      update: row,
      create: { enrollmentId: biologyEnrollment.id, ...row },
    });
  }

  // ModuleQuizAttempts (within last 7 days so parent weeklyInsights has quizAverage)
  await prisma.moduleQuizAttempt.upsert({
    where: { enrollmentId_moduleOrder: { enrollmentId: algebraEnrollment.id, moduleOrder: 1 } },
    update: { score: 90, passed: true, submittedAt: daysAgo(4) },
    create: { enrollmentId: algebraEnrollment.id, moduleOrder: 1, score: 90, passed: true, submittedAt: daysAgo(4) },
  });
  await prisma.moduleQuizAttempt.upsert({
    where: { enrollmentId_moduleOrder: { enrollmentId: algebraEnrollment.id, moduleOrder: 2 } },
    update: { score: 85, passed: true, submittedAt: daysAgo(2) },
    create: { enrollmentId: algebraEnrollment.id, moduleOrder: 2, score: 85, passed: true, submittedAt: daysAgo(2) },
  });
  await prisma.moduleQuizAttempt.upsert({
    where: { enrollmentId_moduleOrder: { enrollmentId: biologyEnrollment.id, moduleOrder: 1 } },
    update: { score: 88, passed: true, submittedAt: daysAgo(2) },
    create: { enrollmentId: biologyEnrollment.id, moduleOrder: 1, score: 88, passed: true, submittedAt: daysAgo(2) },
  });

  // Assignments:
  // - Algebra I Module 1: graded by test-teacher (visible on parent dashboard & student grades)
  await prisma.assignmentSubmission.upsert({
    where: { enrollmentId_moduleOrder: { enrollmentId: algebraEnrollment.id, moduleOrder: 1 } },
    update: {
      content: '[RoleQA] Solved linear equation steps: 2(x - 3) + 4 = 10 -> 2x - 6 + 4 = 10 -> 2x = 12 -> x = 6.',
      feedback: 'Clear step-by-step distribution and sign verification. Great start!',
      score: 92,
      submittedAt: daysAgo(4),
      gradedAt: daysAgo(3),
      gradedById: teacherUser.id,
    },
    create: {
      enrollmentId: algebraEnrollment.id,
      moduleOrder: 1,
      content: '[RoleQA] Solved linear equation steps: 2(x - 3) + 4 = 10 -> 2x - 6 + 4 = 10 -> 2x = 12 -> x = 6.',
      feedback: 'Clear step-by-step distribution and sign verification. Great start!',
      score: 92,
      submittedAt: daysAgo(4),
      gradedAt: daysAgo(3),
      gradedById: teacherUser.id,
    },
  });

  // - Algebra I Module 2: PENDING (ungraded) for test-teacher grading queue QA
  await prisma.assignmentSubmission.upsert({
    where: { enrollmentId_moduleOrder: { enrollmentId: algebraEnrollment.id, moduleOrder: 2 } },
    update: {
      content: '[RoleQA] Word problem setup: Let x be the number of hours. 15x + 25 = 85 -> 15x = 60 -> x = 4 hours.',
      feedback: '',
      score: null,
      submittedAt: daysAgo(1),
      gradedAt: null,
      gradedById: null,
    },
    create: {
      enrollmentId: algebraEnrollment.id,
      moduleOrder: 2,
      content: '[RoleQA] Word problem setup: Let x be the number of hours. 15x + 25 = 85 -> 15x = 60 -> x = 4 hours.',
      feedback: '',
      score: null,
      submittedAt: daysAgo(1),
      gradedAt: null,
      gradedById: null,
    },
  });

  // - Biology Module 1: PENDING (ungraded) for test-teacher grading queue QA
  await prisma.assignmentSubmission.upsert({
    where: { enrollmentId_moduleOrder: { enrollmentId: biologyEnrollment.id, moduleOrder: 1 } },
    update: {
      content: '[RoleQA] Cell organelle comparison: Mitochondria convert glucose to ATP; chloroplasts perform photosynthesis in plant cells.',
      feedback: '',
      score: null,
      submittedAt: daysAgo(2),
      gradedAt: null,
      gradedById: null,
    },
    create: {
      enrollmentId: biologyEnrollment.id,
      moduleOrder: 1,
      content: '[RoleQA] Cell organelle comparison: Mitochondria convert glucose to ATP; chloroplasts perform photosynthesis in plant cells.',
      feedback: '',
      score: null,
      submittedAt: daysAgo(2),
      gradedAt: null,
      gradedById: null,
    },
  });

  // 8. Advisor Care State + Parent-Safe Weekly Check-In Note
  await prisma.studentCareState.upsert({
    where: { studentId: student.id },
    update: {
      advisorOwner: ROLEQA_ACCOUNTS.teacher.displayName,
      status: 'progressing',
      riskLevel: 'low',
      careTier: 'guided',
      lastReviewedAt: daysAgo(1),
      nextCheckInDueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      currentGoal: 'Complete Algebra I Module 3 & Biology Module 2 this week',
    },
    create: {
      studentId: student.id,
      advisorOwner: ROLEQA_ACCOUNTS.teacher.displayName,
      status: 'progressing',
      riskLevel: 'low',
      careTier: 'guided',
      lastReviewedAt: daysAgo(1),
      nextCheckInDueAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      currentGoal: 'Complete Algebra I Module 3 & Biology Module 2 this week',
    },
  });

  const existingCareLog = await prisma.studentCareLog.findFirst({
    where: { studentId: student.id, title: ROLEQA_CARE_LOG_TITLE },
  });
  if (existingCareLog) {
    await prisma.studentCareLog.update({
      where: { id: existingCareLog.id },
      data: {
        type: 'weekly_checkin',
        visibility: 'parent_safe',
        parentSummary: 'Alex completed Algebra I Modules 1–2 and Biology Module 1 with strong quiz scores (85–90%). Next focus: sign checks on linear word problems.',
        channel: 'portal',
        authorEmail: ROLEQA_ACCOUNTS.teacher.email,
      },
    });
  } else {
    await prisma.studentCareLog.create({
      data: {
        studentId: student.id,
        type: 'weekly_checkin',
        visibility: 'parent_safe',
        title: ROLEQA_CARE_LOG_TITLE,
        bodyInternal: 'Internal QA note: student progressing on schedule.',
        parentSummary: 'Alex completed Algebra I Modules 1–2 and Biology Module 1 with strong quiz scores (85–90%). Next focus: sign checks on linear word problems.',
        channel: 'portal',
        authorEmail: ROLEQA_ACCOUNTS.teacher.email,
      },
    });
  }

  // 9. Self-Study Misconception Map QA Records (non-credit, isolated, SELF_STUDY_SALES_ENABLED=0)
  const ownerHash = crypto.createHash('sha256').update('roleqa-parent-owner-v1').digest('hex');
  const paidAt = daysAgo(5);
  await prisma.selfStudyOrder.upsert({
    where: { id: ROLEQA_SELF_STUDY_ORDER_ID },
    update: {
      ownerHash,
      sku: 'practice-algebra-i-noncredit',
      amountCents: 2900,
      currency: 'usd',
      status: 'active',
      purchaserEmail: ROLEQA_ACCOUNTS.parent.email,
      paidAt,
      paidMonth: paidAt.toISOString().slice(0, 7),
    },
    create: {
      id: ROLEQA_SELF_STUDY_ORDER_ID,
      ownerHash,
      sku: 'practice-algebra-i-noncredit',
      amountCents: 2900,
      currency: 'usd',
      status: 'active',
      purchaserEmail: ROLEQA_ACCOUNTS.parent.email,
      paidAt,
      paidMonth: paidAt.toISOString().slice(0, 7),
    },
  });

  await prisma.selfStudyEntitlement.upsert({
    where: { orderId: ROLEQA_SELF_STUDY_ORDER_ID },
    update: { status: 'active', grantedAt: paidAt, expiresAt: null, revokedAt: null, revokedReason: '' },
    create: { orderId: ROLEQA_SELF_STUDY_ORDER_ID, status: 'active', grantedAt: paidAt, expiresAt: null },
  });

  await prisma.selfStudyProgress.upsert({
    where: { orderId: ROLEQA_SELF_STUDY_ORDER_ID },
    update: {
      completedLessons: ['linear-equations-intro', 'distributive-property'],
      diagnostic: {
        completedAt: daysAgo(4).toISOString(),
        score: 3,
        total: 5,
        misconceptions: ['LIN_SIGN_FLIP', 'LIN_DISTRIBUTE_PARTIAL'],
      },
      remediation: {
        completedMisconceptions: ['LIN_SIGN_FLIP'],
        inProgressMisconceptions: ['LIN_DISTRIBUTE_PARTIAL'],
      },
      weeklyReview: {
        weekOf: utcDayString(0),
        mastered: ['LIN_SIGN_FLIP'],
        needsPractice: ['LIN_DISTRIBUTE_PARTIAL'],
      },
    },
    create: {
      orderId: ROLEQA_SELF_STUDY_ORDER_ID,
      completedLessons: ['linear-equations-intro', 'distributive-property'],
      diagnostic: {
        completedAt: daysAgo(4).toISOString(),
        score: 3,
        total: 5,
        misconceptions: ['LIN_SIGN_FLIP', 'LIN_DISTRIBUTE_PARTIAL'],
      },
      remediation: {
        completedMisconceptions: ['LIN_SIGN_FLIP'],
        inProgressMisconceptions: ['LIN_DISTRIBUTE_PARTIAL'],
      },
      weeklyReview: {
        weekOf: utcDayString(0),
        mastered: ['LIN_SIGN_FLIP'],
        needsPractice: ['LIN_DISTRIBUTE_PARTIAL'],
      },
    },
  });

  const todayDay = utcDayString(0);
  const misconceptionRows = [
    {
      day: todayDay,
      subject: 'algebra-i',
      itemId: `${ROLEQA_MISCONCEPTION_ITEM_PREFIX}01`,
      misconceptionId: 'LIN_SIGN_FLIP',
      lang: 'en',
      triggerCount: 3,
      slipCount: 1,
      conceptCount: 2,
      microCheckShown: 2,
      microCheckPassed: 2,
    },
    {
      day: todayDay,
      subject: 'algebra-i',
      itemId: `${ROLEQA_MISCONCEPTION_ITEM_PREFIX}02`,
      misconceptionId: 'LIN_DISTRIBUTE_PARTIAL',
      lang: 'en',
      triggerCount: 2,
      slipCount: 0,
      conceptCount: 2,
      microCheckShown: 2,
      microCheckPassed: 1,
    },
  ];
  for (const m of misconceptionRows) {
    await prisma.misconceptionStatsDaily.upsert({
      where: {
        day_subject_itemId_misconceptionId_lang: {
          day: m.day,
          subject: m.subject,
          itemId: m.itemId,
          misconceptionId: m.misconceptionId,
          lang: m.lang,
        },
      },
      update: {
        triggerCount: m.triggerCount,
        slipCount: m.slipCount,
        conceptCount: m.conceptCount,
        microCheckShown: m.microCheckShown,
        microCheckPassed: m.microCheckPassed,
      },
      create: m,
    });
  }

  return {
    studentId: student.id,
    teacherId: teacherUser.id,
    adminId: adminUser.id,
    courses: [algebraCourse.slug, biologyCourse.slug],
  };
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  const existingCreds = parseEnvFile(flags.credsFile);

  // Allow server/.env.roleqa.local to supply DATABASE_URL / ROLEQA_SEED_ALLOW when not set in shell,
  // but NEVER auto-load server/.env so production DB URLs can never leak in.
  if (!process.env.DATABASE_URL && existingCreds.DATABASE_URL) {
    process.env.DATABASE_URL = existingCreds.DATABASE_URL;
  }

  // Strict fail-closed prod guard BEFORE any DB connection is created.
  const guardResult = assertRoleQaLocalSeedAllowed(process.env);

  const { PrismaClient } = serverRequire('@prisma/client');
  const bcrypt = serverRequire('bcryptjs');
  const { computeRowGpa } = require(path.join(SERVER_DIR, 'src', 'lib', 'gpa.js'));

  const prisma = new PrismaClient();
  try {
    if (flags.cleanOnly) {
      await cleanRoleQaData(prisma);
      console.log(`[roleqa-seed] Cleaned Role QA records from local DB "${guardResult.database}" (${guardResult.host}:${guardResult.port}).`);
      return;
    }

    if (flags.reset) {
      await cleanRoleQaData(prisma);
    }

    const passwords = resolvePasswords(existingCreds, flags.rotatePasswords);
    const summary = await seedRoleQaData(prisma, bcrypt, computeRowGpa, passwords);
    writeCredentialsFile(flags.credsFile, process.env.DATABASE_URL, passwords);

    console.log(`[roleqa-seed] ${flags.reset ? 'Reset & seeded' : 'Seeded'} local isolated DB "${guardResult.database}" (${guardResult.host}:${guardResult.port}).`);
    console.log(`[roleqa-seed] Accounts ready (roles 2–5):`);
    console.log(`  - student: ${ROLEQA_ACCOUNTS.student.email} (studentCode=${ROLEQA_ACCOUNTS.student.studentCode}, courses=${summary.courses.join(', ')})`);
    console.log(`  - parent : ${ROLEQA_ACCOUNTS.parent.email} (linked to ${ROLEQA_ACCOUNTS.student.studentCode})`);
    console.log(`  - teacher: ${ROLEQA_ACCOUNTS.teacher.email} (staffRole=${ROLEQA_ACCOUNTS.teacher.role})`);
    console.log(`  - admin  : ${ROLEQA_ACCOUNTS.admin.email} (staffRole=${ROLEQA_ACCOUNTS.admin.role})`);
    console.log(`[roleqa-seed] Credentials written (mode 0600, git-ignored, passwords omitted from stdout): ${flags.credsFile}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

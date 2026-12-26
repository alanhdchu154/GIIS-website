'use strict';

// Safe, pure-JS recursive-descent algebraic expression parser & multi-point equivalence grader.
// No dynamic code execution. Node 20 compatible.

const MAX_EXPR_LENGTH = 120;
const MAX_AST_NODES = 120;
const TOLERANCE = 1e-6;
const TEST_VALUES = [2.3, 5.7, -3.1, 7.4, 11.2, 0.7, 13.5];

function normalizeInput(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u00D7\u00B7\u2217]/g, '*')
    .replace(/\u00F7/g, '/')
    .replace(/\$/g, '')
    .trim();
}

function tokenize(input) {
  const tokens = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let start = i;
      let dots = 0;
      while (i < n && /[0-9.]/.test(input[i])) {
        if (input[i] === '.') dots += 1;
        if (dots > 1) return { ok: false, error: 'INVALID_NUMBER' };
        i += 1;
      }
      const numStr = input.slice(start, i);
      if (numStr === '.') return { ok: false, error: 'INVALID_NUMBER' };
      const val = Number(numStr);
      if (!Number.isFinite(val)) return { ok: false, error: 'INVALID_NUMBER' };
      tokens.push({ type: 'NUM', value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      // Single-letter algebraic variables; adjacent letters like xy become x * y via implicit multiplication
      tokens.push({ type: 'VAR', value: ch.toLowerCase() });
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      tokens.push({ type: 'OP', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i += 1;
      continue;
    }
    return { ok: false, error: 'UNEXPECTED_CHARACTER' };
  }

  // Insert implicit multiplication tokens:
  // NUM VAR (3h), NUM LPAREN (2(x+3)), RPAREN LPAREN ((x+1)(x-1)),
  // RPAREN NUM ((x+1)2), RPAREN VAR ((x+1)x), VAR LPAREN (x(x+1)), VAR VAR (xy)
  const expanded = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const cur = tokens[idx];
    if (idx > 0) {
      const prev = tokens[idx - 1];
      const prevEndsAtom = prev.type === 'NUM' || prev.type === 'VAR' || prev.type === 'RPAREN';
      const curStartsAtom = cur.type === 'VAR' || cur.type === 'LPAREN' || (prev.type === 'RPAREN' && cur.type === 'NUM');
      if (prevEndsAtom && curStartsAtom) {
        expanded.push({ type: 'OP', value: '*' });
      }
    }
    expanded.push(cur);
  }

  return { ok: true, tokens: expanded };
}

function parseExpression(raw) {
  const cleaned = normalizeInput(raw);
  if (!cleaned) return { ok: false, error: 'EMPTY_EXPRESSION' };
  if (cleaned.length > MAX_EXPR_LENGTH) return { ok: false, error: 'EXPRESSION_TOO_LONG' };

  const lex = tokenize(cleaned);
  if (!lex.ok) return lex;
  const tokens = lex.tokens;
  if (tokens.length === 0) return { ok: false, error: 'EMPTY_EXPRESSION' };

  let pos = 0;
  let nodes = 0;
  const variables = new Set();

  function node(obj) {
    nodes += 1;
    if (nodes > MAX_AST_NODES) throw new Error('EXPRESSION_TOO_COMPLEX');
    return obj;
  }

  function peek() {
    return tokens[pos] || null;
  }

  function consume() {
    const t = tokens[pos];
    pos += 1;
    return t;
  }

  function parseAddSub() {
    let left = parseMulDiv();
    while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      left = node({ kind: 'BIN', op, left, right });
    }
    return left;
  }

  function parseMulDiv() {
    let left = parseUnary();
    while (peek() && peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      left = node({ kind: 'BIN', op, left, right });
    }
    return left;
  }

  function parseUnary() {
    if (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const expr = parseUnary();
      return op === '-' ? node({ kind: 'NEG', expr }) : expr;
    }
    return parsePower();
  }

  function parsePower() {
    let base = parsePrimary();
    if (peek() && peek().type === 'OP' && peek().value === '^') {
      consume();
      const exp = parseUnary();
      base = node({ kind: 'BIN', op: '^', left: base, right: exp });
    }
    return base;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('UNEXPECTED_EOF');
    if (tok.type === 'NUM') {
      consume();
      return node({ kind: 'NUM', value: tok.value });
    }
    if (tok.type === 'VAR') {
      consume();
      variables.add(tok.value);
      return node({ kind: 'VAR', name: tok.value });
    }
    if (tok.type === 'LPAREN') {
      consume();
      const inner = parseAddSub();
      if (!peek() || peek().type !== 'RPAREN') {
        throw new Error('UNMATCHED_PAREN');
      }
      consume();
      return inner;
    }
    throw new Error('UNEXPECTED_TOKEN');
  }

  try {
    const ast = parseAddSub();
    if (pos !== tokens.length) {
      return { ok: false, error: 'TRAILING_TOKENS' };
    }
    return { ok: true, ast, variables: Array.from(variables).sort(), normalized: cleaned };
  } catch (err) {
    return { ok: false, error: err.message || 'PARSE_ERROR' };
  }
}

function evaluateAst(ast, env) {
  switch (ast.kind) {
    case 'NUM':
      return ast.value;
    case 'VAR': {
      const v = env[ast.name];
      if (!Number.isFinite(v)) return NaN;
      return v;
    }
    case 'NEG':
      return -evaluateAst(ast.expr, env);
    case 'BIN': {
      const l = evaluateAst(ast.left, env);
      const r = evaluateAst(ast.right, env);
      if (!Number.isFinite(l) || !Number.isFinite(r)) return NaN;
      switch (ast.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return Math.abs(r) < 1e-12 ? NaN : l / r;
        case '^': {
          if (Math.abs(r) > 6) return NaN;
          const out = Math.pow(l, r);
          return Number.isFinite(out) ? out : NaN;
        }
        default: return NaN;
      }
    }
    default:
      return NaN;
  }
}

function stripOptionalLhs(raw) {
  const cleaned = normalizeInput(raw);
  const eqParts = cleaned.split('=');
  if (eqParts.length === 2 && /^[a-zA-Z]\s*$/.test(eqParts[0].trim())) {
    return eqParts[1].trim();
  }
  return cleaned;
}

function areAstsEquivalent(astA, astB, vars) {
  const varList = Array.from(new Set(vars)).sort();
  if (varList.length === 0) {
    const a = evaluateAst(astA, {});
    const b = evaluateAst(astB, {});
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= TOLERANCE;
  }
  let validChecks = 0;
  for (let i = 0; i < TEST_VALUES.length; i += 1) {
    const env = {};
    for (let vIdx = 0; vIdx < varList.length; vIdx += 1) {
      env[varList[vIdx]] = TEST_VALUES[(i + vIdx * 2) % TEST_VALUES.length] + vIdx * 0.13;
    }
    const a = evaluateAst(astA, env);
    const b = evaluateAst(astB, env);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    validChecks += 1;
    const scale = Math.max(1, Math.abs(a), Math.abs(b));
    if (Math.abs(a - b) > TOLERANCE * scale) {
      return false;
    }
  }
  return validChecks >= 3;
}

/**
 * Derive automatic linear-rule distractors when expectedExpression is linear b + m*v
 * and no explicit distractors match.
 */
function buildAutoLinearDistractors(expectedAst, vars) {
  if (vars.length !== 1) return [];
  const v = vars[0];
  const f0 = evaluateAst(expectedAst, { [v]: 0 });
  const f1 = evaluateAst(expectedAst, { [v]: 1 });
  const f2 = evaluateAst(expectedAst, { [v]: 2 });
  if (!Number.isFinite(f0) || !Number.isFinite(f1) || !Number.isFinite(f2)) return [];
  const m1 = f1 - f0;
  const m2 = f2 - f1;
  if (Math.abs(m1 - m2) > 1e-6) return []; // not linear
  const b = Math.round(f0 * 1e6) / 1e6;
  const m = Math.round(m1 * 1e6) / 1e6;
  if (b === 0 || m === 0 || Math.abs(b - m) < 1e-6) return [];

  return [
    { expression: `(${m}) + (${b})*${v}`, misconceptionId: 'alg1_rate_fixed_fee_swapped' },
    { expression: `(${b} + ${m})*${v}`, misconceptionId: 'alg1_fixed_fee_multiplied' },
    { expression: `(${m})*${v}`, misconceptionId: 'alg1_budget_forgot_fixed_fee' },
  ];
}

function gradeAlgebraicExpression(studentInput, expectedExpression, options = {}) {
  const expectedClean = stripOptionalLhs(expectedExpression);
  const expectedParsed = parseExpression(expectedClean);
  if (!expectedParsed.ok) {
    return {
      ok: false,
      isCorrect: false,
      parseError: 'INVALID_EXPECTED_EXPRESSION',
      detectedMisconceptionId: null,
    };
  }

  const studentClean = stripOptionalLhs(studentInput);
  const studentParsed = parseExpression(studentClean);
  if (!studentParsed.ok) {
    return {
      ok: true,
      isCorrect: false,
      parseError: studentParsed.error,
      detectedMisconceptionId: null,
      feedback: {
        en: 'Could not read that expression. Use numbers, variables (like h or x), +, -, *, /, and parentheses.',
        zh: '无法解析这个算式。请使用数字、字母（如 h 或 x）、+、-、*、/ 和括号。',
      },
    };
  }

  const allowedVars = Array.isArray(options.variables) && options.variables.length > 0
    ? options.variables.map((v) => String(v).toLowerCase())
    : expectedParsed.variables;
  const combinedVars = Array.from(new Set([...allowedVars, ...expectedParsed.variables, ...studentParsed.variables]));

  // Check if student used an unexpected variable name when expected has exactly 1 variable
  const unknownVars = studentParsed.variables.filter((v) => !allowedVars.includes(v));
  if (unknownVars.length > 0) {
    return {
      ok: true,
      isCorrect: false,
      parseError: null,
      unexpectedVariables: unknownVars,
      detectedMisconceptionId: null,
      feedback: {
        en: `Use the variable ${allowedVars.join(', ')} from the problem instead of ${unknownVars.join(', ')}.`,
        zh: `请使用题目中的变量 ${allowedVars.join(', ')}，不要换成 ${unknownVars.join(', ')}。`,
      },
    };
  }

  const isCorrect = areAstsEquivalent(studentParsed.ast, expectedParsed.ast, combinedVars);
  if (isCorrect) {
    return {
      ok: true,
      isCorrect: true,
      parseError: null,
      normalizedStudent: studentParsed.normalized,
      normalizedExpected: expectedParsed.normalized,
      detectedMisconceptionId: null,
      feedback: {
        en: 'Equivalent expression — nicely done!',
        zh: '算式完全等价，做得很好！',
      },
    };
  }

  // Diagnose against explicit knownDistractors first, then auto linear distractors
  const candidates = [
    ...(Array.isArray(options.knownDistractors) ? options.knownDistractors : []),
    ...buildAutoLinearDistractors(expectedParsed.ast, expectedParsed.variables),
  ];

  let detectedMisconceptionId = null;
  for (const cand of candidates) {
    if (!cand || !cand.expression || !cand.misconceptionId) continue;
    const candParsed = parseExpression(stripOptionalLhs(cand.expression));
    if (!candParsed.ok) continue;
    const vars = Array.from(new Set([...combinedVars, ...candParsed.variables]));
    if (areAstsEquivalent(studentParsed.ast, candParsed.ast, vars)) {
      detectedMisconceptionId = cand.misconceptionId;
      break;
    }
  }

  return {
    ok: true,
    isCorrect: false,
    parseError: null,
    normalizedStudent: studentParsed.normalized,
    normalizedExpected: expectedParsed.normalized,
    detectedMisconceptionId,
    feedback: detectedMisconceptionId
      ? {
          en: 'Not equivalent yet — we spotted a specific pattern in your expression.',
          zh: '还不等价——我们识别出了你算式里的具体易错模式。',
        }
      : {
          en: 'Not equivalent to the target expression yet. Test a simple value (like 2) in both to compare.',
          zh: '与目标算式还不等价。试着代入一个简单数字（如 2）比较两边结果。',
        },
  };
}

module.exports = {
  normalizeInput,
  tokenize,
  parseExpression,
  evaluateAst,
  areAstsEquivalent,
  gradeAlgebraicExpression,
};

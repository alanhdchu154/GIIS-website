# GIIS Misconception-Driven Learning Specification (v1)

**Purpose:** Move GIIS from right/wrong grading to **root-cause misconception diagnosis** ("understand *why* a student missed a problem, not just *that* they missed it") across both free public practice (`/try/algebra/`) and paid self-study modules (`/self-study/algebra`, plus future Pre-Algebra, Geometry, Algebra II), while preserving GIIS's zero-routine-staffing, automated-delivery, zero-PII architecture.

---

## 1. Phase 1 Investigation Summary (Baseline `75c5bb1e`)

### What `/try/algebra/` Already Had
- 6 core diagnostic items (3 Guided Q1–Q3 with immediate feedback + 3 Transfer Q4–Q6 with withheld feedback), 4 unscored Extra Practice items (P0–P3), and Day-2 / Day-7 delayed review items (v1/v2/v3).
- 4-route skill routing via `nextSkill()`: `0` (Read the quantity), `1` (Write the rule), `2` (Check a budget), `3` (Compare two plans).
- Partial per-choice `help[]` hints on Q1–Q3 and P2–P3, plus ad-hoc wrong-choice strings hardcoded inside `remediationFor()` and `report()`.
- Paid self-study reference (`server/src/selfStudy/diagnostic.js` & `remediation.js`): classifies into 4 routes (`calculate`, `read-problem`, `separate-fees`, `apply-rule`) and already uses option-keyed `hints` (`b`, `c`), making alignment straightforward.

### Exact Gaps Found
1. **Unmapped distractors:** Core transfer items **Q4, Q5, Q6**, extra practice **P0, P1**, and **all Day-2/Day-7 review items** had no structured `misconceptionId` or per-choice `help[]` feedback in item-level review.
2. **No step-level credit (Layer 2):** Feedback only printed a flat text paragraph. It never showed the 3-step chain (**Read quantities → Write the rule → Compute/Compare**) to highlight *which steps the student's wrong choice implies they understood* vs. *where reasoning broke*.
3. **No careless/guess vs. concept separation (Layer 3):** Rushed arithmetic slips and blind guesses were treated identically to genuine conceptual confusion.
4. **Generic right/wrong report:** `report()` displayed a binary `Correct / Review` table and based advice solely on the *first* missed transfer item (`answers.slice(3)`), ignoring cross-question misconception patterns across all 6 items (e.g., repeating `rate_fixed_fee_swapped` on both Q2 and Q5).

---

## 2. Standardized Cross-Subject JSON Schema

Every GIIS diagnostic, remediation, or review item across subjects (Algebra I, Pre-Algebra, Geometry, Algebra II) follows this reusable schema:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "GIISMisconceptionEntry",
  "type": "object",
  "required": [
    "misconceptionId",
    "subject",
    "skillId",
    "bilingualLabel",
    "distractorRule",
    "pinpointExplanation",
    "stepBroken",
    "stepsIntact",
    "microCheck"
  ],
  "properties": {
    "misconceptionId": {
      "type": "string",
      "pattern": "^[a-z0-9]+_[a-z0-9_]+$",
      "description": "Stable cross-item root-cause ID, e.g. alg1_rate_fixed_fee_swapped"
    },
    "subject": {
      "type": "string",
      "enum": ["algebra-1", "pre-algebra", "geometry", "algebra-2"]
    },
    "skillId": {
      "type": "integer",
      "minimum": 0,
      "description": "Skill route index (Algebra I linear word problems: 0=read_quantities, 1=write_rule, 2=check_budget, 3=compare_plans)"
    },
    "bilingualLabel": {
      "type": "object",
      "required": ["en", "zh"],
      "properties": {
        "en": { "type": "string" },
        "zh": { "type": "string" }
      }
    },
    "distractorRule": {
      "type": "string",
      "description": "Exact mathematical/reading derivation that produces this wrong answer"
    },
    "pinpointExplanation": {
      "type": "object",
      "required": ["en", "zh"],
      "description": "1 crisp sentence naming WHY the student got that exact wrong number/expression",
      "properties": {
        "en": { "type": "string" },
        "zh": { "type": "string" }
      }
    },
    "stepBroken": {
      "type": "string",
      "enum": ["read_quantities", "write_rule", "compute", "compare"]
    },
    "stepsIntact": {
      "type": "array",
      "items": {
        "type": "string",
        "enum": ["read_quantities", "write_rule", "compute", "compare"]
      },
      "description": "Earlier reasoning steps that choosing this distractor suggests the student got RIGHT"
    },
    "microCheck": {
      "type": "object",
      "required": ["prompt", "expected"],
      "description": "Targeted 1-step verification check to confirm the misconception is cleared",
      "properties": {
        "prompt": {
          "type": "object",
          "required": ["en", "zh"],
          "properties": {
            "en": { "type": "string" },
            "zh": { "type": "string" }
          }
        },
        "expected": {
          "type": "object",
          "required": ["en", "zh"],
          "properties": {
            "en": { "type": "string" },
            "zh": { "type": "string" }
          }
        }
      }
    }
  }
}
```

### Item-Level Binding
Each multiple-choice question binds a parallel `misconceptions` array (same length as `choices`, with `null` at index `key`):
```json
{
  "id": "q2_guided_rule",
  "skillId": 1,
  "choices": ["(5 + 3) × h", "3 + 5 × h", "5 + 3 × h"],
  "key": 2,
  "misconceptions": ["alg1_fixed_fee_multiplied", "alg1_rate_fixed_fee_swapped", null],
  "help": [
    "This charges a new unlock fee every hour.",
    "This swaps the one-time fee and the hourly rate.",
    ""
  ]
}
```

---

## 3. Algebra I Misconception Taxonomy (Complete Mapping for `/try/algebra/`)

| `misconceptionId` | Skill | `stepBroken` | `stepsIntact` | Label (EN / ZH) | Mathematical / Reading Distractor Rule | Mapped `/try/algebra/` Wrong Choices |
|---|---|---|---|---|---|---|
| `alg1_rate_as_quantity` | 0 | `read_quantities` | `[]` | Rate confused with quantity / 把单价当成数量 | Picks the per-unit dollar rate (`m`) instead of the counted quantity (`x`). | Q1[0]=`3`, Q4[0]=`4` (v1 Q4[1]=`4`), P0[2]=`3`, Rev0(v2/v3 D7[1]=`3 seats`, D1[2]=`5 lanes`; v1 D1[1]=`4 kg`, D7[0]=`2 min`) |
| `alg1_fixed_fee_as_quantity` | 0 | `read_quantities` | `[]` | One-time fee confused with quantity / 把固定费当成数量 | Picks the one-time flat dollar fee (`b`) instead of the duration/count. | Q1[2]=`5`, v1 Q4[0]=`6` |
| `alg1_billing_basis_mismatch` | 0 | `read_quantities` | `[]` | Wrong billing basis (booked vs. used) / 计费基准看反（预订 vs. 实际使用） | Correctly distinguishes time/count from dollars, but picks the unbilled time/count instead of the billed basis. | Q4[1]=`3`, P0[0]=`6`, Rev0(v2/v3 D7[0]=`8 seats`, D1[0]=`4 lanes`) |
| `alg1_total_cost_as_quantity` | 0 | `read_quantities` | `[]` | Computed total confused with input quantity / 把算出的总价当成原始数量 | Multiplies `m × x` and attaches the quantity's unit instead of reading `x`. | Rev0(v1 D1[2]=`20 kg`, D7[1]=`18 min`) |
| `alg1_fixed_fee_multiplied` | 1 | `write_rule` | `["read_quantities"]` | One-time fee multiplied by quantity / 把固定费也乘了数量 | Reads `b` and `m` accurately, then writes `(b + m) × x` or `(b+m)x`, charging the flat fee on every unit. | Q2[0]=`(5+3)×h`, Q5[1]=`(8+2)×n`, P1[2]=`12×k`, Rev1(D7[2]=`(9+4)×n`, D1[1]=`(8+3)×n`) |
| `alg1_rate_fixed_fee_swapped` | 1 | `write_rule` | `["read_quantities"]` | Fixed fee and per-unit rate swapped / 固定费与单价对调 | Uses linear structure `a + b × x` correctly, but attaches `x` to the flat fee (`m + b × x`). | Q2[1]=`3+5×h`, Q5[2]=`2+8×n`, P1[0]=`3+9×k`, Rev1(D7[1]=`4+9×n`, D1[0]=`3+8×n`) |
| `alg1_budget_round_up_over_limit` | 2 | `compute` | `["read_quantities", "write_rule"]` | Rounded up remainder over budget / 有余数时向上取整超出预算 | Deducts fixed fee `B − b`, divides by `m`, and rounds UP (or adds 1), exceeding budget `B`. | Q3[1]=`5`, Q6[0]=`5`, Rev2(v3 D7[2]=`8`, D1[1]=`7`; v2 D7[1]=`5`, D1[1]=`5`) |
| `alg1_budget_forgot_fixed_fee` | 2 | `write_rule` | `["read_quantities"]` | Divided total budget without deducting fixed fee / 没先扣固定费就直接除 | Computes `floor(B / m)` (or `ceil(B / m)`) without subtracting one-time fee `b`. | Q3[2]=`6`, Q6[2]=`6`, P2[0]=`6`, Rev2(v3 D1[2]=`8`, v2 D1[2]=`6`) |
| `alg1_budget_undercount_leftover` | 2 | `compute` | `["read_quantities", "write_rule"]` | Stopped short with enough left for one more / 少算一次（余款还够再买一次） | Deducts fixed fee but stops 1 unit short when `B − (b + m×k) ≥ m`. | P2[1]=`4`, Rev2(v3 D7[0]=`6`, v2 D7[0]=`3`) |
| `alg1_compare_fixed_diff_as_answer` | 3 | `compare` | `["read_quantities", "write_rule"]` | Used starting-fee gap as break-even count / 把起步差额直接当成同价次数 | Computes upfront fee gap `|b2 − b1|` (or starting fee) without dividing by per-unit savings `|m1 − m2|`. | P3[2]=`6`, Rev3(v3 D1[0]=`5`, v2 D7[2]=`6`) |
| `alg1_compare_rate_or_off_by_one` | 3 | `compare` | `["read_quantities", "write_rule"]` | Break-even count off by one or confused with rate gap / 同价次数算偏（未代入两边验算） | Miscomputes `|b2 − b1| ÷ |m1 − m2|` or stops at rate gap `|m1 − m2|` without verifying both totals. | P3[1]=`3`, Rev3(v3 D7[0]=`4`, D7[1]=`6`, D1[2]=`2`; v2 D7[0]=`3`, D1[1]=`2`, D1[2]=`4`) |

### Alignment with Paid Self-Study (`server/src/selfStudy/`)
- `diagnostic.js` items (`arithmetic`, `rate`, `reading`, `expression`) map directly onto this same schema by adding `alg1_order_of_operations_left_to_right` (`5 + 3 × 2 = 16`) and `alg1_fixed_fee_grows_with_qty` (rate concept item), while `reading` and `expression` reuse `alg1_rate_as_quantity`, `alg1_fixed_fee_as_quantity`, `alg1_rate_fixed_fee_swapped`, and `alg1_fixed_fee_multiplied`.

---

## 4. The 4-Layer Architecture

1. **Layer 1 — Diagnostic Distractors (Deterministic, Zero Latency):**
   Every wrong multiple-choice option binds a `misconceptionId` and a crisp bilingual `pinpointExplanation` naming the exact mathematical/reading mechanism behind that choice. Never generic "Incorrect."
2. **Layer 2 — Step-Level Checkpoints (Confidence + Precision):**
   For every missed item, render the 3-step reasoning chain (**Read quantities → Write the rule → Compute / Compare**), visually marking steps implied **intact** (✓) vs. the exact step where reasoning **broke** (✕). Students and parents see what is already working before seeing what to fix.
3. **Layer 3 — 5-Second Post-Error Reflection Micro-Check + Misconception Map Report:**
   - On any missed diagnostic question (immediate feedback for Q1–Q3; inside the report for Q4–Q6), offer 4 lightweight, optional 1-tap pills: **Concept mix-up / Misread the wording / Arithmetic slip / Guessed** (`concept` | `misread` | `slip` | `guess`). Never blocks progression.
   - Upgrade the Family / Student Report into a **Misconception Map ("Why You Missed It" / 「错因地图」)**:
     - Highlights **what the student already did right** first.
     - Groups all missed items (Q1–Q6) by `misconceptionId` (e.g., *"2 missed questions share the same root cause: Fixed fee and per-unit rate swapped — Q2, Q5"*).
     - Separates self-reported **slips / guesses** from **concept gaps** so parents and students don't misdiagnose a careless mistake as a conceptual failure.
     - Names the single **highest-leverage misconception to fix first** (prioritizing repeated concept gaps & transfer misses).
4. **Layer 4 — Future Optional LLM Fallback (Constrained, Not Needed for v1):**
   Only when future open-response / handwritten-work items fall outside Layers 1–3 will an optional lightweight LLM call ask at most 1 clarifying question and **strictly classify** the student's reasoning into a valid `misconceptionId` from this taxonomy (never free-form lecturing).

---

## 5. Zero-PII & Measurement Notes

- **100% Client-Side in `/try/algebra/`:** All misconception mappings, step-level checkpoints, and optional reflection tags stay strictly in memory (and optionally in the device-only `localStorage` key `giis.algebra.free-review.v1` when the user clicks "Save on this device").
- **Backwards-Compatible Storage:** Existing v1/v2/v3 saved records without `reflections` continue to load without error.
- **Unchanged Funnel Contract:** `POST /api/public/self-study-funnel` continues to send ONLY `{ event, lang, source }` — zero PII, zero answers, zero reflection tags leave the browser.
- **Strict CSP Preserved:** `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; connect-src 'self'` remains untouched.

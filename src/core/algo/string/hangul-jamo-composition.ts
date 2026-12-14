/**
 * hangul-jamo-composition.ts - Hangul Syllable Composition.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Hangul syllable is a block of three jamo: a leading consonant (L), a vowel
 * (V), and an optional trailing consonant (T). They pack into one code point:
 *
 *     syllable = 0xAC00 + (L * 21 + V) * 28 + T
 *
 * The module reads a jamo sequence and accumulates L, V, and T until a new
 * leading consonant arrives, then flushes the completed block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) over the input code points
 *   Space: O(n) for the composed output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the input jamo.
 *   - Row 1 shows the syllables composed so far.
 *   - The current jamo is YELLOW (comparing); completed syllables are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A syllable needs both L and V; T alone cannot form one.
 *   - Every composed code point lies in U+AC00..U+D7A3.
 *   - Flushing resets all three indices.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const L_BASE = 0x1100;
const V_BASE = 0x1161;
const T_BASE = 0x11a7;
const S_BASE = 0xac00;
const L_COUNT = 19;
const V_COUNT = 21;
const T_COUNT = 28;

function isLeading(cp: number): boolean {
    return cp >= L_BASE && cp < L_BASE + L_COUNT;
}

function isVowel(cp: number): boolean {
    return cp >= V_BASE && cp < V_BASE + V_COUNT;
}

function isTrailing(cp: number): boolean {
    return cp > T_BASE && cp < T_BASE + T_COUNT;
}

function character(id: string, label: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "character" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "\u1112\u1161\u11AB\u1100\u1173\u11AF";
    const jamo = Array.from(text);

    let l = -1;
    let v = -1;
    let t = 0;
    const composed: string[] = [];
    let index = -1;
    let step = 0;
    let pending = "";

    const flush = (): string | null => {
        if (l >= 0 && v >= 0) {
            const code = S_BASE + (l * V_COUNT + v) * T_COUNT + t;
            const syllable = String.fromCodePoint(code);
            composed.push(syllable);
            pending = syllable;
            l = -1;
            v = -1;
            t = 0;
            return syllable;
        }
        if (l >= 0) composed.push(String.fromCodePoint(L_BASE + l));
        if (v >= 0) composed.push(String.fromCodePoint(V_BASE + v));
        if (t > 0) composed.push(String.fromCodePoint(T_BASE + t));
        l = -1;
        v = -1;
        t = 0;
        pending = "";
        return null;
    };

    const frame = (line: number, description: string): VisualFrame => {
        const entities: VisualEntity[] = [];
        jamo.forEach((char, position) => {
            const state: EntityState = position === index ? "comparing" : "idle";
            entities.push(character(`jamo-${position}`, char, 0, position, state));
        });
        composed.forEach((syllable, position) => {
            entities.push(character(`syl-${position}`, syllable, 1, position, "sorted"));
        });
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: {
                l,
                v,
                t,
                composed: composed.join(""),
                pending,
                jamoCount: jamo.length,
                syllableCount: composed.length,
            },
        };
        step += 1;
        return result;
    };

    yield frame(0, "Start a syllable with no leading, vowel, or final.");

    for (index = 0; index < jamo.length; index += 1) {
        const cp = (jamo[index] as string).codePointAt(0) ?? 0;
        yield frame(1, `Visit jamo ${index + 1}: U+${cp.toString(16).toUpperCase()}.`);

        if (isLeading(cp)) {
            if (l >= 0 && v >= 0) {
                const syllable = flush();
                yield frame(5, syllable === null ? "Flush the pending jamo." : `Flush to compose ${syllable}.`);
            }
            l = cp - L_BASE;
            yield frame(2, `Leading consonant index L = ${l}.`);
        } else if (isVowel(cp) && l >= 0) {
            v = cp - V_BASE;
            yield frame(3, `Vowel index V = ${v}.`);
        } else if (isTrailing(cp) && v >= 0) {
            if (t > 0) {
                const syllable = flush();
                yield frame(5, syllable === null ? "Flush the pending jamo." : `Flush to compose ${syllable}.`);
                composed.push(String.fromCodePoint(cp));
            } else {
                t = cp - T_BASE;
                yield frame(4, `Trailing consonant index T = ${t}.`);
            }
        } else {
            composed.push(String.fromCodePoint(cp));
            yield frame(1, `U+${cp.toString(16).toUpperCase()} is not a composable jamo; keep it as is.`);
        }
    }

    index = -1;
    const last = flush();
    yield frame(6, last === null ? "Flush the remaining jamo." : `Flush the final syllable ${last}.`);
    yield frame(7, `Done: composed "${composed.join("")}".`);
}

const module: AlgorithmModule = {
    id: "hangul-jamo-composition",
    name: "Hangul Jamo Composition",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "\u1112\u1161\u11AB\u1100\u1173\u11AF" },
    visualType: "text",
    run,
    pseudocode: [
        "read the jamo sequence",
        "start a syllable with no leading, vowel, or final",
        "if the jamo is a leading consonant, flush and set the leading index",
        "if it is a vowel and a leading consonant is pending, set the vowel index",
        "if it is a trailing consonant and a vowel is pending, set the final index",
        "when a new leading arrives, flush: 0xAC00 + (L*21 + V)*28 + T",
        "flush any pending syllable at the end of the input",
        "done: report the composed text",
    ],
    education: {
        intuition:
            "Hangul is featural: each syllable block is a consonant, a vowel, and often a final consonant stacked together. The Unicode encoding stores the block as one code point using a mixed-radix number, with 19 leading consonants, 21 vowels, and 28 final slots (including none). Composition is therefore just arithmetic once the three jamo are known.",
        invariants: [
            "A composed syllable requires both a leading consonant and a vowel.",
            "The trailing index is zero when no final consonant was read.",
            "Every flushed syllable lies in the Hangul Syllables block.",
        ],
        correctness:
            "The mixed-radix formula is exactly the Unicode syllable layout, so whenever L and V are set the produced code point is the intended block. Reading jamo left to right and flushing on the next leading consonant groups each L V T triple with its own syllable. Resetting the indices after a flush prevents one jamo from leaking into the next block.",
        complexityRationale:
            "Each jamo is inspected once and each flush does constant work, so the pass is linear. The output stores one entry per composed syllable or kept code point, so space is linear as well.",
        uses: [
            "Normalizing Korean text keyed as jamo",
            "Text input methods that assemble syllables as you type",
            "Teaching mixed-radix encodings",
        ],
        references: [
            "The Unicode Standard, Hangul Syllable Composition (Chapter 3)",
            "Korean Industrial Standards, KS X 1026-1",
        ],
        workedExample:
            "For the jamo H, a, n the indices are L=18, V=0, T=4, giving 0xAC00 + (18*21 + 0)*28 + 4 = U+D55C, the syllable 한. The next leading consonant flushes it before 글 is built from L=0, V=5, T=8.",
    },
};

export default module;

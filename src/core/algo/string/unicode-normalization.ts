/**
 * unicode-normalization.ts - Canonical normalization to NFC.
 *
 * NFC has three phases: fully decompose every character canonically, stably
 * sort the combining marks of each starter segment by combining class, then
 * recompose starter plus mark pairs when the pair has a composite and the mark
 * is not blocked by an earlier mark of equal or higher class. Hangul syllables
 * decompose and compose algorithmically from the jamo letters.
 *
 *   Time:  O(n²) worst case for the stable reordering of n marks
 *   Space: O(n) for the working arrays
 *
 * The Latin tables cover the Latin-1 supplement and the common Latin Extended-A
 * letters; code points outside the tables are treated as atomic, which leaves
 * already-normalized text unchanged.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Pair = [composite: string, first: string, second: string];

const LATIN: Pair[] = [
    ["À", "A", "\u0300"],
    ["Á", "A", "\u0301"],
    ["Â", "A", "\u0302"],
    ["Ã", "A", "\u0303"],
    ["Ä", "A", "\u0308"],
    ["Å", "A", "\u030A"],
    ["Ç", "C", "\u0327"],
    ["È", "E", "\u0300"],
    ["É", "E", "\u0301"],
    ["Ê", "E", "\u0302"],
    ["Ë", "E", "\u0308"],
    ["Ì", "I", "\u0300"],
    ["Í", "I", "\u0301"],
    ["Î", "I", "\u0302"],
    ["Ï", "I", "\u0308"],
    ["Ñ", "N", "\u0303"],
    ["Ò", "O", "\u0300"],
    ["Ó", "O", "\u0301"],
    ["Ô", "O", "\u0302"],
    ["Õ", "O", "\u0303"],
    ["Ö", "O", "\u0308"],
    ["Ù", "U", "\u0300"],
    ["Ú", "U", "\u0301"],
    ["Û", "U", "\u0302"],
    ["Ü", "U", "\u0308"],
    ["Ý", "Y", "\u0301"],
    ["à", "a", "\u0300"],
    ["á", "a", "\u0301"],
    ["â", "a", "\u0302"],
    ["ã", "a", "\u0303"],
    ["ä", "a", "\u0308"],
    ["å", "a", "\u030A"],
    ["ç", "c", "\u0327"],
    ["è", "e", "\u0300"],
    ["é", "e", "\u0301"],
    ["ê", "e", "\u0302"],
    ["ë", "e", "\u0308"],
    ["ì", "i", "\u0300"],
    ["í", "i", "\u0301"],
    ["î", "i", "\u0302"],
    ["ï", "i", "\u0308"],
    ["ñ", "n", "\u0303"],
    ["ò", "o", "\u0300"],
    ["ó", "o", "\u0301"],
    ["ô", "o", "\u0302"],
    ["õ", "o", "\u0303"],
    ["ö", "o", "\u0308"],
    ["ù", "u", "\u0300"],
    ["ú", "u", "\u0301"],
    ["û", "u", "\u0302"],
    ["ü", "u", "\u0308"],
    ["ý", "y", "\u0301"],
    ["ÿ", "y", "\u0308"],
    ["Ā", "A", "\u0304"],
    ["ā", "a", "\u0304"],
    ["Ă", "A", "\u0306"],
    ["ă", "a", "\u0306"],
    ["Ą", "A", "\u0328"],
    ["ą", "a", "\u0328"],
    ["Ć", "C", "\u0301"],
    ["ć", "c", "\u0301"],
    ["Č", "C", "\u030C"],
    ["č", "c", "\u030C"],
    ["Ď", "D", "\u030C"],
    ["ď", "d", "\u030C"],
    ["Ē", "E", "\u0304"],
    ["ē", "e", "\u0304"],
    ["Ę", "E", "\u0328"],
    ["ę", "e", "\u0328"],
    ["Ě", "E", "\u030C"],
    ["ě", "e", "\u030C"],
    ["Ğ", "G", "\u0306"],
    ["ğ", "g", "\u0306"],
    ["Ģ", "G", "\u0327"],
    ["ģ", "g", "\u0327"],
    ["Ī", "I", "\u0304"],
    ["ī", "i", "\u0304"],
    ["Į", "I", "\u0328"],
    ["į", "i", "\u0328"],
    ["Ń", "N", "\u0301"],
    ["ń", "n", "\u0301"],
    ["Ņ", "N", "\u0327"],
    ["ņ", "n", "\u0327"],
    ["Ň", "N", "\u030C"],
    ["ň", "n", "\u030C"],
    ["Ō", "O", "\u0304"],
    ["ō", "o", "\u0304"],
    ["Ő", "O", "\u030B"],
    ["ő", "o", "\u030B"],
    ["Ŕ", "R", "\u0301"],
    ["ŕ", "r", "\u0301"],
    ["Ř", "R", "\u030C"],
    ["ř", "r", "\u030C"],
    ["Ś", "S", "\u0301"],
    ["ś", "s", "\u0301"],
    ["Ş", "S", "\u0327"],
    ["ş", "s", "\u0327"],
    ["Š", "S", "\u030C"],
    ["š", "s", "\u030C"],
    ["Ţ", "T", "\u0327"],
    ["ţ", "t", "\u0327"],
    ["Ť", "T", "\u030C"],
    ["ť", "t", "\u030C"],
    ["Ū", "U", "\u0304"],
    ["ū", "u", "\u0304"],
    ["Ů", "U", "\u030A"],
    ["ů", "u", "\u030A"],
    ["Ű", "U", "\u030B"],
    ["ű", "u", "\u030B"],
    ["Ų", "U", "\u0328"],
    ["ų", "u", "\u0328"],
    ["Ź", "Z", "\u0301"],
    ["ź", "z", "\u0301"],
    ["Ż", "Z", "\u0307"],
    ["ż", "z", "\u0307"],
    ["Ž", "Z", "\u030C"],
    ["ž", "z", "\u030C"],
    ["Ȩ", "E", "\u0327"],
    ["ȩ", "e", "\u0327"],
];

const DECOMP = new Map<string, string[]>(
    LATIN.map(([composite, first, second]) => [composite, [first, second]]),
);
const COMPOSE = new Map<string, string>(
    LATIN.map(([composite, first, second]) => [first + second, composite]),
);

const CCC = new Map<string, number>([
    ["\u0300", 230],
    ["\u0301", 230],
    ["\u0302", 230],
    ["\u0303", 230],
    ["\u0304", 230],
    ["\u0306", 230],
    ["\u0307", 230],
    ["\u0308", 230],
    ["\u0309", 230],
    ["\u030A", 230],
    ["\u030B", 230],
    ["\u030C", 230],
    ["\u031B", 216],
    ["\u0323", 220],
    ["\u0324", 220],
    ["\u0325", 220],
    ["\u0326", 220],
    ["\u0327", 202],
    ["\u0328", 202],
    ["\u0331", 220],
]);

const S_BASE = 0xac00;
const L_BASE = 0x1100;
const V_BASE = 0x1161;
const T_BASE = 0x11a7;
const L_COUNT = 19;
const V_COUNT = 21;
const T_COUNT = 28;
const N_COUNT = V_COUNT * T_COUNT;
const S_COUNT = L_COUNT * N_COUNT;

function combiningClass(ch: string): number {
    return CCC.get(ch) ?? 0;
}

function isHangulSyllable(cp: number): boolean {
    return cp >= S_BASE && cp < S_BASE + S_COUNT;
}

function decomposeChar(ch: string, out: string[]): void {
    const parts = DECOMP.get(ch);
    if (parts) {
        for (const part of parts) decomposeChar(part, out);
        return;
    }
    const cp = ch.codePointAt(0) ?? 0;
    if (isHangulSyllable(cp)) {
        const index = cp - S_BASE;
        out.push(String.fromCodePoint(L_BASE + Math.floor(index / N_COUNT)));
        out.push(String.fromCodePoint(V_BASE + Math.floor((index % N_COUNT) / T_COUNT)));
        const trailing = index % T_COUNT;
        if (trailing !== 0) out.push(String.fromCodePoint(T_BASE + trailing));
        return;
    }
    out.push(ch);
}

function composePair(a: string, b: string): string | null {
    const direct = COMPOSE.get(a + b);
    if (direct) return direct;
    const ac = a.codePointAt(0) ?? 0;
    const bc = b.codePointAt(0) ?? 0;
    if (ac >= L_BASE && ac < L_BASE + L_COUNT && bc >= V_BASE && bc < V_BASE + V_COUNT) {
        return String.fromCodePoint(S_BASE + ((ac - L_BASE) * V_COUNT + (bc - V_BASE)) * T_COUNT);
    }
    if (
        isHangulSyllable(ac) &&
        (ac - S_BASE) % T_COUNT === 0 &&
        bc > T_BASE &&
        bc < T_BASE + T_COUNT
    ) {
        return String.fromCodePoint(ac + (bc - T_BASE));
    }
    return null;
}

function makeText(items: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(items.join("")).map((char) => {
        const index = Number(char.metadata["index"]);
        const ch = items[index] ?? "";
        return {
            ...char,
            label: combiningClass(ch) > 0 ? `◌${ch}` : ch,
            state: states.get(index) ?? "idle",
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "e\u0301\u0327";
    const original = Array.from(text);

    let step = 0;
    const frame = (
        items: string[],
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(items, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { codes: items.slice(), ...meta },
    });

    yield frame(original, `Normalize "${text}" to NFC.`, 0, new Map(), { phase: "split" });
    step += 1;

    // Phase 1: full canonical decomposition.
    const decomposed: string[] = [];
    for (let i = 0; i < original.length; i += 1) {
        const parts: string[] = [];
        decomposeChar(original[i] ?? "", parts);
        const before = decomposed.length;
        decomposed.push(...parts);
        const view = [...decomposed, ...original.slice(i + 1)];
        const states = new Map<number, EntityState>();
        for (let k = 0; k < before; k += 1) states.set(k, "sorted");
        for (let k = before; k < decomposed.length; k += 1) states.set(k, "comparing");
        yield frame(
            view,
            parts.length === 1 && parts[0] === original[i]
                ? `"${original[i]}" has no canonical decomposition.`
                : `"${original[i]}" decomposes to ${parts
                      .map((p) =>
                          combiningClass(p) > 0
                              ? `U+${(p.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`
                              : `"${p}"`,
                      )
                      .join(" + ")}.`,
            1,
            states,
            { phase: "decompose", position: i },
        );
        step += 1;
    }

    // Phase 2: stable canonical ordering within each starter segment.
    const ordered = decomposed.slice();
    let segmentStart = 0;
    for (let i = 1; i <= ordered.length; i += 1) {
        const atEnd = i === ordered.length;
        if (atEnd || combiningClass(ordered[i] ?? "") === 0) {
            const segment = ordered.slice(segmentStart, i);
            const sorted = segment.slice().sort((a, b) => combiningClass(a) - combiningClass(b));
            const changed = sorted.some((ch, index) => ch !== segment[index]);
            for (let k = 0; k < sorted.length; k += 1) ordered[segmentStart + k] = sorted[k] ?? "";
            const states = new Map<number, EntityState>();
            for (let k = segmentStart; k < i; k += 1) states.set(k, changed ? "swapped" : "sorted");
            yield frame(
                ordered.slice(),
                changed
                    ? `Reorder marks in positions ${segmentStart}..${i - 1} by combining class.`
                    : `Positions ${segmentStart}..${i - 1} are already in canonical order.`,
                2,
                states,
                { phase: "reorder", segment: [segmentStart, i] },
            );
            step += 1;
            segmentStart = i;
        }
    }

    // Phase 3: canonical composition.
    const out: string[] = [];
    let starterPos = -1;
    let lastClass = 0;
    for (let i = 0; i < ordered.length; i += 1) {
        const ch = ordered[i] ?? "";
        const charClass = combiningClass(ch);
        const states = new Map<number, EntityState>();
        for (let k = 0; k < i; k += 1) states.set(k, "sorted");
        states.set(i, "comparing");
        yield frame(
            out.length > 0 ? [...out, ...ordered.slice(i)] : ordered.slice(),
            `Read "${ch}" (class ${charClass}).`,
            3,
            states,
            {
                phase: "compose",
                position: i,
                starter: starterPos,
            },
        );
        step += 1;

        let composite: string | null = null;
        if (starterPos >= 0 && (lastClass < charClass || lastClass === 0)) {
            composite = composePair(out[starterPos] ?? "", ch);
        }
        if (composite) {
            out[starterPos] = composite;
            yield frame(out.slice(), `Compose to "${composite}".`, 4, new Map(), {
                phase: "compose",
                composed: composite,
            });
        } else {
            if (charClass === 0) starterPos = out.length;
            out.push(ch);
            lastClass = charClass;
            yield frame(out.slice(), `Keep "${ch}" as its own character.`, 5, new Map(), {
                phase: "keep",
            });
        }
        step += 1;
    }

    yield frame(out, `NFC form: ${out.join("")}.`, 6, new Map(), {
        phase: "done",
        result: out.join(""),
    });
}

const module: AlgorithmModule = {
    id: "unicode-normalization",
    name: "Unicode NFC Normalization",
    category: "string",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { text: "e\u0301\u0327" },
    visualType: "text",
    run,
    pseudocode: [
        "split the text into code points",
        "replace each code point by its full canonical decomposition",
        "stably reorder combining marks by combining class",
        "walk left to right, remembering the last starter",
        "compose the starter with the next mark when the pair exists and is not blocked",
        "keep the mark as-is when composition is blocked or has no composite",
        "return the composed string as the NFC form",
    ],
    education: {
        intuition:
            "Two spellings can look identical while using different code points. NFC gives each visible character one standard spelling: expand everything into base letters plus marks, sort the marks into their canonical order, then greedily glue back every pair that has a precomposed form.",
        invariants: [
            "After decomposition no character has a further canonical decomposition.",
            "Within a starter segment, combining classes are nondecreasing after reordering.",
            "A mark is never composed across a preceding mark whose class is greater than or equal to its own.",
        ],
        correctness:
            "Canonical decomposition and composition are exact inverses for every composable pair, and the blocking rule is exactly the condition under which composition would change the canonical ordering. Sorting is stable, so marks of equal class keep their input order. Running the three phases therefore reaches the unique NFC form defined by Unicode.",
        complexityRationale:
            "Decomposition and composition are linear scans. The stable sort of each segment is bounded by the segment length, and in the worst case one long segment of n marks costs O(n²) with a simple insertion-style ordering. The working arrays hold O(n) code points.",
        uses: [
            "Comparing identifiers and user text",
            "Text input and storage in web forms",
            "Collation and search pre-processing",
        ],
        references: [
            "The Unicode Consortium, Unicode Standard Annex #15: Unicode Normalization Forms",
            "Whistler, 'Unicode Normalization', Unicode technical notes",
        ],
        workedExample:
            'The input "e" + acute + cedilla decomposes to e, acute, cedilla. Reordering puts the cedilla (class 202) before the acute (230), and composition turns e + cedilla into ȩ, leaving ȩ + acute, which has no precomposed form.',
    },
};

export default module;

/**
 * horspool-search.ts – Horspool Search.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(nm) worst, O(n) avg", space: "O(σ)"
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";
function tx(t: string, st: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(t).map((c) => {
        const i = Number((c.metadata as Record<string, unknown>)["index"]);
        return { ...c, state: st.get(i) ?? "idle" };
    });
}
function stAt(pos: number[], s: EntityState): Map<number, EntityState> {
    return new Map(pos.map((p) => [p, s] as [number, EntityState]));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = t.text ?? "ababcabcab";
    const pat = t.pattern ?? "abc";
    let step = 0;
    const F = (
        entities: VisualEntity[],
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { comparisons: 0, matches: [], ...meta },
    });
    yield F(tx(text), `Horspool search for "${pat}".`, 0, { comparisons: 0, matches: [] });
    step += 1;
    const m = pat.length;
    if (m === 0) {
        yield F(tx(text), `Empty pattern "" - nothing to search for.`, 4, {
            comparisons: 0,
            matches: [],
        });
        return;
    }
    const shift = new Map<string, number>();
    for (let i = 0; i < m - 1; i += 1) shift.set(pat[i] as string, m - 1 - i);
    yield F(tx(text), `Bad-char shifts ready (${shift.size} entries).`, 1, {
        comparisons: 0,
        shifts: shift.size,
    });
    step += 1;
    const matches: number[] = [];
    let comparisons = 0;
    let i = 0;
    while (i <= text.length - m) {
        let j = m - 1;
        while (j >= 0 && text[i + j] === pat[j]) j -= 1;
        comparisons += m - 1 - j + (j >= 0 ? 1 : 0);
        const cur = Array.from({ length: m }, (_, k) => i + k);
        if (j < 0) {
            matches.push(i);
            yield F(tx(text, stAt(cur, "path")), `Match: "${pat}" found at index ${i}.`, 2, {
                comparisons,
                matches: [...matches],
            });
            step += 1;
        } else {
            const s = new Map<number, EntityState>(
                cur.map((p) => [p, "comparing"] as [number, EntityState]),
            );
            s.set(i + j, "swapped");
            yield F(
                tx(text, s),
                `Mismatch: text[${i + j}]="${text[i + j]}" vs pattern[${j}]="${pat[j]}"; shifting right.`,
                3,
                {
                    comparisons,
                    shifts: shift.size,
                    matches: [...matches],
                },
            );
            step += 1;
        }
        if (step > 11) break;
        const c = text[i + m - 1] ?? "";
        i += shift.get(c) ?? m;
        if (matches.length > 1) break;
    }
    const fin = new Map<number, EntityState>();
    for (const s0 of matches) for (let k = s0; k < s0 + m; k += 1) fin.set(k, "sorted");
    yield F(
        tx(text, fin),
        matches.length
            ? `"${pat}" found at ${matches.join(", ")}.`
            : `${pat}" does not occur in the text."`,
        4,
        { comparisons, matches },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Horspool is a simplified Boyer-Moore variant that compares right to left but uses only the bad-character rule, keyed on the text character aligned with the pattern's last position. After each attempt it shifts by the precomputed distance for that character, skipping alignments that cannot match.",
        invariants: [
            "The shift table gives, for each character, the distance from its rightmost occurrence in the pattern's non-final positions to the end.",
            "Shifting by that value never skips a valid occurrence of the pattern.",
        ],
        correctness:
            "On a mismatch, the text character at the pattern's last position either is absent from the earlier pattern positions or occurs at a known offset, so no occurrence can begin before the computed shift. Every skipped alignment is therefore impossible and every full comparison is a true match.",
        complexityRationale:
            "Preprocessing the shift table costs O(m + sigma). Searches take O(n) on average with typical shifts and O(nm) in the worst case; space is O(sigma) for the table.",
        uses: [
            "Fast exact string search in editors and tools",
            "A lightweight default substring search",
            "Searching logs and network payloads",
        ],
        references: [
            "Horspool, Practical Fast Searching in Strings, 1980",
            "Navarro and Raffinot, Flexible Pattern Matching in Strings",
        ],
        workedExample:
            'Pattern "abc" in text "ababcabcab": the table maps \'a\' to 2 and \'b\' to 1, and any other character forces a shift of the full length 3. A mismatch at the first window shifts the pattern forward until the window "abc" matches.',
    },
    id: "horspool-search",
    name: "Horspool Search",
    category: "string",
    complexity: { time: "O(nm) worst, O(n) avg", space: "O(σ)" },
    defaultInput: { text: "ababcabcab", pattern: "abc" },
    visualType: "text",
    run,
    pseudocode: [
        "build bad-character shift table from pattern prefix",
        "align pattern at start of text window",
        "compare pattern right to left within window",
        "record match when all characters align",
        "shift by table value of last window character; repeat until window passes text end; report all match positions found",
    ],
};

export default module;

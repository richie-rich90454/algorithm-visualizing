/**
 * q-gram-filter-search.ts – Q-Gram Filter.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(n·q)", space: "O(n)"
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
    const t = (input as { text?: string; pattern?: string; q?: number } | null) ?? {};
    const text = t.text ?? "ababcab";
    const pat = t.pattern ?? "abc";
    const q = t.q ?? 2;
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
    yield F(tx(text), `Q-gram filter (q=${q}) for "${pat}" in "${text}".`, 0, {
        comparisons: 0,
        matches: [],
    });
    step += 1;
    if (pat.length === 0) {
        yield F(tx(text), `Empty pattern "" - nothing to search for.`, 4, {
            comparisons: 0,
            matches: [],
        });
        return;
    }
    const grams = (s: string): string[] =>
        Array.from({ length: Math.max(0, s.length - q + 1) }, (_, i) => s.slice(i, i + q));
    const pg = grams(pat);
    yield F(tx(pat, stAt([0], "comparing")), `Pattern grams: [${pg.join(", ")}].`, 1, {
        comparisons: 0,
        pg,
    });
    step += 1;
    const matches: number[] = [];
    let comparisons = 0;
    for (let i = 0; i + pat.length <= text.length && step < 10; i += 1) {
        comparisons += 1;
        const w = text.slice(i, i + pat.length);
        const wg = new Set(grams(w));
        const common = pg.filter((g) => wg.has(g)).length;
        const need = Math.max(0, pg.length - q + 1 - 1);
        if (common >= need && w === pat) {
            matches.push(i);
            yield F(
                tx(
                    text,
                    stAt(
                        Array.from({ length: pat.length }, (_, x) => i + x),
                        "path",
                    ),
                ),
                `Window ${i} "${w}": ${common} shared grams, verified as "${pat}".`,
                2,
                { comparisons, matches: [...matches] },
            );
            step += 1;
        } else if (i < 3) {
            yield F(
                tx(text, stAt([i], "comparing")),
                `Window ${i} "${w}": ${common} shared grams (need ${need}).`,
                3,
                {
                    comparisons,
                    matches: [...matches],
                },
            );
            step += 1;
        }
    }
    const fin = new Map<number, EntityState>();
    for (const s0 of matches) for (let x = s0; x < s0 + pat.length; x += 1) fin.set(x, "sorted");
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
            "The q-gram filter quickly discards text windows that cannot match a pattern by comparing the sets of length-q substrings they contain. If a window shares too few q-grams with the pattern, it cannot be a match, so only promising windows need full verification.",
        invariants: [
            "Every q-gram of a true match is a q-gram of the pattern, so a matching window shares all of them.",
            "A window sharing fewer than the required threshold is guaranteed not to be a match and is skipped.",
        ],
        correctness:
            "An exact match has identical q-grams, so the filter never discards a true occurrence. For approximate matching a bound derived from the allowed edits gives the minimum number of shared grams, so windows below it cannot qualify and verification is restricted to candidates without losing answers.",
        complexityRationale:
            "Extracting q-grams from the text is O(nq) and each window's gram count is O(q), giving O(nq) time; storing grams uses O(n) space.",
        uses: [
            "Blocking and filtering in record linkage",
            "Accelerating approximate search in large document collections",
            "A prefilter before edit-distance computation",
        ],
        references: [
            "Navarro, A Guided Tour to Approximate String Matching, 2001",
            "Gravano et al., Using q-grams in a DBMS for Approximate String Processing",
        ],
        workedExample:
            'For pattern "abc" with q=2 the grams are "ab" and "bc". Scanning "ababcab", the window "abc" at index 2 shares both grams and is verified as a match, while a window like "bab" shares fewer grams and is skipped.',
    },
    id: "q-gram-filter-search",
    name: "Q-Gram Filter",
    category: "string",
    complexity: { time: "O(n·q)", space: "O(n)" },
    defaultInput: { text: "ababcab", pattern: "abc", q: 2 },
    visualType: "text",
    run,
    pseudocode: [
        "split pattern into overlapping q-grams",
        "count required common grams from error bound",
        "slide window across text extracting grams",
        "count shared grams between window and pattern",
        "verify windows meeting threshold by direct compare; record verified window as true match; report all match positions found",
    ],
};

export default module;

/**
 * myers-bitparallel-approx.ts – Myers Bit-Parallel Approx.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O((n·m)/w)", space: "O(σ)"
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
    const t = (input as { text?: string; pattern?: string; k?: number } | null) ?? {};
    const text = t.text ?? "ababcab";
    const pat = t.pattern ?? "abc";
    const k = Math.max(0, Math.floor(t.k ?? 1));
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
    yield F(tx(text), `Approx search "${pat}" with k=${k} (bit-parallel).`, 0, {
        comparisons: 0,
        matches: [],
    });
    step += 1;
    if (pat.length === 0) {
        yield F(tx(text), `Empty pattern "" - nothing to search for.`, 4, { matches: [] });
        return;
    }
    const m = pat.length;
    const peq = new Map<string, bigint>();
    for (let i = 0; i < m; i += 1) {
        const c = pat[i]!;
        peq.set(c, (peq.get(c) ?? 0n) | (1n << BigInt(i)));
    }
    yield F(tx(pat), `Peq bitmasks ready for m=${m}.`, 1, {
        comparisons: 0,
        masks: [...peq].map(([c, bits]) => `${c}:${bits.toString(2)}`).join(" "),
    });
    step += 1;

    const mask = (1n << BigInt(m)) - 1n;
    const high = 1n << BigInt(m - 1);
    let pv = ~0n;
    let mv = 0n;
    let score = m;
    const matches: number[] = [];
    let comparisons = 0;
    let frames = 0;
    const frameCap = 60;
    yield F(tx(text), `Initialize Pv=all ones, Mv=0, score=${score}.`, 2, { score });
    step += 1;
    for (let j = 0; j < text.length; j += 1) {
        const c = text[j]!;
        const eq = peq.get(c) ?? 0n;
        const xv = eq | mv;
        const xh = (((eq & pv) + pv) ^ pv) | eq;
        let ph = mv | ~(xh | pv);
        let mh = pv & xh;
        if (ph & high) score += 1;
        if (mh & high) score -= 1;
        // Free start: dp[0][j] = 0, so the first row delta shifted in is 0.
        ph = ph << 1n;
        mh = mh << 1n;
        pv = mh | ~(xv | ph);
        mv = ph & xv;
        comparisons += 1;
        if (frames < frameCap) {
            yield F(
                tx(text, stAt([j], "comparing")),
                `Update on "${c}": Pv=${(pv & mask).toString(2)}, Mv=${(mv & mask).toString(2)}.`,
                2,
                { score, j },
            );
            step += 1;
            frames += 1;
            yield F(
                tx(text, stAt([j], "comparing")),
                `Distance ${score} at position ${j}${score <= k ? ` (within k=${k})` : ""}.`,
                3,
                { score, j },
            );
            step += 1;
            frames += 1;
        }
        const start = j - m + 1;
        if (score <= k && start >= 0) {
            matches.push(start);
            if (frames < frameCap) {
                yield F(
                    tx(
                        text,
                        stAt(
                            Array.from({ length: m }, (_, x) => start + x),
                            "path",
                        ),
                    ),
                    `Match ending at ${j}: start ${start} within k=${k}.`,
                    4,
                    { score, matches: [...matches] },
                );
                step += 1;
                frames += 1;
            }
        }
    }
    const fin = new Map<number, EntityState>();
    for (const s0 of matches) for (let x = s0; x < s0 + m; x += 1) fin.set(x, "sorted");
    yield F(
        tx(text, fin),
        matches.length ? `Approx hits at ${matches.join(", ")}.` : "No hit within k.",
        4,
        { comparisons, matches, k },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Myers' bit-parallel algorithm searches a pattern with up to k mismatches by packing an entire dynamic-programming column into one machine word. Equality masks per character and a few bit operations update all DP cells at once, so each text character costs only a handful of word operations.",
        invariants: [
            "The bit vector encodes the vertical deltas of the current DP column, from which the edit distance at each pattern position is read via the count of set bits.",
            "A reported window's score never exceeds k.",
        ],
        correctness:
            "The bit recurrence is an algebraic rewriting of the Levenshtein DP recurrence, so the vector after each character represents the exact edit distances between the pattern and the text suffix ending there. When the high bit indicates distance at most k, a full approximate match ends at that position.",
        complexityRationale:
            "Each text character uses a constant number of word operations, giving O(n) time when the pattern fits in a word or O(n·ceil(m/w)) generally, reported as O((n·m)/w). Equality masks need O(sigma) words of space.",
        uses: [
            "Fast approximate search in genome sequencers",
            "Typo-tolerant search in large text",
            "Spelling correction and pattern discovery",
        ],
        references: [
            "Myers, A Fast Bit-Vector Algorithm for Approximate String Matching Based on Dynamic Programming, 1999",
            "Navarro and Raffinot, Flexible Pattern Matching in Strings",
        ],
        workedExample:
            'Searching "abc" with k=1 in "ababcab": equality masks mark where each character matches a pattern position, and sliding the bit state reveals windows such as "aba" at index 0 whose edit distance to "abc" is at most 1.',
    },
    id: "myers-bitparallel-approx",
    name: "Myers Bit-Parallel Approx",
    category: "string",
    complexity: { time: "O((n·m)/w)", space: "O(σ)" },
    defaultInput: { text: "ababcab", pattern: "abc", k: 1 },
    visualType: "text",
    run,
    pseudocode: [
        "precompute equality bitmasks for pattern alphabet",
        "initialize bit vectors for edit distance zero",
        "update vectors with bit-parallel edit operations",
        "derive current distance from horizontal delta",
        "record match when distance within threshold k; advance window by one text character; report approximate match positions",
    ],
};

export default module;

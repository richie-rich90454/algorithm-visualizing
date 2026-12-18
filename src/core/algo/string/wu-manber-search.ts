/**
 * wu-manber-search.ts – Wu-Manber.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(n + m) avg", space: "O(σ²)"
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
    const t = (input as { text?: string; patterns?: string[] } | null) ?? {};
    const text = t.text ?? "ababcab";
    const pats = ((t.patterns ?? ["ab", "bc"]) as unknown[]).filter(
        (p): p is string => typeof p === "string" && p.length > 0,
    );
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
    yield F(tx(text), `Wu-Manber multi-search for [${pats.join(", ")}].`, 0, {
        comparisons: 0,
        hits: [],
    });
    step += 1;
    if (pats.length === 0 || text.length === 0) {
        yield F(tx(text), "Nothing to search: an empty text or pattern list.", 4, {
            comparisons: 0,
            hits: [],
        });
        return;
    }
    const m = Math.min(...pats.map((p) => p.length));
    const B = Math.min(2, m);
    const defaultShift = m - B + 1;
    const shift = new Map<string, number>();
    for (const p of pats) {
        for (let i = B - 1; i < m; i += 1) {
            const block = p.slice(i - B + 1, i + 1);
            shift.set(block, Math.min(shift.get(block) ?? defaultShift, m - i - 1));
        }
    }
    yield F(
        tx(text),
        `Block shift table on min length ${m} with block size ${B} (default shift ${defaultShift}).`,
        1,
        { comparisons: 0, blockSize: B, defaultShift },
    );
    step += 1;

    const hits: Array<{ pat: string; pos: number }> = [];
    let comparisons = 0;
    let frames = 0;
    const frameCap = 40;

    let pos = 0;
    while (pos + m <= text.length) {
        const end = pos + m;
        const block = text.slice(end - B, end);
        const s = shift.get(block) ?? defaultShift;
        if (frames < frameCap) {
            yield F(
                tx(
                    text,
                    stAt(
                        Array.from({ length: m }, (_, x) => pos + x),
                        "comparing",
                    ),
                ),
                `Window ending at ${end} has block "${block}" – shift ${s}.`,
                2,
                { comparisons, block, shift: s },
            );
            step += 1;
            frames += 1;
        }
        if (s > 0) {
            pos += s;
            continue;
        }
        const found: Array<{ pat: string; pos: number }> = [];
        let candidates = 0;
        for (const p of pats) {
            if (pos + p.length > text.length) continue;
            candidates += 1;
            comparisons += 1;
            if (text.startsWith(p, pos)) {
                hits.push({ pat: p, pos });
                found.push({ pat: p, pos });
            }
        }
        if (frames < frameCap) {
            const marked = new Map<number, EntityState>();
            for (let x = pos; x < end; x += 1) marked.set(x, "comparing");
            for (const h of found) {
                for (let x = h.pos; x < h.pos + h.pat.length; x += 1) marked.set(x, "path");
            }
            const foundText = found.map((h) => `${h.pat}@${h.pos}`).join(", ");
            yield F(
                tx(text, marked),
                found.length
                    ? `Zero shift – verify ${candidates} candidate(s) starting at ${pos}: ${foundText}.`
                    : `Zero shift – verify ${candidates} candidate(s) starting at ${pos}: none match.`,
                3,
                { comparisons, hits: hits.map((h) => `${h.pat}@${h.pos}`) },
            );
            step += 1;
            frames += 1;
        }
        pos += 1;
    }
    hits.sort((a, b) => a.pos - b.pos);
    const fin = new Map<number, EntityState>();
    for (const h of hits)
        for (let x = h.pos; x < h.pos + h.pat.length; x += 1) fin.set(x, "sorted");
    yield F(
        tx(text, fin),
        hits.length
            ? `${hits.length} total hit(s): ${hits.map((h) => `"${h.pat}"@${h.pos}`).join(", ")}.`
            : "None of the patterns occur in the text.",
        4,
        {
            comparisons,
            hits: hits.map((h) => `${h.pat}@${h.pos}`),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Wu-Manber searches many patterns at once using a block of B characters. It builds a shift table keyed on blocks, giving how far the window can move when a block appears in no pattern; when the shift is zero, the patterns that could start at the window are verified.",
        invariants: [
            "A block absent from all patterns permits a shift of m-B+1, so skipping is safe.",
            "A zero shift means some pattern's block at position m-1 matches, so only occurrences starting at the window need verification.",
        ],
        correctness:
            "Every pattern is at least m long, so an occurrence at s must match the m-character window starting at s. If the current block occurs in no pattern, no occurrence can start in the next m-B+1 windows, so the shift is safe. When it does occur, the smallest shift aligns the window with a position where that block could appear; on a zero shift, every pattern is tested against the text starting there. Cycling until the window passes the text therefore finds every occurrence and reports no false negatives.",
        complexityRationale:
            "Tables indexed by blocks of B letters give O(sigma^B + total pattern length) preprocessing and O(n) average search time, reported as O(n+m) average with O(sigma^2) space for B=2.",
        uses: [
            "Network intrusion detection with thousands of signatures such as Snort",
            "Multi-keyword scanning in search engines",
            "Antivirus signature matching",
        ],
        references: [
            "Wu and Manber, A Fast Algorithm for Multi-Pattern Searching, 1994",
            "Navarro and Raffinot, Flexible Pattern Matching in Strings",
        ],
        workedExample:
            'For patterns "ab" and "bc" over text "ababcab", the two-character shift table gives 0 for "ab" and "bc" and 1 for every other block. Zero-shift windows report "ab" at indices 0, 2 and 5 and "bc" at index 3.',
    },
    id: "wu-manber-search",
    name: "Wu-Manber",
    category: "string",
    complexity: { time: "O(n + m) avg", space: "O(σ²)" },
    defaultInput: { text: "ababcab", patterns: ["ab", "bc"] },
    visualType: "text",
    run,
    pseudocode: [
        "build block shift table over pattern set",
        "determine minimum pattern length for windows",
        "hash current block to obtain shift value",
        "verify candidate patterns on zero shift",
        "record hits for all patterns matching window; shift window by block table distance; report all pattern hits found",
    ],
};

export default module;

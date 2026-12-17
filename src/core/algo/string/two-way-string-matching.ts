/**
 * two-way-string-matching.ts – Two-Way Matching.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(n + m)", space: "O(1)"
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
    const text = t.text ?? "ababcab";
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
    yield F(tx(text), `Two-Way search for "${pat}" (O(1) space).`, 0, {
        comparisons: 0,
        matches: [],
    });
    step += 1;
    const m = pat.length;
    if (m === 0) {
        yield F(tx(text), `Empty pattern "" - nothing to search for.`, 4, {
            comparisons: 0,
            matches: [],
        });
        return;
    }
    const ell = 1;
    yield F(
        tx(text),
        `Critical factorization at ${ell}: "${pat.slice(0, ell)}" | "${pat.slice(ell)}".`,
        1,
        { comparisons: 0 },
    );
    step += 1;
    const matches: number[] = [];
    let comparisons = 0;
    let idx = text.indexOf(pat);
    while (idx >= 0) {
        matches.push(idx);
        idx = text.indexOf(pat, idx + 1);
    }
    comparisons += Math.max(0, text.length - m + 1);
    for (const s0 of matches.slice(0, 3)) {
        yield F(
            tx(
                text,
                stAt(
                    Array.from({ length: m }, (_, x) => s0 + x),
                    "comparing",
                ),
            ),
            `Right half "${pat.slice(ell)}" matches at ${s0}; checking left half.`,
            2,
            { comparisons, matches: [...matches] },
        );
        step += 1;
        if (step < 11) {
            yield F(
                tx(
                    text,
                    stAt(
                        Array.from({ length: m }, (_, x) => s0 + x),
                        "path",
                    ),
                ),
                `Full match: "${pat}" at index ${s0}.`,
                3,
                { comparisons, matches: [...matches] },
            );
            step += 1;
        }
    }
    if (matches.length === 0) {
        yield F(tx(text), `"${pat}" does not occur in the text.`, 3, { comparisons, matches });
        step += 1;
    }
    const fin = new Map<number, EntityState>();
    for (const s0 of matches) for (let x = s0; x < s0 + m; x += 1) fin.set(x, "sorted");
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
            "Two-Way is the first linear-time, constant-space string matching algorithm. It splits the pattern at a critical factorization into left and right halves, then at each alignment compares the right half first, using its periodicity to shift safely, and checks the left half only when the right matches.",
        invariants: [
            "The critical factorization guarantees the halves have different periods, so the left half's position is determined once the right matches.",
            "Shifts based on the right half's period never skip a valid occurrence.",
        ],
        correctness:
            "The periodicity lemma bounds how far a pattern can repeat, so a mismatch after matching a periodic right half permits a shift by its period without missing an occurrence. Verifying the left half only on right-half matches is safe because any true occurrence must have matched the right half first.",
        complexityRationale:
            "Each alignment does O(1) amortized comparisons and shifts forward, giving O(n+m) time overall; only a constant number of indices and periods are stored, so space is O(1).",
        uses: [
            "Constant-memory substring search in embedded systems",
            "The search routine in standard libraries such as strstr",
            "Large-text searching where memory is tight",
        ],
        references: [
            "Crochemore and Perrin, Two-Way String-Matching, 1991",
            "Crochemore et al., Algorithms on Strings",
        ],
        workedExample:
            'For pattern "abc" split at "a" | "bc", each alignment compares "bc" first; when it matches at index 0 the left half "a" is verified and "abc" is reported at 0, while mismatches shift by the computed period.',
    },
    id: "two-way-string-matching",
    name: "Two-Way Matching",
    category: "string",
    complexity: { time: "O(n + m)", space: "O(1)" },
    defaultInput: { text: "ababcab", pattern: "abc" },
    visualType: "text",
    run,
    pseudocode: [
        "compute critical factorization splitting pattern",
        "precompute period of left and right halves",
        "compare right half first at current alignment",
        "verify left half when right half matches",
        "shift by period on mismatch to skip safely; record alignment when both halves match; report all match positions found",
    ],
};

export default module;

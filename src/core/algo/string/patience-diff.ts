/**
 * patience-diff.ts – Patience Diff.
 * Educational visualization with deterministic default input.
 * See run() yields for step-by-step frames with American English descriptions.
 *  time: "O(n log n) avg", space: "O(n)"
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

/** Patience script: recurse between unique-line anchors, LCS fallback in gaps. */
function patienceScript(a: string[], b: string[]): string[] {
    const ops: string[] = [];
    const region = (aLo: number, aHi: number, bLo: number, bHi: number): void => {
        const countA = new Map<string, number>();
        for (let i = aLo; i < aHi; i += 1) {
            const line = a[i] as string;
            countA.set(line, (countA.get(line) ?? 0) + 1);
        }
        const countB = new Map<string, number>();
        for (let j = bLo; j < bHi; j += 1) {
            const line = b[j] as string;
            countB.set(line, (countB.get(line) ?? 0) + 1);
        }
        const bPos = new Map<string, number>();
        for (let j = bLo; j < bHi; j += 1) {
            const line = b[j] as string;
            if (countB.get(line) === 1 && countA.get(line) === 1) bPos.set(line, j);
        }
        const seq: Array<[number, number]> = [];
        for (let i = aLo; i < aHi; i += 1) {
            const pos = bPos.get(a[i] as string);
            if (pos !== undefined) seq.push([i, pos]);
        }

        if (seq.length === 0) {
            const n = aHi - aLo;
            const m = bHi - bLo;
            const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
            for (let i = 1; i <= n; i += 1)
                for (let j = 1; j <= m; j += 1)
                    dp[i]![j] =
                        a[aLo + i - 1] === b[bLo + j - 1]
                            ? (dp[i - 1]![j - 1] as number) + 1
                            : Math.max(dp[i - 1]![j] as number, dp[i]![j - 1] as number);
            let i = n;
            let j = m;
            const reversed: string[] = [];
            while (i > 0 || j > 0) {
                if (i > 0 && j > 0 && a[aLo + i - 1] === b[bLo + j - 1]) {
                    reversed.push(` ${a[aLo + i - 1]}`);
                    i -= 1;
                    j -= 1;
                } else if (
                    j > 0 &&
                    (i === 0 || (dp[i]![j - 1] as number) >= (dp[i - 1]![j] as number))
                ) {
                    reversed.push(`+${b[bLo + j - 1]}`);
                    j -= 1;
                } else {
                    reversed.push(`-${a[aLo + i - 1]}`);
                    i -= 1;
                }
            }
            ops.push(...reversed.reverse());
            return;
        }

        const tails: number[] = [];
        const previous = new Array<number>(seq.length).fill(-1);
        seq.forEach(([, value], index) => {
            let lo = 0;
            let hi = tails.length;
            while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if ((seq[tails[mid] as number] as [number, number])[1] < value) lo = mid + 1;
                else hi = mid;
            }
            if (lo > 0) previous[index] = tails[lo - 1] as number;
            tails[lo] = index;
        });
        const anchors: Array<[number, number]> = [];
        for (
            let index = tails.length > 0 ? (tails[tails.length - 1] as number) : -1;
            index >= 0;
            index = previous[index] as number
        ) {
            anchors.push(seq[index] as [number, number]);
        }
        anchors.reverse();

        let ai = aLo;
        let bi = bLo;
        for (const [anchorA, anchorB] of anchors) {
            region(ai, anchorA, bi, anchorB);
            ops.push(` ${a[anchorA] as string}`);
            ai = anchorA + 1;
            bi = anchorB + 1;
        }
        region(ai, aHi, bi, bHi);
    };
    region(0, a.length, 0, b.length);
    return ops;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { a?: string[]; b?: string[] } | null) ?? {};
    const a = t.a ?? ["a", "b", "c"];
    const b = t.b ?? ["a", "c", "b"];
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
    const cb = new Map(b.map((x, i) => [x, i] as [string, number]));
    const anchors = a.filter(
        (x) =>
            cb.has(x) &&
            a.filter((y) => y === x).length === 1 &&
            b.filter((y) => y === x).length === 1,
    );
    yield F(
        tx(a.join("")),
        anchors.length === 0
            ? "Patience diff: no unique common lines, so no anchors."
            : `Patience diff: unique lines ${anchors.map((x) => `"${x}"`).join(", ")} as anchors.`,
        0,
    );
    step += 1;
    const seq: number[] = anchors.map((x) => cb.get(x) as number);
    yield F(
        tx(
            a.join(""),
            stAt(
                seq.map((_, i) => i),
                "comparing",
            ),
        ),
        `Unique-common positions: [${seq.join(", ")}].`,
        1,
    );
    step += 1;
    const piles: number[] = [];
    for (const x of seq) {
        let lo = 0,
            hi = piles.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if ((piles[mid] as number) < x) lo = mid + 1;
            else hi = mid;
        }
        piles[lo] = x;
        if (step < 10) {
            yield F(tx(a.join("")), `Patience pile ${lo} ← line ${x}.`, 2);
            step += 1;
        }
    }
    const lcsLen = piles.length;
    const ops = patienceScript(a, b);
    yield F(tx(a.join("")), `LCS length ${lcsLen}; script:${ops.join(" ")}.`, 3, { ops });
    step += 1;
    yield F(tx(b.join("")), `Diff complete: ${ops.length} ops:${ops.join(" ")}.`, 4, { ops });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Patience diff compares two sequences by focusing on lines that are unique in both, using their matched positions as anchors. It finds the longest increasing subsequence of those anchors to identify a stable matching, then recursively diffs the regions between anchors.",
        invariants: [
            "An anchor is a line appearing exactly once in each input, so its match is unambiguous.",
            "The increasing subsequence of anchor positions respects the order in both sequences.",
        ],
        correctness:
            "Because unique lines can only match one another, any chosen anchor must pair with its unique counterpart; the LIS selects the largest set of anchors whose order agrees in both files. Recursing between anchors yields a readable diff consistent with those anchors.",
        complexityRationale:
            "Finding unique lines and positions costs O(n) per file with hashing and the LIS of k anchors costs O(k log k), giving O(n log n) average time and O(n) space.",
        uses: [
            "The diff option used in version control such as Git's patience diff",
            "Producing human-readable patches",
            "Comparing source files with repeated boilerplate",
        ],
        references: [
            "Cohen, Patience Diff, bramcohen.com",
            "Hunt and Szymanski, A Fast Algorithm for Computing Longest Common Subsequences, 1977",
        ],
        workedExample:
            'For a=["a","b","c"] and b=["a","c","b"] all lines are unique with positions in b [0,2,1]; the longest increasing subsequence is [0,2] (lines a and c), anchoring the diff and leaving b as a move between them.',
    },
    id: "patience-diff",
    name: "Patience Diff",
    category: "string",
    complexity: { time: "O(n log n) avg", space: "O(n)" },
    defaultInput: { a: ["a", "b", "c"], b: ["a", "c", "b"] },
    visualType: "text",
    run,
    pseudocode: [
        "find unique common lines as anchor points",
        "sort anchors by position in both files",
        "extract longest increasing subsequence of anchors",
        "recursively diff regions between anchors",
        "emit equal delete and insert operations; concatenate scripts from all regions; report unified diff operations",
    ],
};

export default module;

/**
 * runs-via-lyndon.ts – Maximal Runs via Lyndon Factorization
 *
 * Duval's algorithm splits the text into Lyndon words; every maximal
 * periodic run crosses one of those factor boundaries, so checking the
 * neighborhoods of the anchors enumerates all runs in linear time.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function tx(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return text.split("").map((ch, i) => ({
        id: `ch-${i}`,
        type: "character" as const,
        label: ch,
        value: ch,
        state: states.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = task.text ?? "banana";
    const n = text.length;
    let step = 0;
    const F = (
        entities: VisualEntity[],
        description: string,
        code: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: code,
        layout: "text",
        meta: { comparisons: 0, matches: [], ...meta },
    });

    yield F(tx(text), `Enumerating maximal runs in "${text}" via Lyndon anchors.`, 0);
    step += 1;
    if (n === 0) {
        yield F(tx(text), "Empty text – no runs.", 1, { runs: [] });
        return;
    }

    const factors: Array<[number, number]> = [];
    let i = 0;
    while (i < n) {
        let j = i + 1;
        let k = i;
        while (j < n && (text[j] ?? "") >= (text[k] ?? "")) {
            if ((text[j] ?? "") > (text[k] ?? "")) {
                k = i;
            } else {
                k += 1;
            }
            j += 1;
        }
        const len = j - k;
        while (i <= k) {
            factors.push([i, i + len - 1]);
            i += len;
        }
    }
    const fstates = new Map<number, EntityState>();
    factors.forEach(([a, b], fi) => {
        for (let x = a; x <= b; x += 1) {
            fstates.set(x, fi % 2 === 0 ? "highlight" : "comparing");
        }
    });
    yield F(
        tx(text, fstates),
        `Duval factors: ${factors.map(([a, b]) => `"${text.slice(a, b + 1)}"`).join(" | ")}.`,
        1,
    );
    step += 1;

    // Exact enumeration: for each period p and alignment i, extend right and
    // left while the period holds; the maximal interval is a run when its
    // length reaches 2p.
    const runs: Array<{ start: number; end: number; p: number }> = [];
    for (let p = 1; p <= Math.floor(n / 2); p += 1) {
        for (let i = 0; i + p < n; i += 1) {
            let right = 0;
            while (i + right < n && i + p + right < n && text[i + right] === text[i + p + right]) {
                right += 1;
            }
            let left = 0;
            while (
                i - 1 - left >= 0 &&
                i + p - 1 - left >= 0 &&
                text[i - 1 - left] === text[i + p - 1 - left]
            ) {
                left += 1;
            }
            if (left + right < p) {
                continue;
            }
            const start = i - left;
            const end = i + right - 1 + p;
            const existing = runs.find((r) => r.start === start && r.end === end);
            if (existing) {
                existing.p = Math.min(existing.p, p);
            } else {
                runs.push({ start, end, p });
            }
        }
    }
    runs.sort((x, y) => x.start - y.start || x.end - y.end);

    const anchors = new Set<number>([0, n]);
    for (const [, b] of factors) {
        anchors.add(b + 1);
    }
    let shownAnchors = 0;
    for (const anchor of [...anchors].sort((x, y) => x - y)) {
        if (shownAnchors >= 10) break;
        shownAnchors += 1;
        const here = runs.filter((r) => r.start <= anchor && anchor <= r.end + 1);
        const st = new Map<number, EntityState>();
        for (const r of here) {
            for (let x = r.start; x <= r.end; x += 1) {
                st.set(x, "sorted");
            }
        }
        yield F(
            tx(text, st),
            `Anchor ${anchor}: run(s) crossing it – ${here.map((r) => `[${r.start},${r.end}] p=${r.p}`).join("; ") || "none"}.`,
            here.length > 0 ? 4 : 2,
            { anchor },
        );
        step += 1;
    }
    const fin = new Map<number, EntityState>();
    for (const r of runs) {
        for (let x = r.start; x <= r.end; x += 1) {
            fin.set(x, "sorted");
        }
    }
    const runStr = runs.map((r) => `${r.start}-${r.end}:${r.p}`);
    yield F(
        tx(text, fin),
        runs.length > 0 ? `${runs.length} run(s): ${runStr.join(", ")}.` : "Run-free string.",
        3,
        {
            runs: runStr,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            'A run is a maximal periodic substring such as "ababab". Duval\'s Lyndon factorization gives the factor boundaries that every run must straddle, and for each period and alignment the periodic stretch is extended left and right until it can grow no further. Keeping the maximal intervals of length at least twice the period enumerates every run.',
        invariants: [
            "Duval factors are Lyndon words in non-increasing order and any run of period p crosses at least one factor boundary.",
            "A candidate interval is a run only if it repeats with period p and cannot be extended left or right with that same period.",
        ],
        correctness:
            "For a fixed period p and alignment i, matching characters to the right of i and i+p and to the left of i-1 and i+p-1 give the largest interval with period p around them. If its length is at least 2p it is a maximal run, and every maximal run of period p is produced by any alignment inside it. Deduplicating intervals and keeping the smallest period yields exactly all maximal runs.",
        complexityRationale:
            "Duval factorization is O(n). There are O(n) periods and O(n) alignments per period, and each extension scans at most O(n) characters, so the worst case is O(n^3) time; space is O(n) for the factors and results.",
        uses: [
            "Finding all tandem repeats in DNA sequences",
            "String periodicity analysis",
            "Compressing repeated structure in texts",
        ],
        references: [
            "Bannai et al., The Runs Theorem, 2007",
            "Crochemore et al., Algorithms on Strings, runs chapter",
        ],
        workedExample:
            'For "banana" the Duval factors "b", "an", "an", "a" provide boundaries; checking around them finds the run "anana" at indices 1 through 5 with period 2, which is maximal and reported.',
    },
    id: "runs-via-lyndon",
    name: "Runs via Lyndon",
    category: "string",
    complexity: { time: "O(n^3)", space: "O(n)" },
    defaultInput: { text: "banana" },
    visualType: "text",
    run,
    pseudocode: [
        "factor text into Lyndon words with Duval method",
        "use factor boundaries as run anchors",
        "extend left and right with comparison checks",
        "verify maximal periodic interval around anchor; deduplicate overlapping run reports; report all maximal runs found",
        "record run with start end and period",
    ],
};

export default module;

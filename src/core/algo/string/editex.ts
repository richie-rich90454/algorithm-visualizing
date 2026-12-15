/**
 * editex.ts - Editex phonetic edit distance.
 *
 * Editex is Levenshtein with phonetic costs. Substituting two letters that
 * belong to the same sound group costs one instead of two, and deleting a
 * letter next to a silent h or w is discounted. The dynamic program fills a
 * table whose bottom-right cell is the distance.
 *
 *   Time:  O(mn) for strings of length m and n
 *   Space: O(mn) for the table
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const GROUPS: ReadonlyArray<ReadonlySet<string>> = [
    new Set("AEIOUY"),
    new Set("BP"),
    new Set("CKQ"),
    new Set("DT"),
    new Set("LR"),
    new Set("MN"),
    new Set("GJ"),
    new Set("FPV"),
    new Set("SXZ"),
];
const GROUPED = new Set("ABCDEFGIJKLMNOPQRSTUVXYZ");

function rCost(a: string, b: string): number {
    if (a === b) return 0;
    if (GROUPED.has(a) && GROUPED.has(b)) {
        for (const group of GROUPS) {
            if (group.has(a) && group.has(b)) return 1;
        }
    }
    return 2;
}

function dCost(a: string, b: string): number {
    if (a !== b && (a === "H" || a === "W")) return 1;
    return rCost(a, b);
}

function normalize(raw: string): string {
    return raw.toUpperCase().replace(/[^A-Z]/g, "");
}

function cell(row: number, col: number, label: string, state: EntityState, value: number | string): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: string; b?: string } | null) ?? {};
    const source = normalize(typeof task.a === "string" ? task.a : "Niall");
    const target = normalize(typeof task.b === "string" ? task.b : "Neil");
    const m = source.length;
    const n = target.length;
    const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(-1));
    let step = 0;

    const render = (description: string, line: number, active: [number, number] | null, deps: Array<[number, number]>, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i <= m; i += 1) {
            for (let j = 0; j <= n; j += 1) {
                const value = d[i]?.[j] ?? -1;
                if (value < 0) continue;
                let state: EntityState = "sorted";
                if (active && active[0] === i && active[1] === j) state = "active";
                else if (deps.some(([r, c]) => r === i && c === j)) state = "comparing";
                entities.push(cell(i, j, String(value), state, value));
            }
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { a: source, b: target, m, n, ...meta },
        };
    };

    d[0]![0] = 0;
    for (let i = 1; i <= m; i += 1) d[i]![0] = (d[i - 1]?.[0] ?? 0) + dCost(source[i - 1] ?? "", source[i] ?? "");
    for (let j = 1; j <= n; j += 1) d[0]![j] = (d[0]?.[j - 1] ?? 0) + dCost(target[j - 1] ?? "", target[j] ?? "");
    yield render(`Fill the first row and column with the discounted deletion costs for "${source}" and "${target}".`, 0, null, []);
    step += 1;

    yield render(`Deleting next to h or w costs 1, for example d(h, a) = ${dCost("H", "A")}.`, 4, null, []);
    step += 1;
    yield render(`Substituting letters from one sound group costs 1, for example r(${source[0] ?? "a"}, ${target[0] ?? "a"}) = ${rCost(source[0] ?? "A", target[0] ?? "A")}.`, 5, null, []);
    step += 1;
    yield render("Scan the table column by column inside each row.", 2, null, []);
    step += 1;

    for (let i = 1; i <= m; i += 1) {
        yield render(`Start row ${i} for source letter "${source[i - 1]}".`, 1, null, []);
        step += 1;
        for (let j = 1; j <= n; j += 1) {
            const del = (d[i - 1]?.[j] ?? 0) + dCost(source[i - 1] ?? "", source[i] ?? "");
            const ins = (d[i]?.[j - 1] ?? 0) + dCost(target[j - 1] ?? "", target[j] ?? "");
            const sub = (d[i - 1]?.[j - 1] ?? 0) + rCost(source[i - 1] ?? "", target[j - 1] ?? "");
            const best = Math.min(del, ins, sub);
            d[i]![j] = best;
            yield render(
                `Cell (${i}, ${j}) = min(delete ${del}, insert ${ins}, substitute ${sub}) = ${best}.`,
                3,
                [i, j],
                [[i - 1, j], [i, j - 1], [i - 1, j - 1]],
                { i, j, value: best },
            );
            step += 1;
        }
    }

    const distance = Math.min(d[m]?.[n] ?? 0, Math.max(m, n) * 2);
    yield render(`Done: the Editex distance between "${source}" and "${target}" is ${distance}.`, 6, [m, n], [], { distance });
}

const module: AlgorithmModule = {
    id: "editex",
    name: "Editex",
    category: "string",
    complexity: { time: "O(mn)", space: "O(mn)" },
    defaultInput: { a: "Niall", b: "Neil" },
    visualType: "grid",
    run,
    pseudocode: [
        "uppercase both strings and fill the first row and column",
        "for each row i from 1 to the length of the first string",
        "for each column j from 1 to the length of the second string",
        "take the minimum of delete, insert, and substitute",
        "delete and insert charge d on adjacent letters of one string",
        "substitute charges r on the paired letters",
        "done: the bottom-right cell is the Editex distance",
    ],
    education: {
        intuition:
            "Plain edit distance treats every letter mismatch the same, so cat and hat look as far apart as cat and dog. Editex fixes that by charging less when two letters sound related: vowels form one group, and pairs such as b and p, c and k, or d and t share others. Deletions also get cheaper beside h or w, which are often silent. The table is filled exactly like Levenshtein, only the costs change.",
        invariants: [
            "Every filled cell is the cheapest edit path from the prefix of one string to the prefix of the other.",
            "A cell is never larger than the minimum of its three neighbors plus their cost.",
            "The first row and column are prefix deletion costs, not plain indices.",
        ],
        correctness:
            "The last edit in an optimal alignment is either a deletion of the last source letter, an insertion of the last target letter, or a substitution of both. Charging that edit to an optimal solution for the remaining prefixes gives the recurrence, and taking the minimum over the three cases cannot miss the optimum. Induction on the cell order proves each entry equals the true distance, so the bottom-right entry is the distance between the strings.",
        complexityRationale:
            "The table has (m+1)(n+1) cells and each is computed with a constant number of lookups and cost tests, so time is quadratic in the longer string. The table itself is the dominant storage, giving quadratic space; a rolling row would reduce that to linear if only the distance were needed.",
        uses: [
            "Matching person names that were spelled by ear",
            "Medical and drug-name lookalike screening",
            "Fuzzy joins in record linkage pipelines",
        ],
        references: [
            "Zobel, J. and Dart, P. Phonetic String Matching: Lessons from Information Retrieval, SIGIR 1996",
            "Freeman, A., Condon, S., and Ackerman, C. Cross Linguistic Name Matching in English and Arabic, HLT-NAACL 2006",
            "Christen, P. Data Matching, Springer, 2012",
        ],
        workedExample:
            "For cat and hat the first letters c and h differ, and h is silent next to a, so the substitution is cheap. The remaining a and t align exactly. The reported Editex distance is 2, smaller than the plain edit distance would suggest for names that sound closer.",
    },
};

export default module;

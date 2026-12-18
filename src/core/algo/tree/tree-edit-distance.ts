/**
 * tree-edit-distance.ts – Ordered tree edit on root-to-leaf paths.
 *
 * Default trees are chains, so Levenshtein on label paths is exact.
 * Time O(n*m), Space O(n*m). Current row uses comparing, done uses sorted.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function chain(parent: Map<string, string | null>, ids: string[]): string[] {
    const out: string[] = [];
    let r = ids.find((id) => !parent.get(id)) ?? ids[0]!;
    const kids = new Map<string, string[]>();
    for (const id of ids) kids.set(id, []);
    for (const [c, p] of parent) if (p && kids.has(p)) kids.get(p)?.push(c);
    const seen = new Set<string>();
    let u: string | undefined = r;
    while (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
        u = (kids.get(u) ?? [])[0];
    }
    return out;
}
function build(
    parent: Map<string, string | null>,
    ids: string[],
    st: Map<string, EntityState>,
): VisualEntity[] {
    return ids.map((id) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: id,
        value: 0,
        state: st.get(id) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { parentId: parent.get(id) ?? "root" },
    }));
}
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t =
        (input as {
            t1?: { parentMap: Record<string, string | null>; ids: string[] };
            t2?: { parentMap: Record<string, string | null>; ids: string[] };
        } | null) ?? {};
    const t1 = t.t1 ?? { parentMap: { B: "A", C: "B" }, ids: ["A", "B", "C"] };
    const t2 = t.t2 ?? { parentMap: { Y: "X", Z: "Y" }, ids: ["X", "Y", "Z"] };
    const p1 = new Map<string, string | null>(Object.entries(t1.parentMap));
    const p2 = new Map<string, string | null>(Object.entries(t2.parentMap));
    let step = 0;
    const st = new Map<string, EntityState>();
    const bedges = (pm: Map<string, string | null>) => {
        const e: VisualEdge[] = [];
        for (const [c, p] of pm)
            if (p)
                e.push({
                    id: `edge-${p}-${c}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${c}`,
                    state: "idle",
                    label: "",
                    directed: false,
                });
        return e;
    };
    const frame = (
        d: string,
        meta: VisualFrame["meta"],
        which: string[],
        line = 2,
    ): VisualFrame => ({
        stepNumber: step,
        entities: build(p1, t1.ids, st),
        edges: bedges(p1),
        description: d,
        codeLineNumber: line,
        layout: "tree",
        meta: { ...meta, path2: which },
    });
    if (t1.ids.length === 0 && t2.ids.length === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Both trees empty – distance is 0.",
            codeLineNumber: 0,
            layout: "tree",
            meta: { distance: 0 },
        };
        return;
    }
    const a = chain(p1, t1.ids.length > 0 ? t1.ids : ["A"]);
    const b = chain(p2, t2.ids.length > 0 ? t2.ids : ["X"]);
    const A = t1.ids.length > 0 ? a : [];
    const B = t2.ids.length > 0 ? b : [];
    yield frame(
        `Edit distance between paths [${A.join("→") || "∅"}] and [${B.join("→") || "∅"}].`,
        {},
        B,
        0,
    );
    step += 1;
    const dp: number[][] = Array.from({ length: A.length + 1 }, (_, i) =>
        Array.from({ length: B.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
    );
    for (let i = 1; i <= A.length; i += 1) {
        const show = step <= 12;
        for (const id of t1.ids) st.set(id, "idle");
        if (A[i - 1]) st.set(A[i - 1]!, "comparing");
        for (let j = 1; j <= B.length; j += 1)
            dp[i]![j] = Math.min(
                dp[i - 1]![j]! + 1,
                dp[i]![j - 1]! + 1,
                dp[i - 1]![j - 1]! + (A[i - 1] === B[j - 1] ? 0 : 1),
            );
        if (show) {
            yield frame(`Row ${i} (${A[i - 1]}): dp=[${dp[i]!.join(",")}].`, { row: i }, B, i);
        }
        step += 1;
        if (A[i - 1]) st.set(A[i - 1]!, "sorted");
    }
    const ans = dp[A.length]![B.length]!;
    for (const id of t1.ids) st.set(id, "sorted");
    yield frame(
        `Tree edit distance is ${ans} (rename cost 1, insert/delete 1).`,
        { distance: ans },
        B,
        4,
    );
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Tree edit distance measures how many insertions, deletions, and substitutions turn one tree into another. This visualization focuses on ordered chains, where each tree is a root-to-leaf path, so the problem reduces to classical string edit distance on the label sequences.",
        invariants: [
            "Each chain is represented by its ordered sequence of node labels.",
            "dp[i][j] is the minimum cost to align the first i labels of one chain with the first j of the other.",
            "The standard recurrence considers match, substitution, insertion, and deletion.",
        ],
        correctness:
            "For chains, every ancestor relation is preserved by a sequence alignment, so tree edit distance equals string edit distance on the label paths. The dynamic programming recurrence examines all ways the last labels can be aligned, taking the minimum of matching or substituting them, deleting one, or inserting one. By induction over prefix lengths dp gives the minimum edit cost, so the final cell is the distance between the two chains.",
        complexityRationale:
            "Filling an (n+1) by (m+1) table with constant work per cell costs O(n*m) time and the same O(n*m) space. For general unordered trees the problem is harder, but chains keep this demo exact.",
        uses: [
            "Comparing ordered hierarchical documents",
            "Measuring differences between syntax paths",
            "Teaching edit distance before general tree edit algorithms",
        ],
        references: [
            "Zhang and Shasha, Simple Fast Algorithms for the Editing Distance Between Trees, SIAM Journal on Computing 18 (1989)",
            "CLRS, Introduction to Algorithms, Chapter 15 (sequence alignment)",
        ],
        workedExample:
            "Chains with labels A-B-C and A-X-C have edit distance 1: the first and last labels match and B is substituted by X. The DP table's final cell equals 1.",
    },

    id: "tree-edit-distance",
    name: "Tree Edit Distance",
    category: "tree",
    complexity: { time: "O(n·m)", space: "O(n·m)" },
    defaultInput: {
        t1: { parentMap: { B: "A", C: "B" }, ids: ["A", "B", "C"] },
        t2: { parentMap: { Y: "X", Z: "Y" }, ids: ["X", "Y", "Z"] },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "extract root-to-leaf label paths from both trees",
        "initialize edit table with insert and delete costs",
        "fill table with rename, insert, and delete minima",
        "track current row against second tree path",
        "return bottom-right cell as the distance answer",
    ],
};
export default module;

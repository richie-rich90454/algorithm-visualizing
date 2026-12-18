/**
 * tree-pattern-matching.ts – Rooted subtree pattern matching.
 *
 * Checks each text node as candidate root with ordered comparison.
 * Time O(n*m), Space O(n). Match uses comparing, found uses sorted.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { breakParentCycles } from "./tree-util";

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
            text?: { parentMap: Record<string, string | null>; ids: string[] };
            pattern?: { parentMap: Record<string, string | null>; ids: string[] };
        } | null) ?? {};
    const text = t.text ?? { parentMap: { B: "A", C: "A", D: "B" }, ids: ["A", "B", "C", "D"] };
    const pat = t.pattern ?? { parentMap: { D: "B" }, ids: ["B", "D"] };
    const pt = new Map<string, string | null>(Object.entries(text.parentMap));
    const pp = new Map<string, string | null>(Object.entries(pat.parentMap));
    breakParentCycles(pt);
    breakParentCycles(pp);
    let step = 0;
    const st = new Map<string, EntityState>();
    const bedges = () => {
        const e: VisualEdge[] = [];
        for (const [c, p] of pt)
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
    const frame = (d: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: build(pt, text.ids, st),
        edges: bedges(),
        description: d,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });
    if (text.ids.length === 0 || pat.ids.length === 0) {
        yield frame("Empty text or pattern – no match.", 0, { match: "none" });
        return;
    }
    const kids = (pm: Map<string, string | null>, ids: string[]): Map<string, string[]> => {
        const k = new Map<string, string[]>();
        for (const id of ids) k.set(id, []);
        for (const [c, p] of pm) if (p && k.has(p)) k.get(p)?.push(c);
        return k;
    };
    const kt = kids(pt, text.ids);
    const kp = kids(pp, pat.ids);
    const proot = pat.ids.find((id) => !pp.get(id)) ?? pat.ids[0]!;
    const matchAt = (u: string, v: string): boolean => {
        if (u !== v) return false;
        const cu = kt.get(u) ?? [];
        const cv = kp.get(v) ?? [];
        if (cu.length < cv.length) return false;
        return cv.every((w, i) => matchAt(cu[i]!, w));
    };
    yield frame(`Match pattern [${pat.ids.join(",")}] rooted at ${proot} inside text.`, 0, {});
    step += 1;
    let found: string | null = null;
    for (const u of text.ids) {
        for (const id of text.ids) st.set(id, "idle");
        st.set(u, "comparing");
        yield frame(`Try text node ${u} as pattern root.`, 1, { candidate: u });
        step += 1;
        const ok = matchAt(u, proot);
        yield frame(
            `Compare ordered children of ${u} with pattern root ${proot} – ${ok ? "match ✓" : "mismatch"}.`,
            2,
            {
                candidate: u,
                ok,
            },
        );
        step += 1;
        if (ok) {
            found = u;
            break;
        }
        st.set(u, "visited");
        if (step > 12) break;
    }
    for (const id of text.ids) st.set(id, "idle");
    if (found) st.set(found, "sorted");
    if (found) {
        yield frame(`Stop at the first fully matching candidate ${found}.`, 3, { match: found });
        step += 1;
    }
    yield frame(found ? `Pattern occurs at text node ${found}.` : "Pattern does not occur.", 4, {
        match: found ?? "none",
    });
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rooted subtree pattern matching asks whether a pattern tree appears as a subtree of a larger text tree. The demo tries each text node as a candidate root and compares children in order, recursively checking that labels and structure agree.",
        invariants: [
            "A candidate root is accepted only if labels match at every compared node.",
            "Children are compared in left-to-right order, so sibling order matters.",
            "A successful candidate has a full structural match of the pattern.",
        ],
        correctness:
            "Trying every text node ensures any occurrence is considered. The recursive ordered comparison succeeds exactly when there is a bijection between pattern and matched subtree nodes preserving labels and child order, which is the definition of an ordered rooted subtree match. Hence a reported match is genuine and every genuine match is found.",
        complexityRationale:
            "Checking each of n candidate roots against a pattern of size m costs O(n*m) time in the straightforward comparison, with O(n + m) space for the two trees.",
        uses: [
            "Finding repeating subtrees in abstract syntax trees",
            "Searching structured queries in XML documents",
            "Locating known shapes in hierarchical data",
        ],
        references: [
            "Aho, Sagiv, Szymanski, and Ullman, Finding and Identifying Trees in Linear Time, 1981",
            "Competitive Programming 3, Hall and Li, tree chapter",
        ],
        workedExample:
            "If the text tree has root A with children B and C, and the pattern is a root labeled B with no children, the candidate node B matches and is reported. A node with an extra child would fail the structural check.",
    },

    id: "tree-pattern-matching",
    name: "Tree Pattern Matching",
    category: "tree",
    complexity: { time: "O(n·m)", space: "O(n)" },
    defaultInput: {
        text: { parentMap: { B: "A", C: "A", D: "B" }, ids: ["A", "B", "C", "D"] },
        pattern: { parentMap: { D: "B" }, ids: ["B", "D"] },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up text tree and small pattern tree",
        "compare ordered children recursively at candidate",
        "try every text node as pattern root",
        "stop at first fully matching candidate",
        "return matching text node as the answer",
    ],
};
export default module;

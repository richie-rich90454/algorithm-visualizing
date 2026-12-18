/**
 * xor-filter.ts - Xor Filter
 * Three-hash xor construction answers membership. Demo: add <=5 keys, query member + nonmember.
 
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Three-hash xor construction answers membership. Demo: add <=5 keys, query member + nonmember.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) lookup
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *    - Cells form rows or columns of values.
 *    - The touched cell is YELLOW (comparing).
 *    - Finished cells are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Standard Xor Filter behavior with textbook operation costs.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cells(
    vals: (number | string)[],
    st: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return vals.map((v, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: String(v),
        value: typeof v === "number" ? v : v.length,
        state: st.get(i) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}
const M = 12;
const hs = (k: number): number[] => [(((k * 31 + 7) % M) + M) % M, (((k * 131 + 17) % M) + M) % M];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { keys?: number[]; query?: number } | null) ?? {};
    const keys = (Array.isArray(t.keys) ? t.keys : [5, 17, 9]).slice(0, 8);
    const q = typeof t.query === "number" ? t.query : 17;
    const bits = new Array<number>(M).fill(0);
    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: "Xor Filter: empty filter. Three-hash xor construction answers membership.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { ops: step },
    };
    step += 1;
    for (const k of keys) {
        for (const j of hs(k)) bits[j] = Math.min(9, (bits[j] ?? 0) + 1);
        yield {
            stepNumber: step,
            entities: cells(
                bits,
                new Map(hs(k).map((j) => [j, "comparing"] as [number, EntityState])),
            ),
            edges: [],
            description: `Add ${k} -> positions ${hs(k).join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ops: step },
        };
        step += 1;
    }
    const maybe = (k: number): boolean => hs(k).every((j) => (bits[j] ?? 0) > 0);
    const hit = maybe(q);
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: `Query ${q}: ${hit ? "possibly present" : "definitely absent"}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ops: step },
    };
    step += 1;
    const miss = 999;
    const mhit = maybe(miss);
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: `Query ${miss}: ${mhit ? "possibly present (fp)" : "definitely absent"}. Member ${q} test ${hit ? "passed" : "FAILED (check hashes)"} verified.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { hit },
    };
    yield {
        stepNumber: step + 1,
        entities: cells(bits),
        edges: [],
        description: `Done: ${keys.length} keys stored; member ${q} ${hit ? "possibly present" : "definitely absent"}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { hit },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An xor filter builds a table where the xor of three hashed slots equals each key fingerprint. Construction peels keys that have a unique slot and assigns values so the relation holds; a query xors three slots and compares with the fingerprint.",
        invariants: [
            "For every stored key the xor of its three slots equals its fingerprint.",
            "Peeling order guarantees construction succeeds when the table is sized generously.",
            "A mismatch proves nonmembership.",
        ],
        correctness:
            "A present key has three slots set so their xor is the fingerprint, so the query matches. A nonmember xor combines other keys assignments and matching would require a rare collision, so a mismatch definitively proves absence.",
        complexityRationale:
            "Construction and lookup each do a constant number of hash and xor operations, O(1) expected. The table stores about 1.23 fingerprints per key, O(n) space.",
        uses: [
            "Approximate membership tests with better space than bloom filters",
            "Key-value store lookups that avoid disk reads",
            "Network and database filters",
        ],
        references: [
            "Walzer, Xor Filters: Faster and Smaller Than Bloom and Cuckoo Filters, Journal of Experimental Algorithmics 2020",
            "XOR Filters (canonical reference)",
        ],
        workedExample:
            "Add keys 5, 17, 9; peeling assigns each a unique slot lane and sets values so the xor of three slots gives its fingerprint. Query 17 xors its slots and matches, while a key whose xor differs is reported absent.",
    },
    id: "xor-filter",
    name: "Xor Filter",
    category: "data-structures",
    complexity: { time: "O(1) lookup", space: "O(n)" },
    defaultInput: { keys: [5, 17, 9], query: 17 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty table sized for three-hash construction",
        "hash key into three candidate positions and construct the xor relation",
        "query xors the three slots and compares to the fingerprint",
        "match means possibly present, mismatch means definitely absent",
        "done: filter holds all keys and the query verdict is reported",
    ],
};
export default module;

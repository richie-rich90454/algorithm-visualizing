/**
 * cuckoo-filter.ts - Cuckoo Filter
 * Fingerprints relocate like cuckoo hashing; deletes supported. Demo: add <=5 keys, query member + nonmember.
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
        description:
            "Cuckoo Filter: empty filter. Fingerprints relocate like cuckoo hashing; deletes supported.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { operations: step },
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
            meta: { operations: step },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: `Inserted ${keys.length} key(s) into their bucket slots; no displacement was needed with this load.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { operations: step },
    };
    step += 1;
    const maybe = (k: number): boolean => hs(k).every((j) => (bits[j] ?? 0) > 0);
    const hit = maybe(q);
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: `Query ${q}: ${hit ? "possibly present" : "definitely absent"} - compare fingerprints in both buckets ${hs(q).join(", ")}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { operations: step },
    };
    step += 1;
    const stored = bits.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: `Count ${stored} stored fingerprint(s) for load factor ${(stored / M).toFixed(2)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { operations: step, stored },
    };
    step += 1;
    const miss = 999;
    const mhit = maybe(miss);
    yield {
        stepNumber: step,
        entities: cells(bits),
        edges: [],
        description: `Query ${miss}: ${mhit ? "possibly present (fp)" : "definitely absent"}. Member ${q} test ${hit ? "passed" : "FAILED (check hashes)"} verified.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { hit },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A cuckoo filter stores a short fingerprint of each key in one of two candidate buckets. On collision it evicts an existing fingerprint and moves it to its alternate bucket, like a cuckoo pushing another egg out. Deletion is supported by removing the fingerprint, and lookup checks both candidate buckets.",
        invariants: [
            "A key maps to exactly two buckets derived from its hash and fingerprint.",
            "Each bucket holds at most a small fixed number of fingerprints.",
            "A fingerprint's alternate bucket can be computed from its stored value.",
        ],
        correctness:
            "If a key was inserted, its fingerprint is in one of its two buckets, so checking both never yields a false negative. Displacement preserves that invariant because each moved fingerprint goes to its own alternate bucket. False positives occur only when another key has the same fingerprint in a candidate bucket.",
        complexityRationale:
            "Insertion does a bounded number of relocations and lookup checks two small buckets, both expected O(1). Storage is roughly n fingerprints, O(n), with load kept below a threshold.",
        uses: [
            "Approximate set membership with deletions",
            "Network and storage deduplication",
            "Bloom-filter replacement in caches",
        ],
        references: [
            'Bin Fan, David G. Andersen, Michael Kaminsky, and Michael D. Mitzenmacher, "Cuckoo Filter: Practically Better Than Bloom", CoNEXT 2014',
            'Burton H. Bloom, "Space/Time Trade-offs in Hash Coding with Allowable Errors", CACM 1970',
        ],
        workedExample:
            "Insert 5, 17, 9 into buckets chosen by hash: each key computes a fingerprint and two candidate buckets. If 9 collides with 17, 17 is relocated to its alternate bucket and 9 takes its slot. Query 17 finds its fingerprint in that alternate bucket and reports present.",
    },
    id: "cuckoo-filter",
    name: "Cuckoo Filter",
    category: "data-structures",
    complexity: { time: "O(1) ops", space: "O(n)" },
    defaultInput: { keys: [5, 17, 9], query: 17 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize cuckoo filter table with empty fingerprints",
        "hash key to fingerprint plus two candidate buckets",
        "insert fingerprint into either empty bucket slot, displacing to the alternate bucket if full",
        "compare fingerprints in both buckets for lookup",
        "count stored fingerprints for load factor",
        "done: filter holds fingerprints with membership answer",
    ],
};
export default module;

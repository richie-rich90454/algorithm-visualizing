/**
 * merkle-tree-proof.ts – Merkle Tree Inclusion Proof.
 * Leaves a,b,c,d hash (djb2) up to one root; proving leaf "c" needs
 * only siblings h(d) and h(ab) — O(log n) hashes re-derive the root.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function h(s: string): string {
    let x = 5381;
    for (const ch of s) x = ((x * 33) ^ ch.charCodeAt(0)) >>> 0;
    return x.toString(16).padStart(8, "0");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { leaves?: string[]; prove?: number } | null) ?? {};
    const leaves =
        Array.isArray(cfg.leaves) && cfg.leaves.length > 0
            ? (cfg.leaves as string[]).slice(0, 8)
            : ["a", "b", "c", "d"];
    while (leaves.length % 2 === 1) leaves.push(leaves[leaves.length - 1] ?? "");
    if (leaves.length < 2) leaves.push(leaves[0] ?? "");
    const prove = Math.max(0, Math.min(leaves.length - 1, cfg.prove ?? 2));

    // Level 0 is the leaves; each higher level hashes adjacent pairs (an odd
    // tail duplicates its last hash).
    const levels: string[][] = [leaves.map((l) => h(l))];
    while ((levels[levels.length - 1]?.length ?? 0) > 1) {
        const prev = levels[levels.length - 1] as string[];
        const next: string[] = [];
        for (let i = 0; i < prev.length; i += 2) {
            next.push(h((prev[i] ?? "") + (prev[i + 1] ?? prev[i] ?? "")));
        }
        levels.push(next);
    }
    const top = levels.length - 1;
    const root = levels[top]?.[0] ?? "";

    // Sibling hash at each level along the root-to-leaf path.
    const path: Array<{ hash: string; side: "left" | "right" }> = [];
    let index = prove;
    for (let level = 0; level < top; level += 1) {
        const row = levels[level] as string[];
        const sibling = row[index ^ 1] ?? row[index] ?? "";
        path.push({ hash: sibling, side: index % 2 === 0 ? "right" : "left" });
        index = Math.floor(index / 2);
    }

    let recomputed = levels[0]?.[prove] ?? "";
    for (const { hash, side } of path) {
        recomputed = side === "right" ? h(recomputed + hash) : h(hash + recomputed);
    }
    const check = recomputed === root;

    let step = 0;
    const frame = (hot: Set<string>, desc: string): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let level = top; level >= 0; level -= 1) {
            (levels[level] as string[]).forEach((value, i) => {
                const id = level === top ? "n-root" : `n-${level}-${i}`;
                entities.push({
                    id,
                    type: "node" as const,
                    label: level === 0 ? `${leaves[i]}:${value.slice(0, 4)}` : value.slice(0, 6),
                    value,
                    state: (hot.has(id)
                        ? "comparing"
                        : level === top
                          ? "sorted"
                          : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        parentId: level === top ? "root" : `n-${level + 1}-${Math.floor(i / 2)}`,
                        depth: top - level,
                    },
                });
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description: desc,
            codeLineNumber: Math.min(step, 6),
            layout: "tree",
            meta: { root, proved: leaves[prove] },
        };
    };

    yield frame(
        new Set(),
        `Leaves hash to ${(levels[0] as string[]).map((v) => v.slice(0, 4)).join(" ")}; parents link via metadata.parentId.`,
    );
    step += 1;
    for (let level = 1; level < top; level += 1) {
        yield frame(
            new Set((levels[level] as string[]).map((_v, i) => `n-${level}-${i}`)),
            `Level ${level}: ${(levels[level] as string[]).map((v) => v.slice(0, 6)).join(" ")}.`,
        );
        step += 1;
    }
    yield frame(
        new Set(["n-root"]),
        `Root ${root.slice(0, 8)} published; leaves can now be proven without revealing.`,
    );
    step += 1;
    yield frame(
        new Set([`n-0-${prove}`]),
        `Proof for "${leaves[prove]}": siblings [${path.map((p) => p.hash.slice(0, 6)).join(", ")}].`,
    );
    step += 1;
    yield frame(
        new Set([`n-0-${prove}`, "n-root"]),
        `Recomputed root matches: ${check} — inclusion proven in ${path.length} hash(es).`,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Merkle tree hashes data blocks into a binary tree so that a single root hash commits to every leaf. To prove a leaf is included, supply only the sibling hash at each level; the verifier recomputes hashes up the path and checks the published root. This makes proofs small, O(log n) hashes, even for enormous trees.",
        invariants: [
            "Each internal node's hash is the hash of its two children's hashes concatenated.",
            "The root is the hash of the top two children.",
            "An odd number of leaves is handled by duplicating the last one.",
        ],
        correctness:
            "Because each parent is a cryptographic hash of its children, changing any leaf changes every hash on its path and therefore the root. A verifier holding the root and the sibling hashes can recompute the exact path; a matching root proves the leaf was part of the committed data, assuming collision resistance.",
        complexityRationale:
            "Building the tree hashes n leaves and n-1 internal nodes, O(n). A proof follows one root-to-leaf path and hashes one sibling per level, O(log n) time and O(log n) space; the demo's four-leaf tree needs just two sibling hashes.",
        uses: [
            "Verifying transactions in Bitcoin and other blockchains",
            "Certificate transparency logs (RFC 6962)",
            "Git object and commit integrity",
            "Anti-entropy reconciliation in Dynamo-style stores and package managers",
        ],
        references: [
            "Merkle, A Digital Signature Based on a Conventional Encryption Function, CRYPTO 87",
            "Menezes, van Oorschot and Vanstone, Handbook of Applied Cryptography, Chapter 9",
        ],
        workedExample:
            "Leaves a,b,c,d hash to h(a)..h(d); parents are hab=h(h(a)+h(b)) and hcd=h(h(c)+h(d)), with root h(hab+hcd). To prove leaf c, supply siblings h(d) and hab: recompute hcd, then the root, and compare. A match proves inclusion in two hashes.",
    },
    id: "merkle-tree-proof",
    name: "Merkle Tree Proof",
    category: "data-structures",
    complexity: { time: "O(log n)", space: "O(n)" },
    defaultInput: { leaves: ["a", "b", "c", "d"], prove: 2 },
    visualType: "tree",
    run,
    pseudocode: [
        "hash four leaves upward into level-1 parents",
        "combine parents into a single published root",
        "select proof leaf and collect sibling hashes",
        "recompute hashes upward from the leaf",
        "compare recomputed root with published root; confirm inclusion with O(log n) hashes; done: leaf inclusion proven",
    ],
};

export default module;

/**
 * matula-goebel-number.ts – Encode a rooted tree as a single integer.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Matula-Goebel number of a rooted tree is defined bottom-up:
 *
 *   - a leaf gets 1;
 *   - a node with children c1, ..., ck gets the product of the primes whose
 *     indices are the encodings of its children:
 *       MG(u) = p(MG(c1)) * ... * p(MG(ck)).
 *
 * The map is a bijection between rooted unlabeled trees and positive integers:
 * factoring the number recovers the multiset of child encodings, and sorting
 * the recovered children rebuilds the tree. It is a classic way to hash and
 * classify tree shapes without storing the tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + P) – one pass over the tree plus prime generation up to P
 *   Space: O(n + P) – node values and the prime table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being evaluated is YELLOW (comparing).
 *   - Nodes with a finished number are BLUE (visited).
 *   - The root encoding at the end is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface EncodingInput {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_PARENT: Record<string, string | null> = { B: "A", C: "A", D: "B", E: "B" };
const DEFAULT_IDS = ["A", "B", "C", "D", "E"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EncodingInput | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const ids = task.ids ?? DEFAULT_IDS;

    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const p = parentMap.get(id) ?? null;
        if (p !== null && children.has(p)) children.get(p)?.push(id);
    }
    const roots = ids.filter((id) => {
        const p = parentMap.get(id) ?? null;
        return p === null || !ids.includes(p);
    });

    const postorder: string[] = [];
    const visited = new Set<string>();
    const visit = (id: string): void => {
        if (visited.has(id)) return;
        visited.add(id);
        for (const kid of children.get(id) ?? []) visit(kid);
        postorder.push(id);
    };
    for (const root of roots) visit(root);

    const primes: number[] = [];
    let capped = false;
    const isPrime = (n: number): boolean => {
        if (n < 2) return false;
        if (n % 2 === 0) return n === 2;
        for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
        return true;
    };
    const extendPrimes = (count: number): void => {
        let candidate = primes.length === 0 ? 2 : (primes[primes.length - 1] ?? 2) + 1;
        while (primes.length < count) {
            if (isPrime(candidate)) primes.push(candidate);
            candidate += 1;
        }
    };
    const primeAt = (index: number): number => {
        if (index < 1) return 2;
        if (index > 100000) {
            capped = true;
            return primes[primes.length - 1] ?? 2;
        }
        extendPrimes(index);
        return primes[index - 1] ?? 2;
    };
    extendPrimes(Math.max(1, ids.length));

    const mg = new Map<string, bigint>();
    const state = new Map<string, EntityState>(ids.map((id) => [id, "idle"]));
    let step = 0;

    const nodes = (): VisualEntity[] =>
        ids.map((id) => ({
            id: `node-${id}`,
            type: "node" as const,
            label: id,
            value: mg.has(id) ? (mg.get(id)?.toString() ?? "") : "",
            state: state.get(id) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                parentId: parentMap.get(id) ?? "root",
                mg: mg.has(id) ? (mg.get(id)?.toString() ?? "") : "?",
            },
        }));

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (const id of ids) {
            const p = parentMap.get(id);
            if (p !== null && p !== undefined && ids.includes(p)) {
                out.push({
                    id: `edge-${p}-${id}`,
                    sourceId: `node-${p}`,
                    targetId: `node-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
        return out;
    };

    const emit = (description: string, line: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: nodes(),
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (ids.length === 0) {
        yield emit("The tree is empty, so there is no Matula-Goebel number.", 0, { mg: "1" });
        return;
    }

    yield emit(`Root the tree at ${roots.join(", ")} and order every node's children.`, 0, {
        roots,
        nodes: ids.length,
    });
    step += 1;

    yield emit(`Generate the first ${primes.length} primes: ${primes.join(", ")}.`, 1, {
        primes: primes.slice(0, Math.max(1, ids.length)),
    });
    step += 1;

    yield emit(`Postorder: ${postorder.join(" → ")}.`, 2, { postorder });
    step += 1;

    for (const id of postorder) {
        state.set(id, "comparing");
        const kids = children.get(id) ?? [];
        if (kids.length === 0) {
            mg.set(id, 1n);
            yield emit(`Leaf ${id} has Matula-Goebel number 1.`, 3, { node: id, mg: "1" });
            step += 1;
        } else {
            const childValues = kids.map((kid) => mg.get(kid) ?? 1n);
            const indices = childValues.map((value) => (value > 100000n ? 100000 : Number(value)));
            const usedPrimes = indices.map((index) => primeAt(index));
            yield emit(
                `Children of ${id} map to primes: ${kids
                    .map(
                        (kid, i) =>
                            `${kid}=${childValues[i]?.toString() ?? "1"}→p${indices[i] ?? 1}=${usedPrimes[i] ?? 2}`,
                    )
                    .join(", ")}.`,
                4,
                {
                    node: id,
                    childValues: childValues.map((value) => value.toString()),
                    primes: usedPrimes,
                },
            );
            step += 1;

            let product = 1n;
            for (const prime of usedPrimes) product *= BigInt(prime);
            mg.set(id, product);
            yield emit(`Multiply ${usedPrimes.join(" × ")} = ${product.toString()} for ${id}.`, 5, {
                node: id,
                mg: product.toString(),
            });
            step += 1;
        }
        state.set(id, "visited");
    }

    const root = roots[0] ?? ids[0] ?? "";
    // A forest has several roots and its encoding is the product of theirs.
    const encoded =
        roots.length > 0
            ? roots.reduce((total, id) => total * (mg.get(id) ?? 1n), 1n)
            : (mg.get(root) ?? 1n);
    for (const id of ids) state.set(id, "sorted");
    yield emit(
        `${roots.length > 1 ? `Forest with roots ${roots.join(", ")}` : `Root ${root}`} encodes the whole tree as ${encoded.toString()}${capped ? " (prime table capped)" : ""}.`,
        6,
        { root, mg: encoded.toString(), capped },
    );
}

const module: AlgorithmModule = {
    id: "matula-goebel-number",
    name: "Matula-Goebel Tree Encoding",
    category: "tree",
    complexity: { time: "O(n + P)", space: "O(n + P)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and order every node's children",
        "generate the first n primes with trial division",
        "process nodes in postorder so children come first",
        "a leaf has Matula-Goebel number 1",
        "map each child number to the prime at that index",
        "multiply the child primes to get the parent number",
        "return the root number as the tree encoding",
    ],
    education: {
        intuition:
            "A rooted tree is determined by the multiset of its children's shapes. Assigning each shape a number and each number a prime turns 'multiset of children' into 'product of primes', so the whole tree collapses to one integer that can be factored back apart.",
        invariants: [
            "Every finished node holds the product of the primes indexed by its children's numbers.",
            "A leaf always holds 1, the empty product.",
            "Prime factorization recovers exactly the multiset of child encodings.",
        ],
        correctness:
            "By induction on height, each child's number uniquely identifies its subtree. The fundamental theorem of arithmetic makes the product of the corresponding primes a unique encoding of the multiset of children, and the parent's subtree is exactly its children's subtrees plus the parent. Hence equal trees get equal numbers and different trees get different numbers, so the encoding is injective; decoding by factorization is its inverse.",
        complexityRationale:
            "Each node is processed once and its children are multiplied, which is O(n) big-integer work over the tree. Generating P primes by trial division costs O(P sqrt(P)) arithmetic in the worst case, and storing node values plus the prime table takes O(n + P) space.",
        uses: [
            "Canonical hashing of tree shapes in chemistry and phylogenetics",
            "Testing tree isomorphism by comparing one integer",
            "Compressing repeated substructures in tree databases",
        ],
        references: [
            "Matula, A Natural Rooted Tree Enumeration by Prime Factorization, SIAM Review 10 (1968)",
            "Göbel, On a 1-1 Correspondence Between Trees and Natural Numbers, 1980",
            "Harary and Prins, The Number of Homeomorphically Irreducible Trees, Acta Mathematica 101 (1959)",
        ],
        workedExample:
            "For A with children B and C, B with children D and E, and C a leaf: D = E = C = 1, so B = p1 * p1 = 2 * 2 = 4. Then A = p4 * p1 = 7 * 2 = 14. Factoring 14 gives 2 * 7, whose prime indices 1 and 4 rebuild children 1 and 4, exactly the original tree.",
    },
};

export default module;

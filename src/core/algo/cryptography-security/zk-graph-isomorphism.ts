/**
 * zk-graph-isomorphism.ts - Zero-Knowledge Proof of Graph Isomorphism
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The prover knows a permutation pi that turns graph G0 into G1 and wants to
 * convince a verifier without revealing pi. Each round the prover picks a
 * random bit b and a random permutation sigma, and commits to H = sigma(G_b).
 * The verifier asks for one bit: if it equals b the prover reveals sigma, and
 * otherwise the prover reveals sigma composed with pi or pi inverse so that the
 * answer still maps the challenged graph onto H. A prover who does not know pi
 * can answer both challenges only by guessing the verifier's bit, so the
 * soundness error halves every round. The answer alone reveals only a random
 * permutation, which carries no information about pi.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * n^2) for n-vertex graphs
 *   Space: O(n^2) for one adjacency matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is the committed adjacency matrix H, one cell per vertex pair.
 *   - Edges are green, the challenge and response are reported in metadata.
 *   - A failed check would turn the matrix red.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type Graph = number[][];

/** Relabel the vertices of a graph: H[permutation[i]][permutation[j]] = G[i][j]. */
export function permuteGraph(graph: Graph, permutation: number[]): Graph {
    const size = graph.length;
    const result: Graph = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
    for (let i = 0; i < size; i += 1) {
        for (let j = 0; j < size; j += 1) {
            const u = permutation[i] ?? i;
            const v = permutation[j] ?? j;
            result[u]![v] = graph[i]![j] ?? 0;
        }
    }
    return result;
}

/** Compose permutations: (outer after inner)[i] = outer[inner[i]]. */
export function composePermutations(outer: number[], inner: number[]): number[] {
    return outer.map((_, index) => outer[inner[index] ?? index] ?? index);
}

export function inversePermutation(permutation: number[]): number[] {
    const result = Array.from({ length: permutation.length }, () => 0);
    permutation.forEach((value, index) => {
        result[value] = index;
    });
    return result;
}

export function areIsomorphic(a: Graph, b: Graph): boolean {
    if (a.length !== b.length) return false;
    const identity = a.map((_, index) => index);
    const used = Array.from({ length: a.length }, () => false);
    const current: number[] = [];
    const search = (): boolean => {
        if (current.length === a.length) {
            return JSON.stringify(permuteGraph(a, current)) === JSON.stringify(b);
        }
        for (let candidate = 0; candidate < a.length; candidate += 1) {
            if (used[candidate]) continue;
            used[candidate] = true;
            current.push(candidate);
            const found = search();
            current.pop();
            used[candidate] = false;
            if (found) return true;
        }
        return false;
    };
    return identity.length === 0 ? true : search();
}

const G0: Graph = [
    [0, 1, 1, 0],
    [1, 0, 1, 0],
    [1, 1, 0, 1],
    [0, 0, 1, 0],
];
const PI = [2, 0, 3, 1];
const G1: Graph = permuteGraph(G0, PI);

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function randomPermutation(size: number, random: () => number): number[] {
    const permutation = Array.from({ length: size }, (_, index) => index);
    for (let i = size - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const swap = permutation[i]!;
        permutation[i] = permutation[j]!;
        permutation[j] = swap;
    }
    return permutation;
}

/** The graph-isomorphism proof generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number; seed?: number } | null) ?? {};
    const rounds = Math.min(6, Math.max(1, typeof task.rounds === "number" ? Math.floor(task.rounds) : 3));
    const seed = typeof task.seed === "number" ? task.seed : 12345;
    const random = makeRandom(seed);
    const size = G0.length;
    const piInverse = inversePermutation(PI);

    let step = 0;
    let roundsAccepted = 0;
    let committed: Graph = G0;
    let round = 0;
    let b = 0;
    let challenge = 0;
    let sigma: number[] = Array.from({ length: size }, (_, index) => index);
    let response: number[] = [...sigma];
    let accepted = false;

    const frame = (
        description: string,
        line: number,
        state: EntityState,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: committed.flatMap((row, rowIndex) =>
            row.map((value, colIndex): VisualEntity => ({
                id: `cell-${rowIndex}-${colIndex}`,
                type: "cell",
                label: String(value),
                value,
                state: value === 1 ? state : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: rowIndex, col: colIndex },
            })),
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: size,
            cols: size,
            round,
            rounds,
            b,
            challenge,
            permutation: [...response],
            accepted,
            roundsAccepted,
            soundnessError: Math.pow(0.5, round),
            matrix: committed.map((row) => [...row]),
        },
    });

    yield frame("Fix G0, G1, and the secret isomorphism pi that maps G0 onto G1.", 0, "idle");

    for (let r = 1; r <= rounds; r += 1) {
        round = r;
        accepted = false;
        yield frame(`Round ${r} of ${rounds} begins.`, 1, "idle");

        b = random() < 0.5 ? 0 : 1;
        sigma = randomPermutation(size, random);
        committed = permuteGraph(b === 0 ? G0 : G1, sigma);
        yield frame(`Commit H = sigma(G${b}) by publishing only H.`, 2, "comparing");

        challenge = random() < 0.5 ? 0 : 1;
        yield frame(`The verifier challenges with bit ${challenge}.`, 3, "highlight");

        if (challenge === b) {
            response = sigma;
        } else if (b === 0) {
            response = composePermutations(sigma, piInverse);
        } else {
            response = composePermutations(sigma, PI);
        }
        yield frame(
            challenge === b
                ? "The challenge equals the hidden bit, so reveal sigma itself."
                : `The challenge differs, so reveal sigma composed with pi${b === 0 ? " inverse" : ""}.`,
            4,
            "active",
        );

        const check = JSON.stringify(permuteGraph(challenge === 0 ? G0 : G1, response));
        accepted = check === JSON.stringify(committed);
        if (accepted) roundsAccepted += 1;
        yield frame(
            accepted
                ? "Check passes: the revealed permutation maps the challenged graph onto H."
                : "Check fails: the revealed permutation does not map the challenged graph onto H.",
            5,
            accepted ? "sorted" : "error",
        );
    }

    yield frame(
        "A prover without pi can match H to only one of the two possible challenges, so it is caught with probability at least one half per round.",
        6,
        "idle",
    );
    yield frame(
        `After ${rounds} independent rounds the soundness error is at most 2^-${rounds} = ${Math.pow(0.5, rounds)}.`,
        6,
        "sorted",
    );
    yield frame(
        `Done: ${roundsAccepted} of ${rounds} rounds accepted; the verifier learns nothing about pi.`,
        7,
        "sorted",
    );
}

const module: AlgorithmModule = {
    id: "zk-graph-isomorphism",
    name: "Zero-Knowledge Graph Isomorphism",
    category: "cryptography-security",
    complexity: { time: "O(rounds * n^2)", space: "O(n^2)" },
    defaultInput: { rounds: 3, seed: 12345 },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the two graphs and the secret isomorphism pi",
        "repeat for the agreed number of rounds",
        "prover picks a random bit b and permutation sigma, commits H = sigma(G_b)",
        "verifier sends a random challenge bit",
        "prover answers with sigma when the challenge equals b, otherwise sigma composed with pi or pi inverse",
        "verifier checks that the answer maps G_challenge onto H",
        "a wrong answer exposes the prover, who fails with probability at most one half per round",
        "done: report the accepted rounds and the soundness error",
    ],
    education: {
        intuition:
            "The prover hides which graph it started from by shuffling the vertices. Once the shuffle is committed, the verifier picks one of the two graphs and asks the prover to relate the commitment to it. Knowing pi lets the prover answer either question, but a bluffing prover must decide in advance which question will come, so each round gives it away with probability one half. The answer is just a random-looking permutation, so it leaks nothing about pi.",
        invariants: [
            "The committed matrix H is isomorphic to both G0 and G1 whenever pi is a true isomorphism.",
            "A response is accepted only if it maps the challenged graph exactly onto H.",
            "The challenge is chosen after H is fixed, so the prover cannot adapt H to it.",
            "The transcript contains no value derived deterministically from pi alone.",
        ],
        correctness:
            "Completeness: if G1 = pi(G0) and H = sigma(G_b), then for challenge b the answer sigma satisfies sigma(G_b) = H, and for the other challenge the answer sigma composed with pi or pi inverse satisfies the same equation because pi or its inverse maps the challenged graph to G_b. Soundness: if no isomorphism exists, a fixed H can be isomorphic to at most one of G0 and G1, so any answer strategy succeeds on at most one challenge bit and fails with probability at least one half per round. Zero knowledge: the verifier can simulate the transcript by choosing the challenge first, then H as a random permutation of the challenged graph, and the answer as that permutation, which has exactly the same distribution.",
        complexityRationale:
            "Each round permutes one n by n adjacency matrix in O(n^2) and compares two matrices in O(n^2), so the total is O(rounds * n^2). Only one matrix plus the permutations are stored, O(n^2) space.",
        uses: [
            "The textbook example of an interactive zero-knowledge proof",
            "Basis for graph-based identification and authentication schemes",
            "Teaching soundness error amplification by repetition",
        ],
        references: [
            "Goldreich, Micali and Wigderson, Proofs that Yield Nothing but their Validity, JACM 1991",
            "Goldwasser, Micali and Rackoff, The Knowledge Complexity of Interactive Proof Systems, 1989",
            "Luby, A Simple Zero-Knowledge Proof for Graph Isomorphism, course notes",
        ],
        workedExample:
            "Take G0 as a triangle with a pendant edge and pi = [2, 0, 3, 1]. In one round the prover hides b = 0, shuffles G0 into H, and the verifier asks for challenge 1. The prover answers sigma composed with pi inverse, and permuting G1 by that answer reproduces H exactly. If the prover had bluffed without pi, it could only have answered challenge 0, so it would be caught half the time.",
    },
};

export default module;

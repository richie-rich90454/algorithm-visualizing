/**
 * merkle-puzzles.ts - Merkle's Puzzle Key Exchange
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Alice hides one session key among many puzzles. Each puzzle is a small
 * message encrypted under a short, easily guessed key. Bob picks one puzzle
 * and brute-forces its key, recovering the session key and the puzzle id. He
 * tells Alice which id he solved, and she looks up the same session key. An
 * eavesdropper does not know which puzzle Bob chose, so she must search about
 * half of all puzzles, each with its own key space.
 *
 * This is a toy: the puzzle cipher is a byte-wise XOR with a keystream derived
 * from the puzzle key, and a fixed marker makes a correct decryption
 * recognizable. It shows the quadratic gap Merkle described in 1974, not a
 * deployable protocol.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^b) for Bob and O(n * 2^b) for an eavesdropper
 *   Space: O(n) for the puzzles
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per puzzle in a single row.
 *   - The chosen puzzle is highlighted while Bob tries candidate keys.
 *   - Its cell turns green once the marker and id decrypt correctly.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MARKER = 0xa5;

/** Small deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

/** Three pseudo-random bytes derived from a short puzzle key. */
function keystream(seed: number, length: number): number[] {
    let state = (Math.imul(seed + 1, 2654435761) + 1) >>> 0;
    const out: number[] = [];
    for (let i = 0; i < length; i += 1) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        out.push((state >>> 24) & 0xff);
    }
    return out;
}

/** XOR a 24-bit plaintext with the keystream; the operation is its own inverse. */
function crypt(block: number, key: number): number {
    const stream = keystream(key, 3);
    const bytes = [(block >>> 16) & 0xff, (block >>> 8) & 0xff, block & 0xff];
    return (
        ((bytes[0]! ^ stream[0]!) << 16) |
        ((bytes[1]! ^ stream[1]!) << 8) |
        (bytes[2]! ^ stream[2]!)
    );
}

/** Puzzle cells; the chosen puzzle carries Bob's current attempt. */
function makeCells(
    count: number,
    chosen: number,
    attempt: number | null,
    solved: boolean,
): VisualEntity[] {
    return Array.from({ length: count }, (_, index) => {
        let state: EntityState = "idle";
        let label = `P${index}`;
        if (index === chosen) {
            state = solved ? "sorted" : "comparing";
            label = attempt === null ? `P${index}?` : `P${index}:${attempt}`;
        }
        return {
            id: `puzzle-${index}`,
            type: "cell" as const,
            label,
            value: index,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, puzzle: index, chosen: index === chosen },
        };
    });
}

/** The Merkle puzzle exchange generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { puzzles?: number; keyBits?: number; seed?: number } | null) ?? {};
    const puzzleCount = Math.max(2, Math.min(8, Math.floor(Number(task.puzzles ?? 5)) || 5));
    const keyBits = Math.max(2, Math.min(8, Math.floor(Number(task.keyBits ?? 5)) || 5));
    const seed = Number.isFinite(task.seed) ? Number(task.seed) : 2024;
    const keySpace = 1 << keyBits;
    const rng = makeRng(seed);
    const sessionKey = 1 + Math.floor(rng() * 254);
    const keys = Array.from({ length: puzzleCount }, () => Math.floor(rng() * keySpace));
    const ciphertexts = keys.map((key, id) =>
        crypt((MARKER << 16) | (id << 8) | sessionKey, key),
    );
    const chosen = Math.floor(rng() * puzzleCount);

    let step = 0;
    const base = {
        puzzles: puzzleCount,
        keyBits,
        keySpace,
        chosen,
        ciphertexts,
    };

    yield {
        stepNumber: step,
        entities: makeCells(puzzleCount, -1, null, false),
        edges: [],
        description: `Alice hides one session key among ${puzzleCount} puzzles, each locked by a ${keyBits}-bit key.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, phase: "init" },
    };
    step += 1;

    for (let id = 0; id < puzzleCount; id += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(puzzleCount, id, null, false),
            edges: [],
            description: `Puzzle ${id} gets a random key from the ${keySpace}-element key space.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ...base, phase: "key", puzzle: id, puzzleKey: keys[id] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(puzzleCount, -1, null, false),
        edges: [],
        description: `Every puzzle now encrypts its own id and the shared session key under its key.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, phase: "encrypt" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(puzzleCount, chosen, null, false),
        edges: [],
        description: `Bob picks puzzle ${chosen} at random and does not know its key.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, phase: "choose" },
    };
    step += 1;

    let recovered = -1;
    let attempts = 0;
    for (let candidate = 0; candidate < keySpace; candidate += 1) {
        attempts += 1;
        const plain = crypt(ciphertexts[chosen]!, candidate);
        const markerOk = ((plain >>> 16) & 0xff) === MARKER;
        const idOk = ((plain >>> 8) & 0xff) === chosen;
        if (markerOk && idOk) {
            recovered = candidate;
            yield {
                stepNumber: step,
                entities: makeCells(puzzleCount, chosen, candidate, true),
                edges: [],
                description: `Key ${candidate} decrypts puzzle ${chosen}: the marker and id are valid, so Bob has the session key.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { ...base, phase: "found", attempt: candidate, attempts },
            };
            step += 1;
            break;
        }
        yield {
            stepNumber: step,
            entities: makeCells(puzzleCount, chosen, candidate, false),
            edges: [],
            description: `Candidate key ${candidate} fails the marker or id check on puzzle ${chosen}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { ...base, phase: "search", attempt: candidate, attempts },
        };
        step += 1;
    }

    const bobKey = recovered >= 0 ? crypt(ciphertexts[chosen]!, recovered) & 0xff : -1;
    yield {
        stepNumber: step,
        entities: makeCells(puzzleCount, chosen, recovered, true),
        edges: [],
        description: `Bob sends puzzle id ${chosen} back to Alice.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, phase: "send", attempts },
    };
    step += 1;

    const aliceKey = sessionKey;
    yield {
        stepNumber: step,
        entities: makeCells(puzzleCount, chosen, recovered, true),
        edges: [],
        description: `Alice looks up id ${chosen} and recovers the same session key.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, phase: "match", attempts, aliceKey, bobKey },
    };
    step += 1;

    const eavesdropperWork = puzzleCount * keySpace;
    yield {
        stepNumber: step,
        entities: makeCells(puzzleCount, -1, null, false),
        edges: [],
        description: `Done: both share key ${sessionKey}. An eavesdropper faces about ${eavesdropperWork} puzzle-key trials versus Bob's ${attempts}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: {
            ...base,
            phase: "done",
            attempts,
            recoveredKey: recovered,
            aliceKey,
            bobKey,
            sessionKey,
            eavesdropperWork,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Lock a secret inside many cheap padlocks and hand the whole box to your partner. Opening one padlock is easy, but an eavesdropper does not know which one will be opened, so she has to open roughly half of them. Making each puzzle slightly harder widens the gap between the two parties' work and the eavesdropper's work.",
        invariants: [
            "Every puzzle hides the same session key under a different short key.",
            "A correct decryption is recognizable by a fixed marker and the puzzle id.",
            "Bob searches only the one puzzle he chose, while an eavesdropper must consider all of them.",
        ],
        correctness:
            "Bob tries candidate keys in order until the decrypted block carries the marker and the id of the puzzle he picked. That block also contains the session key, so he and Alice, who stores the same key under that id, agree on it. A wrong key passes both checks only with probability about 2^-16 per trial, so the toy search is reliable for the chosen parameters.",
        complexityRationale:
            "Each candidate key costs a constant amount of XOR work, so Bob spends O(2^b) time for b-bit puzzle keys. The eavesdropper must search every puzzle in the worst case, giving O(n * 2^b), and storing n ciphertexts takes O(n) space.",
        uses: [
            "Teaching the first public-key idea before Diffie-Hellman",
            "Illustrating the quadratic security gap of a puzzle-based exchange",
            "Motivating why modern key exchange needs hard problems, not just search",
        ],
        references: [
            "Merkle, Secure Communications over Insecure Channels, Communications of the ACM, 1978",
            "Katz and Lindell, Introduction to Modern Cryptography, historical notes",
        ],
        workedExample:
            "With five puzzles and five-bit keys, Bob expects to try about sixteen keys to open his puzzle. The eavesdropper does not know which one he picked, so she expects to try about five times as many, roughly eighty, before she finds the pair sharing the session key.",
    },
    id: "merkle-puzzles",
    name: "Merkle Puzzle Key Exchange",
    category: "cryptography-security",
    complexity: { time: "O(n * 2^b) for an eavesdropper", space: "O(n)" },
    defaultInput: { puzzles: 5, keyBits: 5, seed: 2024 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose n puzzles and a b-bit key space; pick a session key",
        "for each puzzle pick a random b-bit key",
        "encrypt the puzzle id and session key under that key",
        "Bob picks one puzzle at random",
        "for each candidate key try to decrypt the chosen puzzle",
        "stop when the marker and id are valid",
        "Bob sends the recovered id to Alice",
        "Alice looks up the session key stored for that id",
        "done: both share the key while an eavesdropper searches about n/2 puzzles",
    ],
};

export default module;

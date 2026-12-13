/**
 * bip32-hd-wallet.ts - Hierarchical Deterministic Key Derivation (BIP32)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hierarchical deterministic wallet derives an unlimited tree of keys from
 * one seed. Each node carries a secret key and a chain code. A child is built by
 * running a keyed pseudo-random function over the parent's chain code and a
 * serialized parent identifier plus the child index:
 *
 *   hardened (index >= 2^31): PRF(chain, 0x00 || secretKey || index)
 *   normal:                   PRF(chain, publicKey  || index)
 *
 * The left half of the output is added to the parent key modulo the group
 * order, and the right half becomes the child chain code. Hardened derivation
 * hides the parent public key, so a leaked chain code cannot derive siblings.
 *
 * This teaching model uses a toy 64-bit PRF and the multiplicative group modulo
 * 65537 so every step is small enough to display.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(depth) PRF evaluations, each O(1) for a fixed seed length
 *   Space: O(depth) for the derived node chain
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are derivation levels from master to the final node.
 *   - Columns are secret key, chain code, public key, and hardened flag.
 *   - The active row is highlighted; completed rows are green.
 *   - meta reports the path, PRF halves, and the active index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const GROUP_PRIME = 65537;
const GENERATOR = 3;
const ORDER = GROUP_PRIME - 1;
const HARDENED = 0x80000000;

interface Level {
    path: string;
    key: number;
    chain: number;
    publicKey: number;
    index: number | null;
    hardened: boolean;
}

/** Toy 64-bit PRF in the spirit of HMAC: two keyed FNV-1a lanes with a final mix. */
function prf64(key: number, data: number[]): [number, number] {
    let left = (0x811c9dc5 ^ key) >>> 0;
    let right = (0x9e3779b9 ^ key) >>> 0;
    for (const byte of data) {
        left = Math.imul(left ^ byte, 0x01000193) >>> 0;
        right = Math.imul(right ^ ((byte + 0x5d) & 0xff), 0x85ebca6b) >>> 0;
    }
    left ^= left >>> 13;
    left = Math.imul(left, 0x5bd1e995) >>> 0;
    left ^= left >>> 15;
    right ^= right >>> 16;
    right = Math.imul(right, 0x7feb352d) >>> 0;
    right ^= right >>> 15;
    return [left >>> 0, right >>> 0];
}

/** Modular exponentiation by repeated squaring. */
function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let factor = base % modulus;
    let power = exponent;
    while (power > 0) {
        if ((power & 1) === 1) result = (result * factor) % modulus;
        factor = (factor * factor) % modulus;
        power >>>= 1;
    }
    return result;
}

/** Public key of a secret scalar in the toy group. */
function publicKeyOf(key: number): number {
    return modPow(GENERATOR, key, GROUP_PRIME);
}

/** Serialize the parent identifier and index for the PRF. */
function serialize(index: number, key: number, publicKey: number, hardened: boolean): number[] {
    const indexBytes = [index & 0xff, (index >>> 8) & 0xff, (index >>> 16) & 0xff, (index >>> 24) & 0xff];
    if (hardened) return [0x00, key & 0xff, (key >>> 8) & 0xff, ...indexBytes];
    return [publicKey & 0xff, (publicKey >>> 8) & 0xff, (publicKey >>> 16) & 0xff, ...indexBytes];
}

/** Parse a path such as m/0'/1/2 into child indexes. */
function parsePath(path: string): number[] {
    return path
        .replace(/^m\/?/, "")
        .split("/")
        .filter((segment) => segment.length > 0)
        .map((segment) => {
            const hardened = segment.endsWith("'") || segment.endsWith("h") || segment.endsWith("H");
            const value = Number.parseInt(segment, 10);
            const safe = Number.isFinite(value) && value >= 0 ? value : 0;
            return (safe + (hardened ? HARDENED : 0)) >>> 0;
        });
}

function hex(value: number, width: number): string {
    return value.toString(16).padStart(width, "0");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { seed?: string; path?: string } | null) ?? {};
    const seed = typeof task.seed === "string" && task.seed.length > 0 ? task.seed : "algorithm-visualizing";
    const path = typeof task.path === "string" && task.path.trim().length > 0 ? task.path.trim() : "m/0'/1/2";
    const indexes = parsePath(path);

    const seedBytes = [...seed].map((character) => character.charCodeAt(0) & 0xff);
    const [masterRaw, masterChain] = prf64(0x5eed, seedBytes);
    const masterKey = masterRaw % ORDER === 0 ? 1 : masterRaw % ORDER;

    const levels: Level[] = [{
        path: "m",
        key: masterKey,
        chain: masterChain,
        publicKey: publicKeyOf(masterKey),
        index: null,
        hardened: false,
    }];

    let step = 0;
    let active = 0;
    let prfLeft = 0;
    let prfRight = 0;
    let activeIndex: number | null = null;

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        levels.forEach((level, row) => {
            let state: EntityState = "idle";
            if (row < active) state = "sorted";
            if (row === active) state = "active";
            const values: Array<[string, string]> = [
                ["key", `k=${level.key}`],
                ["chain", `c=${hex(level.chain, 8)}`],
                ["public", `p=${level.publicKey}`],
                ["mode", level.hardened ? "H" : "N"],
            ];
            values.forEach(([role, label], col) => {
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label,
                    value: role === "key" ? level.key : role === "chain" ? level.chain : role === "public" ? level.publicKey : level.hardened ? 1 : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, role, level: row },
                });
            });
        });
        return entities;
    };

    const meta = (line: number) => ({
        rows: levels.length,
        cols: 4,
        path,
        seed,
        active,
        index: activeIndex ?? -1,
        hardened: levels[Math.min(active, levels.length - 1)]?.hardened ?? false,
        keys: levels.map((level) => level.key),
        chains: levels.map((level) => level.chain),
        publicKeys: levels.map((level) => level.publicKey),
        paths: levels.map((level) => level.path),
        prfLeft,
        prfRight,
        groupPrime: GROUP_PRIME,
        generator: GENERATOR,
        order: ORDER,
        line,
    });

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: meta(codeLineNumber),
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Master node from seed "${seed}": key ${masterKey}, chain ${hex(masterChain, 8)}, public ${levels[0]!.publicKey}.`,
        0,
    );

    for (const index of indexes) {
        const parent = levels[levels.length - 1]!;
        const hardened = index >= HARDENED;
        active = levels.length - 1;
        activeIndex = index;
        const data = serialize(index, parent.key, parent.publicKey, hardened);

        yield emit(`Segment ${levels.length - 1}: derive child ${hardened ? "hardened" : "normal"} index ${index}.`, 1);
        yield emit(
            hardened
                ? `Hardened index: serialize 0x00 with the secret key ${parent.key} and index ${index}.`
                : `Normal index: serialize the public key ${parent.publicKey} and index ${index}.`,
            hardened ? 2 : 3,
        );

        [prfLeft, prfRight] = prf64(parent.chain, data);
        yield emit(
            `PRF under chain ${hex(parent.chain, 8)} yields left ${hex(prfLeft, 8)} and right ${hex(prfRight, 8)}.`,
            4,
        );

        const key = ((prfLeft % ORDER) + parent.key) % ORDER;
        levels.push({
            path: `${parent.path}/${index}${hardened ? "'" : ""}`,
            key,
            chain: prfRight,
            publicKey: publicKeyOf(key),
            index,
            hardened,
        });
        active = levels.length - 1;
        yield emit(`Child secret key = (${prfLeft} mod ${ORDER} + ${parent.key}) mod ${ORDER} = ${key}.`, 5);
        yield emit(`Child chain code is the right half ${hex(prfRight, 8)}.`, 6);
        yield emit(`Child public key = ${GENERATOR}^${key} mod ${GROUP_PRIME} = ${levels[levels.length - 1]!.publicKey}.`, 7);
    }

    active = levels.length - 1;
    activeIndex = null;
    yield emit(
        `Done: ${path} gives key ${levels[levels.length - 1]!.key}, chain ${hex(levels[levels.length - 1]!.chain, 8)}, public ${levels[levels.length - 1]!.publicKey}.`,
        8,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "One seed should generate a whole tree of keys without storing each one. A parent node holds a secret key and a chain code. Feeding the chain code and a child index into a PRF produces two halves: one shifts the parent key into the child key, the other becomes the child chain code. Because the index is part of the input, different branches never collide, and a hardened index keeps the parent secret key out of the derivation so a leaked chain code cannot expose siblings.",
        invariants: [
            "Every node has exactly one secret key, one chain code, and one public key.",
            "The same seed and path always produce the same node.",
            "A hardened child includes 0x00 and the parent secret key in its PRF input.",
            "A normal child includes the parent public key instead, so it can be derived without the secret.",
        ],
        correctness:
            "The derivation is a deterministic function of the parent node and the index, so replaying the path reproduces each key exactly. Adding the left PRF half modulo the group order keeps the child key in range, and the public key is always the group generator raised to that key. Hardened and normal serializations differ in their first bytes, so the two modes produce unrelated children even for the same index.",
        complexityRationale:
            "Each path segment performs one PRF over a constant-length buffer, one modular addition, and one modular exponentiation, which is O(log order) constant-time work for the fixed toy group. The depth d path therefore costs O(d) time and stores O(d) nodes.",
        uses: [
            "HD wallets that back up one seed phrase for many accounts",
            "Key hierarchies for signing, encryption, and identity per purpose",
            "Hardened child keys that isolate a compromised branch",
        ],
        references: [
            "Wuille, BIP32: Hierarchical Deterministic Wallets, Bitcoin Improvement Proposal 32",
            "Nakamoto, Bitcoin: A Peer-to-Peer Electronic Cash System, 2008",
        ],
        workedExample:
            "Seed \"demo\" produces a master key and chain code. Deriving m/0' serializes 0x00 with the master secret key and index 2^31, runs the PRF, and adds the left half to the master key. Deriving m/0'/1 instead serializes the public key of m/0' with index 1, so it needs no secret material from the parent.",
    },
    id: "bip32-hd-wallet",
    name: "BIP32 HD Wallet Derivation",
    category: "cryptography-security",
    complexity: { time: "O(depth)", space: "O(depth)" },
    defaultInput: { seed: "algorithm-visualizing", path: "m/0'/1/2" },
    visualType: "grid",
    run,
    pseudocode: [
        "derive the master key and chain code from the seed",
        "for each segment of the derivation path",
        "if the index is hardened, serialize 0x00 with the parent secret key",
        "otherwise serialize the parent public key with the index",
        "run the keyed PRF over the parent chain code and the serialized data",
        "add the left PRF half to the parent key modulo the group order",
        "carry the right PRF half forward as the child chain code",
        "compute the child public key as the generator raised to the child key",
        "done: report the final key, chain code, and public key",
    ],
};

export default module;

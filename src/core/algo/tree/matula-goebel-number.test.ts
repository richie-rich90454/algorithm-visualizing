/**
 * matula-goebel-number.test.ts - Independent recursive encoding oracle, a
 * factorization round trip, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./matula-goebel-number";
import type { VisualFrame } from "@/types";

type TreeShape = { parentMap: Record<string, string | null>; ids: string[] };

function checkFrames(frames: VisualFrame[], expectCoverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (!expectCoverage) return;
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

/** Sieve-based prime source, written independently of the module. */
function primesUpTo(limit: number): number[] {
    const sieve = new Array<boolean>(limit + 1).fill(true);
    sieve[0] = false;
    sieve[1] = false;
    for (let p = 2; p * p <= limit; p += 1) {
        if (!sieve[p]) continue;
        for (let multiple = p * p; multiple <= limit; multiple += p) sieve[multiple] = false;
    }
    return sieve.flatMap((isPrime, value) => (isPrime ? [value] : []));
}

const PRIMES = primesUpTo(500);

function primeAt(index: number): number {
    return PRIMES[index - 1] ?? 2;
}

function childrenOf(tree: TreeShape): Map<string, string[]> {
    const children = new Map<string, string[]>(tree.ids.map((id) => [id, []]));
    for (const id of tree.ids) {
        const parent = tree.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
    }
    return children;
}

function rootsOf(tree: TreeShape): string[] {
    return tree.ids.filter((id) => (tree.parentMap[id] ?? null) === null);
}

/** Independent recursive encoding. */
function oracleMG(tree: TreeShape): bigint {
    const children = childrenOf(tree);
    const memo = new Map<string, bigint>();
    const encode = (id: string): bigint => {
        const cached = memo.get(id);
        if (cached !== undefined) return cached;
        const kids = children.get(id) ?? [];
        let product = 1n;
        for (const kid of kids) product *= BigInt(primeAt(Number(encode(kid))));
        memo.set(id, product);
        return product;
    };
    return rootsOf(tree).reduce((total, root) => total * encode(root), 1n);
}

/** Canonical bracket form of a rooted unordered tree. */
function canonical(tree: TreeShape): string {
    const children = childrenOf(tree);
    const shape = (id: string): string => {
        const kids = (children.get(id) ?? []).map(shape).sort();
        return kids.length === 0 ? "L" : `(${kids.join("")})`;
    };
    return rootsOf(tree).map(shape).sort().join("");
}

/** Factor a Matula-Goebel number back into its canonical tree string. */
function decode(value: bigint): string {
    if (value === 1n) return "L";
    let rest = value;
    const kids: string[] = [];
    for (const prime of PRIMES) {
        while (rest % BigInt(prime) === 0n && rest > 1n) {
            const index = PRIMES.indexOf(prime) + 1;
            kids.push(decode(BigInt(index)));
            rest /= BigInt(prime);
        }
        if (rest === 1n) break;
    }
    return `(${kids.sort().join("")})`;
}

const CASES: TreeShape[] = [
    { parentMap: { B: "A", C: "A", D: "B", E: "B" }, ids: ["A", "B", "C", "D", "E"] },
    { parentMap: {}, ids: ["A"] },
    { parentMap: { B: "A", C: "A", D: "A" }, ids: ["A", "B", "C", "D"] },
    { parentMap: { B: "A", C: "B", D: "C", E: "D" }, ids: ["A", "B", "C", "D", "E"] },
    { parentMap: { B: "A", C: "B", D: "B", E: "C", F: "C" }, ids: ["A", "B", "C", "D", "E", "F"] },
];

describe("Matula-Goebel Tree Encoding", () => {
    it("matches the independent encoding and decodes back to the same shape", () => {
        for (const tree of CASES) {
            const frames = [...mod.run(tree)];
            checkFrames(frames, tree.ids.length > 1);
            const meta = frames[frames.length - 1]?.meta;
            const encoded = BigInt(String(meta?.["mg"]));
            expect(encoded).toBe(oracleMG(tree));
            expect(decode(encoded)).toBe(canonical(tree));
        }
    });

    it("assigns distinct numbers to distinct shapes", () => {
        const values = CASES.map((tree) => oracleMG(tree).toString());
        const path = { parentMap: { B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"] };
        values.push(oracleMG(path).toString());
        expect(new Set(values).size).toBe(values.length);
    });

    it("multiplies the root encodings when the input is a forest", () => {
        const tree: TreeShape = { parentMap: { C: "B" }, ids: ["A", "B", "C"] };
        const frames = [...mod.run(tree)];
        checkFrames(frames, false);
        expect(BigInt(String(frames[frames.length - 1]?.meta["mg"]))).toBe(oracleMG(tree));
    });

    it("handles empty input without throwing", () => {
        const frames = [...mod.run({ parentMap: {}, ids: [] })];
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta["mg"]).toBe("1");
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

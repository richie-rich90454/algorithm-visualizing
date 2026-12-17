/**
 * maximum-common-subtree.test.ts - Independent enumeration of all rooted
 * subtrees, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-common-subtree";
import type { VisualFrame } from "@/types";

interface Spec {
    parentMap: Record<string, string | null>;
    ids: string[];
    labels: Record<string, string>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** All rooted subtrees encoded as bracket strings, mapped to their size. */
function subtreeEncodings(spec: Spec): Map<string, number> {
    const ids = spec.ids;
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = spec.parentMap[id];
        if (parent && index.has(parent)) children.get(parent)?.push(id);
    }
    const out = new Map<string, number>();
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const members = ids.filter((_, i) => (mask >> i) & 1);
        const inSet = new Set(members);
        // connected check through tree edges
        const seen = new Set<string>([members[0]]);
        const stack = [members[0]];
        while (stack.length > 0) {
            const v = stack.pop() as string;
            const around = [spec.parentMap[v], ...(children.get(v) ?? [])].filter(
                (x): x is string => typeof x === "string" && inSet.has(x),
            );
            for (const w of around) {
                if (!seen.has(w)) {
                    seen.add(w);
                    stack.push(w);
                }
            }
        }
        if (seen.size !== members.length) continue;
        const roots = members.filter((v) => {
            const parent = spec.parentMap[v];
            return !parent || !inSet.has(parent);
        });
        if (roots.length !== 1) continue;
        const encode = (v: string): string => {
            const kids = (children.get(v) ?? [])
                .filter((w) => inSet.has(w))
                .map(encode)
                .sort();
            return `${spec.labels[v] ?? v}(${kids.join(",")})`;
        };
        const code = encode(roots[0]);
        out.set(code, Math.max(out.get(code) ?? 0, members.length));
    }
    return out;
}

function oracle(a: Spec, b: Spec): number {
    const left = subtreeEncodings(a);
    const right = subtreeEncodings(b);
    let best = 0;
    for (const [code, size] of left) if (right.has(code)) best = Math.max(best, size);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Maximum Common Subtree", () => {
    it("matches exhaustive rooted-subtree enumeration", () => {
        const cases: Array<{ treeA: Spec; treeB: Spec }> = [
            mod.defaultInput as { treeA: Spec; treeB: Spec },
            {
                treeA: {
                    parentMap: { A2: "A1", A3: "A2", A4: "A3" },
                    ids: ["A1", "A2", "A3", "A4"],
                    labels: { A1: "X", A2: "X", A3: "X", A4: "X" },
                },
                treeB: {
                    parentMap: { B2: "B1", B3: "B2" },
                    ids: ["B1", "B2", "B3"],
                    labels: { B1: "X", B2: "X", B3: "X" },
                },
            },
            {
                treeA: {
                    parentMap: { A2: "A1", A3: "A1", A4: "A1" },
                    ids: ["A1", "A2", "A3", "A4"],
                    labels: { A1: "R", A2: "L", A3: "L", A4: "L" },
                },
                treeB: {
                    parentMap: { B2: "B1", B3: "B1" },
                    ids: ["B1", "B2", "B3"],
                    labels: { B1: "R", B2: "L", B3: "L" },
                },
            },
            {
                treeA: { parentMap: {}, ids: ["A1"], labels: { A1: "Q" } },
                treeB: { parentMap: {}, ids: ["B1"], labels: { B1: "Q" } },
            },
            {
                treeA: { parentMap: { A2: "A1" }, ids: ["A1", "A2"], labels: { A1: "P", A2: "Q" } },
                treeB: { parentMap: { B2: "B1" }, ids: ["B1", "B2"], labels: { B1: "R", B2: "S" } },
            },
            {
                treeA: {
                    parentMap: { A2: "A1", A3: "A1", A4: "A2", A5: "A2" },
                    ids: ["A1", "A2", "A3", "A4", "A5"],
                    labels: { A1: "S", A2: "S", A3: "T", A4: "S", A5: "U" },
                },
                treeB: {
                    parentMap: { B2: "B1", B3: "B1", B4: "B3" },
                    ids: ["B1", "B2", "B3", "B4"],
                    labels: { B1: "S", B2: "T", B3: "S", B4: "S" },
                },
            },
            // Long enough that the frame cap is hit; the reported best must still be exact.
            {
                treeA: {
                    parentMap: Object.fromEntries(
                        Array.from({ length: 14 }, (_, i) => [`P${i}`, i > 0 ? `P${i - 1}` : null]),
                    ),
                    ids: Array.from({ length: 14 }, (_, i) => `P${i}`),
                    labels: Object.fromEntries(
                        Array.from({ length: 14 }, (_, i) => [`P${i}`, "X"]),
                    ),
                },
                treeB: {
                    parentMap: Object.fromEntries(
                        Array.from({ length: 14 }, (_, i) => [`Q${i}`, i > 0 ? `Q${i - 1}` : null]),
                    ),
                    ids: Array.from({ length: 14 }, (_, i) => `Q${i}`),
                    labels: Object.fromEntries(
                        Array.from({ length: 14 }, (_, i) => [`Q${i}`, "X"]),
                    ),
                },
            },
        ];
        for (const task of cases) {
            const frames = collect(task);
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            expect(Number(last.meta["best"])).toBe(oracle(task.treeA, task.treeB));
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});

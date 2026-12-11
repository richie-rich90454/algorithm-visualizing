/**
 * tree-inclusion.test.ts - Brute-force injective-embedding oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-inclusion";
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

function prepare(shape: TreeShape): {
    parent: Map<string, string | null>;
    children: Map<string, string[]>;
    preorder: string[];
    index: Map<string, number>;
} {
    const parent = new Map<string, string | null>();
    const children = new Map<string, string[]>(shape.ids.map((id) => [id, []]));
    for (const id of shape.ids) {
        const raw = shape.parentMap[id] ?? null;
        const p = raw !== null && shape.ids.includes(raw) ? raw : null;
        parent.set(id, p);
        if (p !== null) children.get(p)?.push(id);
    }
    const preorder: string[] = [];
    const visit = (id: string): void => {
        preorder.push(id);
        for (const kid of children.get(id) ?? []) visit(kid);
    };
    for (const id of shape.ids) if ((parent.get(id) ?? null) === null) visit(id);
    const index = new Map(preorder.map((id, i) => [id, i]));
    return { parent, children, preorder, index };
}

function isAncestor(parent: Map<string, string | null>, a: string, b: string): boolean {
    let cursor: string | null = b;
    let guard = 0;
    while (cursor !== null && guard < parent.size + 1) {
        if (cursor === a) return true;
        cursor = parent.get(cursor) ?? null;
        guard += 1;
    }
    return false;
}

/** Independent oracle: try every injective mapping and validate it directly. */
function bruteForceInclude(text: TreeShape, pattern: TreeShape): boolean {
    const T = prepare(text);
    const P = prepare(pattern);
    if (pattern.ids.length === 0) return true;
    if (text.ids.length < pattern.ids.length) return false;

    const mapping = new Map<string, string>();
    const used = new Set<string>();

    const valid = (): boolean => {
        for (const [p, t] of mapping) {
            if (p !== t) return false;
        }
        for (const [p1, t1] of mapping) {
            for (const [p2, t2] of mapping) {
                if (p1 === p2) continue;
                if (isAncestor(P.parent, p1, p2) && !isAncestor(T.parent, t1, t2)) return false;
                const incomparable =
                    !isAncestor(P.parent, p1, p2) && !isAncestor(P.parent, p2, p1);
                if (incomparable) {
                    const orderP = (P.index.get(p1) ?? 0) < (P.index.get(p2) ?? 0);
                    const orderT = (T.index.get(t1) ?? 0) < (T.index.get(t2) ?? 0);
                    if (orderP !== orderT) return false;
                }
            }
        }
        return true;
    };

    const search = (at: number): boolean => {
        if (at === pattern.ids.length) return valid();
        const p = pattern.ids[at] ?? "";
        for (const t of text.ids) {
            if (used.has(t)) continue;
            used.add(t);
            mapping.set(p, t);
            if (search(at + 1)) return true;
            mapping.delete(p);
            used.delete(t);
        }
        return false;
    };
    return search(0);
}

function validateMapping(text: TreeShape, pattern: TreeShape, entries: string[]): boolean {
    const mapping = new Map<string, string>();
    for (const entry of entries) {
        const [p, t] = entry.split("->");
        if (p !== undefined && t !== undefined) mapping.set(p, t);
    }
    if (mapping.size !== pattern.ids.length) return false;
    const T = prepare(text);
    const P = prepare(pattern);
    for (const [p, t] of mapping) if (p !== t) return false;
    for (const [p1, t1] of mapping) {
        for (const [p2, t2] of mapping) {
            if (p1 === p2) continue;
            if (isAncestor(P.parent, p1, p2) && !isAncestor(T.parent, t1, t2)) return false;
            const incomparable = !isAncestor(P.parent, p1, p2) && !isAncestor(P.parent, p2, p1);
            if (incomparable) {
                const orderP = (P.index.get(p1) ?? 0) < (P.index.get(p2) ?? 0);
                const orderT = (T.index.get(t1) ?? 0) < (T.index.get(t2) ?? 0);
                if (orderP !== orderT) return false;
            }
        }
    }
    return true;
}

const CASES: Array<{ name: string; text: TreeShape; pattern: TreeShape }> = [
    {
        name: "pattern is a subtree",
        text: { parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" }, ids: ["A", "B", "C", "D", "E", "F"] },
        pattern: { parentMap: { D: "B", E: "B" }, ids: ["B", "D", "E"] },
    },
    {
        name: "single existing node",
        text: { parentMap: { B: "A", C: "A" }, ids: ["A", "B", "C"] },
        pattern: { parentMap: {}, ids: ["C"] },
    },
    {
        name: "single missing node",
        text: { parentMap: { B: "A", C: "A" }, ids: ["A", "B", "C"] },
        pattern: { parentMap: {}, ids: ["Z"] },
    },
    {
        name: "identical trees",
        text: { parentMap: { B: "A", C: "B" }, ids: ["A", "B", "C"] },
        pattern: { parentMap: { B: "A", C: "B" }, ids: ["A", "B", "C"] },
    },
    {
        name: "reversed sibling order fails",
        text: { parentMap: { D: "B", E: "B" }, ids: ["B", "D", "E"] },
        pattern: { parentMap: { E: "B", D: "B" }, ids: ["B", "E", "D"] },
    },
    {
        name: "deeper placement still counts",
        text: { parentMap: { X: "B", D: "X", E: "B" }, ids: ["B", "X", "D", "E"] },
        pattern: { parentMap: { D: "B", E: "B" }, ids: ["B", "D", "E"] },
    },
    {
        name: "empty pattern is always included",
        text: { parentMap: { B: "A" }, ids: ["A", "B"] },
        pattern: { parentMap: {}, ids: [] },
    },
    {
        name: "nonempty pattern needs text",
        text: { parentMap: {}, ids: [] },
        pattern: { parentMap: {}, ids: ["A"] },
    },
];

describe("Tree Inclusion", () => {
    it("agrees with the brute-force embedding oracle", () => {
        for (const testCase of CASES) {
            const expected = bruteForceInclude(testCase.text, testCase.pattern);
            const frames = [...mod.run({ text: testCase.text, pattern: testCase.pattern })];
            checkFrames(frames, false);
            expect(frames[frames.length - 1]?.meta["accepted"]).toBe(expected);
            if (expected && testCase.pattern.ids.length > 0) {
                const mapping = (frames[frames.length - 1]?.meta["mapping"] as string[]) ?? [];
                expect(validateMapping(testCase.text, testCase.pattern, mapping)).toBe(true);
            }
        }
    });

    it("matches the default embedding", () => {
        const input = mod.defaultInput as { text: TreeShape; pattern: TreeShape };
        expect(bruteForceInclude(input.text, input.pattern)).toBe(true);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["accepted"]).toBe(true);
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

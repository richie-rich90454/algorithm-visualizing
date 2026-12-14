/**
 * tree-serialization.test.ts - checks the preorder round trip against an oracle.
 */

import { describe, expect, it } from "vitest";
import module from "./tree-serialization";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const LEFT: Record<string, string | null> = { A: "B", B: "D", C: null, D: null, E: null };
const RIGHT: Record<string, string | null> = { A: "C", B: null, C: "E", D: null, E: null };

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: plain recursive preorder with null markers. */
function oracleTokens(id: string | null): string[] {
    if (id === null) return ["#"];
    return [id, ...oracleTokens(LEFT[id] ?? null), ...oracleTokens(RIGHT[id] ?? null)];
}

/** Independent oracle: rebuild the tree from the token list. */
function oracleRebuild(tokens: string[]): { id: string; left: unknown; right: unknown } | null {
    let index = 0;
    const read = (): { id: string; left: unknown; right: unknown } | null => {
        const token = tokens[index];
        index += 1;
        if (token === undefined || token === "#") return null;
        const left = read();
        const right = read();
        return { id: token, left, right };
    };
    const tree = read();
    expect(index).toBe(tokens.length);
    return tree;
}

describe("BinaryTreeSerialization", () => {
    it("matches the oracle token string", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.tokens).toEqual(oracleTokens("A"));
        expect(last.meta.roundTrip).toBe(true);
        expect(last.meta.tokenCount).toBe(oracleTokens("A").length);
    });

    it("rebuilds the same shape with the oracle parser", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const rebuilt = oracleRebuild(last.meta.tokens as string[]);
        expect(rebuilt).not.toBeNull();
        expect(rebuilt?.id).toBe("A");
        expect(rebuilt?.left).toEqual({ id: "B", left: { id: "D", left: null, right: null }, right: null });
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});

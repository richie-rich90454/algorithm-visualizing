/**
 * ggm-tree.test.ts - checks for the GGM pseudorandom tree.
 */

import { describe, expect, it } from "vitest";
import module from "./ggm-tree";

interface Entity {
    id: string;
    label: string;
    metadata: Record<string, number | string | boolean>;
}

interface Frame {
    stepNumber: number;
    entities: Entity[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const SEED = 7;
const PATH = [0, 1, 0];
const MOD = 4294967296n;

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

/** Independent oracle: the same LCG definition evaluated with BigInt arithmetic. */
function oracleOutput(seed: number, path: number[]): number {
    let value = seed >>> 0;
    for (const bit of path) {
        const input = (value + (bit === 0 ? 0x9e3779b9 : 0x85ebca6b)) >>> 0;
        value = Number((BigInt(input) * 1664525n + 1013904223n) % MOD);
    }
    return value;
}

function hex(value: number): string {
    return (value >>> 0).toString(16).padStart(8, "0").slice(-4);
}

describe("GGMTree", () => {
    it("matches an independent BigInt oracle for the query leaf", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        expect(last.meta.output).toBe(hex(oracleOutput(SEED, PATH)));
        const leaf = last.entities.find((entity) => entity.id === "node-010");
        expect(leaf?.label).toBe(hex(oracleOutput(SEED, PATH)));
    });

    it("gives distinct labels to all leaves", () => {
        const depthFrame = frames().find((frame) => frame.codeLineNumber === 4) as Frame;
        const leaves = depthFrame.entities.filter(
            (entity) => String(entity.metadata.path).length === 3,
        );
        expect(leaves).toHaveLength(8);
        expect(new Set(leaves.map((leaf) => leaf.metadata.label)).size).toBe(8);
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
        const lines = module.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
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

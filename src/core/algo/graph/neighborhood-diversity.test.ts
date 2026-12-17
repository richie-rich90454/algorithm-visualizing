/**
 * neighborhood-diversity.test.ts - checks for the twin-class partition.
 */

import { describe, expect, it } from "vitest";
import module from "./neighborhood-diversity";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const GRAPH: Record<string, string[]> = {
    A: ["C", "D"],
    B: ["C", "D"],
    C: ["A", "B", "D", "E"],
    D: ["A", "B", "C", "E"],
    E: ["C", "D", "F"],
    F: ["E"],
};

function frames(graph: Record<string, string[]> = GRAPH): Frame[] {
    return [...module.run({ graph })] as unknown as Frame[];
}

function lastFrame(graph: Record<string, string[]> = GRAPH): Frame {
    const all = frames(graph);
    return all[all.length - 1] as Frame;
}

/** Independent oracle: union pairs with equal open or closed neighborhood signatures. */
function oracleClasses(graph: Record<string, string[]>): string[] {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const neighbors = new Map<string, Set<string>>(labels.map((label) => [label, new Set()]));
    for (const [u, list] of Object.entries(graph)) {
        for (const v of list) {
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }
    const parent = new Map<string, string>(labels.map((label) => [label, label]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    const union = (a: string, b: string): void => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
        }
    };
    const openSignature = (v: string): string => [...(neighbors.get(v) ?? [])].sort().join(",");
    const closedSignature = (v: string): string =>
        [...(neighbors.get(v) ?? []), v].sort().join(",");
    for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
            const u = labels[i] as string;
            const v = labels[j] as string;
            if (
                openSignature(u) === openSignature(v) ||
                closedSignature(u) === closedSignature(v)
            ) {
                union(u, v);
            }
        }
    }
    const groups = new Map<string, string[]>();
    for (const label of labels) {
        const root = find(label);
        const list = groups.get(root) ?? [];
        list.push(label);
        groups.set(root, list);
    }
    return [...groups.values()].map((members) => members.join("")).sort();
}

describe("NeighborhoodDiversity", () => {
    it("matches the signature oracle", () => {
        const last = lastFrame();
        expect(last.meta.diversity).toBe(4);
        const classes = (last.meta.classes as string[]).slice().sort();
        expect(classes).toEqual(oracleClasses(GRAPH));
    });

    it("quotient classes and pairs are uniform", () => {
        const quotient = lastFrame().meta.quotient as string[];
        expect(quotient.some((entry) => entry.includes("mixed"))).toBe(false);
        expect(quotient).toContain("AB:independent");
        expect(quotient).toContain("CD:clique");
        expect(quotient).toContain("AB-CD:complete");
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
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

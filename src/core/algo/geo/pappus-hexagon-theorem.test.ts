import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pappus-hexagon-theorem";

type Pt = [number, number];

const first: Pt[] = [
    [0, 0],
    [4, 0],
    [9, 0],
];
const second: Pt[] = [
    [1, 5],
    [5, 5],
    [8, 5],
];

/** Independent oracle: solve the two parametric line equations. */
function meet(p1: Pt, p2: Pt, p3: Pt, p4: Pt): Pt {
    const r: Pt = [p2[0] - p1[0], p2[1] - p1[1]];
    const s: Pt = [p4[0] - p3[0], p4[1] - p3[1]];
    const denominator = r[0] * s[1] - r[1] * s[0];
    const t = ((p3[0] - p1[0]) * s[1] - (p3[1] - p1[1]) * s[0]) / denominator;
    return [p1[0] + t * r[0], p1[1] + t * r[1]];
}

function collect(): VisualFrame[] {
    return Array.from(mod.run({ first, second }));
}

describe("PappusHexagonTheorem", () => {
    it("reproduces the three intersections and their zero area", () => {
        const [a = [0, 0], b = [4, 0], c = [9, 0]] = first;
        const [a2 = [1, 5], b2 = [5, 5], c2 = [8, 5]] = second;
        const x = meet(a, b2, a2, b);
        const y = meet(a, c2, a2, c);
        const z = meet(b, c2, b2, c);

        const frames = collect();
        const at = (needle: string): VisualFrame => {
            const found = frames.find((frame) => frame.description.startsWith(needle));
            if (!found) throw new Error(`missing frame ${needle}`);
            return found;
        };

        expect(at("X =").meta["xx"]).toBeCloseTo(x[0], 9);
        expect(at("X =").meta["xy"]).toBeCloseTo(x[1], 9);
        expect(at("Y =").meta["yx"]).toBeCloseTo(y[0], 9);
        expect(at("Y =").meta["yy"]).toBeCloseTo(y[1], 9);
        expect(at("Z =").meta["zx"]).toBeCloseTo(z[0], 9);
        expect(at("Z =").meta["zy"]).toBeCloseTo(z[1], 9);

        const determinant = (y[0] - x[0]) * (z[1] - x[1]) - (y[1] - x[1]) * (z[0] - x[0]);
        expect(determinant).toBeCloseTo(0, 9);
        expect(at("Area").meta["area"]).toBeCloseTo(0, 9);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let l = 0; l < lineCount; l += 1) {
            expect(referenced.has(l)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});

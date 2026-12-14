import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./menelaus-theorem";

type Pt = [number, number];

const triangle: Pt[] = [
    [0, 0],
    [8, 0],
    [2, 6],
];
const t = 0.4;
const s = 0.7;

function lerp(p: Pt, q: Pt, k: number): Pt {
    return [p[0] + k * (q[0] - p[0]), p[1] + k * (q[1] - p[1])];
}

/** Independent oracle: homogeneous line coordinates and a cross product. */
function line(p: Pt, q: Pt): [number, number, number] {
    return [p[1] - q[1], q[0] - p[0], p[0] * q[1] - q[0] * p[1]];
}

function meet(l1: [number, number, number], l2: [number, number, number]): Pt {
    const x = l1[1] * l2[2] - l1[2] * l2[1];
    const y = l1[2] * l2[0] - l1[0] * l2[2];
    const w = l1[0] * l2[1] - l1[1] * l2[0];
    return [x / w, y / w];
}

function collect(): VisualFrame[] {
    return Array.from(mod.run({ triangle, t, s }));
}

describe("MenelausTheorem", () => {
    it("reproduces the intersection and the -1 product", () => {
        const [a = [0, 0], b = [8, 0], c = [2, 6]] = triangle;
        const d = lerp(b, c, t);
        const e = lerp(c, a, s);
        const f = meet(line(d, e), line(a, b));

        const frames = collect();
        const at = (needle: string): VisualFrame => {
            const found = frames.find((frame) => frame.description.includes(needle));
            if (!found) throw new Error(`missing frame ${needle}`);
            return found;
        };

        expect(at("Line DE meets AB").meta["fx"]).toBeCloseTo(f[0], 6);
        expect(at("Line DE meets AB").meta["fy"]).toBeCloseTo(f[1], 6);
        expect(at("Product").meta["product"]).toBeCloseTo(-1, 9);

        // Collinearity is the defining property, checked without the module.
        const area = (e[0] - d[0]) * (f[1] - d[1]) - (e[1] - d[1]) * (f[0] - d[0]);
        expect(area).toBeCloseTo(0, 9);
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

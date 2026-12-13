/**
 * coons-patch.test.ts – Independent oracle, frame shape, termination, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./coons-patch";

type Pt = [number, number];
type Cubic = [Pt, Pt, Pt, Pt];

const BOTTOM: Cubic = [
    [0, 0],
    [3, -2],
    [7, -2],
    [10, 0],
];
const TOP: Cubic = [
    [0, 8],
    [3, 10],
    [7, 10],
    [10, 8],
];
const LEFT: Cubic = [
    [0, 0],
    [-2, 3],
    [-2, 5],
    [0, 8],
];
const RIGHT: Cubic = [
    [10, 0],
    [12, 3],
    [12, 5],
    [10, 8],
];

function bezier(c: Cubic, t: number): Pt {
    const mt = 1 - t;
    return [
        mt ** 3 * c[0][0] + 3 * mt ** 2 * t * c[1][0] + 3 * mt * t ** 2 * c[2][0] + t ** 3 * c[3][0],
        mt ** 3 * c[0][1] + 3 * mt ** 2 * t * c[1][1] + 3 * mt * t ** 2 * c[2][1] + t ** 3 * c[3][1],
    ];
}

function oracle(u: number, v: number): Pt {
    const c0 = bezier(BOTTOM, u);
    const c1 = bezier(TOP, u);
    const d0 = bezier(LEFT, v);
    const d1 = bezier(RIGHT, v);
    const p00 = BOTTOM[0];
    const p10 = BOTTOM[3];
    const p01 = TOP[0];
    const p11 = TOP[3];
    const bx = (1 - u) * (1 - v) * p00[0] + u * (1 - v) * p10[0] + (1 - u) * v * p01[0] + u * v * p11[0];
    const by = (1 - u) * (1 - v) * p00[1] + u * (1 - v) * p10[1] + (1 - u) * v * p01[1] + u * v * p11[1];
    return [
        (1 - v) * c0[0] + v * c1[0] + (1 - u) * d0[0] + u * d1[0] - bx,
        (1 - v) * c0[1] + v * c1[1] + (1 - u) * d0[1] + u * d1[1] - by,
    ];
}

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("CoonsPatch", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(1);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("matches an independent Coons formula on the final grid", () => {
        const all = frames();
        const last = all[all.length - 1];
        expect(last).toBeDefined();
        const nodes = last?.entities ?? [];
        expect(nodes.length).toBe(36);
        for (const node of nodes) {
            const u = Number(node.metadata.u);
            const v = Number(node.metadata.v);
            const [x, y] = oracle(u, v);
            expect(node.x).toBeCloseTo(x, 9);
            expect(node.y).toBeCloseTo(y, 9);
        }
    });

    it("interpolates all four boundaries", () => {
        const all = frames();
        const last = all[all.length - 1];
        const nodes = last?.entities ?? [];
        const at = (u: number, v: number) => nodes.find((n) => n.metadata.u === u && n.metadata.v === v);
        const u = 0.4;
        const v = 0.6;
        const bottom = at(u, 0);
        const top = at(u, 1);
        const left = at(0, v);
        const right = at(1, v);
        expect(bottom?.x).toBeCloseTo(bezier(BOTTOM, u)[0], 9);
        expect(bottom?.y).toBeCloseTo(bezier(BOTTOM, u)[1], 9);
        expect(top?.x).toBeCloseTo(bezier(TOP, u)[0], 9);
        expect(top?.y).toBeCloseTo(bezier(TOP, u)[1], 9);
        expect(left?.x).toBeCloseTo(bezier(LEFT, v)[0], 9);
        expect(left?.y).toBeCloseTo(bezier(LEFT, v)[1], 9);
        expect(right?.x).toBeCloseTo(bezier(RIGHT, v)[0], 9);
        expect(right?.y).toBeCloseTo(bezier(RIGHT, v)[1], 9);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});

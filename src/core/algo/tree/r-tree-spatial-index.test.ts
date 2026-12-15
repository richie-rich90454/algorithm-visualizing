/**
 * r-tree-spatial-index.test.ts – Structural invariants of the built R-tree and
 * an independent brute-force oracle for the range query.
 */

import { describe, expect, it } from "vitest";
import mod from "./r-tree-spatial-index";

interface Point {
    id: string;
    x: number;
    y: number;
}

const POINTS: Point[] = [
    { id: "p1", x: 1, y: 1 },
    { id: "p2", x: 2, y: 8 },
    { id: "p3", x: 3, y: 3 },
    { id: "p4", x: 6, y: 2 },
    { id: "p5", x: 7, y: 7 },
    { id: "p6", x: 8, y: 4 },
    { id: "p7", x: 9, y: 9 },
];
const QUERY = { minX: 2, minY: 2, maxX: 7, maxY: 8 };

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function parseBox(text: string): { minX: number; minY: number; maxX: number; maxY: number } {
    const match = /\((-?\d+),(-?\d+)\)-\((-?\d+),(-?\d+)\)/.exec(text);
    if (!match) throw new Error(`bad box ${text}`);
    return {
        minX: Number(match[1]),
        minY: Number(match[2]),
        maxX: Number(match[3]),
        maxY: Number(match[4]),
    };
}

describe("R-Tree Spatial Index", () => {
    it("emits well-formed tree frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(8);
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("keeps R-tree invariants and every point exactly once", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const byId = new Map(final.entities.map((entity) => [entity.id, entity]));
        const roots = final.entities.filter((entity) => entity.metadata.parentId === "root");
        expect(roots.length).toBe(1);

        const seenPoints: string[] = [];
        for (const entity of final.entities) {
            const box = parseBox(String(entity.metadata.box));
            expect(Number(entity.metadata.entries)).toBeLessThanOrEqual(3);
            const parentId = String(entity.metadata.parentId);
            if (parentId !== "root") {
                const parent = byId.get(parentId);
                expect(parent).toBeDefined();
                const parentBox = parseBox(String(parent!.metadata.box));
                expect(parentBox.minX).toBeLessThanOrEqual(box.minX);
                expect(parentBox.minY).toBeLessThanOrEqual(box.minY);
                expect(parentBox.maxX).toBeGreaterThanOrEqual(box.maxX);
                expect(parentBox.maxY).toBeGreaterThanOrEqual(box.maxY);
                expect(Number(entity.metadata.level)).toBe(Number(parent!.metadata.level) - 1);
            }
            if (Number(entity.metadata.level) === 0) {
                const points = String(entity.metadata.points);
                if (points) seenPoints.push(...points.split(","));
            }
        }
        expect(seenPoints.sort()).toEqual(POINTS.map((point) => point.id).sort());
    });

    it("answers the range query like a brute-force scan", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const expected = POINTS.filter(
            (point) =>
                point.x >= QUERY.minX &&
                point.x <= QUERY.maxX &&
                point.y >= QUERY.minY &&
                point.y <= QUERY.maxY,
        )
            .map((point) => point.id)
            .sort();
        const actual = String(final.meta.result).split(",").filter(Boolean).sort();
        expect(actual).toEqual(expected);
        expect(final.meta.answer).toBe(expected.length);
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});

/**
 * patchmatch-nearest-neighbor-field.test.ts – brute-force nearest-neighbor
 * oracle, match consistency, monotone improvement, frame shape, termination
 * and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./patchmatch-nearest-neighbor-field";
import type { VisualFrame } from "@/types";

function at(image: number[][], r: number, c: number): number {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return image[Math.min(rows - 1, Math.max(0, r))]?.[Math.min(cols - 1, Math.max(0, c))] ?? 0;
}

function patchDistance(
    a: number[][],
    b: number[][],
    ar: number,
    ac: number,
    br: number,
    bc: number,
    patchRadius: number,
): number {
    let sum = 0;
    let count = 0;
    for (let dr = -patchRadius; dr <= patchRadius; dr += 1) {
        for (let dc = -patchRadius; dc <= patchRadius; dc += 1) {
            const difference = at(a, ar + dr, ac + dc) - at(b, br + dr, bc + dc);
            sum += difference * difference;
            count += 1;
        }
    }
    return sum / count;
}

interface FieldEntry {
    row: number;
    col: number;
    matchR: number;
    matchC: number;
    distance: number;
}

function fieldOf(frame: VisualFrame): FieldEntry[] {
    return frame.entities
        .filter((entity) => entity.id.startsWith("a-"))
        .map((entity) => ({
            row: Number(entity.metadata["row"]),
            col: Number(entity.metadata["col"]),
            matchR: Number(entity.metadata["matchR"]),
            matchC: Number(entity.metadata["matchC"]),
            distance: Number(entity.metadata["distance"]),
        }));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
        mod.pseudocode?.length ?? 0,
    );
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((entity) => {
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        });
        frame.edges.forEach((edge) => {
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
    });
}

describe("PatchMatchNearestNeighborField", () => {
    it("never beats the brute-force nearest-neighbor distance", () => {
        const input = mod.defaultInput as {
            a: number[][];
            b: number[][];
            patchRadius: number;
        };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const field = fieldOf(frames[frames.length - 1] as VisualFrame);
        const rowsB = input.b.length;
        const colsB = input.b[0]?.length ?? 0;
        for (const entry of field) {
            expect(entry.matchR).toBeGreaterThanOrEqual(0);
            expect(entry.matchR).toBeLessThan(rowsB);
            expect(entry.matchC).toBeGreaterThanOrEqual(0);
            expect(entry.matchC).toBeLessThan(colsB);

            const recomputed = patchDistance(
                input.a,
                input.b,
                entry.row,
                entry.col,
                entry.matchR,
                entry.matchC,
                input.patchRadius,
            );
            expect(entry.distance).toBeCloseTo(recomputed, 6);

            let best = Infinity;
            for (let br = 0; br < rowsB; br += 1) {
                for (let bc = 0; bc < colsB; bc += 1) {
                    best = Math.min(
                        best,
                        patchDistance(input.a, input.b, entry.row, entry.col, br, bc, input.patchRadius),
                    );
                }
            }
            expect(entry.distance).toBeGreaterThanOrEqual(best - 1e-4);
        }
    });

    it("never increases a patch distance", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const initial = new Map(
            fieldOf(frames[0] as VisualFrame).map((entry) => [
                `${entry.row}-${entry.col}`,
                entry.distance,
            ]),
        );
        for (const entry of fieldOf(frames[frames.length - 1] as VisualFrame)) {
            expect(entry.distance).toBeLessThanOrEqual(
                (initial.get(`${entry.row}-${entry.col}`) ?? Infinity) + 1e-9,
            );
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]).toEqual(second[second.length - 1]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

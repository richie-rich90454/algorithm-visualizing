import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./graph-energy";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function adjacencyMatrix(graph: Record<string, string[]>): {
    labels: string[];
    matrix: number[][];
} {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const matrix = Array.from({ length: labels.length }, () =>
        new Array<number>(labels.length).fill(0),
    );
    for (const [from, targets] of Object.entries(graph)) {
        for (const to of targets) {
            const i = index.get(from)!;
            const j = index.get(to)!;
            matrix[i]![j] = 1;
            matrix[j]![i] = 1;
        }
    }
    return { labels, matrix };
}

function determinant(matrix: number[][]): number {
    const n = matrix.length;
    const a = matrix.map((row) => [...row]);
    let det = 1;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
        }
        if (Math.abs(a[pivot]![col]!) < 1e-12) return 0;
        if (pivot !== col) {
            [a[pivot], a[col]] = [a[col]!, a[pivot]!];
            det = -det;
        }
        det *= a[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = a[row]![col]! / a[col]![col]!;
            for (let k = col; k < n; k += 1) {
                a[row]![k] = a[row]![k]! - factor * a[col]![k]!;
            }
        }
    }
    return det;
}

function energyOf(graph: Record<string, string[]>): number {
    const frames = [...mod.run({ graph })];
    checkFrames(frames);
    return frames.at(-1)!.meta["energy"] as number;
}

describe("Graph Energy", () => {
    it("matches exact energies for graphs with known spectra", () => {
        expect(energyOf({ A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] })).toBeCloseTo(4, 9);
        expect(
            energyOf({
                A: ["B", "C", "D"],
                B: ["A", "C", "D"],
                C: ["A", "B", "D"],
                D: ["A", "B", "C"],
            }),
        ).toBeCloseTo(6, 9);
        expect(
            energyOf({ A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] }),
        ).toBeCloseTo(4, 9);
        expect(energyOf({ A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] })).toBeCloseTo(
            2 * Math.sqrt(3),
            9,
        );
        expect(
            energyOf({
                A: ["X", "Y", "Z"],
                B: ["X", "Y", "Z"],
                X: ["A", "B"],
                Y: ["A", "B"],
                Z: ["A", "B"],
            }),
        ).toBeCloseTo(2 * Math.sqrt(6), 9);
        expect(energyOf({ A: ["B", "C"], B: ["A"], C: ["A"] })).toBeCloseTo(2 * Math.sqrt(2), 9);
        const c5 = { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] };
        const expectedC5 =
            2 +
            2 * Math.abs(2 * Math.cos((2 * Math.PI) / 5)) +
            2 * Math.abs(2 * Math.cos((4 * Math.PI) / 5));
        expect(energyOf(c5)).toBeCloseTo(expectedC5, 9);
    });

    it("satisfies trace, squared-trace, and determinant identities", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const { labels, matrix } = adjacencyMatrix(input.graph);
        const frames = [...mod.run(input)];
        const last = frames.at(-1)!;
        const eigenvalues = last.meta["eigenvalues"] as number[];
        expect(eigenvalues.length).toBe(labels.length);
        expect(eigenvalues.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
        const edgeCount = last.meta["edgeCount"] as number;
        expect(eigenvalues.reduce((a, b) => a + b * b, 0)).toBeCloseTo(2 * edgeCount, 9);
        expect(eigenvalues.reduce((product, value) => product * value, 1)).toBeCloseTo(
            determinant(matrix),
            9,
        );
        const energy = eigenvalues.reduce((sum, value) => sum + Math.abs(value), 0);
        expect(last.meta["energy"] as number).toBeCloseTo(energy, 9);
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});

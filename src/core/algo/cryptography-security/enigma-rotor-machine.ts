/**
 * enigma-rotor-machine.ts - Enigma Rotor Machine (Three Rotors)
 *
 * A three-rotor Enigma with reflector B. Each key press first steps the right
 * rotor, the middle rotor when the right one is at its notch, and both the
 * middle and left when the middle is at its notch (the double step). The letter
 * then travels forward through the right, middle, and left rotors, bounces off
 * the reflector, and returns through the left, middle, and right rotors.
 *
 * Because the reflector maps every letter to a different letter and the path is
 * symmetric, the machine is its own inverse: the same settings encrypt and
 * decrypt. This is a teaching model of the historical machine.
 *
 * Time:  O(n) for n letters
 * Space: O(1) rotor state plus O(n) text
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RotorSpec {
    name: string;
    wiring: string;
    notch: number;
}

const ROTORS: RotorSpec[] = [
    { name: "I", wiring: "EKMFLGDQVZNTOWYHXUSPAIBRCJ", notch: 16 },
    { name: "II", wiring: "AJDKSIRUXBLHWTMCQGZNPYFVOE", notch: 4 },
    { name: "III", wiring: "BDFHJLCPRTXVZNYEIWGAKMUSQO", notch: 21 },
];

const REFLECTOR = "YRUHQSLDPXNGOKMIEBFZCWVJAT";

const WIRINGS: number[][] = ROTORS.map((rotor) =>
    [...rotor.wiring].map((ch) => ch.charCodeAt(0) - 65),
);
const INVERSE: number[][] = WIRINGS.map((wiring) => {
    const inverse = new Array<number>(26).fill(0);
    wiring.forEach((value, index) => {
        inverse[value] = index;
    });
    return inverse;
});
const REFLECTOR_INDEX: number[] = [...REFLECTOR].map((ch) => ch.charCodeAt(0) - 65);

const mod26 = (value: number): number => ((value % 26) + 26) % 26;
const letter = (value: number): string => String.fromCharCode(65 + mod26(value));

function normalizeText(text: string): string {
    return [...text.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z").join("");
}

function forward(rotor: number, position: number, value: number): number {
    const index = mod26(value + position);
    return mod26((WIRINGS[rotor]?.[index] ?? 0) - position);
}

function backward(rotor: number, position: number, value: number): number {
    const index = mod26(value + position);
    return mod26((INVERSE[rotor]?.[index] ?? 0) - position);
}

function stepRotors(positions: number[]): { doubleStep: boolean } {
    const middleAtNotch = positions[1] === ROTORS[1]?.notch;
    const rightAtNotch = positions[2] === ROTORS[2]?.notch;
    if (middleAtNotch) {
        positions[0] = mod26((positions[0] ?? 0) + 1);
        positions[1] = mod26((positions[1] ?? 0) + 1);
    } else if (rightAtNotch) {
        positions[1] = mod26((positions[1] ?? 0) + 1);
    }
    positions[2] = mod26((positions[2] ?? 0) + 1);
    return { doubleStep: middleAtNotch };
}

/** Encrypt or decrypt text from a fixed starting rotor setting. */
export function enigmaTransform(text: string, startPositions: number[] = [0, 0, 0]): string {
    const positions = [0, 1, 2].map((i) => mod26(Math.trunc(startPositions[i] ?? 0)));
    let out = "";
    for (const ch of normalizeText(text)) {
        stepRotors(positions);
        let value = ch.charCodeAt(0) - 65;
        for (let rotor = 2; rotor >= 0; rotor -= 1)
            value = forward(rotor, positions[rotor] ?? 0, value);
        value = REFLECTOR_INDEX[value] ?? value;
        for (let rotor = 0; rotor < 3; rotor += 1)
            value = backward(rotor, positions[rotor] ?? 0, value);
        out += letter(value);
    }
    return out;
}

interface EnigmaInput {
    text?: string;
    positions?: number[];
}

function rotorCells(positions: number[], active: boolean): VisualEntity[] {
    return ROTORS.map((rotor, index) => ({
        id: `rotor-${index}`,
        type: "cell" as const,
        label: `${rotor.name}:${letter(positions[index] ?? 0)}`,
        value: positions[index] ?? 0,
        state: (active ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            row: 0,
            col: index,
            rotor: rotor.name,
            atNotch: positions[index] === rotor.notch,
        },
    }));
}

function pathCells(path: number[]): VisualEntity[] {
    return path.map((value, index) => ({
        id: `path-${index}`,
        type: "cell" as const,
        label: letter(value),
        value,
        state: (index === path.length - 1 ? "active" : "visited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: index, stage: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EnigmaInput | null) ?? {};
    const plaintext = normalizeText(
        typeof task.text === "string" && task.text.length > 0 ? task.text : "HELLOWORLD",
    );
    const startPositions =
        Array.isArray(task.positions) && task.positions.length >= 3
            ? [0, 1, 2].map((i) => mod26(Math.trunc(task.positions?.[i] ?? 0)))
            : [0, 3, 20];
    const positions = [...startPositions];

    let step = 0;
    let ciphertext = "";
    const push = (
        codeLineNumber: number,
        description: string,
        path: number[],
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: [...rotorCells(positions, path.length === 0), ...pathCells(path)],
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Kept ${plaintext.length} letters and set the rotors to ${positions.map(letter).join("")}.`,
        [],
        {
            phase: "init",
            rows: 2,
            cols: 9,
            positions: [...positions],
            text: plaintext,
        },
    );

    for (let i = 0; i < plaintext.length; i += 1) {
        const stepping = stepRotors(positions);
        yield push(
            1,
            stepping.doubleStep
                ? `Middle rotor at its notch, so the middle and left rotors both step to ${positions.map(letter).join("")}.`
                : `Right rotor steps to ${positions.map(letter).join("")}.`,
            [],
            {
                phase: "step",
                rows: 2,
                cols: 9,
                positions: [...positions],
                doubleStep: stepping.doubleStep,
                index: i,
            },
        );

        const inputValue = (plaintext[i] ?? "A").charCodeAt(0) - 65;
        const path: number[] = [inputValue];
        let value = inputValue;
        for (let rotor = 2; rotor >= 0; rotor -= 1) {
            value = forward(rotor, positions[rotor] ?? 0, value);
            path.push(value);
        }
        yield push(
            2,
            `Forward through the right, middle, and left rotors: ${path.map(letter).join(" -> ")}.`,
            path,
            {
                phase: "forward",
                rows: 2,
                cols: 9,
                positions: [...positions],
                path: path.map(letter),
                index: i,
            },
        );

        value = REFLECTOR_INDEX[value] ?? value;
        path.push(value);
        for (let rotor = 0; rotor < 3; rotor += 1) {
            value = backward(rotor, positions[rotor] ?? 0, value);
            path.push(value);
        }
        yield push(
            3,
            `Reflector bounces the signal and the backward path gives ${letter(value)}.`,
            path,
            {
                phase: "backward",
                rows: 2,
                cols: 9,
                positions: [...positions],
                path: path.map(letter),
                index: i,
            },
        );

        ciphertext += letter(value);
        yield push(4, `Recorded output ${letter(value)} and advanced to the next letter.`, path, {
            phase: "record",
            rows: 2,
            cols: 9,
            positions: [...positions],
            output: letter(value),
            ciphertext,
            index: i,
        });
    }

    const roundTrip = enigmaTransform(ciphertext, startPositions) === plaintext;
    yield push(
        5,
        `Ciphertext ${ciphertext}; applying the machine again gives ${enigmaTransform(ciphertext, startPositions)} (${roundTrip}).`,
        [],
        {
            phase: "done",
            rows: 2,
            cols: 9,
            positions: [...positions],
            ciphertext,
            roundTrip,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Enigma substitutes each letter through a chain of rotors and a reflector. The rotors turn as you type, so the same letter is enciphered differently at different moments. The reflector sends the signal back through the rotors by another path, which makes the whole machine an involution: running the ciphertext through the same settings returns the plaintext.",
        invariants: [
            "Each rotor is a permutation of the 26 letters.",
            "The reflector pairs letters and never maps a letter to itself.",
            "The right rotor steps on every key press; notches drive the others.",
            "The forward and backward paths use the same rotor settings for one letter.",
        ],
        correctness:
            "For a fixed rotor setting, the signal path is a composition of permutations ending in a fixed-point-free reflector, so the whole transform is a permutation that is its own inverse. Stepping depends only on the rotor positions, not on the letters, so encrypting the ciphertext from the same starting positions replays the same setting sequence and inverts every letter. The final check applies the machine twice and compares with the original text.",
        complexityRationale:
            "Each letter makes one pass through three rotors in each direction plus the reflector, a constant number of table lookups, so n letters cost linear time. Rotor positions are constant state, and the output text grows with the input.",
        uses: [
            "Teaching rotor-based polyalphabetic substitution",
            "Showing why a reflector makes a cipher self-inverse",
            "Explaining the double-stepping weakness of historical Enigma",
        ],
        references: [
            "Rejewski, An Application of the Theory of Permutations in Breaking the Enigma Cipher, 1980",
            "Kahn, Seizing the Enigma, revised edition",
            "Copeland (ed.), The Turing Guide, chapter on Enigma and Bletchley Park",
        ],
        workedExample:
            "Starting at rotor positions A D U, the right rotor reaches its notch on the second press and pushes the middle rotor, and on the third press the middle rotor's own notch causes the double step. Typing HELLOWORLD produces a ciphertext, and typing that ciphertext with the same starting positions returns HELLOWORLD.",
    },
    id: "enigma-rotor-machine",
    name: "Enigma Rotor Machine",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "HELLOWORLD", positions: [0, 3, 20] },
    visualType: "grid",
    run,
    pseudocode: [
        "keep only letters and set the three rotor starting positions",
        "step the right rotor; at a notch also step the middle and left (double step)",
        "send the letter forward through the right, middle, and left rotors",
        "reflect it and send it back through the left, middle, right rotors",
        "record the output letter and advance to the next one",
        "report the ciphertext and confirm that applying it again restores the text",
    ],
};

export default module;

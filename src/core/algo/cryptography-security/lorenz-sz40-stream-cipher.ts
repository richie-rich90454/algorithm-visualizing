/**
 * lorenz-sz40-stream-cipher.ts - Lorenz SZ40 Stream Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Lorenz SZ40 was a German teleprinter cipher attached to a message
 * keyer. Five chi pin wheels step on every character, five psi wheels step
 * only when the motor wheels allow it, and the two banks XOR onto the five
 * bits of an ITA2 character. Two motor wheels of 37 and 61 teeth drive the
 * irregular psi motion: the 61-tooth wheel steps every character, the
 * 37-tooth wheel steps when the 61-tooth cam is set, and the psi wheels step
 * when the 37-tooth cam is set.
 *
 * This module is a pedagogical model of that structure with deterministic pin
 * patterns. It is not a historical key-setting reconstruction.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n characters, a constant amount of wheel work each
 *   Space: O(1) for the twelve wheel positions and their pins
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0 and 1 show the five chi and five psi pin bits.
 *   - Row 2 is the XOR keystream, rows 3 and 4 the plaintext and ciphertext.
 *   - Row 5 shows the two motor cams.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export const CHI_LENGTHS = [41, 31, 29, 26, 23];
export const PSI_LENGTHS = [43, 47, 51, 53, 59];
export const MOTOR_LENGTHS = [37, 61];

/** ITA2 letters, five bits each, as used by the Lorenz machine. */
export const ITA2_CODES: Record<string, number> = {
    A: 0b00011,
    B: 0b11001,
    C: 0b01110,
    D: 0b01001,
    E: 0b00001,
    F: 0b01101,
    G: 0b11010,
    H: 0b10100,
    I: 0b00110,
    J: 0b01011,
    K: 0b01111,
    L: 0b10010,
    M: 0b11100,
    N: 0b01100,
    O: 0b11000,
    P: 0b10110,
    Q: 0b10111,
    R: 0b01010,
    S: 0b00101,
    T: 0b10000,
    U: 0b00111,
    V: 0b11110,
    W: 0b10011,
    X: 0b11101,
    Y: 0b10101,
    Z: 0b10001,
};

const ITA2_REVERSE = new Map<number, string>(
    Object.entries(ITA2_CODES).map(([letter, code]) => [code, letter]),
);

/** Five bits of a code, most significant first. */
export function codeBits(code: number): number[] {
    return [4, 3, 2, 1, 0].map((shift) => (code >> shift) & 1);
}

export function bitsToCode(bits: number[]): number {
    return bits.reduce((code, bit) => (code << 1) | (bit & 1), 0);
}

export function toIta2(text: string): number[] {
    return [...text.toUpperCase()]
        .map((letter) => ITA2_CODES[letter])
        .filter((code): code is number => code !== undefined);
}

export function fromIta2(codes: number[]): string {
    return codes.map((code) => ITA2_REVERSE.get(code) ?? "?").join("");
}

function pinPattern(length: number, seed: number): number[] {
    return Array.from({ length }, (_unused, i) => ((i * 13 + seed * 7) % 5 < 2 ? 1 : 0));
}

export interface LorenzState {
    chiPositions: number[];
    psiPositions: number[];
    motorPositions: number[];
    chiPins: number[][];
    psiPins: number[][];
    motorPins: number[][];
}

/** Build the deterministic teaching configuration with every wheel at zero. */
export function lorenzInit(): LorenzState {
    return {
        chiPositions: CHI_LENGTHS.map(() => 0),
        psiPositions: PSI_LENGTHS.map(() => 0),
        motorPositions: MOTOR_LENGTHS.map(() => 0),
        chiPins: CHI_LENGTHS.map((length, wheel) => pinPattern(length, wheel)),
        psiPins: PSI_LENGTHS.map((length, wheel) => pinPattern(length, wheel + 5)),
        motorPins: MOTOR_LENGTHS.map((length, wheel) => pinPattern(length, wheel + 10)),
    };
}

export function readPins(state: LorenzState): { chi: number[]; psi: number[]; motor: number[] } {
    return {
        chi: state.chiPositions.map(
            (position, wheel) => state.chiPins[wheel]![position % CHI_LENGTHS[wheel]!]!,
        ),
        psi: state.psiPositions.map(
            (position, wheel) => state.psiPins[wheel]![position % PSI_LENGTHS[wheel]!]!,
        ),
        motor: state.motorPositions.map(
            (position, wheel) => state.motorPins[wheel]![position % MOTOR_LENGTHS[wheel]!]!,
        ),
    };
}

/** XOR each chi pin with its psi partner. */
export function keystreamWord(chi: number[], psi: number[]): number[] {
    return chi.map((bit, wheel) => bit ^ (psi[wheel] ?? 0));
}

export interface LorenzAdvance {
    chiMoved: boolean;
    m61Cam: boolean;
    m37Moved: boolean;
    m37Cam: boolean;
    psiMoved: boolean;
}

/** Step the wheels in the SZ40 order: chi and M61 always, then M37 and psi conditionally. */
export function lorenzAdvance(state: LorenzState): LorenzAdvance {
    for (let wheel = 0; wheel < CHI_LENGTHS.length; wheel += 1) {
        state.chiPositions[wheel] = (state.chiPositions[wheel]! + 1) % CHI_LENGTHS[wheel]!;
    }
    state.motorPositions[1] = (state.motorPositions[1]! + 1) % MOTOR_LENGTHS[1]!;
    const m61Cam = state.motorPins[1]![state.motorPositions[1]!]! === 1;
    if (m61Cam) {
        state.motorPositions[0] = (state.motorPositions[0]! + 1) % MOTOR_LENGTHS[0]!;
    }
    const m37Cam = state.motorPins[0]![state.motorPositions[0]!]! === 1;
    if (m37Cam) {
        for (let wheel = 0; wheel < PSI_LENGTHS.length; wheel += 1) {
            state.psiPositions[wheel] = (state.psiPositions[wheel]! + 1) % PSI_LENGTHS[wheel]!;
        }
    }
    return { chiMoved: true, m61Cam, m37Moved: m61Cam, m37Cam, psiMoved: m37Cam };
}

/** Encrypt or decrypt a string; Lorenz XOR is its own inverse. */
export function lorenzCipher(text: string): {
    output: string;
    keyCodes: number[];
    outputCodes: number[];
} {
    const state = lorenzInit();
    const codes = toIta2(text);
    const keyCodes: number[] = [];
    const outputCodes: number[] = [];
    for (const code of codes) {
        const pins = readPins(state);
        const key = bitsToCode(keystreamWord(pins.chi, pins.psi));
        keyCodes.push(key);
        outputCodes.push(code ^ key);
        lorenzAdvance(state);
    }
    return { output: fromIta2(outputCodes), keyCodes, outputCodes };
}

const COLS = 5;

function makeCells(
    rows: {
        chi: number[];
        psi: number[];
        key: number[];
        plain: number[];
        cipher: number[];
        motor: number[];
    },
    activeRow: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const rowValues: string[][] = [
        rows.chi.map((bit, i) => `chi${i + 1}=${bit}`),
        rows.psi.map((bit, i) => `psi${i + 1}=${bit}`),
        rows.key.map((bit, i) => `k${i + 1}=${bit}`),
        rows.plain.map((bit, i) => `p${i + 1}=${bit}`),
        rows.cipher.map((bit, i) => `c${i + 1}=${bit}`),
        [0, 1, 2, 3, 4].map((col) =>
            col < rows.motor.length ? `mu${col + 1}=${rows.motor[col]}` : "-",
        ),
    ];
    for (let row = 0; row < rowValues.length; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
            const label = rowValues[row]![col] ?? "-";
            let state: EntityState = "idle";
            if (row === activeRow) {
                state = "active";
            } else if (row < activeRow) {
                state = row === 2 ? "highlight" : "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; mode?: string } | null) ?? {};
    const text = String(task.text ?? "ATTACKATDAWN").toUpperCase();
    const mode = task.mode === "decrypt" ? "decrypt" : "encrypt";
    const codes = toIta2(text);
    const state = lorenzInit();
    const outputCodes: number[] = [];
    let step = 0;

    const empty = {
        chi: [0, 0, 0, 0, 0],
        psi: [0, 0, 0, 0, 0],
        key: [0, 0, 0, 0, 0],
        plain: [0, 0, 0, 0, 0],
        cipher: [0, 0, 0, 0, 0],
        motor: [0, 0],
    };
    const emit = (
        description: string,
        codeLine: number,
        activeRow: number,
        pins: { chi: number[]; psi: number[]; motor: number[] },
        key: number[],
        plain: number[],
        cipher: number[],
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(
                { chi: pins.chi, psi: pins.psi, key, plain, cipher, motor: pins.motor },
                activeRow,
            ),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                rows: 6,
                cols: COLS,
                mode,
                chiPositions: [...state.chiPositions],
                psiPositions: [...state.psiPositions],
                motorPositions: [...state.motorPositions],
                keyCodes: key.length > 0 ? [bitsToCode(key)] : [],
                outputCodes: [...outputCodes],
                output: fromIta2(outputCodes),
            },
        };
        step += 1;
        return frame;
    };

    yield {
        stepNumber: 0,
        entities: makeCells({ ...empty, motor: [0, 0] }, 0),
        edges: [],
        description: `${mode === "encrypt" ? "Encrypting" : "Decrypting"} ${codes.length} letter(s) with the Lorenz SZ40 wheel model.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 6,
            cols: COLS,
            mode,
            chiPositions: [...state.chiPositions],
            psiPositions: [...state.psiPositions],
            motorPositions: [...state.motorPositions],
            outputCodes: [],
        },
    };
    step += 1;

    for (let index = 0; index < codes.length; index += 1) {
        const plain = codeBits(codes[index]!);
        let pins = readPins(state);
        yield emit(
            `Character ${index + 1}: read the chi and psi pins under the current wheel positions.`,
            1,
            0,
            pins,
            [0, 0, 0, 0, 0],
            plain,
            [0, 0, 0, 0, 0],
        );
        const key = keystreamWord(pins.chi, pins.psi);
        yield emit(
            `XOR each chi pin with its psi partner to get the five-bit keystream ${key.join("")}.`,
            2,
            2,
            pins,
            key,
            plain,
            [0, 0, 0, 0, 0],
        );
        const cipher = plain.map((bit, i) => bit ^ (key[i] ?? 0));
        outputCodes.push(bitsToCode(cipher));
        yield emit(
            `XOR plaintext ${plain.join("")} with keystream ${key.join("")} to emit ciphertext ${cipher.join("")} (${fromIta2([bitsToCode(cipher)])}).`,
            3,
            4,
            pins,
            key,
            plain,
            cipher,
        );

        const advance = lorenzAdvance(state);
        pins = readPins(state);
        yield emit(
            `Step all five chi wheels and the 61-tooth motor wheel; the 61-tooth cam is now ${advance.m61Cam ? 1 : 0}.`,
            4,
            0,
            pins,
            key,
            plain,
            cipher,
        );
        yield emit(
            advance.m61Cam
                ? `The 61-tooth cam is set, so the 37-tooth motor wheel steps to position ${state.motorPositions[0]}.`
                : `The 61-tooth cam is clear, so the 37-tooth motor wheel holds at position ${state.motorPositions[0]}.`,
            4,
            5,
            pins,
            key,
            plain,
            cipher,
        );
        yield emit(
            advance.m37Cam
                ? `The 37-tooth cam is set, so all five psi wheels step forward.`
                : `The 37-tooth cam is clear, so the psi wheels hold their positions.`,
            4,
            1,
            pins,
            key,
            plain,
            cipher,
        );
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            {
                chi: state.chiPositions.map((position, wheel) => state.chiPins[wheel]![position]!),
                psi: state.psiPositions.map((position, wheel) => state.psiPins[wheel]![position]!),
                key: [0, 0, 0, 0, 0],
                plain: [0, 0, 0, 0, 0],
                cipher: codeBits(outputCodes[outputCodes.length - 1] ?? 0),
                motor: state.motorPositions.map(
                    (position, wheel) => state.motorPins[wheel]![position]!,
                ),
            },
            4,
        ),
        edges: [],
        description: `Done: ${mode === "encrypt" ? "ciphertext" : "plaintext"} is ${fromIta2(outputCodes)}; final chi positions ${state.chiPositions.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            rows: 6,
            cols: COLS,
            mode,
            chiPositions: [...state.chiPositions],
            psiPositions: [...state.psiPositions],
            motorPositions: [...state.motorPositions],
            outputCodes: [...outputCodes],
            output: fromIta2(outputCodes),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Lorenz cipher XORs two banks of pin-wheel bits onto each five-bit teleprinter character. The chi bank moves every time, while the psi bank moves only when the motor wheels unlock it. Because the psi motion is irregular, the keystream repeats only after the least common multiple of all the wheel lengths, a very long period for twelve wheels with pairwise coprime tooth counts.",
        invariants: [
            "The chi wheels advance exactly once per character.",
            "The psi wheels advance only when the 37-tooth motor cam is set.",
            "The 37-tooth motor wheel advances only when the 61-tooth cam is set.",
            "Each keystream bit is the XOR of one chi pin and one psi pin.",
        ],
        correctness:
            "Encryption and decryption are the same operation because XOR is its own inverse and both sides start from the same wheel positions and advance by the same deterministic rule. Reading the pins before advancing guarantees that the sender and receiver use the same bit for the same character. Therefore applying the cipher twice with the same initial settings returns the original ITA2 code.",
        complexityRationale:
            "Each character reads twelve pins, XORs five bit pairs, and advances at most twelve wheels, all constant work, so n characters cost O(n) time. The wheel positions and pin arrays have fixed size, so space is O(1).",
        uses: [
            "Teaching the structure of the German Lorenz teleprinter cipher",
            "Explaining how Colossus and Turingery attacked motor-driven keystreams",
            "Illustrating irregular wheel stepping versus Enigma's rotor stepping",
        ],
        references: [
            "Good, Michie, and Timms, General Report on Tunny, 1945",
            "Carter, Breaking Lorenz: The Colossus Computer, 2008",
            "Copeland, Colossus: The Secrets of Bletchley Park's Codebreaking Computers, 2006",
        ],
        workedExample:
            "A chi bank reading 1 0 1 1 0 and a psi bank reading 0 1 1 0 0 give the keystream 1 1 0 1 0. XORing with the letter A, whose ITA2 code is 00011, produces 11001, which is B. Feeding B back through the same wheel positions returns A. The chi wheels then step, and the motor cams decide whether the psi wheels follow.",
    },
    id: "lorenz-sz40-stream-cipher",
    name: "Lorenz SZ40 Stream Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "ATTACKATDAWN", mode: "encrypt" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the five chi, five psi, and two motor wheel positions",
        "for each character, read the five chi and five psi pins",
        "XOR each chi pin with its psi partner to form a five-bit keystream",
        "XOR the keystream with the plaintext and emit the ciphertext character",
        "step chi and the motor wheels by their cams; psi steps when the 37-tooth cam is set",
        "done: report the ciphertext and the final wheel positions",
    ],
};

export default module;

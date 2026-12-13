/**
 * iso8601-date-parsing.ts - Parse an ISO 8601 calendar date and time.
 *
 * Accepted form: YYYY-MM-DD, optionally followed by "T" and HH:MM, optional
 * ":SS" and a fractional second, and an optional zone ("Z" or +/-HH:MM). The
 * calendar is validated field by field (leap years included), the civil date is
 * converted to days since 1970-01-01, and the result is combined with the time
 * of day and zone offset to produce epoch milliseconds. A missing zone is read
 * as UTC so the output is deterministic.
 *
 *   Time:  O(n) for n characters
 *   Space: O(1) working state, O(n) for the emitted frames
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Fields {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    millisecond: number;
    offsetMinutes: number;
    epochMillis: number;
}

interface Event {
    line: number;
    description: string;
    start: number;
    end: number;
    extra: Record<string, MetaValue>;
}

interface Outcome {
    events: Event[];
    fields: Fields;
    errorAt: number;
    errorMessage: string;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
    if (month === 2 && isLeapYear(year)) return 29;
    return MONTH_DAYS[month - 1] ?? 0;
}

/** Days from 1970-01-01 to the given proleptic Gregorian date (Howard Hinnant). */
function daysFromCivil(year: number, month: number, day: number): number {
    const y = year - (month <= 2 ? 1 : 0);
    const era = Math.floor(y / 400);
    const yoe = y - era * 400;
    const mp = month + (month > 2 ? -3 : 9);
    const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
    const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
}

function pad(value: number, width = 2): string {
    return String(value).padStart(width, "0");
}

function parseIso(text: string): Outcome {
    const events: Event[] = [];
    const fields: Fields = {
        year: 1970,
        month: 1,
        day: 1,
        hour: 0,
        minute: 0,
        second: 0,
        millisecond: 0,
        offsetMinutes: 0,
        epochMillis: 0,
    };
    let pos = 0;
    let errorAt = -1;
    let errorMessage = "";

    const snapshot = (): Record<string, MetaValue> => ({ ...fields, valid: errorAt < 0, errorAt });
    const emit = (
        line: number,
        description: string,
        start: number,
        end: number,
        extra: Record<string, MetaValue> = {},
    ): void => {
        events.push({ line, description, start, end, extra: { ...snapshot(), ...extra } });
    };
    const fail = (line: number, at: number, message: string): void => {
        if (errorAt < 0) {
            errorAt = at;
            errorMessage = message;
        }
        emit(line, `Error at index ${at}: ${message}.`, at, Math.min(at + 1, text.length));
    };
    const read = (count: number): number | null => {
        if (pos + count > text.length) return null;
        const slice = text.slice(pos, pos + count);
        if (!/^\d+$/.test(slice)) return null;
        pos += count;
        return parseInt(slice, 10);
    };

    emit(0, "Initialize the fields and read the year.", 0, 0);
    const year = read(4);
    if (year === null) fail(0, pos, "expected a four-digit year");
    else {
        fields.year = year;
        emit(0, `Year ${year}.`, 0, pos);
    }

    if (errorAt < 0) {
        if (text[pos] !== "-") fail(1, pos, "expected '-' before the month");
        else {
            pos += 1;
            const start = pos;
            const month = read(2);
            if (month === null || month < 1 || month > 12)
                fail(1, start, "month must be 01 through 12");
            else fields.month = month;
        }
    }

    if (errorAt < 0) {
        if (text[pos] !== "-") fail(1, pos, "expected '-' before the day");
        else {
            pos += 1;
            const start = pos;
            const day = read(2);
            if (day === null || day < 1 || day > daysInMonth(fields.year, fields.month)) {
                fail(1, start, "day is out of range for this month");
            } else {
                fields.day = day;
                emit(
                    1,
                    `Date ${fields.year}-${pad(fields.month)}-${pad(fields.day)} is valid in the Gregorian calendar.`,
                    0,
                    pos,
                );
            }
        }
    }

    if (errorAt < 0) {
        const timeStart = pos;
        if (text[pos] === "T" || text[pos] === "t") {
            pos += 1;
            const hourStart = pos;
            const hour = read(2);
            if (hour === null || hour > 23) fail(2, hourStart, "hour must be 00 through 23");
            else fields.hour = hour;
            if (errorAt < 0) {
                if (text[pos] !== ":") fail(2, pos, "expected ':' after the hour");
                else {
                    pos += 1;
                    const minuteStart = pos;
                    const minute = read(2);
                    if (minute === null || minute > 59)
                        fail(2, minuteStart, "minute must be 00 through 59");
                    else fields.minute = minute;
                }
            }
            if (errorAt < 0)
                emit(2, `Time ${pad(fields.hour)}:${pad(fields.minute)}.`, timeStart, pos);

            if (errorAt < 0 && text[pos] === ":") {
                pos += 1;
                const secondStart = pos;
                const second = read(2);
                if (second === null || second > 59)
                    fail(3, secondStart, "second must be 00 through 59");
                else {
                    fields.second = second;
                    if (text[pos] === ".") {
                        pos += 1;
                        const fractionStart = pos;
                        while (pos < text.length && /\d/.test(text[pos] as string)) pos += 1;
                        const fraction = text.slice(fractionStart, pos);
                        if (fraction.length === 0)
                            fail(3, fractionStart, "fraction needs at least one digit");
                        else fields.millisecond = Math.round(parseFloat(`0.${fraction}`) * 1000);
                    }
                    if (errorAt < 0)
                        emit(
                            3,
                            `Seconds ${pad(fields.second)}.${pad(fields.millisecond, 3)}.`,
                            timeStart,
                            pos,
                        );
                }
            } else if (errorAt < 0) {
                emit(3, "No seconds given; use 00.000.", pos, pos);
            }

            if (errorAt < 0) {
                if (text[pos] === "Z" || text[pos] === "z") {
                    pos += 1;
                    fields.offsetMinutes = 0;
                    emit(4, "Zone Z means an offset of +00:00.", pos - 1, pos);
                } else if (text[pos] === "+" || text[pos] === "-") {
                    const sign = text[pos] === "+" ? 1 : -1;
                    pos += 1;
                    const zoneStart = pos - 1;
                    const offsetHour = read(2);
                    if (offsetHour === null || offsetHour > 23)
                        fail(4, zoneStart + 1, "offset hour must be 00 through 23");
                    else {
                        let offsetMinute = 0;
                        if (text[pos] === ":") {
                            pos += 1;
                            const minuteStart = pos;
                            const parsed = read(2);
                            if (parsed === null || parsed > 59)
                                fail(4, minuteStart, "offset minute must be 00 through 59");
                            else offsetMinute = parsed;
                        }
                        if (errorAt < 0) {
                            fields.offsetMinutes = sign * (offsetHour * 60 + offsetMinute);
                            emit(
                                4,
                                `Zone offset ${sign > 0 ? "+" : "-"}${pad(offsetHour)}:${pad(offsetMinute)}.`,
                                zoneStart,
                                pos,
                            );
                        }
                    }
                } else {
                    fields.offsetMinutes = 0;
                    emit(4, "No zone given; read the time as UTC.", pos, pos);
                }
            }
        } else {
            emit(2, "No time part; use midnight.", pos, pos);
            emit(3, "No seconds; use 00.000.", pos, pos);
            emit(4, "No zone; read the date as UTC.", pos, pos);
        }
    }

    if (errorAt < 0 && pos !== text.length) fail(4, pos, "unexpected trailing characters");

    if (errorAt < 0) {
        const days = daysFromCivil(fields.year, fields.month, fields.day);
        emit(5, `The civil date is ${days} days from 1970-01-01.`, 0, text.length, { days });
        const timeMs =
            ((fields.hour * 60 + fields.minute) * 60 + fields.second) * 1000 + fields.millisecond;
        fields.epochMillis = days * 86400000 + timeMs - fields.offsetMinutes * 60000;
        emit(6, `Epoch milliseconds: ${fields.epochMillis}.`, 0, text.length, {
            epochMillis: fields.epochMillis,
        });
    }

    emit(
        7,
        errorAt < 0
            ? `Done: ${text} is ${new Date(fields.epochMillis).toISOString()}.`
            : `Parsing stopped at index ${errorAt}: ${errorMessage}.`,
        0,
        text.length,
    );

    return { events, fields, errorAt, errorMessage };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "2024-02-29T12:34:56.789+02:00";
    const outcome = parseIso(text);

    const view = (start: number, end: number): VisualEntity[] =>
        makeCharacters(text).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (index >= start && index < end) state = "comparing";
            else if (index < end) state = "sorted";
            return { ...char, state };
        });

    let step = 0;
    for (const event of outcome.events) {
        yield {
            stepNumber: step++,
            entities: view(event.start, event.end),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "text",
            meta: event.extra,
        };
    }
}

const module: AlgorithmModule = {
    id: "iso8601-date-parsing",
    name: "ISO 8601 Date Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "2024-02-29T12:34:56.789+02:00" },
    visualType: "text",
    run,
    pseudocode: [
        "read the year",
        "read the month and day; validate them against the calendar",
        "if a time follows, read the hour and minute",
        "read optional seconds and a fractional part",
        "read the zone: 'Z' or a signed hour:minute offset",
        "convert the civil date to days since 1970-01-01",
        "combine days, time of day, and the zone offset into epoch milliseconds",
        "return the fields, the epoch, and the zone offset",
    ],
    education: {
        intuition:
            "ISO 8601 is a fixed-order textual encoding of a date and time, so parsing is a small state machine: read exactly the digits each field expects, check the separators, and validate ranges as soon as a field is complete. Converting the date to a day count first, then adding milliseconds for the time and subtracting the zone offset, keeps the arithmetic integer and exact.",
        invariants: [
            "Each field consumes a fixed number of digits and the position never moves backward.",
            "A month is accepted only in 1..12 and a day only in 1..daysInMonth(year, month), with February 29 allowed exactly in leap years.",
            "Hours, minutes, and seconds stay in 0..23, 0..59, and 0..59; offset hours and minutes stay in 0..23 and 0..59.",
            "The civil-day conversion is exact for every proleptic Gregorian date.",
        ],
        correctness:
            "Field validation rejects impossible dates before any arithmetic, so every accepted string denotes a real instant. The days-from-civil formula is the standard era-based bijection between Gregorian dates and day numbers, and epoch milliseconds are linear in days, time of day, and offset. Therefore the computed epoch equals the UTC instant the text denotes, and a missing zone is explicitly interpreted as UTC rather than silently local.",
        complexityRationale:
            "The parser reads each character at most once and stores a fixed number of integer fields, so time and working space are linear and constant respectively. The emitted frames dominate memory.",
        uses: [
            "Parsing timestamps from APIs, logs, and configuration files",
            "Validating user-entered dates before persistence",
            "Converting between textual dates and epoch milliseconds",
            "Teaching calendar arithmetic and leap-year rules",
        ],
        references: [
            "ISO 8601-1:2019, Date and time - Representations for information interchange",
            "RFC 3339, Date and Time on the Internet: Timestamps, 2002",
            "Hinnant, Chrono-Compatible Low-Level Date Algorithms, 2013",
        ],
        workedExample:
            "For 2024-02-29T12:34:56.789+02:00, 2024 is a leap year so February 29 is valid. The civil date is 19782 days after 1970-01-01, the time of day is 45296789 ms, and the +02:00 offset subtracts 7200000 ms, giving 1709202896789 ms, which is 2024-02-29T10:34:56.789Z.",
    },
};

export default module;

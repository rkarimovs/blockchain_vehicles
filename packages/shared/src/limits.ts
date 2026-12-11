/** Largest mileage the contract can store: mileage is a uint32 in kilometres (SPEC.md §4.2). */
export const MAX_MILEAGE_KM = 2 ** 32 - 1;

/** How far in the future an event time may be (mirror of the contract's MAX_FUTURE_EVENT_SECONDS, rule V2). */
export const MAX_FUTURE_EVENT_SECONDS = 86_400;

/** Longest organisation name in UTF-8 bytes (mirror of the contract's MAX_NAME_BYTES). */
export const MAX_NAME_BYTES = 64;

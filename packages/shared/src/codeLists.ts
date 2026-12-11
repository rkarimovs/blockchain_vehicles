// Fixed code lists for record details (SPEC.md §4.2). Fixed lists keep free text, and with it
// personal data, out of the records.

/** Service work items: code → description. */
export const SERVICE_WORK_ITEMS = {
  "oil-change": "Engine oil and filter change",
  brakes: "Brake pads or discs replaced",
  "timing-belt": "Timing belt replaced",
  tyres: "Tyres replaced",
  battery: "Battery replaced",
  "air-filter": "Air filter replaced",
  "general-inspection": "General inspection",
} as const;

/** Defects an inspection can report. */
export const INSPECTION_DEFECTS = [
  "brakes",
  "lights",
  "tyres",
  "suspension",
  "emissions",
  "steering",
  "corrosion",
] as const;

/** Vehicle areas an accident record can name as damaged. */
export const DAMAGE_AREAS = [
  "front",
  "rear",
  "left-side",
  "right-side",
  "roof",
  "underbody",
  "interior",
] as const;

/** Reasons a garage may give for replacing an odometer. */
export const ODOMETER_REPLACEMENT_REASONS = [
  "instrument-cluster-failure",
  "accident-repair",
  "electrical-fault",
  "manufacturer-recall",
] as const;

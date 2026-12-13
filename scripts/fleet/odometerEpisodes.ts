// Episodes that change the odometer or the country: replacements, honest or not (rule M4, C4),
// and a move from one country's register to the other's.
import { replacement } from "../scenarios/builders.ts";
import {
  GARAGE,
  changeOwner,
  drive,
  latestReading,
  nextLabel,
  today,
  type Country,
  type Drive,
} from "./drive.ts";
import { km } from "./mileageEpisodes.ts";
import { decide, expectFlag, outcome } from "./review.ts";

/**
 * A garage replaces the instrument cluster and states the old odometer's final reading. A new
 * cluster starts at 0 km; a used one at the reading it came with. Starts a new epoch (M4).
 */
export function legitimateReplacement(vehicle: Drive): void {
  drive(vehicle, 20, 60);
  const used = vehicle.random.chance(0.3);
  const newReading = used ? vehicle.random.int(20_000, 80_000) : 0;
  recordReplacement(vehicle, vehicle.mileage, newReading);
  vehicle.notes.push(`odometer replaced${used ? " with a used one" : ""}`);
}

/**
 * A replacement whose stated old reading is below the last reading: the checker flags it (C4, as
 * in S13). The new odometer starts at 0 km either way.
 */
export function suspiciousReplacement(vehicle: Drive): void {
  const previous = latestReading(vehicle);
  drive(vehicle, 20, 60);
  const statedOld = Math.floor(previous.mileage * vehicle.random.between(0.5, 0.75));
  const label = recordReplacement(vehicle, statedOld, 0);
  const decision = decide(vehicle, [
    { resolution: "ConfirmedFraud", note: "Old cluster inspected: it showed the higher reading." },
    {
      resolution: "OdometerReplaced",
      note: "Garage mistyped the old reading; replacement is real.",
    },
  ]);
  expectFlag(
    vehicle,
    { record: label, reason: "SuspiciousReplacement", raisedBy: "checker" },
    decision,
  );
  vehicle.notes.push(
    `replacement states ${km(statedOld)} after ${km(previous.mileage)} (${outcome(decision)})`,
  );
}

/** Export from the vehicle's register and import into `destination`'s register. */
export function moveTo(vehicle: Drive, destination: Country): void {
  vehicle.notes.push(`moved ${vehicle.country} → ${destination}`);
  changeOwner(vehicle, "export");
  vehicle.country = destination;
  changeOwner(vehicle, "import");
}

function recordReplacement(vehicle: Drive, oldReading: number, newReading: number): string {
  const label = nextLabel(vehicle);
  const at = today(vehicle);
  const garage = GARAGE[vehicle.country];
  const document =
    `Work order ${at}-${label}\nInstrument cluster replaced.\n` +
    `Old odometer final reading: ${km(oldReading)}. New odometer: ${km(newReading)}.`;
  vehicle.steps.push(replacement(label, garage, at, oldReading, newReading, document));
  // The replacement is the first reading of the new epoch; later readings continue from it.
  vehicle.mileage = newReading;
  vehicle.lastReading = { label, actor: garage, mileage: newReading, day: vehicle.day };
  return label;
}

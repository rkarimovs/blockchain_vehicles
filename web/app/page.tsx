import Link from "next/link";
import { LedgerStats } from "./components/LedgerStats.tsx";
import { demoFleet, demoVehicles, isLocalMode } from "../lib/serverConfig.ts";

type DemoVehicle = ReturnType<typeof demoVehicles>[number];

export default function HomePage() {
  const vehicles = isLocalMode() ? demoVehicles() : [];
  const fleet = isLocalMode() ? demoFleet() : [];
  return (
    <>
      <h1 className="text-2xl font-semibold">Look up a vehicle&apos;s history</h1>
      <p className="mt-2 max-w-2xl text-slate-700">
        See every record organisations have reported about a vehicle: who reported it, when, and any
        flags raised on it. The ledger shows who reported what; it cannot show that a reading is
        correct.
      </p>
      <form action="/vehicle" method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="vehicle" className="block text-sm font-medium">
            VIN (17 characters) or vehicle ID (0x…)
          </label>
          <input
            id="vehicle"
            name="vehicle"
            required
            minLength={17}
            maxLength={66}
            autoComplete="off"
            spellCheck={false}
            className="mt-1 w-[34rem] max-w-full rounded border border-slate-400 px-3 py-2 font-mono"
          />
        </div>
        <button
          type="submit"
          className="rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Show history
        </button>
      </form>

      <LedgerStats />

      {vehicles.length > 0 && (
        <section aria-labelledby="demo-vehicles" className="mt-10">
          <h2 id="demo-vehicles" className="text-lg font-semibold">
            Demo vehicles (synthetic VINs)
          </h2>
          <VehicleList vehicles={vehicles} />
        </section>
      )}

      {fleet.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-lg font-semibold">
            Generated test vehicles ({fleet.length}, loaded with pnpm seed:fleet)
          </summary>
          <VehicleList vehicles={fleet} />
        </details>
      )}
    </>
  );
}

function VehicleList({ vehicles }: { vehicles: DemoVehicle[] }) {
  return (
    <ul className="mt-3 divide-y divide-slate-200 rounded border border-slate-200 bg-white">
      {vehicles.map((vehicle) => (
        <li key={vehicle.vin} className="flex flex-wrap gap-x-4 px-4 py-2">
          <Link href={`/vehicle/${vehicle.vin}`} className="font-mono text-blue-700 underline">
            {vehicle.vin}
          </Link>
          <span className="text-slate-700">
            {vehicle.scenarioId}: {vehicle.description}
          </span>
        </li>
      ))}
    </ul>
  );
}

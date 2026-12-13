import Link from "next/link";
import { redirect } from "next/navigation";
import { parseVehiclePath } from "../../lib/vehiclePath.ts";
import { Notice } from "../components/Notice.tsx";

// The home page's search form lands here; a valid VIN or vehicle ID goes on to its history page.
export default async function VehicleSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ vehicle?: string }>;
}) {
  const { vehicle = "" } = await searchParams;
  const parsed = parseVehiclePath(vehicle);
  if (parsed !== undefined) {
    redirect(`/vehicle/${parsed.kind === "vin" ? parsed.vin : parsed.vehicleId}`);
  }
  return (
    <Notice kind="error">
      That is neither a VIN nor a vehicle ID. A VIN has 17 letters and digits, without I, O or Q; a
      vehicle ID is 0x followed by 64 hexadecimal digits.{" "}
      <Link href="/" className="underline">
        Search again
      </Link>
    </Notice>
  );
}

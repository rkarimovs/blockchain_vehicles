import { normaliseVin } from "@vlh/shared";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "../components/Notice.tsx";

// The home page's search form lands here; a valid VIN goes on to its history page.
export default async function VehicleSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ vin?: string }>;
}) {
  const { vin = "" } = await searchParams;
  let normalised: string | undefined;
  try {
    normalised = normaliseVin(vin);
  } catch {
    normalised = undefined;
  }
  if (normalised !== undefined) redirect(`/vehicle/${normalised}`);
  return (
    <Notice kind="error">
      That is not a valid VIN. A VIN has 17 letters and digits, without I, O or Q.{" "}
      <Link href="/" className="underline">
        Search again
      </Link>
    </Notice>
  );
}

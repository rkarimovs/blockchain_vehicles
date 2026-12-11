import { demoVin } from "../config.ts";
import { connectedCarReading, service } from "./builders.ts";
import type { Scenario } from "./types.ts";

const INVOICE = "Garage Alfa Riga - invoice 2023-0412\nOil change, brake pads.\nTotal: EUR 240.00";
const ALTERED_INVOICE = INVOICE.replace("EUR 240.00", "EUR 24.00");

/** S9: an invoice is stored by hash; the original matches and an altered copy does not. */
export const s09AlteredDocument: Scenario = {
  id: "S9",
  title: "Altered document",
  vin: demoVin("S9"),
  steps: [
    connectedCarReading("reading2022", "2022-04-01", 48_000),
    service("invoicedService", "garageLv", "2023-04-12", 61_000, ["oil-change", "brakes"], INVOICE),
    { kind: "verifyDocument", record: "invoicedService", content: INVOICE, expectMatch: true },
    {
      kind: "verifyDocument",
      record: "invoicedService",
      content: ALTERED_INVOICE,
      expectMatch: false,
    },
  ],
  expectedFlags: [],
};

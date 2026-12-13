# Demo script (10 minutes)

A walk-through of the prototype for the course presentation. It uses the seeded demo vehicles (synthetic VINs) and one live submission. Times are a guide.

## Before the demo

Run these once, in order, from the repository root (see the [README](../README.md) for installation):

```bash
docker compose up -d anvil
pnpm contracts:build
pnpm contracts:deploy:local
pnpm seed
pnpm seed:fleet
```

`pnpm seed:fleet` is optional: it adds 30 generated vehicles, listed on the home page under "Generated test vehicles", so the review queue and the ledger look lived-in. The demo steps below use only the ten demo vehicles.

Then start these two, each in its own terminal, and leave them running:

```bash
pnpm checker
```

```bash
pnpm web
```

Open http://localhost:3000. Have the demo password ready: `DEMO_PASSWORD` in `.env`. To reset the demo afterwards, restart Anvil (`docker compose restart anvil`) and run the deploy and seed commands again.

To run the whole demo on the four Besu validators instead of Anvil (proposal, [ADR-0008](adr/0008-local-besu-network.md)), follow the Besu section of the README before seeding. Everything below works the same; step 9 then becomes part of the demo.

Have `docs/demo-files/invoice-s9-original.txt` and `docs/demo-files/invoice-s9-altered.txt` ready for step 6.

## 1. The problem and the idea (0:00–1:00)

- Home page. Say that this is a local chain with synthetic data, and that the server signs with demo keys; in a real deployment each organisation signs with its own key.
- Say: a car's history is spread across manufacturers, garages, inspection centres, insurers and national registers. Here each of them reports records to one shared ledger. The ledger shows **who reported what and when**; it cannot show that a reading is true. Suspicious records are flagged, not rejected.

## 2. A clean history (1:00–2:00)

- Open **ZZZDEM00S10000001** (S1).
- Point out:
  - ten records from five kinds of organisation, each with "Reported by" and the country;
  - under **Ledger details**: the transaction, the submitter's address and the details hash;
  - the vehicle ID at the top, a keyed hash: the VIN itself is never stored on-chain.

## 3. A cross-border rollback (2:00–3:00)

- Open **ZZZDEM00S30000003** (S3).
- German readings reach 180,000 km. The car is exported, imported to Latvia, and inspected at 92,000 km.
- The record was stored (accept and flag). The contract itself raised **Mileage decrease**, and it carries the **Cross-border** badge. Neither national register alone would see this.

## 4. Legitimate explanations (3:00–4:30)

- **ZZZDEM00S40000004** (S4): a garage recorded an odometer replacement with a supporting document. Readings after it start from 0 in a new odometer epoch, and there are no flags.
- **ZZZDEM00S50000005** (S5): a garage typed 412,000 instead of 41,200, then filed a correction. The original stays on the ledger, marked as superseded. The checker's flag was resolved as a data-entry error.
- **ZZZDEM00S60000006** (S6): miles entered as kilometres. The contract and the checker both flagged it, and the review desk resolved both flags as a unit error.

## 5. Live: a submission, the checker and a review (4:30–7:00)

1. **Log in** (top right) as **Nordic Demo Motors (backend)** with the demo password. The **Submit a record** page opens with that organisation's forms. Open the **Connected-car reading** form (click its title) and fill it in:
   - VIN `ZZZDEM00LV0000099`
   - event date and time ten days ago
   - mileage `95000`

   Submit. The result says the record was stored and no flag was raised by the contract.

2. **Log out**, then log in as **Garage Alfa Riga**. Open the **Service** form and fill it in for the same VIN:
   - event date and time today
   - mileage `60000`
   - tick one work item, for example the oil change

   Submit. The result shows a **Mileage decrease** flag, raised by the contract, with the **Cross-border** badge (German manufacturer, Latvian garage), and an **Open flag …** button that opens the flag on the vehicle page.

3. Open the vehicle (search for the VIN). The service record shows that flag. Within a few seconds the checker adds **Possible unit error (miles entered as km)**: 60,000 miles is about 96,560 km, which would fit the earlier reading. Its **Evidence** button opens the checker's reasoning in a pop-up. Reload if it has not appeared yet.
4. Log out, log in as **Review Desk**, and the **Review flags** page opens. Both flags are listed with the flagged record and the previous reading. Resolve each one: choose **Unit error**, add a short note, and press **Resolve flag**. The message shows the flag with its decision, who resolved it (Review Desk and its account), and the vehicle ID, which links to the vehicle page. Say: the ledger stores only that keyed hash, never the VIN.
5. Back on the vehicle page, both flags show **Resolved: Unit error**, with the time, the organisation and account that resolved them, and a **Reviewer note** button that opens the note in a pop-up, with the hash the ledger holds for it. Nothing was deleted.

## 6. Documents off-chain, hashes on-chain (7:00–8:00)

1. Open **ZZZDEM00S90000009** (S9). Note the **Record ID** under **Ledger details** of the service record with the invoice.
2. **Check a document** page:
   - Enter that record ID and upload `invoice-s9-original.txt`: the copy **matches**.
   - Upload `invoice-s9-altered.txt`, where the total changed from EUR 240.00 to EUR 24.00: it **does not match**.

## 7. Governance and limits (8:00–9:00)

- Log in as **Consortium admin**; the **Admin** page opens (only the admin sees it): register, deactivate, pause. Pausing is the emergency stop for an incident such as a leaked key.
  - Pause. Log in as any organisation and try a submission: it is refused with a plain message, but reads still work.
  - Log back in as the admin and unpause.
- **ZZZDEM00S80000008** (S8): the admin registered itself as a garage and submitted a record. It shows the admin's own address and name, so the record is attributable. No function can edit or delete a record (rule G3).

## 8. The comparison (9:00–10:00)

- In a terminal, run `pnpm tamper`.
  - **Baseline:** the operator of the shared database rewrites the rollback and its flag with SQL, including the audit log, and nothing shows it.
  - **Ledger:** the same edit is impossible through the contract. Rewriting the single local node's storage changes what reads return, but the original transaction and the flag event still contradict it.
- Show `docs/comparison.md`: scenario results on both systems, latency, gas, storage, and the trust and governance table.
- Close with the limits:
  - records are reported, not proven;
  - the prototype runs on one computer: one Anvil node, or four Besu validators that one person operates;
  - whether to deploy beyond this computer is still open.

## 9. Optional: four validators instead of one node (1–2 minutes)

Only if the demo runs on the Besu network (see "Before the demo").

- In a terminal, run `pnpm besu:status`: four validators, each with three peers, all reporting the same block hash and state root, and the same record count in the contract.
- Say: every member runs a validator and holds a full copy. A block needs three of the four to agree, so no single member can write history alone.
- Run `docker compose stop besu-3`, then `pnpm besu:status` again: the other three keep producing blocks and still agree. Submit a record in the web app to show the system still works.
- Run `docker compose start besu-3`, wait a few seconds, then `pnpm besu:status`: besu-3 has caught up, including the new record.
- Say the limit plainly: all four run on this laptop, so this shows the mechanism; real independence needs four organisations running their own nodes.

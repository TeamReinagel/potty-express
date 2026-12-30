import { runDue } from "../lib/remind.mts";

// Runs every minute and sends any potty time notifications that have come due.
export default async () => {
  const r = await runDue();
  if (r.sent) console.log(`Sent ${r.sent} potty time notifications`);
};

export const config = { schedule: "* * * * *" };

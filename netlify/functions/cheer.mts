import { cheer } from "../lib/follow.mts";

export default cheer;

export const config = {
  path: "/api/cheer",
  method: "POST",
  rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ["ip", "domain"] },
};

/**
 * Xedruo Careers data shapes shared by the server (lib/careers-client.ts,
 * lib/careers-chat.ts) and the browser (components/Careers*.tsx). No server imports.
 */

import type { CareersIntent } from "@/lib/careers-intent";

/** One open job as listed on the public Xedruo Careers jobs page. */
export type CareersJob = {
  slug: string;
  title: string;
  company: string;
  location: string;
  employmentType: string;
  workplaceType: string;
  posted: string;
  summary: string;
  url: string;
};

/** What the browser shows under the answer: job cards and a link to Xedruo Careers. */
export type CareersCards = {
  kind: CareersIntent["kind"];
  jobs?: CareersJob[];
  total?: number;
  /** Link to the same search, or to the person's applications / saved jobs, on Xedruo Careers. */
  url?: string;
};

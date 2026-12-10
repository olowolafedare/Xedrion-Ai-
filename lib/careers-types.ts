/**
 * Xedruo Careers data shapes shared by the server (lib/careers-client.ts,
 * lib/careers-chat.ts) and the browser (components/Careers*.tsx). No server imports.
 */

import type { CareersIntent } from "@/lib/careers-intent";

export type CareersJob = {
  id: string;
  slug: string;
  title: string;
  company: { name: string; slug: string };
  location: string | null;
  workplaceType: string | null;
  employmentType: string | null;
  salary: { min: number | null; max: number | null; currency: string | null } | null;
  postedAt: string;
  deadline: string | null;
  open: boolean;
  summary: string;
  url: string;
};

export type CareersApplication = {
  id: string;
  status: string;
  statusLabel: string;
  submittedAt: string;
  updatedAt: string;
  job: CareersJob;
  url: string;
};

export type CareersMe =
  | { hasAccount: false; startUrl: string }
  | {
      hasAccount: true;
      candidateProfile: boolean;
      candidateProfileComplete: boolean;
      recruiterProfile: boolean;
      counts: { applications: number; savedJobs: number };
      links: { dashboard: string; applications: string; savedJobs: string; profile: string; start: string };
    };

/** What the browser shows under the answer: job or application cards with links. */
export type CareersCards = {
  kind: CareersIntent["kind"];
  jobs?: CareersJob[];
  applications?: CareersApplication[];
  total?: number;
  browseUrl?: string;
  startUrl?: string;
};


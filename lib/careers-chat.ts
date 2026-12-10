import "server-only";

import { verifyUser } from "@/lib/auth-server";
import { careersOrigin, careersRequest, isCareersConfigured } from "@/lib/careers-client";
import type { CareersApplication, CareersCards, CareersJob } from "@/lib/careers-types";
import { detectCareersIntent, type CareersIntent } from "@/lib/careers-intent";
import { careersIdentityId, isCareersPluginAdded } from "@/lib/careers-plugin";

/**
 * Chat answers from Xedruo Careers. Runs ONLY for signed-in accounts that have
 * added the Xedruo Careers plugin in the plugin marketplace; for everyone else
 * getCareersChatContext returns null and chat behaves exactly as before.
 */

type EvidenceSource = { title: string; url: string; snippet?: string; datePublished?: string };

export type { CareersCards };

export type CareersChatContext = {
  sources: EvidenceSource[];
  instructions: string;
  cards: CareersCards;
};

const BASE_INSTRUCTIONS =
  "XEDRUO CAREERS PLUGIN: The user has added the Xedruo Careers plugin, so this question is answered from Xedruo Careers (hireuo.xedruo.com), their job platform, not from the web. " +
  "Use only the Xedruo Careers evidence for jobs, companies, salaries and application statuses; never invent any. " +
  "Cards with links to view, save and apply are shown to the user directly below your answer, so do not list URLs; refer to them as the jobs or applications below. " +
  "Applying happens on Xedruo Careers. Keep the answer short and helpful.";

function jobEvidence(job: CareersJob): EvidenceSource {
  const salary = job.salary && (job.salary.min || job.salary.max)
    ? `Salary: ${[job.salary.min, job.salary.max].filter((value) => value !== null).join("–")} ${job.salary.currency || ""}`.trim() + ". "
    : "";
  return {
    title: `Job: ${job.title} at ${job.company.name}`,
    url: job.url,
    datePublished: job.postedAt.slice(0, 10),
    snippet:
      [job.location, job.workplaceType, job.employmentType].filter(Boolean).join(" · ") + ". " + salary +
      (job.deadline ? `Apply by ${job.deadline.slice(0, 10)}. ` : "") + job.summary,
  };
}

function applicationEvidence(item: CareersApplication): EvidenceSource {
  return {
    title: `Application: ${item.job.title} at ${item.job.company.name}`,
    url: item.url,
    datePublished: item.submittedAt.slice(0, 10),
    snippet: `Status: ${item.statusLabel}. Applied ${item.submittedAt.slice(0, 10)}; last updated ${item.updatedAt.slice(0, 10)}. ${item.job.open ? "The job is still open." : "The job is no longer open."}`,
  };
}

function unavailable(kind: CareersIntent["kind"], message: string): CareersChatContext {
  return {
    sources: [],
    instructions: BASE_INSTRUCTIONS + " Xedruo Careers could not be reached for this question. Tell the user briefly and suggest trying again shortly; do not guess. Detail: " + message,
    cards: { kind },
  };
}

export async function getCareersChatContext(request: Request, query: string): Promise<CareersChatContext | null> {
  const intent = detectCareersIntent(query);
  if (!intent || !isCareersConfigured()) return null;

  const user = await verifyUser(request).catch(() => null);
  if (!user || !await isCareersPluginAdded(user.userId)) return null;

  if (intent.kind === "search") {
    const query = (q: string) => careersRequest<{ jobs: CareersJob[]; total: number; browseUrl: string }>("jobs", {
      query: { q, location: intent.location || undefined, workplace: intent.workplace || undefined, type: intent.type || undefined, pageSize: "8" },
    });
    let result = await query(intent.q);
    let broadened = false;
    // Nothing for those exact words: show what is open for the same place/type instead.
    if (result.ok && !result.data.jobs.length && intent.q && (intent.location || intent.workplace || intent.type)) {
      const wider = await query("");
      if (wider.ok && wider.data.jobs.length) { result = wider; broadened = true; }
    }
    if (!result.ok) return unavailable(intent.kind, result.error);
    const { jobs, total, browseUrl } = result.data;
    const filters = [intent.q && `keywords "${intent.q}"`, intent.location && `location "${intent.location}"`, intent.workplace, intent.type?.replace("_", "-")].filter(Boolean).join(", ");
    return {
      sources: jobs.map(jobEvidence),
      instructions: BASE_INSTRUCTIONS + ` The user is looking for jobs (searched with ${filters || "no filters"}). ` +
        (jobs.length
          ? (broadened ? "No jobs matched all of their words, so these are other open jobs for the same place or type; say so. " : "") +
            `Xedruo Careers has ${total} matching open job(s); ${jobs.length} are shown below. Briefly point out the best matches and why.`
          : "Xedruo Careers has no open jobs matching this right now. Say so plainly and suggest broadening the search or browsing all jobs on Xedruo Careers."),
      cards: { kind: "search", jobs, total, browseUrl },
    };
  }

  const identityId = careersIdentityId(user);
  if (!identityId) {
    return {
      sources: [],
      instructions: BASE_INSTRUCTIONS + " The user asked about their own Careers data, but they are signed in a way that can't be linked to Xedruo Careers. Tell them to sign out and sign in with their Xedruo account to see their applications and saved jobs.",
      cards: { kind: intent.kind },
    };
  }

  if (intent.kind === "applications") {
    const result = await careersRequest<{ applications: CareersApplication[] }>("applications", { identityId });
    if (!result.ok) {
      if (result.code === "no_careers_account") {
        return {
          sources: [],
          instructions: BASE_INSTRUCTIONS + " The user has no Xedruo Careers profile yet, so there are no applications. Suggest creating a career profile on Xedruo Careers (a button is shown below).",
          cards: { kind: "applications", startUrl: careersOrigin() + "/start" },
        };
      }
      return unavailable(intent.kind, result.error);
    }
    const applications = result.data.applications;
    return {
      sources: applications.slice(0, 8).map(applicationEvidence),
      instructions: BASE_INSTRUCTIONS + (applications.length
        ? ` These are the user's ${applications.length} job application(s), newest first. Answer their question about them using the statuses exactly as given.`
        : " The user has not applied to any jobs on Xedruo Careers yet. Say so and offer to help find jobs."),
      cards: { kind: "applications", applications: applications.slice(0, 8), total: applications.length },
    };
  }

  const result = await careersRequest<{ savedJobs: CareersJob[] }>("saved-jobs", { identityId });
  if (!result.ok) {
    if (result.code === "no_careers_account") {
      return {
        sources: [],
        instructions: BASE_INSTRUCTIONS + " The user has no Xedruo Careers profile yet, so there are no saved jobs. Suggest creating a career profile on Xedruo Careers (a button is shown below).",
        cards: { kind: "saved", startUrl: careersOrigin() + "/start" },
      };
    }
    return unavailable(intent.kind, result.error);
  }
  const saved = result.data.savedJobs;
  return {
    sources: saved.slice(0, 8).map(jobEvidence),
    instructions: BASE_INSTRUCTIONS + (saved.length
      ? ` These are the ${saved.length} job(s) the user saved on Xedruo Careers. Note any that are no longer open.`
      : " The user has no saved jobs on Xedruo Careers yet. Say so and offer to help find jobs."),
    cards: { kind: "saved", jobs: saved.slice(0, 8), total: saved.length },
  };
}

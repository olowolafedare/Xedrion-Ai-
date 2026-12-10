// Scheduled jobs for Xedrion AI. Each schedule calls a protected route on the app Worker.
const JOBS = {
  "0 */3 * * *": "/api/cron/crawl", // refresh the public knowledge index every three hours
  "30 3 * * *": "/api/feedback/evaluate", // daily feedback evaluation
};

export default {
  async scheduled(controller, env) {
    const path = JOBS[controller.cron];
    if (!path) {
      console.error("No job configured for schedule:", controller.cron);
      return;
    }
    if (!env.CRON_SECRET) {
      console.error("CRON_SECRET is not set on the cron Worker.");
      return;
    }
    const response = await env.APP.fetch(
      new Request("https://app.internal" + path, {
        method: "GET",
        headers: { Authorization: "Bearer " + env.CRON_SECRET },
      }),
    );
    const body = (await response.text()).slice(0, 500);
    console.log(path, response.status, body);
    if (!response.ok) throw new Error("Scheduled job " + path + " failed with HTTP " + response.status);
  },
};

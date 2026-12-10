export const metadata = { title: "Privacy Policy — Xedrion AI" };

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "32px 20px", lineHeight: 1.65, fontFamily: "system-ui, sans-serif", color: "#e4e4e7" }}>
      <h1>Privacy Policy</h1>
      <p>Last updated: November 2026. This policy explains what Xedrion AI (“we”, “the app”) collects and how it is used.</p>
      <h2>Information we collect</h2>
      <ul>
        <li><strong>Account data:</strong> your email address and sign-in identifier when you create an account or sign in with Google.</li>
        <li><strong>Content you submit:</strong> questions, prompts and image descriptions you send. If you are signed in, your chats are saved to your account so you can reopen them.</li>
        <li><strong>Feedback:</strong> ratings and notes you choose to send about an answer, together with the related question and answer.</li>
        <li><strong>Technical data:</strong> basic request logs (such as IP address and device type) kept by our hosting providers for security and reliability.</li>
      </ul>
      <h2>How we use it</h2>
      <p>To produce answers and images, keep your chat history, improve answer quality, prevent abuse and operate the service. We do not sell your personal information.</p>
      <h2>Service providers</h2>
      <p>Your prompts are processed by third-party providers that supply search and AI models (for example Groq, OpenRouter, Google, LangSearch, Cloudflare) and stored in Supabase PostgreSQL and hosted on Cloudflare. The website version may also show advertising from third-party ad networks.</p>
      <h2>Your choices</h2>
      <ul>
        <li>Delete individual chats from History.</li>
        <li>Delete your account and all saved chats from Profile → Delete account.</li>
        <li>Use the app without signing in; chats are then not saved to an account.</li>
      </ul>
      <h2>Retention and security</h2>
      <p>Chats are kept until you delete them or your account. Data is transmitted over HTTPS and access to saved chats is restricted to your account.</p>
      <h2>Children</h2>
      <p>Xedrion AI is not directed to children under 13 and we do not knowingly collect their data.</p>
      <h2>Contact</h2>
      <p>Questions or requests: support@xedruo.com.</p>
    </main>
  );
}

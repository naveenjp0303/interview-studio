# Interview Studio

A browser-based mock interview simulator for students and early-career candidates. **[Open the live demo](https://interview-studio-naveen.vercel.app/)**.

- Practise a role-specific interview with typed answers or a guided voice drill.
- Choose Maya or Arjun for a real-time ElevenLabs conversation over WebRTC.
- Review follow-ups, practise concrete answers, or download your live-call transcript.
- Public demo visitors can use guided and typed practice without an account. Live voice is intentionally gated by a private access code.

## Deployment

Deploy this folder as a Vercel project. It uses the included static files and two Node functions. No provider secrets or personal agent IDs are included.

Guided voice and typed practice work without credentials. To enable private Natural Conversation, add the following Production environment variables in Vercel and redeploy:

- ELEVENLABS_API_KEY: an ElevenLabs key restricted to ElevenAgents Write; add as a sensitive variable.
- ELEVENLABS_MAYA_AGENT_ID and ELEVENLABS_ARJUN_AGENT_ID: the private ElevenLabs agent IDs; one or both.
- INTERVIEW_ACCESS_CODE: an independent random secret (at least 24 characters, ideally 32 random bytes encoded as text); add as a sensitive variable. Enter it when joining a call; never enter the ElevenLabs API key on the site.

The cloud app sends only the access code and selected interviewer to its server. It sends the provider's short-lived session token back to the browser, never the ElevenLabs key. No anonymous user can obtain a token. Do not share the access code publicly. ElevenLabs usage is billed to the connected account. No account or billing changes are made by this code.

## Development

Run `npm test` for the UI configuration and server authorization tests. To serve the UI and functions together locally, use `vercel dev`.

The frontend is plain JavaScript, HTML, and CSS. Vercel Functions mint short-lived call tokens in Node.js. See [third-party notices](public/third-party-notices/) for the bundled voice client and its dependencies.

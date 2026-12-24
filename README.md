# Sketch to Prompt

Draw a diagram by hand and get back a written description that another AI can use without seeing the image. It is for the moment when a sketch explains your idea best, but the tool you want to paste it into only takes text.

![A hand-drawn login flowchart on the left, with its written explanation on the right](docs/screenshot.png)

## Quick start

You need [Node.js](https://nodejs.org) 22.18 or newer. No account or API key is needed to try it.

```bash
git clone https://github.com/Iman2727-me/sketch-to-prompt.git
cd sketch-to-prompt
npm install
npm run dev
```

Open <http://127.0.0.1:5173>.

**Try this first**

1. Click the **Login flow** sample under the canvas.
2. Click **Explain for AI**. Without a key you get example output prepared for that sample, and the app labels it that way.
3. Click **Show reasoning** to see the elements, connections and ambiguities behind the summary.
4. Click **Clear** and draw something yourself. Explaining your own drawing needs an AI key, described next.

## Use your own AI

### Gemini (recommended)

The app was designed around Google Gemini. Create a key in [Google AI Studio](https://aistudio.google.com/apikey), then do one of these:

- Click **Add API key** in the app and paste it. It stays in that browser.
- Copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and restart.

The default model is `gemini-3.6-flash`; set `GEMINI_MODEL` to change it. In December 2026 [Google's pricing page](https://ai.google.dev/gemini-api/docs/pricing) listed a free tier for it, and said free-tier content is used to improve Google's products.

### Any other service

Any service with an OpenAI-style `/chat/completions` endpoint can be used instead, as long as the model accepts images. That includes models running on your own computer. Set these in `.env`:

```bash
AI_BASE_URL=http://127.0.0.1:11434/v1
AI_MODEL=your-vision-model
AI_API_KEY=
```

Setting `AI_BASE_URL` switches Gemini off.

## Features

- Pen, eraser, five colours, brush size, undo and clear.
- Palm rejection: touch is ignored by default, so a hand resting on a tablet leaves no marks. **Finger drawing** turns touch on.
- Smooth stylus lines, using every position the pen reports between screen refreshes.
- Two-part answers: a short intent to paste elsewhere, and the detailed reasoning behind it.
- Three sample sketches that work with no key.

## How it works

```mermaid
flowchart LR
  A[Canvas strokes] -->|PNG| B[Local Node server]
  B -->|checks request, picks key| C{Provider}
  C --> D[Gemini]
  C --> E[OpenAI-style service]
  D --> F[Parse and check reply]
  E --> F
  F -->|intent + reasoning| G[Result panel]
```

The browser stores the drawing as strokes and turns it into a PNG only when you ask for an explanation. A small Node server checks the request, calls the AI, and returns either a clean result or a readable error. The development and production servers share the same request handler.

[docs/architecture.md](docs/architecture.md) covers the design decisions and where to find each part.

**Built with** React 19, TypeScript, Vite, the Canvas and Pointer Events APIs, Node's built-in HTTP server, and the Google Gen AI SDK.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, then `npm start` | Production build and server |
| `npm test` | Unit and API tests |
| `npm run smoke` | Drives the built app in Chrome or Edge (run the build first) |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm run dev:lan` or `npm run start:lan` | Also accept other devices on your network, such as a tablet |

The tests use stand-in AI servers on your own machine, so they need no key and cost nothing.

## Security and privacy

- A key in `.env` stays on the server and is never part of the browser code.
- A key pasted into the app is kept in that browser's local storage. It goes to this app's server with each request, then to Google. The server does not store or log it.
- The server only listens on your own computer unless you use a `:lan` command. Even then, other devices cannot use the key in `.env` unless you set `SHARE_KEY_ON_LAN=true`.
- Requests from other websites are refused, so a page you visit cannot spend your key.
- Sketches are sent only to the AI service you configure, and only when you click **Explain for AI**. For Gemini, the request asks Google not to store the interaction.

## Limitations

- It is a local tool. It has no user accounts, rate limiting or HTTPS, so do not put it on the public internet as it is.
- This version has been tested against stand-in AI servers, not yet against the live Gemini service or another real provider.
- Descriptions come from an AI model and can be wrong. Check the reasoning before relying on it.
- Drawings are not saved. Reloading the page clears the canvas.
- Over `:lan`, traffic between the tablet and the computer is not encrypted, including a key pasted into the app.

## License

[MIT](LICENSE)

# Architecture

## Where things are

| Path | Role |
|---|---|
| `src/components/DrawingCanvas.tsx` | Pointer input, drawing, undo, PNG export |
| `src/lib/strokes.ts` | Stroke data and painting, with no React in it |
| `src/lib/samples.ts` | Sample sketches, described as strokes, and their example output |
| `src/App.tsx` | Toolbar, result panel, and the choice between example and live output |
| `server/handler.ts` | `/api/status` and `/api/explain`: access rules, limits, errors |
| `server/analyse.ts` | The prompt, the provider choice, and error translation |
| `server/gemini.ts`, `server/compatible.ts` | One file per kind of AI service |
| `server/parse.ts`, `server/validate.ts` | Checks on what comes back and what goes in |
| `server/index.ts`, `server/static.ts` | Production server for the built app |
| `shared/contract.ts` | Types used on both sides |

## Decisions

### Send the picture, not the strokes

The app has the exact stroke data, but a list of coordinates says little about meaning. A vision model can read handwriting, shapes and arrows together from the image, so the strokes are used only for drawing, undo and export.

### Ask for the conclusion and the reasoning separately

The model returns `intent` and `reasoning` as JSON. The intent is what you paste elsewhere. The reasoning lists elements, connections and ambiguities, so you can see why the model reached that conclusion and spot a misread arrow.

Gemini is given a schema for this. Other services differ in how they support schemas, so they get the instructions in the prompt only. `parse.ts` therefore accepts plain JSON, JSON in a code fence, or prose. Broken JSON becomes an error and is never shown as an answer.

### Keep the AI call on a server

Calling the AI from the browser would mean shipping the key to the browser. The handler in `server/handler.ts` is mounted on Vite's development server and on the production server, so both behave the same.

Because that endpoint can spend money, it is closed by default:

- It listens on the loopback address unless started with a `:lan` command.
- The key in `.env` is only used for direct connections from the same machine. Requests with proxy headers count as remote.
- The `Origin` must match, and the `Host` must be `localhost` or an IP address. The second rule blocks DNS rebinding, where a website points its own domain at your computer.
- Bodies must be JSON, under 6 MB, and contain a real PNG, JPEG or WebP.
- Error text from the AI service is never passed on or logged, since it could contain request details.

### Draw outside React

A stylus can report hundreds of positions a second. Strokes live in a ref and are painted straight to the canvas. React only hears about changes that affect the interface, such as the canvas becoming empty.

The eraser paints in the paper colour instead of cutting holes. An erased area is then white in the exported image as well, not transparent or black.

### Label the demo

With no key, an unchanged sample shows text prepared in advance, marked as not coming from AI. Any edit to the sample removes that option, because the text would no longer describe the drawing.

## Adding a provider

Write a function that matches the `Analyse` type in `server/analyse.ts`: it takes the key, model and image, and returns the model's raw text. Then add it to `createAnalyser` and to `readConfig` in `server/config.ts`.

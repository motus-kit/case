# Static builds and a hosted server

A design proposal, not built yet. Covers two things:

1. Static builds: the viewer on GitHub Pages and the docs browser in a TestFlight app, with no server running.
2. A hosted server: one case server on the internet, many projects and many clients.

## Where we are

| Build                          | Today                                                                     | Missing                                              |
| ------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| Web viewer, web docs           | `casekit build --out dist`: plain files, works on GitHub Pages            | nothing                                              |
| Web viewer, React Native docs  | left out: the build keeps only docs whose platforms include `web`         | an export of the app's `/case.html`                  |
| React Native app, docs browser | `CaseHost` lists and renders docs from `.case/registry.ts` with no server | a registry written without a server; a release route |
| React Native app, shots        | needs the server (it asks for the renders)                                | by design: shots are a dev and CI job                |

## Static web: add the React Native docs

Today `/case.html` exists only on the app's Metro dev server (`withCase` middleware), so a static build has nothing to point React Native previews at.

```
casekit build
 ├ web docs ─────────── Bun.build ─────────────▶ dist/frame.html + chunks      (today)
 ├ viewer, docs.json ─────────────────────────▶ dist/index.html               (today)
 └ React Native docs ── expo export -p web ───▶ dist/app/case.html + bundle   (new)
       entry: CaseHost alone (the same page withCase serves in dev)
```

- case runs the app's own `expo export --platform web` with an entry that is `CaseHost` and the registry, not the app's routes. Same Metro config, Babel and `.web.tsx` files as dev, so what renders live renders static.
- The viewer's `Preview` already picks the frame by platform. In a static build it points React Native docs at `./app/case.html` instead of `./preview/react-native`.
- One bundle holds every React Native doc. The hidden `case-host` page still loads it once per viewer.
- A doc that can't run on web still fails alone with "Didn't render".

## Static React Native: the docs browser in a release app

The browser already runs without a server: `Browse` reads `registry().docs`, and `CaseHost` connects only when `registry().url` is set. Two gaps:

1. **The registry is written by `casekit start`.** Without it, `withCase` writes an empty one. Fix: `casekit build --target react-native` writes `.case/registry.ts` with every doc and `url = ""`, then exits. The app's normal release build (`eas build`, Xcode archive) bundles it.
2. **Apps put the case route behind `__DEV__`.** Stride does. Fix: the guide says to put it behind a build flag instead, for example `EXPO_PUBLIC_CASE=1`, so a separate "Stride Components" build goes to TestFlight while the store build leaves case out.

```
casekit build --target react-native      writes .case/registry.ts (all docs, no url)
EXPO_PUBLIC_CASE=1 eas build -p ios       the app's own release build, case route on
eas submit -p ios                         TestFlight
```

- The release app has the docs list, frames, variants and actions. It has no shots, props edits or hot reload, as on static web.
- Same release app, different bundle ID or `app.config.ts` variant, so it never ships to the store by accident.

## A hosted server

Today's server is local: it scans the source tree, builds web docs, drives Chromium and simulators, and talks to clients on `127.0.0.1`. A hosted server keeps the protocol and changes where docs come from.

### The idea: builds, not source trees

A hosted server never reads a repo. A project **publishes builds**: the output of `casekit build` for web, and a registry plus a bundle for React Native. The server stores them by project and version and serves them to any client.

```
 developer / CI                              case cloud                                    clients
 ┌──────────────────┐   casekit publish   ┌──────────────────────────────────────┐
 │ repo             │ ──── HTTPS ───────▶ │ API (stateless, many instances)      │ ◀─ wss ── viewer in a browser
 │ casekit build    │   token per project │  auth · projects · versions · props  │ ◀─ wss ── catalog app on a phone
 │  web: dist/      │                     │  JSON-RPC over WebSocket (today's)   │ ◀─ wss ── casekit CLI, agents
 │  rn:  registry + │                     ├──────────────────────────────────────┤
 │       bundle     │                     │ object store (S3, R2)                │
 └──────────────────┘                     │  /p/<project>/<version>/web/…        │ ── CDN ──▶ frame.html, chunks
                                          │  /p/<project>/<version>/rn/ios.hbc   │ ── CDN ──▶ React Native bundles
                                          │  /p/<project>/shots/…                │
                                          ├──────────────────────────────────────┤
                                          │ database: projects, versions, docs,  │
                                          │  shots, baselines, props sessions    │
                                          ├──────────────────────────────────────┤
                                          │ shot workers (queue)                 │
                                          │  Chromium pool for web               │
                                          │  macOS hosts with simulators for iOS │
                                          └──────────────────────────────────────┘
```

### Parts

- **API.** The same JSON-RPC contract (`packages/core/src/contract.ts`) over `wss://`, plus a project in every call. Stateless, so it scales sideways. Live state (who is connected, props sessions) sits in Redis or the database.
- **Static files.** Web builds are already plain files, so they go straight to the object store behind a CDN. The viewer is the same viewer pointed at `/p/<project>/<version>/`. This is today's static build, hosted.
- **Versions.** Each publish is immutable: a git SHA or a tag. `latest` and branch names are pointers. A PR preview is a version.
- **Shots.** A queue of render jobs. Web workers run `chrome-headless-shell` against the stored build. iOS needs macOS hosts with simulators running the catalog app. Baselines and diffs are as today, stored per project.
- **Auth.** Publish with a project token from CI. Read with a viewer login or a public link per version. Native clients get a short-lived device token from a QR code in the viewer.

### Components on a phone: the catalog app

The hard part. A web build is just files any browser can load. React Native JS can only run inside an app built with the same native modules.

| Option                       | How                                                                                                    | Good                                                     | Catch                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **Project's own app** (pick) | The project's TestFlight case build (above) downloads newer bundles via `expo-updates` from the server | native modules always match; App Store allows JS updates | one app per project                                                           |
| Generic catalog app          | one "case" app, like Expo Go, loads any project's bundle by URL                                        | one install for everyone                                 | breaks as soon as a project uses a native module the catalog app doesn't have |
| Server renders               | the server runs simulators and streams pictures                                                        | no install                                               | slow, costly, not interactive enough                                          |

Pick the first. The project's case build is the "catalog app" for that project. The server is an update server for it: `casekit publish` uploads the React Native bundle and the registry, and the app pulls the version you pick in its list. Native module changes need a new TestFlight build, which is the normal rule for any Expo app.

### What "a set of components on the server" means

- A **project** is one repo's docs. A **version** is one publish of it.
- A **library** is a project others depend on. The server can list a library's components across versions, and the viewer can show which version an app uses (read from its lockfile at publish).
- Search, docs and the API table come from the `docs.json` already in every static build, so the server indexes it at publish with no type checker.

### Local stays the default

`casekit start` doesn't change. Hosted is `casekit publish` plus a URL. A local server can push shots to a hosted project, so CI compares against the same baselines a team sees online.

## Order

1. Static React Native registry: `casekit build --target react-native`, and a release route in the guide. About a day.
2. Static web with React Native docs: `expo export` of the case page into `dist/app/`. About 2 days.
3. `casekit publish` plus static hosting of the builds, read only. About a week.
4. Hosted RPC, auth and props sessions.
5. Hosted shot workers. Web first, iOS on macOS hosts last.

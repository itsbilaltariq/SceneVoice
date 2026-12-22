# SceneVoice frontend

Next.js (App Router) + Tailwind CSS. See the project README one folder up for setup.

- `app/_components/SceneApp.js` – app state, camera, keyboard and voice commands, live mode
- `app/_components/*` – Viewfinder, ControlDock, NarrationCard, InsightTabs, PipelineCard, dialogs
- `app/_lib/` – speech (Web Speech API), narration wording, settings store, sound cues, API client

Set `NEXT_PUBLIC_API_URL` if the backend is not on http://localhost:8000.

# Stakeholder walkthrough

Main deliverable: **stakeholder-walkthrough.mp4** — 1920×1080, 30 fps, H.264 video with AAC audio, burned-in English captions and chapter markers.

Final duration: **5 minutes 9 seconds**. File size: approximately **13.1 MiB**. Full FFmpeg decode completed without errors. Audio is AAC at 48 kHz. Representative admin, QR, customer and title frames were visually checked; automated capture assertions confirmed the customer order reached completion. See `validation.json` for the recorded workflow and media details.

Companion files:

- `stakeholder-walkthrough.en.srt`: timed English subtitles.
- `stakeholder-narration.mp3`: the narration on its own.
- `narration-script.md`: the editable spoken script.
- `storyboard.json`: chapter titles, callouts and narration text.

## What the recording shows

The actual development application: an authorized hall administrator reviews and saves Al Wahda venue settings, creates a demonstration table and generates its QR. A customer opens that QR link, chooses Papa Johns, adds a dish, selects table delivery and completes mock payment. The same order appears in the vendor queue, progresses through acceptance, preparation and ready, is claimed and marked delivered in floor operations, and appears complete in customer tracking. The video closes with the administrator's financial workspace.

The QR scan is explicitly an illustrated transition using the real generated code; it is not footage of a physical camera scan. Food delivery is a recorded software confirmation, not a real delivery. The payment is simulated, not a card charge or wallet certification. The video shows setup of an existing configured mall hall, not creation of a new mall entity from scratch. Financial reports do not demonstrate actual vendor bank payouts.

## Voice and presentation

Synthetic American female narration uses `en-US-AvaNeural`, with a slightly relaxed speaking rate, light pitch adjustment and conversational phrasing. No person's voice was cloned. Narration is normalized to a -16 LUFS target with a -1.5 dBTP ceiling. No background music is included, keeping the workflow explanation clear.

Voice tooling: [edge-tts](https://github.com/rany2/edge-tts); [Microsoft voice documentation](https://learn.microsoft.com/azure/ai-services/speech-service/language-support). Screen capture uses Playwright; composition uses FFmpeg. Title cards, layouts and callouts are generated from local HTML/CSS.

## Development changes and privacy

Recording created a dedicated local-only venue administrator whose assignment expires after 24 hours, one demo table and QR, and one simulated paid/delivered order. Existing restaurant credentials were not changed. Login credentials are not shown in the edited video. Private raw recordings and build intermediates are under gitignored `video/.work/`; do not share that directory. The final video and companion files are the presentation deliverables.

## Rebuilding

Use Node 24 (`nvm use`) and the running local API/customer/vendor apps. The hall must already have development mock ordering enabled. The TTS command can be set with `HALL_VIDEO_TTS`; this recording used edge-tts 7.2.8 in `/tmp/hall-video-tts-env`.

```sh
node scripts/backend.mjs video-account
node scripts/video-narration.mjs
node scripts/video-capture.mjs
node scripts/video-render.mjs
```

Re-recording creates another demo table and order. If the temporary administrator has expired, renew or replace its assignment through authorized staff management before recording again. Rendering alone reuses the existing recordings without creating application records.

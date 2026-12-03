# Freesound performance pads

Eight CC0 drum-loop previews and public credits are stored in public/rhythm/beats.json and public/rhythm/beats/. Each pad selects one loop. A selection previews five seconds; Start schedules a four-second countdown and a twenty-second looping game on AudioContext.currentTime. Notes use the creator-labelled BPM, with leading silence trimmed from the audio. These are beat loops, not full commercial songs. BPM metadata may need manual musical verification; this is not a general-purpose automatic beat detector.

Refresh the catalog locally:

    node --env-file=.env.local scripts/sync-freesound.mjs
    npm run build

The script queries Freesound for CC0 loops and keeps eight BPM-labelled results. API authentication happens only in this Node script. FREESOUND_API_KEY must never have a VITE_ prefix or enter client code, the catalog, or Git. The deployed static site uses the last synchronized catalog; it does not search Freesound live. Run the script again to refresh the set. Attribution links are shown for every selected sound.

The original pad PNG is used intact with eight proportional HTML hit regions. Preview, game audio and notes stop on exit/retry. Normal ghost capture remains paused through selection, countdown, gameplay and results.

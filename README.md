# Barbora & Marek

Serve the project root over HTTP for local development. Run `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local page](http://127.0.0.1:8000/). The invitation uses browser modules and relative URLs. There is no build step.

The deployable ZIP contains only the static page, its artwork and webfont subsets, the heart component and the 36 sample photographs. Extract the ZIP into the static hosting directory. To regenerate it after changing the page, run the following command from the project root.

```sh
zip -q -FS wedding-invitation.zip index.html style.css invitation.js assets/*.svg assets/*.webp assets/fonts/*.woff lib/image-heart/*.js lib/image-heart/img/*.jpg
```

Keep the original Figma file and the reference PNG private.

## Typography

All invitation copy is HTML. The WOFF files in `assets/fonts/` are page-specific subsets built from the letterforms, spacing and ligatures in `Wedding Page.fig`. The CSS uses PP Playground Medium for the swash headings, TRJN DaVinci for the invitation and schedule, DaVinci for Balbin for the song field and questions, and Biro Script Plus for the postcard. The extra FAQ answers use Georgia.

The subsets cover the supplied design, including the handwritten pairs in the note. For additional guests or new copy, replace the relevant subset with the full licensed webfont and check the new text for unsupported characters. Update the guest name in `#guests`. Confirm web embedding rights with the designer before publishing.

The heart loads Three.js through the import map. If WebGL or the CDN is unavailable, the CSS renderer uses the same surface sampler. The original component examples are in `lib/image-heart/`.

## RSVP integration

`#response` emits a bubbling `rsvp:change` event on native changes. Radio buttons update immediately. Text inputs update when a changed value is committed. The event contains `detail.field` and `detail.answers`. Answers exclude hidden fields. Clearing or hiding a field should also clear that answer when connecting the Worker. No responses are persisted or transmitted yet.

## Before publishing

- Confirm the sample guest names, venue address and times. The card shows 13:00 while the schedule starts at 14:30 with a ceremony at 15:30.
- Review the draft information and postcard wording. The mock bank details are omitted. The five FAQ answers are drafts because the design only showed collapsed questions.
- Replace the sample photos if desired. Set the initial RSVP values from the guest record once guest lookup is available.

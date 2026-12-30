# Barbora & Marek

One Cloudflare Worker serves the invitation page and saves RSVPs in D1. The Worker uses a single application table, `invitations`. Each invitation has a private URL. Anyone with that URL can view and edit its answers, including allergy information.

## Local preview

Use Node.js 22.19 or later and run these commands from the project root.

```sh
npm ci
npm run dev
```

Open either **Demo invitation** (with a partner) or **Solo invitation** (without a partner) from the terminal. The bare domain and invalid links return 404. The demo creates a local key in `.dev.vars`, initializes or upgrades local D1 and reuses the same invitations across restarts. Run `npm test` to check signing, validation, isolation and persistence with in-memory SQLite.

Stop any server that serves the project root, including the previous Python preview server, before adding secrets or guest data. It could expose local files. Use Wrangler for this version. The old static ZIP has no backend.

## Cloudflare deployment

Use the [Cloudflare CLI](https://developers.cloudflare.com/cf/) account that should own both resources. If needed, sign in with `npx cf auth login`. Run the following in the project directory.

```sh
npm run deploy
```

On first deployment the script checks for name conflicts, creates the `wedding` D1 database, writes its ID to [wrangler.jsonc](wrangler.jsonc), applies [schema.sql](schema.sql), and deploys the `wedding` Worker with the `DB` binding. The production database starts empty. The home page returns the invitation 404 page by design. Use the same command for subsequent updates. Use `npm run deploy -- --dry-run` for a local build check.

Back up `private/secrets.json` securely. The script generates it on first deployment if missing and supplies `SIGNING_KEY` as a Worker secret. Keep this key separate from local demo credentials. Changing it invalidates printed links. When generating invitations, leave the `SIGNING_KEY` environment variable unset to use the file.

In the Worker settings, add the final custom domain under **Domains & Routes** before printing QR codes.

## Generate signed invitations and QR codes

Run these steps from the project root after deploying the Worker. Use the same `private/secrets.json` as the deployment. If you have set `SIGNING_KEY` in your shell, it overrides the file.

### 1. Prepare the guest list

Save `private/guests.txt` as UTF-8. Each nonempty line creates one link and one RSVP, even if a name appears twice. Put a couple on one line if they should share a response.

```text
Olunia & Štefan
Ján | solo
Martina
Žofia & Tomáš | +1
```

- **Without a +1**, append `| solo`. Ján will see no partner question.
- **With a +1**, use a plain name or append `| +1`. The form defaults to **S partnerom** when the guest accepts.

Only the name before the separator appears on the invitation.

### 2. Generate the signed links

Replace `https://domain.com` with the final HTTPS domain, without a path. Choose a unique batch name using letters, numbers, hyphens or underscores.

```sh
npm run invite -- https://domain.com private/guests.txt first-batch
```

The [generator](scripts/invite.js) creates two local files and refuses to overwrite an existing batch.

| File | Purpose |
| --- | --- |
| `private/first-batch/links.csv` | Guest names and complete signed URLs for your QR code generator |
| `private/first-batch/invitations.sql` | Matching invitation records for the production database |

### 3. Activate the invitations in D1

**Links return 404 until you import their records.** Sign in to the Cloudflare account that owns the Worker. The following commands read the `wedding` database ID from [wrangler.jsonc](wrangler.jsonc) and import the batch once. If you chose a different batch name, update the file path.

```sh
DB_ID=$(node -p 'JSON.parse(require("fs").readFileSync("wrangler.jsonc", "utf8")).d1_databases[0].database_id')
npx cf d1 raw "$DB_ID" --sql "$(cat private/first-batch/invitations.sql)"
```

After a successful import, the links work immediately. No redeployment is needed.

### 4. Print and reprint QR codes

Use the **url** column of `links.csv` exactly as written. Scan a test print and check the guest name and partner options before printing the full batch. Opening a link updates `last_visited_at`.

**Back up the CSV and `private/secrets.json` securely.** For reprints, reuse the original CSV. Generating another batch creates different URLs, and changing the signing key invalidates printed links. To correct a name, edit the existing D1 row. To revoke a link, delete its row.

Keep the CSV, SQL, database exports and logs containing invitation paths private. Git ignores `private/` and `.dev.vars`. The assets build copies only public artwork, fonts, scripts, styles and heart photos to `dist/`. The template is bundled inside the Worker. Photos and other static assets are public to anyone who knows their paths.

## How it works

- The URL path is the 64-character `signed_uuid` primary key. It encodes the 16 UUIDv4 bytes followed by the full 32-byte HMAC-SHA-256 signature in base64url. Invalid links and missing invitations show the same [404 page](worker/404.html).
- The Worker checks the format and verifies the HMAC before any D1 query. Random paths cannot trigger database reads or writes. Repeated requests with a real link can still reach D1. Consider a Cloudflare rate limit if that becomes a concern.
- `last_visited_at` starts as NULL and records the latest GET of a valid invitation as a UTC timestamp. Reloads and automated link previews count as visits. Saving answers leaves the timestamp unchanged.
- A GET renders the guest name and saved answers in HTML. Attendance starts unanswered. After a guest selects Áno, **S partnerom** is the default unless they already chose **Sám**. For solo invitations, the Worker omits the partner question and records accepted invitations as solo. The response disables caching and referrer sharing.
- The form sends a same-origin PUT to the invitation URL 350 ms after the last edit. Writes are serialized per tab. The last saved form wins if two devices edit the same link. A failed save offers a retry. Wait for **Odpoveď uložená** before closing the page.
- Declining clears partner, allergy and song answers in D1. Selecting no allergies clears allergy details. Empty text is stored as NULL.
- View replies in the D1 console without listing private URLs.

```sql
SELECT name, last_visited_at, allows_plus_one, attending, party, allergies, details, song
FROM invitations ORDER BY name;
```

## Artwork and copy

The original Figma artwork and page-specific WOFF subsets are in `assets/`. PP Playground Medium is used for the swash headings, TRJN DaVinci for the invitation and schedule, DaVinci for Balbin for the song field and questions, and Biro Script Plus for the postcard. A guest name that needs letters missing from PP Playground uses locally hosted Great Vibes for the whole name. If the licensed full font becomes available, replace the subset and remove the fallback check in `worker/index.js`. Confirm web embedding rights with the designer.

The WebGL heart and its CSS fallback show one card per photo. Add or remove `img-*.jpg` files in `assets/heart/` to change the selection. The build generates the photo list, fits each photo within 400 × 400 pixels and strips metadata from the public copies. The Worker serves Three.js locally.

Review the draft information, postcard and FAQ copy, venue address and times before printing. The card shows 13:00 while the schedule starts at 14:30 with a ceremony at 15:30.

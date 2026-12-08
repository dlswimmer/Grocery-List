# Grocery List

A fast, phone-first grocery list you can share. Built as an installable web app
(PWA) on Firebase, so changes show up on everyone's phone instantly and the list
keeps working with bad signal in the store.

- **Google sign-in.** No passwords.
- **Several lists, each shareable.** Add someone's Google email in list settings
  and the list appears for them as soon as they sign in.
- **Autocomplete with category and aisle.** It starts from a built-in catalog of
  about 430 common items in 21 store categories, then learns from what you add.
  When you set an item's category or aisle, the list remembers it, so the next
  time you (or anyone sharing the list) type it, the suggestion fills both in.
- **Several stores per list.** Add your stores (Costco, Walmart, King Soopers)
  in list settings and tap the one you're at. Each phone picks its own store,
  aisles are remembered separately for each store, and an item can be marked
  "only at Costco" so it's hidden when you're somewhere else.
- **Built for the store.** Type `2 milk` to get a quantity. Tap a suggestion to
  add it in one tap. Items are grouped by aisle (or by category), and tapping an
  item moves it to "In the cart". Re-adding something that's in the cart moves it
  back.
- **Works offline.** Firestore's offline cache keeps the list on the phone and
  syncs when you're back online.

- **Optional prices.** Give an item a price and it's remembered per store. The
  list shows an estimated total for what's left and what's in the cart.
- **Quick to use.** Swipe an item either way (or tap its circle) to put it in the cart. Tap an item for its details, where you can also delete it (with undo).
  "Usuals" re-add things you buy often in one tap. Check off something whose
  aisle isn't known at your store and the app asks where it was (skippable).
  The screen stays on while you're shopping (a store is picked).
- **Paste a list or a recipe.** Paste several lines (or tap *Paste list*):
  quantities, units and prep words are stripped ("2 cups chopped onions" →
  2 cups Onions), each line is matched to an item you already use, and you
  untick what you have before adding.
- **Names that match.** "avocado", "Avocados" and "AVOCADO" are the same item,
  and close misspellings ("avacado") are suggested.
- **Photo add.** Tap 📷 and snap a shelf tag or product. Claude reads it
  (the `readTag` function, using a Claude key saved under *Photo reading*: your own, or the list owner's) and adds the
  item with a general name ("Tortilla Chips"), the brand in the note, the
  section, the price, and the UPC (or Costco item number). At a store linked
  to King Soopers, a UPC finds the exact product's aisle.
- **Price history.** Every price entered, read from a photo or found at King
  Soopers is kept per store; the item's edit sheet shows how it has changed.
- **Walking order.** For stores without aisle numbers (Costco), tap ⇅ and put
  the sections in the order you walk them. The app also learns each store's
  order on its own from the order you check things off (a trip ends on Clear
  cart or after 2 hours idle), so aisles like King Soopers' 100s wall
  departments land where you actually reach them. A hand-set order wins until
  you tap "Use learned order".
- **Purchase history.** Checking something off records it. *Purchase history*
  shows when you last bought each item and how often, and Usuals puts things
  you're about due to buy first (with a dot). Items show who added them,
  and you get a heads-up when someone else adds something.

- **King Soopers aisles.** In List settings, link a store to a King Soopers
  (or any Kroger) location by ZIP. While you shop there, items without an aisle
  are looked up automatically and remembered.
- **"Heading to the store."** With a store picked, tap *Heading to …? Let the
  others know* and everyone else on the list gets a phone notification, so
  they can add what they need. Turn notifications on per phone in List
  settings → Notifications.

Planned: snapping a shelf tag or product to fill in an item and its price.
Items already have a reserved `barcode` field.

## Firebase setup (one time)

Steps 1 to 6 fit in Firebase's free Spark plan. The King Soopers lookup and
notifications (step 7) need the pay-as-you-go Blaze plan; at two people's use
they stay inside its free monthly allowance.

1. **Create a project** at <https://console.firebase.google.com> (Analytics can be off).
2. **Enable Google sign-in:** Build → Authentication → Get started → Sign-in
   method → Google → Enable → choose a support email → Save.
3. **Create the database:** Build → Firestore Database → Create database →
   *Start in production mode* → pick a location (e.g. `nam5`; it can't be
   changed later).
4. **Register a web app:** Project settings (gear) → General → Your apps → Web
   (`</>`). Check *Also set up Firebase Hosting*. This repo's config for the
   `grocery-list-d23bc` project is already in [`.env.production`](.env.production)
   and [`.firebaserc`](.firebaserc). For a different project, replace those values
   (or override them in `.env.local`). These values identify the project and are
   safe to publish. Access is controlled by the security rules below.
5. **Log the CLI in** (once per computer):

   ```sh
   npx firebase-tools login
   ```

6. **Deploy the app and security rules:**

   ```sh
   npm install
   npm run deploy        # builds, then deploys Hosting + Firestore rules
   ```

   The app is then live at <https://groceries.dlswimmer.com>, a custom domain on
   the project's default Hosting site. [`firebase.json`](firebase.json) deploys
   the same build to both sites (`grocery-list-d23bc` and `dlswimmer`), so
   <https://dlswimmer.web.app> keeps working too. The domain's CNAME in
   Cloudflare must stay *DNS only*, not proxied.
   Sign-in runs on that same domain (`VITE_FIREBASE_AUTH_DOMAIN`), which keeps
   Google sign-in working in Safari. For that, add
   `https://groceries.dlswimmer.com/__/auth/handler` to the *Authorized redirect URIs*
   of the "Web client (auto created by Google Service)" at
   <https://console.cloud.google.com/apis/credentials?project=grocery-list-d23bc>,
   and `groceries.dlswimmer.com` under Authentication → Settings → Authorized domains.
   Open it on each
   phone and use *Add to Home Screen* (Safari share menu on iPhone, ⋮ menu in
   Chrome on Android).

7. **Server features (optional): King Soopers aisles and notifications.**
   - Upgrade the project to **Blaze** (Firebase console, bottom left, *Upgrade*).
     If it hangs, link billing at
     <https://console.cloud.google.com/billing/linkedaccount?project=grocery-list-d23bc>.
   - **Kroger:** create an app at <https://developer.kroger.com> (Products and
     Locations, public). The client ID goes in [`functions/.env`](functions/.env).
     The client secret goes in Secret Manager, never in the repo:

     ```sh
     npx firebase-tools functions:secrets:set KROGER_CLIENT_SECRET
     ```

   - **Notifications:** Project settings → Cloud Messaging → Web Push
     certificates → *Generate key pair*. Put the public key in `.env.production`
     as `VITE_FIREBASE_VAPID_KEY`. (It's public; the private half stays with Google.)
   - Deploy again with `npm run deploy`. That now also deploys the functions.
   - On iPhone, notifications only work after *Add to Home Screen*, opened from
     the Home Screen icon (iOS 16.4 or later).

If you host somewhere other than Firebase Hosting, add that domain under
Authentication → Settings → Authorized domains.

### Inviting the first person (you)

The app is invite only, so once after the first deploy, add yourself in the
Firestore console (Firestore Database → Data → *Start collection*):

- Collection ID: `allowedUsers`
- Document ID: your Google email, all lowercase
- Field: `invitedBy` (string) = `admin`

People added this way are admins. Admins get Your lists → *Admin*: everyone in
the app with general usage (lists, last active, photos read; never list
contents), invite requests to approve or decline, inviting people, and removing
someone (off every list, sign-in turned off, saved key deleted). Anyone else can
ask the admin to invite someone, and a person who signs in without an invite
can ask for themselves; admins get a notification. Each saved Claude key can
read 40 photos a day. To remove
someone, delete their `allowedUsers` document and remove them from your lists.

The admin screen also shows anonymous usage counts (collections `stats`,
`active`, `errors`; written only by Functions): people active per day, how
items get added (suggestion, typed, photo), items checked off and carts
cleared, categories and aisles fixed by hand, photo failures, invites sent,
sign-in method, home-screen vs browser, app version in use, and app error
messages. Nothing about list contents is recorded. Everyone has *Suggestions
or problems?* under Your lists; suggestions go to `feedback` and notify admins.

### Email sign-in (no Google account needed)

People can also sign in with a one-time link emailed to them. Turn it on once
in Firebase → Authentication → Sign-in method → Add new provider →
*Email/Password*, and enable **Email link (passwordless sign-in)**. Invites work
the same way, by email address. On an installed iPhone app, people paste the
link from the email into the sign-in screen.

### Security rules

[`firestore.rules`](firestore.rules) gives access only to signed-in Google
accounts with a verified email that is in a list's `memberEmails`:

- Only members can read a list, its items, or what it has learned.
- **Invite only.** Only emails in the `allowedUsers` collection can start lists
  or use the server features (King Soopers lookup, notifications). Only admins
  (added in the console, `invitedBy: "admin"`) can invite new people.
- Lists can only be shared with people already in the app.
- Saved Claude keys (`userKeys/{uid}`) are write-only; only the server reads them.
- Invited people can create a list, but only with themselves as the only member and owner.
- Any member can rename the list, edit its stores, or share it.
- Only the owner can remove other members or delete the list. Anyone can leave.
- Nobody can change a list's owner.
- A phone can save its own notification token. Nobody can read tokens; only
  the server function does.

These are covered by emulator tests in [`rules-tests/`](rules-tests/rules.test.js)
(`npm run test:rules`, needs Java).

## Automatic deploys

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) lints, tests,
builds and runs `firebase deploy` (app, rules and functions) on every push to
`main`. You can also run it by hand from the Actions tab. It needs a deploy key:

1. Open <https://console.cloud.google.com/iam-admin/serviceaccounts?project=grocery-list-d23bc>
   → *Create service account*, name it `github-deploy`.
2. Give it these roles: **Firebase Admin**, **Cloud Functions Admin**,
   **Service Account User**, **Secret Manager Admin**, **Artifact Registry
   Administrator**, **API Keys Viewer** and **Service Usage Admin** (so it can turn
   on the APIs that functions need). Then click *Done*.
3. Open the new account → *Keys* → *Add key* → *Create new key* → JSON. A file downloads.
4. In GitHub: repo *Settings* → *Secrets and variables* → *Actions* → *New
   repository secret*. Name it `FIREBASE_SERVICE_ACCOUNT` and paste the whole
   JSON file as the value. Then delete the downloaded file.

Until the secret exists, the workflow skips the deploy with a warning. If a
deploy fails with a permission error, the log names the missing role.

## Letting Claude (or a script) read your lists

[`scripts/read-lists.mjs`](scripts/read-lists.mjs) prints every list and its
items as Markdown (or `--json`). Options: `--list <name>`, `--since <ISO time>`
to see only what was added or checked off since then.

It uses a Google Cloud service account with read-only access:

1. Open <https://console.cloud.google.com/iam-admin/serviceaccounts> for your
   Firebase project → **Create service account** (e.g. `claude-reader`) → role
   **Cloud Datastore Viewer** only. That role can read Firestore but not write.
2. Open the account → Keys → Add key → JSON.
3. Provide it as the `FIREBASE_SERVICE_ACCOUNT` environment variable (the whole
   JSON) or point `GOOGLE_APPLICATION_CREDENTIALS` at the file, plus
   `FIREBASE_PROJECT_ID`. Don't commit the key.

```sh
npm run read-lists -- --list groceries
```

## Claude connector (anyone in the app)

Anyone who's in the app can connect their own Claude to their lists and ask it
to, say, put a recipe's ingredients on the list. It's a remote MCP server
(`functions/src/mcp.ts`, function `mcp`) served through Hosting at
`https://groceries.dlswimmer.com/mcp`.

To add it in Claude (claude.ai, desktop or mobile app):

1. **Settings → Connectors → Add custom connector**.
2. Name: `Grocery List`. URL: `https://groceries.dlswimmer.com/mcp`. Leave the
   advanced settings empty. Click **Add**.
3. Click **Connect**. The app opens: sign in as usual and tap **Allow**.
4. In a chat, make sure the connector is on (the tools menu), then ask:
   "add the ingredients for this to my grocery list".

In Claude Code: `claude mcp add --transport http grocery-list https://groceries.dlswimmer.com/mcp`,
then `/mcp` to sign in.

Tools: `list_lists`, `read_list`, `add_items` (recipe-style lines, same parsing
and dedupe as the paste sheet; items show "from <name> via Claude"),
`remove_items`. It only sees lists the person is a member of, and stops
working if they're removed from the app.

How sign-in works: OAuth 2.1 with dynamic client registration (only Claude's
callback and loopback addresses are accepted) and PKCE. `/oauth/authorize`
sends the person to `/connect` in the app, which calls `mcpConsent` after they
tap Allow. Codes and tokens are random strings stored hashed in Firestore
(`mcpAuth`, `mcpClients`, `mcpTokens`; no client access in the rules). Access
tokens last an hour; refresh tokens 180 days and rotate. Optional: add a
Firestore TTL policy on `expiresAt` for `mcpTokens` and `mcpAuth` to clean up
old ones.

## Letting Claude add items

[`scripts/add-items.mjs`](scripts/add-items.mjs) adds items the same way the
app's paste/recipe sheet does: each line is read like a recipe line ("2 cups
chopped onions" → 2 cups Onions), matched to what the list already knows, and
skipped if it's already on the list (moved back if it's in the cart). Items
show in the app as "from Claude". It only writes to lists whose owner is an
app admin.

```sh
npm run add-items -- "2 cups chopped onions" "1 lb ground beef" cilantro
npm run add-items -- --dry-run milk eggs        # show what would happen
echo "eggs, butter" | npm run add-items -- --stdin
```

Options: `--list <name or id>` (only needed if more than one list fits),
`--store <name>` (mark items "only at"), `--note <text>`, `--json`.

It needs write access. Either give the `claude-reader` account from the
section above the extra role **Cloud Datastore User** (IAM → edit the account →
Add another role), or create a separate account with that role and provide its
key as `FIREBASE_WRITER_SERVICE_ACCOUNT`.

## Try the UI without Firebase

```sh
npm run build:demo   # → dist-demo/index.html, one self-contained file
```

The demo build swaps the Firebase layer for an in-browser store with sample
data (see `src/demo/` and `vite.demo.config.ts`). There's no sign-in or
syncing, and changes are saved only in that browser.

## Development

```sh
npm install
npm run dev          # needs .env.local with real Firebase config
```

Or run fully locally against the Firebase emulators, with no Firebase project:

```sh
npm --prefix rules-tests install   # once; installs the Firebase CLI
npm run emulators                  # in one terminal (needs Java)
VITE_USE_EMULATORS=true npm run dev
```

In emulator mode, sign-in uses the Auth emulator's fake Google accounts.

Checks:

```sh
npm test             # unit tests (autocomplete, parsing, grouping)
npm run test:rules   # security rules against the Firestore emulator
npm run lint
npm run build
```

## Data model

```
allowedUsers/{email}                       ← invite list: invitedBy, invitedAt
lists/{listId}
  name, stores[], walkOrder{ <store>: [category…] }, walkLearned{ <store>: { <section>: 0–1 } }, ownerId, memberEmails[], createdAt
lists/{listId}/items/{itemId}
  name, category, store ("" = any), aisle, quantity, note, price, checked, checkedAt,
  addedBy, addedByName, createdAt, barcode (reserved)
lists/{listId}/catalog/{itemKey}          ← what this list has learned
  name, category, store, aisles{ <store>: aisle }, prices{ <store>: price },
  boughtAt[], lastBoughtStore, useCount, lastUsed, barcode (reserved)
pushTokens/{fcmToken}                     ← one per phone with notifications on
  uid, email, updatedAt
```

`lists/{listId}.kroger{ <store>: { locationId, name } }` links a store to a Kroger location.

## Code map

- `src/data/catalog.ts`: the built-in item catalog. `src/data/categories.ts`: categories in store-walk order.
- `src/lib/suggest.ts`: autocomplete ranking and category guessing.
- `src/lib/db.ts`: all Firestore reads and writes.
- `src/lib/server.ts`, `src/lib/push.ts`: calls to the server functions, notifications.
- `functions/src/`: Firebase Functions (`kroger.ts` for the Kroger API, `push.ts` for notifications).
- `src/components/`: UI (add bar, item rows, edit sheet, list menu and settings).

## License

MIT, including the built-in item catalog. See [LICENSE](LICENSE).

## Versions and "What's new"

`src/data/changelog.ts` lists each version's changes in plain words, newest
first. The app shows the version and notes under Your lists → *What's new*,
and a one-time banner on each phone after it updates. When a change people will
notice ships, add a line to the newest entry or start the next version.

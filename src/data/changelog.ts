/**
 * What changed in each version, newest first. Shown under Your lists →
 * "What's new", and once on each phone after it updates.
 *
 * When a change people will notice ships, add a line to the newest entry, or
 * start a new entry with the next version number. Plain words: this is for
 * the people using the app.
 */
export interface Release {
  version: string
  date: string // YYYY-MM-DD
  notes: string[]
}

export const CHANGELOG: Release[] = [
  {
    version: '1.18',
    date: '2026-12-22',
    notes: [
      "With weak signal in a store, the app opens to your list in a few seconds instead of sitting on a blank screen. Anything you add or check off syncs once the signal comes back.",
    ],
  },
  {
    version: '1.17',
    date: '2026-12-15',
    notes: [
      'A cleaner main screen: Usuals, Pantry, Recipes, Purchase history, Spending and List settings now live in the ☰ menu at the top right.',
      'A red number on ☰ means something in the pantry should be used soon.',
    ],
  },
  {
    version: '1.16',
    date: '2026-12-15',
    notes: [
      'New ⭐ Usuals button (next to Recipes): see everything you usually buy, how often, when you last got it, and the aisle, and add things in one tap.',
      'The quick-add usuals now get their own row, with "See all" at the end.',
    ],
  },
  {
    version: '1.15',
    date: '2026-12-15',
    notes: [
      'New 🏠 Pantry (next to Recipes): keep track of what\'s at home and when it goes bad. Use-by dates are filled in with a good guess (milk a week, chicken 2 days) and you can change them.',
      'Things about to expire show up at the top of the list under "Use soon".',
      'After you clear the cart, put what you bought away in one tap.',
      'Suggestions skip things you already have at home, and adding something you have tells you so.',
      'King Soopers produce shows as one aisle (105) instead of some items saying "Produce".',
      'King Soopers lookups pick the plain item: Potatoes no longer come back as Sweet Potato.',
    ],
  },
  {
    version: '1.14',
    date: '2026-12-15',
    notes: [
      'Things like Hershey kisses or Doritos that landed in "Other" now move to the right section once King Soopers finds them.',
      'Recipes keep "diced tomatoes" and other canned goods in Canned & Jarred instead of Produce.',
      'Opening the list at King Soopers no longer re-checks aisles it already knows.',
    ],
  },
  {
    version: '1.13',
    date: '2026-12-08',
    notes: [
      'Use Claude? Add the Grocery List connector in Claude (Settings → Connectors → Add custom connector, URL groceries.dlswimmer.com/mcp), sign in here, and ask it to add things to your list.',
    ],
  },
  {
    version: '1.12',
    date: '2026-12-08',
    notes: [
      'Ask Claude to put a recipe on the list and the items show up here, marked "from Claude", with their sections filled in.',
    ],
  },
  {
    version: '1.11',
    date: '2026-12-06',
    notes: [
      'Tap 🎤 and say what you need, like "milk, eggs and bread". Each one is added with its section filled in. Typing "milk, eggs, bread" works too.',
      "Each item learns its own spot in each store from the order you check things off, so two things in the same section can sit in different places. To move one yourself, tap ⇅ → Items on the list.",
      'No signal in the store? Keep adding and checking things off. The app says when you\'re offline and syncs once you\'re back.',
      'When someone sharing your list is shopping, the top of the list shows who\'s shopping and where, so you know to add last-minute things.',
    ],
  },
  {
    version: '1.10',
    date: '2026-12-06',
    notes: [
      'Recipes: tap 🍳 Recipes, paste a link to a recipe (or its ingredients), untick what you already have, and the rest goes on the list in the right aisles. Saved recipes can be added again in one tap.',
      'You can also paste a recipe link straight into the add box.',
      '"Running low?" suggests things you usually buy about now, like milk every week. Nothing is added unless you tap + Add, and ✕ hides one until next time.',
    ],
  },
  {
    version: '1.9',
    date: '2026-12-02',
    notes: [
      'If you scan a tag from an item and the tag is for something else (Penne on "Rotini"), the app asks whether you got that instead, and only saves the barcode if you did.',
      "Odd aisle numbers from King Soopers (like 353 for apples) aren't shown any more.",
    ],
  },
  {
    version: '1.8',
    date: '2026-12-02',
    notes: [
      'Purchase history can show the things you buy most at the top: tap "Most bought".',
      'Add several things from purchase history in a row. It stays open, and shows what\'s already on the list.',
    ],
  },
  {
    version: '1.7',
    date: '2026-12-02',
    notes: [
      'A shelf-tag photo now picks the closest item on your list, so "Granny Smith Apples" wins over plain "Apples", and a different kind of apple never matches.',
      'Open an item and tap 📷 "Scan the tag and get it" to save its price and barcode and put it in your cart in one step.',
      'Suggestions you added yourselves are marked "yours".',
      'List settings has "Copy today\'s trip log" to look back on a shopping trip.',
      "You can see the app's version and what changed here.",
    ],
  },
  {
    version: '1.6',
    date: '2026-12-02',
    notes: [
      'About 2,400 more built-in items for suggestions.',
      'Scan a receipt to save what you paid and see your spending.',
    ],
  },
  {
    version: '1.5',
    date: '2026-12-02',
    notes: [
      'A simpler start for new people, and friendlier invites that work without a Google account.',
      'Send ideas or problems from Your lists → "Suggestions or problems?".',
      'Step-by-step help for setting up photo reading.',
    ],
  },
  {
    version: '1.4',
    date: '2026-12-02',
    notes: [
      'Sign in with an emailed link if you don\'t use Google.',
      'Photo reading uses a Claude key saved in the app.',
      'Ask for someone to be invited, and a welcome guide on first use.',
    ],
  },
  {
    version: '1.3',
    date: '2026-12-01',
    notes: ['The app moved to groceries.dlswimmer.com.', 'Send an invite with install steps from a list\'s settings.'],
  },
  {
    version: '1.2',
    date: '2026-12-01',
    notes: [
      'The list learns the order you walk each store.',
      'Snap a shelf tag with 📷 to add the item with its price and barcode, and see price changes over time.',
    ],
  },
  {
    version: '1.1',
    date: '2026-12-01',
    notes: ['King Soopers aisles are looked up for you.', 'Tell everyone on the list when you\'re heading to the store.'],
  },
  {
    version: '1.0',
    date: '2026-11-30',
    notes: ['Shared grocery lists that sync instantly, with suggestions and aisles remembered for each store.'],
  },
]

export const VERSION = CHANGELOG[0].version

/** Compare "1.10" and "1.9" as numbers. */
export function newer(a: string, b: string) {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  }
  return false
}

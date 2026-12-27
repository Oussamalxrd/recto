# Recto: notes for Claude Code

EPUB reader. One vanilla ES-module web app (`web/`) runs in an Android WebView (`android/`, Java) and in a browser. No framework, no bundler, no server. README.md has the file map, the release steps and the Google setup; this file has what is easy to get wrong.

## Commands (Windows)

    node --test tests/*.mjs                                  # merge rules; must pass before every commit
    npx serve web                                            # the browser version
    cd android && gradlew.bat :app:assembleDebug             # debug APK of the real Recto
    adb install -r %LOCALAPPDATA%\recto-build\app\outputs\apk\debug\Recto-<version>-debug.apk
    cd android && gradlew.bat :app:assembleTrial             # Recto Test, com.oussama.recto.test, inspect with chrome://inspect
    node tools/pretend-drive.mjs                             # the pretend Google Drive and GitHub for Recto Test
    node tools/browser.mjs                                   # how many test browsers are running; 0 after every run
    node tools/release.cjs --dry                             # signed APK, publishes nothing
    node tools/release.cjs                                   # builds, pushes and publishes a release

On Windows Gradle writes to `%LOCALAPPDATA%\recto-build`, never into the project: Google Drive mirrors that folder and marks new folders read-only, which stops a build half-way. `android/app/build` is from before and not used any more.

Debug and release builds share one signing key, so either installs over the other and the books stay.

## Rules

- `android/recto.jks` and `android/keystore.properties` are never committed, printed or uploaded. Lost key = no more updates for installed phones.
- The version lives in `web/js/version.js` only. Every release needs its own section in CHANGELOG.md: the app shows it to the reader.
- A push does not reach phones. A GitHub release does. Publish one only when asked to.
- Readers' libraries come first: any change to `library.json` must open a library written by the previous version with nothing lost. Test that.
- Never add a clean-up at app start that deletes files without a library entry.
- Work directly on main, no extra branches.
- The owner is "Oussama" or "Oussamalxrd" in everything public: files, commits, releases, pages, pictures. Never the last name, never the real mail address, and neither is written down here.
- Recto is under AGPL-3.0-only since 1.4.1, before that it was MIT. LICENSE is the official text and nothing else, or GitHub doesn't recognise it; what we add to it (name and icons reserved, Google's sign-in libraries allowed) stands in README.md.
- Every new source file (.js, .mjs, .cjs, .java, .css, .py) begins with this line as a comment: `Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only`. Not the generated `icons.js` and `fontdata.js`.
- Only code whose licence fits AGPL-3.0 may be added: MIT, BSD and Apache-2.0 do. It gets its place in `web/licenses.txt`.
- Commits are signed "Oussama" with the private GitHub address (`<id>+Oussamalxrd@users.noreply.github.com`), set with `git config --local`; a new clone needs it again. The line "Co-Authored-By: Claude" stays at the end.
- The look follows the iPhone's books app, but no Apple name, icon, font, text or asset goes in.
- Match the code that is there: small modules, `h()` from `ui.js` for elements, comments only for the why.

## Testing in a browser

- Tests of the look and of touch start their browser with `tools/browser.mjs`, never with a launcher of their own; its head says how. The test scripts themselves and their pictures stay out of the project.
- Two browsers at once at most, which it sees to, and none while Gradle runs: overload makes tests fail that are fine.

## Testing on a phone

- Automatic tests on the phone run only in Recto Test.
- In the real Recto, only install the new version and open it. Never tap, type or change data there by adb or DevTools.
- Test sync and deleting only with the pretend Drive, updates only with the pretend GitHub.

Recto Test (build type `trial`) is an app of its own next to Recto, with its own data. It never asks Google or GitHub: it only talks to the address in `files/test-server` inside its storage, and only if that is `http://127.0.0.1:<port>`. The head of `tools/pretend-drive.mjs` says how to connect it. No other build reads that file.

## Easy to get wrong

**Brightness.** Never set a brightness on the window. It locks the phone's own slider ("controlled by Recto"). Recto writes the system setting, and only dims the page without that permission.

**Network.** The WebView has none (`setBlockNetworkLoads(true)`), and books must not get any: their frames have no scripts and inherit the page's security policy. On Android only Java classes go online: `Updater.java` (GitHub), `Drive.java` (Google), `Photo.java` (Google's photos, never with the Drive key). A new source gets its own Java class with a fixed list of hosts, checked again after every redirect. In the browser, a new host must be added to the policy in `web/index.html`: under `connect-src`, never `img-src`, which would let a book load pictures from there.

**Bridge.** `@JavascriptInterface` methods run on a background thread: post to `main` for anything visual. Long work answers later through a `recto.*` call. The release build is shrunk by R8, so try the release APK too.

**Dates for sync.** Just change `db` and call `save()`. `store.js` compares with the last state and dates what changed (`sync/state.js`). For changes that are not the reader's own, use `quietly()`; for another device's file, `combine()`. Writing stamps by hand breaks merging.

**Screen rate.** Android's web view gives `requestAnimationFrame` 60 pictures a second on every screen, whatever the app asks for. Only what the browser moves by itself (`animate()` or CSS, transform and opacity) runs at the screen's own rate, which `askForRate()` in `RectoActivity.java` asks for. No fixed rates, no phone names.

**A page that slides.** It is a card with a picture of the page (`slide.js`): under the finger a script puts it in its place, let go it gets its whole way at once and the browser moves it. Where it is on the way is worked out from the time (`card.x`, `card.speed`), never read from the screen. A finger may catch it, and a quick second swipe the same way means the next page: both are in `#bindPaged()`. The curl is drawn picture by picture in WebGL and stays at 60 a second. A soft shadow round the whole card costs the phone frames: only a strip of it is drawn (`.slip-edge`), in a layer of its own. Measure with `dumpsys gfxinfo` after a change there.

**Both directions of a page turn** are worked out in `motion.js` and nowhere else, and `tests/turning.test.mjs` compares them: time to rest, the last pixels, the length of a swipe. A page that comes back aims a little past its place, because a spring that ends in it creeps over the last pixels, and it starts no faster than it can brake. In Curl the finger holds the free edge of the page that leaves, but the roll of the one that comes back: its free edge is beyond the spine for half the way, and tied to the finger it rushes in.

**Vibration.** Everything goes through `haptic()` in `vibration.js`; `RectoActivity.java` finds out what the motor can do and picks the effect. Every level is a measured strength: change one, and measure it again with the motion sensor. `EFFECT_HEAVY_CLICK` swallows the next one when they come quickly, so the wheel doesn't use it.

**Notifications.** One only, when the goal is reached (`GoalNote.java`). Its channel has default importance without sound: higher brings a banner over the page, lower hides it among the silent ones. Android fixes that when the channel is first made, so a change needs a new channel id. The permission is asked for by the switch in Settings and nowhere else.

**The widget.** `widget.js` says what is on it, `Widget.java` draws it from its own small file (`files/widget/`) and never opens the library. A launcher ignores the app's fonts, so the title is a picture, coloured over there by `widget_ink`; anything it shows needs values for light and dark in the resources. Measure lines, never assume their height: Arabic ones are taller. The minutes carry their day; one alarm after midnight, without a permission, sets the ring back. No widget: no alarm, nothing drawn. `res/font/recto_display.ttf` comes from `tools/widget-font.py`. Its background, Pure or Soft, is set by resource name and never as a colour or picture, or it would not follow the dark by itself. The grain of Soft (`tools/widget-grain.mjs`) is one tile in `nodpi`, and `widget_card_soft.xml` keeps it out of the corners: up to Android 11 nothing cuts them.

**Colour.** The reader chooses it (`colour.js`, kept on this device). Outside the book no colour is written in place: `--goal` for arc, check and days, `--link` for text and icons to tap, `--solid` under white text, `--badge`, `--sum`. Every one of the five needs all its values at the top of `app.css`, text at least 4.5 : 1. In the book, and on what opens from it, `--blue` stays.

**The daily goal.** Past days count with the goal they had: ask `goalOn(db, day)`, never `db.goals.daily`, which is only today's. `db.aims` keeps the record; 1.3 doesn't know it.

**When a book was finished.** `b.finished` stays one number, because 1.3 reads it too: a moment, `midYear(year)` for only the year, or 1 for no date. Ask `yearOf(b)`, never `new Date(b.finished)`.

**Drawn covers.** Recto draws one for a book that has none, with its title and author on it. `drawnAs` says which words are on it; after a new name or news from sync, `renewCovers()` draws it again. A cover that is a vector drawing is always made 480 wide, whatever size it claims; `sharp` on a book says that its cover was looked at for that, on this device only.

**Arabic books.** `b.rtl` is what the file says: written when a book is added, downloaded or opened, and synced without a date, because every device reads the same file. Until then ask `spineRight(b)`, which guesses from language and title; never store the guess. A title or name on the screen gets `dir="auto"` and stays on the left of its row; inside a sentence it goes through `quote()`.

**Select.** `select.js` dresses the shelf that is there instead of drawing it again, and animates only covers on the screen (`.near`). Whatever draws the Library anew must call `dress()`, as `drawLibrary()` does.

**Deleting.** Only through `deleteBooks()` in `delete.js`: records first, then the library is written, then the files go.

**Sharing.** `Shared.java` lends one file at a random address for an hour. Never make the provider exported, and never let it answer for a path.

**Manual order.** `db.order` for the library, `order` in a collection, dated by `stamp()`; the later one wins as a whole. Books that aren't in it stand in front, so adding a book must not write a new order. While a book is in the hand, `drawLibrary()` waits (`busy()` in `carry.js`): a redraw would take it from the finger.

**Order of the collections.** `db.lists`, dated by `stamp()` like `db.order`. Never read `db.collections` for the screen: ask `inOrder(db)`. Sync writes them sorted by id, so their place in the array means nothing. Ones that aren't in the order come last, the newest at the end, so making or deleting one must not write it.

**A page that grows out of its button.** `sheet({ grow })`. It moves by transform and opacity only. `back()` on what `sheet()` returns takes one step back, as from editing, before the page closes.

**Fonts by language.** `lettersOf(b)` in `direction.js` says what letters a book needs, `fontsFor()` in `style.js` which fonts have them, `fontOf()` which one it gets. Never read `custom.font` for a page: the choice for Arabic books is `custom.arabic`, null until the reader makes one, because 1.3 would stumble over a font it doesn't have. `facesOf()` gives a chapter only the fonts it needs, and Arabic ones to Arabic books alone. "Original" falls back to Noto Naskh Arabic there (`--rff`).

**Reading themes.** `THEMES` in `style.js`. An id never changes: 1.3 shows Original for one it doesn't know and keeps the choice. The grey and the link colour are worked out so that they reach 4.5 : 1 on every page (`readable()`); `tests/themes.test.mjs` checks all of them.

**Highlights.** Their colours are in `highlights.js`, five for each theme and look; a new theme needs its own, or `tests/themes.test.mjs` fails. The words on one get a brighter or darker colour where they would stay below 4.5 : 1 (`style.marks[id].ink`), through `::highlight()`, so the book's text is never wrapped or changed. Calm dark can't reach it even with white, which is what it gets. A highlight is drawn in three places, the page, its twin and the text painter (both in `snapshot.js`): change all three, or it jumps when a page turns. The sign of a note lies in a layer of its own above the text (`view.pins`).

**The lists of bookmarks and highlights** (`contents.js`). A mark may have no date, a chapter the book doesn't have, or words that aren't at their place any more: it is listed all the same, with what is known. `keyOf()` in `sync/state.js` says what a mark is known by, and `removeMarks()` in `reader.js` is the only way to delete one or many. The sentence round a highlight is read from the book when its row comes near the screen, never kept in `library.json`; `passage()` answers null if the words aren't there. Rows off the screen aren't laid out (`content-visibility`), so their heights are guesses: `centre()` scrolls more than once, and `innerText` of such a row is empty.

**Recent searches** are in `searches.json`, never in `library.json`: not synced, not in the phone's backup, not taken along to a new phone. `RectoActivity.java` only reads and writes files it knows by name.

**Direction of a passage** is `mostlyRight()`, not `dir="auto"`: an Arabic sentence may begin with a Latin name.

**The keyboard.** `--kb` is its height and `.typing` on the page says that it is there; on a low screen Search and Note then go without their title or quote. Try both sideways.

**Jumping in Scroll mode.** `goTo()` in `flow.js` first loads enough round the new place, not round the one on the screen: on too short a page the browser stops early, and the reader is somewhere else.

**The place in a book.** Pages start elsewhere on every screen, so opening a book must not write a new place (`#land()` in `reader.js`). The page number in `pos.k` counts only for the layout in `pos.key`; for every other the word does (`pos.o`). Without it, the place creeps back on every device change. The same after a new theme, font or size: ask `#here()`, never `stage.offset()`, for the place to keep. In Scroll mode measure in the layout (`offsetTop`), not on the screen: while a book opens, everything there is smaller.

**A change of theme or layout.** Set `prefs`, `save()`, call `restyle()`: it finds out by itself whether pages, colours or the way of turning have changed. It hides the text, fades the colours and brings the text back (`blink.js`, all times at its top); text size and window go without. `#lay()` does one change after the other, and only the last of several. The page's colour fades by a layer of its own (`.veil`), so it runs on while pages are laid out; controls and panel fade because their colours are registered with `@property`: a new one needs that and its name in `.blinking`.

**Glass over the page.** `.chrome .glass` is made of `--paper` and `--lift`, so it takes the colour of every theme and fades with the blink. Text on it is `--soft`, not `--muted`: glass is lighter than a dark page (`tests/themes.test.mjs`). The parts fade one by one, never in a parent with an opacity, or the blur is gone meanwhile. Hidden controls are `visibility: hidden`, so the blur costs nothing while text scrolls or a page turns.

**Menus and panels over the page.** Only the menu, the Themes panel and what opens from it have the page's colour (`cls: 'paper'`, `.sheet.themes`); the menu on selected text, Contents, Search and Note stay neutral. `#paint()` gives `--paper` and `--soft` to `#layers` for them. How dark the page gets behind the panel goes by light or dark mode (`style.night`), not by `style.dark`: Quiet has a dark page in both.

**Customise** writes a theme down only if something in it is different from before, or every tick would leave a star. `justify: null` means "as the book has it" and must stay null until the reader touches the switch.

**Line Guide** is one class for both ways (`LineGuide` in `reader.js`). In Scroll the lens stands and the text settles at `scrollend`; `makeRoom()` in `flow.js` adds room at both ends of the book so that the first and last line reach it, and `atEnd` leaves that room out. `word()` and `seat()` keep the word in the lens through every change of font, size, window and page turn.

**Low screens.** Under 500 high (`LOW` in `engine/metrics.js`), as a phone on its side, a page mode shows one wide page with less room above and below. "Two Pages in Landscape" has two values, `columns` and `columnsLow`: an old setting has only the first, so nothing brings the pair back there. The gap between two pages is narrower than both margins together, so a pair of pages is `m.step` from the next, not `m.W`. Title and page number stand at `m.head` and `m.foot`, for the controls `--head` and `--foot`. The margin keeps clear of a camera at either side, the same on both, or the text jumps when the phone is turned round. Half of the camera's strip goes on top, so that the round buttons, which the camera pushes inwards, stand beside the text.

**The margin.** 10 % is the default since 1.4, 7.5 % was it before, and 1.3 wrote that down also for those who never touched it. Ask `customOf(prefs, theme)`, never `prefs.custom[id]`.

**The phone's clock** goes with the page: `bars()` in `reader.js`, in a blink half-way through the fade.

**Too old to start.** `start.js` runs before the modules and says that a newer web view or browser is needed. Plain old JavaScript and inline styles only (`tests/start.test.mjs`), because nothing else works there. It answers to a failure, never to a time, or a slow phone would see it. Up to `globalThis.recto` in `app.js` a file that isn't understood is reason enough; after it `RECTO_FAILED()` also asks `old()`, because a start can fail over a damaged library too. Code that needs something newer to start: add it to `old()`.

**Class names.** There is one stylesheet, so a short name such as `line` or `hl` styles every element that has it, in the book too. Search `app.css` before using a new one.

**Book frames.** Moving an iframe in the DOM reloads it. Chapters are laid out where they stay.

**Swiping back.** Android hands the page the first touch of the gesture and takes it away again, so a menu that closes at a touch beside it is closed before `back()` comes. `steppedBack()` in `ui.js` knows; without it the page behind closes too. The back key doesn't show this: test with a swipe from the edge.

**Dialogs.** `dialog()` answers first and closes afterwards, because closing counts as "no answer".

**Picture and name.** They are in `me.json` (`me.js`), not in `library.json`: never synced, and not in the phone's backup. Only the finished square is kept, never the original. A picture chosen on Android is opened by `Photo.java`, because the web view doesn't know HEIC. Google's photo is looked for once a day, after a run has read the Drive: two requests that both need a new key get in each other's way.

**Updates.** `Updater.java` writes down what it found, so the card and the red dot are there at every start and not only after a look at GitHub. Later is `db.later`, for one version and 3 days. The card is changed in place while it downloads: built anew for every percent, it would take the button from under a finger.

**What's New.** The rows are in `news.js`, four at most, and a small fix gets none. `db.seen` is the version that ran last; `found` in `store.js` says whether there was a library at the start, and has to be asked before the starter book is added. The page waits until Home shows with nothing over it (`tellNews()` in `app.js`), and doesn't count as seen if a book opens over it. Raise the version only for the release: a build that calls itself 1.4 before is never offered the real one.

**Recto's icon.** There are two, "Page" and "Ribbon". Each is drawn twice: `web/icon*.svg` for the pages, through `appIcon()` in `appicon.js` and nothing else, and `res/drawable` for the launcher. Change both; `tests/icons.test.mjs` compares the paths. The activity is `RectoActivity`; what the launcher shows are two `activity-alias` entries, exactly one of them on. "Page" is called `.MainActivity`, as the activity was up to 1.3: icons on Home Screens point to that name, so neither entry may ever be renamed, or get more than the launcher's filter. Everything else names `RectoActivity`, never an entry, which may be off: intents, tests, `adb shell am start -n com.oussama.recto.test/com.oussama.recto.RectoActivity`. `AppIcon.java` changes them when the reader leaves (`onStop`), and goes back to Page if none or both are on. Android remembers the choice; it is not in `library.json`. Seen on One UI: the icon changes in its place on the Home Screen, and when "Page" is switched off Android closes the app and takes it out of the recent apps, once.

**Google sign-in.** Google refuses sign-in inside a WebView, so Android uses `AuthorizationClient` in `Drive.java`. `web/js/config.js` switches the feature on. Scope is `drive.file` only.

## State

- 1.3: reader, library, brightness, updates from GitHub, Google sign-in and sync. Sync is tested against the real Google Drive between a Galaxy S26 and a browser on GitHub Pages. In a browser the sign-in lasts an hour, then Home asks again.
- 1.4, published on 26 December 2026 and the version that is out: new Home, Library and Account, colours, Arabic books, the widget, the update card, "What's New", the choice of the app icon, and the new Reading screen: the blink, nine themes, the highlight colours, the slide, the controls, the menu, Line Guide, the Themes panel, Customise, Contents, Search, Note and the Arabic fonts. Too old a web view or browser gets a message (`start.js`); that was tried with starts broken on purpose, never on a phone with Android 10.
- Next: 1.5 with PDF and MOBI. After that a layout for tablets. Later: free books online. AZW3, FB2, CBZ and TXT are not wanted now.

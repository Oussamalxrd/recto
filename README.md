# Recto

Recto is a free app for reading your own EPUB books, on an Android phone or in the browser.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/recto-dark.webp">
  <img src="docs/screenshots/recto-light.webp" alt="Three screens of Recto: Home with the books being read, a page of Pride and Prejudice with two highlights, and the Library with its covers" width="100%">
</picture>

**[Get the Android app](https://github.com/Oussamalxrd/recto/releases/latest)** · **[Read in the browser](https://oussamalxrd.github.io/recto/web/)**

There are no ads, and you don’t need an account. Your books stay on your device. If you want them on several, you can sign in with Google and keep them in your own Google Drive.

## What it can do

### Reading

Nine themes, from white to quiet, warm or coloured pages, each for light and dark. You choose the font, the size, the spacing and the margins.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/reading-dark.webp">
  <img src="docs/screenshots/reading-light.webp" alt="The same page of Sherlock Holmes in light and in dark, and the panel with the nine themes, among them Rose, Sage and Sky" width="100%">
</picture>

### Turning pages

Pages curl under your finger like paper. They can also slide, fade or scroll. Turn the phone on its side for one wide page, or for two.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/turning-dark.webp">
  <img src="docs/screenshots/turning-light.webp" alt="A page of Alice’s Adventures in Wonderland, half-way through turning, and a wide page of Pride and Prejudice on a phone lying on its side" width="100%">
</picture>

### Highlights and notes

Mark a passage in one of five colours and write down what you think. All of them are in one list, in their sentence, and you can search the whole book.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/highlights-dark.webp">
  <img src="docs/screenshots/highlights-light.webp" alt="A page with a yellow and a blue highlight, and the list of all highlights in the book with their notes" width="100%">
</picture>

### Reading goals

Set a number of minutes for each day and a number of books for the year. Days in a row add up to a streak. If you don’t want goals, switch them off.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/goals-dark.webp">
  <img src="docs/screenshots/goals-light.webp" alt="Today’s reading, 17 of 20 minutes, with the days of the week below it, and a reading streak of 6 days" width="100%">
</picture>

### Widget

On Android, the book you’re reading and today’s goal are on your Home Screen, in three sizes. The background is plain (Pure, left) or like paper (Soft, right).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/widget-dark.webp">
  <img src="docs/screenshots/widget-light.webp" alt="The widget in three sizes, on the left with the Pure background and on the right with Soft" width="100%">
</picture>

### Arabic books

Arabic and Hebrew books open from the right, and their pages turn that way too. For Arabic there are two fonts of their own.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/arabic-dark.webp">
  <img src="docs/screenshots/arabic-light.webp" alt="A page of the Arabic classic Kalila wa-Dimna, in light and in dark" width="100%">
</picture>

## Before you start

- **Android app:** open the link above on your phone, download `Recto-<version>.apk` and open it. Android asks once whether your browser may install apps. It needs Android 10 or later and an up-to-date Android System WebView. New versions show up on Home.
- **Browser:** use a current version of Chrome, Edge or another browser based on Chromium. Firefox and Safari haven’t been tested.
- **Tested on:** one phone, a Samsung Galaxy S26. Other phones should work, but I haven’t tried any. If something is wrong on yours, please [tell me](https://github.com/Oussamalxrd/recto/issues).
- **Books:** add them with the + in the Library. On Android you can also open or share an EPUB file with Recto. Copy-protected (DRM) books can’t be opened.

<sub>The books in the pictures are free: English ones by [Standard Ebooks](https://standardebooks.org), and كليلة ودمنة with its text from [Arabic Wikisource](https://ar.wikisource.org/wiki/كليلة_ودمنة).</sub>

---

# For developers

One web codebase without a framework, shipped as an Android app and as a page for Chromium browsers. The look follows the books app on an iPhone, but Recto has its own name, icon, fonts and icon set. Nothing in it comes from Apple.

Page turns look best with Android System WebView 157 or newer; older versions use a built-in text painter for the turning page instead. Books are copied into the app, and the app looks for new releases by itself.

## Build

Open `android/` in Android Studio, or:

    cd android
    ./gradlew :app:assembleDebug      # gradlew.bat on Windows; adds chrome://inspect

Needs a JDK (17+) and the Android SDK with `platforms;android-36`. The APK is in `android/app/build/outputs/apk/`, on Windows in `%LOCALAPPDATA%\recto-build\app\outputs\apk\`. To run it in a browser, serve `web/` from any static server (`npx serve web`); `node tools/serve.mjs` also has the dictionaries for Look Up. `node tools/artifact.cjs` writes `dist/`, the version published on claude.ai.

## Release

Android only installs an update that is signed with the same key, so releases are built where the key is. It is not in this repository. Put `recto.jks` into `android/`, with a `keystore.properties` beside it:

    storeFile=recto.jks
    storePassword=…
    keyAlias=recto
    keyPassword=…

Then raise the version in `web/js/version.js` (the only place), add a section to `CHANGELOG.md` (a first line of 30 characters or fewer also stands on the card on Home), for a bigger version an entry in `web/js/news.js`, commit, and run

    node tools/release.cjs

It builds, signs, pushes and publishes the release. Phones offer it when Recto is started, if GitHub was last asked more than 5 minutes ago, or when the reader comes back to it after more than an hour. Account > Updates asks at once. In the background Recto looks about every hour, less often if Android saves battery, and tells of it with a notification.

A fork needs its own name and icon, its own key, its own package name in `android/app/build.gradle.kts`, and its own repository in `Updater.java`.

## Google sign-in and sync

Books, places, highlights, collections and goals can sync through a `Recto` folder in the reader's own Google Drive. There is no server. Recto asks for the `drive.file` permission only, so it sees nothing but the files it made itself.

It needs one free Google Cloud project, set up once:

1. [Create a project](https://console.cloud.google.com/projectcreate) and enable the **Google Drive API**.
2. **Google Auth Platform**: app name `Recto`, audience *External*, add the scope `https://www.googleapis.com/auth/drive.file`, then **Publish app**. Google only allows that with a public home page and privacy policy, here `index.html` and `privacy.html` on GitHub Pages. While it is in *Testing*, everyone is signed out after a week.
3. **Clients > Create client > Android**: package `com.oussama.recto`, SHA-1 of the signing key (`keytool -list -v -keystore recto.jks`). Nothing goes into the code; set `googleAndroid: true` in `web/js/config.js`.
4. **Clients > Create client > Web application**: JavaScript origin is where `web/` is served, for example `https://oussamalxrd.github.io`. Put the client ID into `googleWebClient`.

Both clients must be in the same project, or the phone and the browser do not see each other's files.

The browser version is `web/` as it is. With GitHub Pages switched on for `main` and `/ (root)`, it is at `https://oussamalxrd.github.io/recto/web/`.

How it works: every device writes one file and reads the others', so nothing is overwritten. Each piece of data carries the time it last changed and the later one wins; deletions are kept as dated notes. `web/js/sync/state.js` is the whole of it and has tests: `node --test tests/*.mjs`.

## Layout

| Path | What it does |
| --- | --- |
| `web/js/epub/` | ZIP reader, EPUB parser, style clean-up, picture sizes |
| `web/js/engine/section.js` | one chapter in a sandboxed frame, laid out as CSS columns; text positions |
| `web/js/engine/metrics.js` | one page or two, margins, the room above and below, for every screen |
| `web/js/engine/pager.js` | pages, neighbouring chapters, turn physics |
| `web/js/engine/curl.js` | WebGL: paper rolled round a cylinder |
| `web/js/engine/slide.js` | The page that slides: a card the browser moves by itself |
| `web/js/engine/motion.js` | How a page moves under the finger and until it rests, the same in both directions |
| `web/js/engine/snapshot.js` | bitmaps of pages (HTML-in-canvas, or the text painter) |
| `web/js/engine/highlights.js` | the colours of highlights in every theme, light and dark |
| `web/js/engine/flow.js` | continuous scrolling |
| `web/js/engine/counter.js` | exact page numbers, counted in the background |
| `web/js/engine/passage.js` | the sentence round a highlight, for the lists |
| `web/js/reader.js`, `panels.js` | gestures, controls, sheets: note, search, themes |
| `web/js/contents.js` | chapters, bookmarks and highlights of a book, and choosing several of them |
| `web/js/searches.js` | what was searched for in books, on this device only |
| `web/js/home.js` | Home: Continue, Want to Read, Previous, reading goals, and the times of their animations |
| `web/js/goal.js` | today's reading: arc, check mark and the goal page |
| `web/js/streak.js` | days in a row, and the streak page |
| `web/js/blink.js` | a new theme, font or page turn: the text goes, the colours fade, the text comes back; all its times |
| `web/js/moment.js` | the message in the book when the goal is reached |
| `web/js/notification.js` | the phone's own notifications: at the same moment, and for a new version |
| `web/js/widget.js` | what is on the widget of the Home Screen; `Widget.java` draws it |
| `web/js/library.js`, `importer.js` | shelves, adding books |
| `web/js/order.js`, `carry.js` | the reader's own order of books and collections, and moving them by hand |
| `web/js/collections.js` | the page with all lists, and editing the reader's own |
| `web/js/finished.js` | the day a book was finished, and the wheels that set it |
| `web/js/select.js` | choosing several books in the Library |
| `web/js/direction.js` | which way a book is read, and with it the side of its spine |
| `web/js/delete.js` | deleting books, one or many, in the order that is safe |
| `web/js/share.js` | hands the books' own files to another app, or saves them in a browser |
| `web/js/store.js` | library data: files in the app, IndexedDB in a browser |
| `web/js/sync/` | `state.js` combines devices, `sync.js` runs it, `drive.js` talks to Google Drive |
| `web/js/account.js` | the Account page: who is reading, signing in, syncing, and the way to everything below |
| `web/js/settings.js` | settings, and what Recto says about itself; pages of Account |
| `web/js/topbar.js`, `clock.js` | Recto’s own clock and battery, in the place of the phone’s bar and in the margin of a book |
| `web/js/colour.js` | the colour of the goals and links, and the five dots that choose it |
| `web/js/appicon.js` | which of the two app icons is chosen; `AppIcon.java` changes it on the Home Screen |
| `web/js/me.js`, `picture.js` | the reader's name and picture: kept on this device, chosen and cut out in a circle |
| `web/js/vibration.js` | what can be felt, and how strongly |
| `web/js/update.js` | what the reader sees of an update: the card on Home, its notes, and "What's New" afterwards |
| `web/js/lookup.js`, `web/js/dictionary/` | Look Up: the panel, and finding a word; `german.js` knows verbs in two parts and compounds, `english.js` and `french.js` what stands round an apostrophe or a hyphen, older spellings, and which word a sentence means, `spanish.js` the pronouns behind a verb, `arabic.js` words without vowel signs and what is written together with them. `languages.js` has the five languages, and as "de-en" each explained in another one; `terms.js` puts the grammar on a card into that one. `list.js` says which dictionaries can be downloaded, `shelf.js` has them, with the files in `browser.js` (IndexedDB) or `phone.js` (`Dictionaries.java`) |
| `web/js/dictionaries.js` | the page Dictionaries, in Settings and over a book: download, cancel, delete |
| `web/js/discover.js`, `free.js` | free books: the Discover tab, the rows on Home and the page of a book; getting one into the library |
| `web/js/shelf.js`, `freelist.js`, `web/img/shelf/` | which free books there are, from Project Gutenberg, Standard Ebooks, Hindawi and thahabi.org: titles, authors, numbers and genres, and the small covers that Home can show, most of them by Standard Ebooks. The books themselves are kept nowhere: each comes from its source's own server |
| `web/js/heritage.js`, `web/img/heritage/` | the covers Recto draws for the books of thahabi.org: seven kinds, one background for each, and the words on them |
| `web/js/paintings.js` | the old paintings on Recto's own covers of free books: who painted them, and where they are |
| `web/js/epub/join.js` | makes one EPUB out of a work in several volumes |
| `web/js/trial.js` | whether this is Recto Test, where signing in, syncing, updates and downloads are off |
| `web/js/start.js` | what the page says where the web view or browser is too old for Recto, in old JavaScript |
| `web/js/news.js` | the rows of "What's New", and when that page shows |
| `web/js/demos.js`, `demo.js` | "Show Me" on that page: the steps of each demonstration, and the small screen that plays them with Recto's own parts |
| `android/` | the shell: file access, system bars, brightness, volume keys, haptics; `Updater.java`, `Drive.java`, `GoalNote.java`, `UpdateNote.java` (the hourly look for a new version and its notification), `LookTime.java` (when to look as Recto is opened), `Posting.java` (the permission for both), `Widget.java` (the Home Screen), `Photo.java` (the reader's picture, from the phone or the Google account), `AppIcon.java` (the launcher's entries), `Shared.java` (lends books to the app chosen for sharing), `Dictionaries.java` (the dictionaries of Look Up), `Gutenberg.java`, `StandardEbooks.java`, `Hindawi.java` and `Thahabi.java` (free books, each from its own server, on `BookSource.java`), `SourcePage.java` (the page of a source in a window) |
| `CLAUDE.md` | notes for working on this with Claude Code |
| `docs/screenshots/` | the pictures in this file and on the project page, each for light and dark |
| `index.html`, `privacy.html` | the project's web pages; Google requires both for the sign-in |
| `tools/` | release script; a pretend Google Drive and GitHub for Recto Test, the copy of the app that tests run in, and `test-app.mjs`, which installs it over an older one; `stats.mjs`, which shows how often each release was downloaded; the headless browser for tests; regenerate `icons.js` and `fontdata.js` from npm packages; `widget-font.py` makes the widget's font, `widget-grain.mjs` the paper grain of its Soft background; `heritage.mjs` draws the seven backgrounds of the covers for the books of thahabi.org; `dictionary.mjs` makes a dictionary for Look Up out of Wiktionary, and with `dictionary/pairs.mjs` one that explains a language in another; `serve.mjs` is Recto in a browser, with a pretend place for those dictionaries (`pretend-dictionaries.mjs`); `pretend-sources.mjs` stands in for the sources of free books |

Book scripts never run: chapters are cleaned on load and shown in frames without script permission. The web view itself has no network access; only `Updater.java` (GitHub), `Drive.java` (Google Drive), `Gutenberg.java`, `StandardEbooks.java` and `Hindawi.java` (a free book when Get is tapped, and covers), `Thahabi.java` (a file the reader has made on its page), `Photo.java` (the photo of the Google account) and `Dictionaries.java` (GitHub Pages) do. If a source answers with a page instead of a book, as to see whether a person is there, `SourcePage.java` shows that page in a window of its own, where the reader passes the check; Recto itself never does. The books of thahabi.org always open there.

Recto is made by Oussama, with the help of Claude Code.

## Licences

Copyright © 2026 Oussamalxrd. Recto is free software under the [GNU Affero General Public License, version 3](LICENSE). You may use, change and share it. Whoever passes it on, or lets others use a changed version over a network, has to offer the complete source code under the same licence. There is no warranty.

The name “Recto” and its two icons stay reserved: unchanged copies may carry them, a changed version needs its own. As an additional permission under section 7 of the licence, Recto may be combined with Google's sign-in libraries and passed on like that.

Code, icons, fonts, the starter book and the small covers by others keep their own licences, and so do the dictionaries, which are made from [Wiktionary](https://www.wiktionary.org) (CC BY-SA 4.0; Arabic in German and French also from [FreeDict](https://freedict.org), GPL 3.0) and downloaded separately: `web/licenses.txt`, also under Account > About > Acknowledgements.

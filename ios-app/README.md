# The Nature Library for iPhone

The native shell for the App Store. It opens the library's field app (`https://thenaturelibrary.org/me`) full screen,
with its own icon and launch screen, the camera, the photo library and location, and the same offline behaviour as the
installed web app: the journal, the logs and saved field packs work with no signal after the first launch.

Built with [Capacitor 8](https://capacitorjs.com) (Swift Package Manager; no CocoaPods).

**Status: generated and configured, not yet compiled.** The Mac it was made on cannot run Xcode 26, so nothing here
has been built or run on a device. Expect to fix small things on the first build.

## What is here

| | |
|---|---|
| `capacitor.config.json` | App id `org.thenaturelibrary.app`, the address the app opens, offline settings |
| `www/` | The doorway page, and the "no signal yet" page shown if the very first launch has no connection |
| `ios/App/App/Info.plist` | Permission texts (camera, photos, location) and `WKAppBoundDomains` (what lets the offline service worker run inside the app) |
| `ios/App/App/Assets.xcassets` | App icon (1024 px) and launch image, made from the site's mark |

The app's screens are the website's: the bottom tab bar, the forms and the offline pages live in the main project
(`src/components/offline/AppBar.tsx` and around it) and reach the phone when the site is deployed. No App Store update
is needed to change them.

## Build it

You need: a Mac on macOS 15.6 or later, Xcode 26 (App Store uploads require it), and an Apple Developer Program
membership (USD 99 a year) for TestFlight and the App Store. A free Apple ID is enough to run it on your own phone for
7 days at a time.

```bash
cd ios-app
npm install
npx cap sync ios      # copies www/ and the config into the Xcode project
npx cap open ios      # opens Xcode
```

In Xcode: select the **App** target → *Signing & Capabilities* → choose your team. Plug in the iPhone, pick it as the
destination, press Run.

## Before the first build, check

1. **The website is deployed** with the app features (tab bar, code sign-in, offline). The app shows whatever is live.
2. **Sign-in emails reach people.** Readers sign in inside the app with the code from the email (a link would open in
   Safari instead). That needs the custom mail sender set up (see `supabase/config.toml`).
3. **The database changes are applied** (`supabase/003_hardening.sql`): they include account deletion, which App Review
   requires of any app that creates accounts.

## Sending it to the App Store

1. In [App Store Connect](https://appstoreconnect.apple.com) create the app with bundle id `org.thenaturelibrary.app`.
2. In Xcode: *Product → Archive*, then *Distribute App → App Store Connect*.
3. Add testers in TestFlight first; submit for review when it has been used in the field.

What App Review will look at, and where this app stands:

- **4.2, "more than a repackaged website".** The case for this app: it logs sightings, dives and outings with no
  signal, keeps field packs on the phone, identifies photographs on the device, and uses the camera and location.
  Say so in the review notes. This is the main risk; a first rejection on 4.2 is common for web-based apps and is
  answered by showing the offline field tools.
- **5.1.1(v), account deletion.** Settings → Delete my account.
- **Sign-in.** Email code only inside the app (Google blocks sign-in from embedded browsers, and offering Google would
  also oblige offering Sign in with Apple).
- **Privacy.** Policy at `https://thenaturelibrary.org/about/privacy`. In App Store Connect's privacy questions the
  honest answers are: email address, photos, precise location and user content, all linked to the account, used for
  app functionality only, no tracking.
- **You must supply:** a support URL or contact address, screenshots (6.7-inch and 6.5-inch iPhone), a description, and an age rating
  (the Apothecary room covers medicinal and poisonous plants: answer the "medical information" question accordingly).

## Changing things

- The address the app opens, or its name: `capacitor.config.json`, then `npx cap sync ios`.
- The icon or launch image: replace the PNGs in `ios/App/App/Assets.xcassets`.
- Version number: Xcode → App target → General.

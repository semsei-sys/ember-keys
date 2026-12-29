# Ember Keys

Remap keyboards that have VIA-compatible firmware: keys, layers, macros, lighting, backup and a key tester. Works offline.

> **This project is vibe coded.** The code, tests and design were written by AI (Claude Code) from a person's ideas and feedback. It was tested on one real keyboard, a KBD67 MKII RGB v3; other keyboards are only covered by tests against a simulated one. The app saves a backup before its first change, but use it at your own risk.

![Ember Keys showing a keyboard layout](docs/screenshot.png)

## Install

For Windows 10 and 11. Download the setup file from [Releases](https://github.com/semsei-sys/ember-keys/releases) and run it. It isn't signed, so Windows may warn about an unknown publisher: choose "More info", then "Run anyway".

Your keyboard needs VIA-compatible firmware. Most QMK keyboards that work with VIA also work here. Plug it in, click a key, choose what it should do.

The original setup of a keyboard is saved to `%APPDATA%\local.ember-keys\backups` before the first change. That first file is never replaced; later sessions add a dated one. "Load backup" opens the folder.

## Build

Needs Node, Rust (`x86_64-pc-windows-gnu`) and MinGW-w64 on the PATH.

```
npm install
npm test          # logic and state, against a simulated keyboard
npm run dist      # the app in src-tauri/target/release, the installer in bundle/nsis
```

- `src/core`: keyboard protocol, key names, layouts, macros, backup. No UI.
- `src/renderer`: screens.
- `src-tauri`: window, USB access and files, in Rust.

## Known limits

- VIA protocols 9 to 12. One keyboard at a time (the first one found).
- Live lighting sliders only appear when the firmware allows them.
- The tester needs firmware that can report every key, which very large keyboards with old firmware can't.
- Tap-hold keys can be shown and are kept, but not created. MIDI and haptic keys are shown but not offered.

## Credits and license

GPL-3.0. Key numbers come from [the-via/app](https://github.com/the-via/app) and keyboard layouts from [the-via/keyboards](https://github.com/the-via/keyboards), both GPL-3.0. Ember Keys is not affiliated with VIA.

# Usage

## Authentication

The app reads `GARMIN_EMAIL` and `GARMIN_PASSWORD` only when it needs to log in. After a successful login, the `garmin-connect` library stores OAuth tokens in the directory passed by `--tokenstore` (default: `~/.garminconnect`). Subsequent runs reuse those tokens. If they expire, set the credentials again and the app will refresh them.

PowerShell:

```powershell
$env:GARMIN_EMAIL = "you@example.com"
$env:GARMIN_PASSWORD = "your-password"
npm start
```

Do not commit credentials or the token directory.

## Date selection

With no `--month` option, the app downloads the previous calendar month. For example, a run on December 26, 2026 downloads activities from November 1 through November 30, 2026.

To sync a specific month:

```powershell
npm start -- --month 2026-11
```

## Archive layout

The default output directory is `~/GarminActivities`. Each activity is stored below its activity date:

```text
GarminActivities/
  .manifest.json
  2026/
    11/
      2026-11-12_Morning Run_123456789.fit
      2026-11-12_Morning Run_123456789.json
```

The JSON file is the activity summary returned by Garmin Connect. `.manifest.json` records the activity ID, format, and relative paths.

## Formats

`fit` is the default. Garmin returns the original activity as a ZIP, and the app extracts its FIT file. Other supported formats are `original`, `tcx`, `gpx`, and `kml`.

```powershell
npm start -- --format gpx --output D:\Garmin
```

Changing the format downloads that format once; the manifest tracks formats independently.

## Smart reruns

Before downloading, the app checks the manifest and verifies the recorded file still exists. Completed activities are skipped. Downloads and metadata are written through temporary files and renamed into place, and the manifest is updated only after both files succeed. An interrupted download is therefore retried on the next run.

## Development

Install dependencies and run the tests:

```powershell
npm.cmd install
npm.cmd test
```

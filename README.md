# Garmin Activity Downloader

A small command-line app that archives FIT activities from the last 30 days and does not download an activity again once its local file is present and recorded in the manifest.

## Setup

Requires Node.js 18 or newer.

```powershell
npm install
```

Create `%USERPROFILE%\.garmin` with your Garmin credentials for the first login. Garmin's token cache is reused afterward, so the password is not needed on later runs unless the session expires.

```powershell
@"
GARMIN_EMAIL=you@example.com
GARMIN_PASSWORD=your-password
"@ | Set-Content "$HOME\.garmin"
npm start
```

Environment variables `GARMIN_EMAIL` and `GARMIN_PASSWORD` remain supported as a fallback.

The default archive is `%USERPROFILE%\garmin`:

```text
garmin/
  .manifest.json
  2026/
    11/
      2026-11-12_Morning Run_123456789.fit
      2026-11-12_Morning Run_123456789.json
```

The JSON file is the activity summary returned by Garmin Connect. The manifest is updated atomically only after the activity file is complete. A rerun therefore skips completed activities and retries an interrupted download.

Useful options:

```powershell
npx garmin-activity-downloader --month 2026-11 --output D:\Garmin --format gpx
```

The default `fit` format requests Garmin's original ZIP and extracts its FIT file. Supported alternatives are `original` (the ZIP), `tcx`, `gpx`, and `kml`.

## Parameters and defaults

| Parameter | Default | Description |
| --- | --- | --- |
| `--month YYYY-MM` | Rolling last 30 days | Syncs a specific calendar month instead of the default date range. |
| `--output DIRECTORY` | `%USERPROFILE%\garmin` | Root folder for activity files, metadata, and `.manifest.json`. Created automatically. |
| `--format FORMAT` | `fit` | Download format: `fit`, `original`, `tcx`, `gpx`, or `kml`. FIT is extracted from Garmin's original ZIP. |
| `--tokenstore DIRECTORY` | `%USERPROFILE%\.garminconnect` | Folder containing Garmin OAuth token files. Created by the Garmin library after login. |
| `--debug` | Disabled | Writes a detailed diagnostic log to `<output>\garmin-debug.log`. |
| `--help` / `-h` | — | Displays command help and exits. |

Authentication is read from `%USERPROFILE%\.garmin` when credentials are needed, using `GARMIN_EMAIL` and `GARMIN_PASSWORD` entries. The same environment variables are fallback options.

Debug logs include timestamps, activity IDs, date ranges, paths, byte counts, and errors. Passwords, tokens, and credential values are never written.

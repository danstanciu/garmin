# Usage

## Authentication

The app reads credentials from `%USERPROFILE%\.garmin` only when it needs to log in. Use this key/value format:

PowerShell:

```powershell
@"
GARMIN_EMAIL=you@example.com
GARMIN_PASSWORD=your-password
"@ | Set-Content "$HOME\.garmin"
npm start
```

After a successful login, the `garmin-connect` library stores OAuth tokens in the directory passed by `--tokenstore` (default: `~/.garminconnect`). Subsequent runs reuse those tokens. If they expire, update `.garmin` and the app will refresh them. Environment variables with the same names are supported as a fallback.

Do not commit `.garmin` or the token directory. Keep the file accessible only to your Windows user.

## Date selection

With no `--month` option, the app downloads a rolling 30-day window: today plus the previous 29 days. For example, a run on December 26, 2026 downloads activities from November 27 through December 26, 2026.

To sync a specific calendar month instead:

```powershell
npm start -- --month 2026-11
```

## Command-line parameters

| Parameter | Default | Description |
| --- | --- | --- |
| `--month YYYY-MM` | Rolling last 30 days | Syncs the specified calendar month. |
| `--output DIRECTORY` | `%USERPROFILE%\garmin` | Root archive directory; created automatically. |
| `--format FORMAT` | `fit` | One of `fit`, `original`, `tcx`, `gpx`, or `kml`. |
| `--tokenstore DIRECTORY` | `%USERPROFILE%\.garminconnect` | OAuth token directory used by `garmin-connect`. |
| `--debug` | Disabled | Writes a detailed diagnostic log to `<output>\garmin-debug.log`; secrets are excluded. |
| `--help` / `-h` | — | Prints the parameter summary and exits. |

There are no positional arguments. Run `npm start -- --help` to display the parameter summary in the terminal.

When debugging, run:

```powershell
npm start -- --debug
```

The log is append-only and includes authentication mode, activity-page retrieval, selected activity count, skipped/downloaded activity IDs, output paths, byte counts, and full error stack traces.

## Archive layout

The default output directory is `%USERPROFILE%\garmin`. It is created automatically when the first activity is downloaded. Each activity is stored below its activity date:

```text
garmin/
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

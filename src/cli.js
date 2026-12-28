#!/usr/bin/env node
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { GarminConnect } = require("garmin-connect");
const {
  Archive,
  FORMAT_EXTENSIONS,
  extractFit,
  last30Days,
  parseMonth,
} = require("./archive");
const { readCredentials } = require("./credentials");
const { DebugLogger } = require("./logger");

function parseArgs(argv) {
  const args = {
    output: path.join(os.homedir(), "garmin"),
    tokenstore: path.join(os.homedir(), ".garminconnect"),
    format: "fit",
    month: null,
    debug: false,
  };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--output" || argument === "--tokenstore" || argument === "--month" || argument === "--format") {
      const value = argv[++index];
      if (!value) throw new Error(`${argument} requires a value`);
      args[argument.slice(2)] = value;
    } else if (argument === "--debug") {
      args.debug = true;
    } else if (argument === "--help" || argument === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`unknown argument: ${argument}`);
    }
  }
  if (!Object.hasOwn(FORMAT_EXTENSIONS, args.format)) {
    throw new Error(`unsupported format: ${args.format}`);
  }
  return args;
}

function printHelp() {
  console.log(`Usage: garmin-activity-downloader [options]

Options:
  --month YYYY-MM       calendar month to sync (default: rolling last 30 days)
  --output DIRECTORY    archive directory (default: %USERPROFILE%\\garmin)
  --format FORMAT       fit, original, tcx, gpx, or kml (default: fit)
  --tokenstore DIRECTORY Garmin token directory (default: %USERPROFILE%\\.garminconnect)
  --debug               write a detailed log to <output>\\garmin-debug.log`);
}

async function connect(args, logger) {
  const fileCredentials = await readCredentials(path.join(os.homedir(), ".garmin"));
  const username = fileCredentials.username || process.env.GARMIN_EMAIL;
  const password = fileCredentials.password || process.env.GARMIN_PASSWORD;
  const client = new GarminConnect({ username, password });
  const tokenFiles = [
    path.join(args.tokenstore, "oauth1_token.json"),
    path.join(args.tokenstore, "oauth2_token.json"),
  ];
  await logger?.write("Starting authentication", {
    credentialsFile: path.join(os.homedir(), ".garmin"),
    credentialsAvailable: Boolean(username && password),
    tokenstore: path.resolve(args.tokenstore),
  });
  try {
    await Promise.all(tokenFiles.map((file) => fs.access(file)));
    client.loadTokenByFile(args.tokenstore);
    await client.getActivities(0, 1);
    await logger?.write("Authenticated with cached tokens");
  } catch (tokenError) {
    await logger?.write("Cached-token authentication unavailable; attempting credential login", {
      reason: tokenError.message,
    });
    if (!username || !password) {
      throw new Error("Set GARMIN_EMAIL and GARMIN_PASSWORD for the first login or when tokens expire.");
    }
    await client.login();
    client.exportTokenToFile(args.tokenstore);
    await logger?.write("Authenticated with credentials and saved tokens");
  }
  return client;
}

async function getActivities(client, month, logger) {
  const activities = [];
  for (let start = 0; ; start += 100) {
    const page = await client.getActivities(start, 100);
    await logger?.write("Retrieved activity page", { start, count: page.length });
    if (!page.length) break;
    activities.push(...page.filter((activity) => {
      const day = activity.startTimeLocal?.slice(0, 10) || activity.startTimeGMT?.slice(0, 10);
      return day >= month.start && day <= month.end;
    }));
    const oldest = page[page.length - 1].startTimeLocal?.slice(0, 10);
    if (oldest && oldest < month.start) break;
  }
  await logger?.write("Selected activities in requested range", {
    start: month.start,
    end: month.end,
    count: activities.length,
  });
  return activities;
}

async function downloadActivity(client, activity, format, logger) {
  await logger?.write("Downloading activity", {
    activityId: activity.activityId,
    format,
  });
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "garmin-"));
  try {
    const type = format === "fit" ? "zip" : format;
    await client.downloadOriginalActivityData(activity, temporary, type);
    const downloaded = await fs.readFile(path.join(temporary, `${activity.activityId}.${type}`));
    const result = format === "fit" ? extractFit(downloaded) : downloaded;
    await logger?.write("Downloaded activity", {
      activityId: activity.activityId,
      bytes: result.length,
    });
    return result;
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const month = args.month ? parseMonth(args.month) : last30Days();
  const output = path.resolve(args.output);
  const logger = args.debug ? new DebugLogger(path.join(output, "garmin-debug.log")) : null;
  await logger?.write("Starting Garmin activity downloader", {
    month,
    output,
    format: args.format,
    tokenstore: path.resolve(args.tokenstore),
  });
  try {
    const client = await connect(args, logger);
    const activities = await getActivities(client, month, logger);
    const archive = new Archive(output, args.format);
    await archive.load();
    const result = await archive.sync(
      activities,
      (activity) => downloadActivity(client, activity, args.format, logger),
      logger,
    );
    await logger?.write("Sync completed", result);
    console.log(`${month.label}: downloaded ${result.downloaded}, skipped ${result.skipped}`);
  } catch (error) {
    await logger?.write("Sync failed", { message: error.message, stack: error.stack });
    throw error;
  } finally {
    await logger?.close();
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});

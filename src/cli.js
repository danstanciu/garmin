#!/usr/bin/env node
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const GarminConnect = require("garmin-connect").default;
const {
  Archive,
  FORMAT_EXTENSIONS,
  extractFit,
  parseMonth,
  previousMonth,
} = require("./archive");
const { readCredentials } = require("./credentials");

function parseArgs(argv) {
  const args = {
    output: path.join(os.homedir(), "GarminActivities"),
    tokenstore: path.join(os.homedir(), ".garminconnect"),
    format: "fit",
    month: null,
  };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--output" || argument === "--tokenstore" || argument === "--month" || argument === "--format") {
      const value = argv[++index];
      if (!value) throw new Error(`${argument} requires a value`);
      args[argument.slice(2)] = value;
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
  --month YYYY-MM       month to sync (default: previous calendar month)
  --output DIRECTORY    archive directory (default: ~/GarminActivities)
  --format FORMAT       fit, original, tcx, gpx, or kml (default: fit)
  --tokenstore DIRECTORY Garmin token directory (default: ~/.garminconnect)`);
}

async function connect(args) {
  const fileCredentials = await readCredentials(path.join(os.homedir(), ".garmin"));
  const username = fileCredentials.username || process.env.GARMIN_EMAIL;
  const password = fileCredentials.password || process.env.GARMIN_PASSWORD;
  const client = new GarminConnect({ username, password });
  const tokenFiles = [
    path.join(args.tokenstore, "oauth1_token.json"),
    path.join(args.tokenstore, "oauth2_token.json"),
  ];
  try {
    await Promise.all(tokenFiles.map((file) => fs.access(file)));
    client.loadTokenByFile(args.tokenstore);
    await client.getActivities(0, 1);
  } catch (tokenError) {
    if (!username || !password) {
      throw new Error("Set GARMIN_EMAIL and GARMIN_PASSWORD for the first login or when tokens expire.");
    }
    await client.login();
    client.exportTokenToFile(args.tokenstore);
  }
  return client;
}

async function getActivities(client, month) {
  const activities = [];
  for (let start = 0; ; start += 100) {
    const page = await client.getActivities(start, 100);
    if (!page.length) break;
    activities.push(...page.filter((activity) => {
      const day = activity.startTimeLocal?.slice(0, 10) || activity.startTimeGMT?.slice(0, 10);
      return day >= month.start && day <= month.end;
    }));
    const oldest = page[page.length - 1].startTimeLocal?.slice(0, 10);
    if (oldest && oldest < month.start) break;
  }
  return activities;
}

async function downloadActivity(client, activity, format) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "garmin-"));
  try {
    const type = format === "fit" ? "zip" : format;
    await client.downloadOriginalActivityData(activity, temporary, type);
    const downloaded = await fs.readFile(path.join(temporary, `${activity.activityId}.${type}`));
    return format === "fit" ? extractFit(downloaded) : downloaded;
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const month = args.month ? parseMonth(args.month) : previousMonth();
  const client = await connect(args);
  const activities = await getActivities(client, month);
  const archive = new Archive(path.resolve(args.output), args.format);
  await archive.load();
  const result = await archive.sync(activities, (activity) => downloadActivity(client, activity, args.format));
  console.log(`${month.label}: downloaded ${result.downloaded}, skipped ${result.skipped}`);
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});

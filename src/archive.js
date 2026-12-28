const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const AdmZip = require("adm-zip");

const FORMAT_EXTENSIONS = {
  fit: "fit",
  original: "zip",
  tcx: "tcx",
  gpx: "gpx",
  kml: "kml",
};

function previousMonth(today = new Date()) {
  const year = today.getFullYear();
  const month = today.getMonth();
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);
  return {
    start: formatDate(start),
    end: formatDate(end),
    label: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
  };
}

function last30Days(today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29);
  return {
    start: formatDate(start),
    end: formatDate(today),
    label: `${formatDate(start)} to ${formatDate(today)}`,
  };
}

function parseMonth(value) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new Error("month must use YYYY-MM format");
  }
  const [year, month] = value.split("-").map(Number);
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);
  return { start: formatDate(start), end: formatDate(end), label: value };
}

function formatDate(value) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function activityId(activity) {
  if (activity.activityId === undefined || activity.activityId === null) {
    throw new Error("Garmin returned an activity without activityId");
  }
  return String(activity.activityId);
}

function activityDate(activity, fallback) {
  const value =
    activity.startTimeLocal ||
    activity.startTimeGMT ||
    activity.summaryDTO?.startTimeLocal ||
    activity.summaryDTO?.startTimeGMT;
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)
    ? value.slice(0, 10)
    : fallback;
}

function activityName(activity) {
  return String(
    activity.activityName ||
      activity.activityType?.typeKey ||
      activity.activityTypeDTO?.typeKey ||
      "activity",
  );
}

function safeName(value) {
  return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim().slice(0, 100) || "activity";
}

async function atomicWrite(file, content) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = path.join(
    path.dirname(file),
    `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`,
  );
  try {
    await fs.writeFile(temporary, content);
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

function extractFit(content) {
  const zip = new AdmZip(content);
  const entries = zip
    .getEntries()
    .filter((entry) => !entry.isDirectory && entry.entryName.toLowerCase().endsWith(".fit"));
  if (entries.length === 0) {
    throw new Error("Garmin's original download did not contain a FIT file");
  }
  if (entries.length > 1) {
    throw new Error("Garmin's original download contained multiple FIT files");
  }
  return entries[0].getData();
}

class Archive {
  constructor(root, format) {
    if (!Object.hasOwn(FORMAT_EXTENSIONS, format)) {
      throw new Error(`unsupported format: ${format}`);
    }
    this.root = root;
    this.format = format;
    this.manifestPath = path.join(root, ".manifest.json");
    this.manifest = {};
  }

  async load() {
    try {
      this.manifest = JSON.parse(await fs.readFile(this.manifestPath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw new Error(`cannot read manifest ${this.manifestPath}: ${error.message}`);
      }
    }
  }

  async saveManifest() {
    await atomicWrite(this.manifestPath, JSON.stringify(this.manifest, null, 2));
  }

  target(activity, month) {
    const day = activityDate(activity, month.start);
    const name = `${day}_${safeName(activityName(activity))}_${activityId(activity)}`;
    return path.join(this.root, day.slice(0, 4), day.slice(5, 7), `${name}.${FORMAT_EXTENSIONS[this.format]}`);
  }

  async isDownloaded(id) {
    const entry = this.manifest[id];
    return (
      entry?.format === this.format &&
      typeof entry.path === "string" &&
      (await this._exists(path.join(this.root, entry.path)))
    );
  }

  async _exists(file) {
    try {
      await fs.access(file);
      return true;
    } catch {
      return false;
    }
  }

  async sync(activities, download, logger) {
    const result = { downloaded: 0, skipped: 0 };
    const seen = new Set();
    for (const activity of activities) {
      const id = activityId(activity);
      if (seen.has(id)) continue;
      seen.add(id);
      if (await this.isDownloaded(id)) {
        result.skipped++;
        await logger?.write("Skipped existing activity", { activityId: id });
        continue;
      }

      const target = this.target(activity, { start: activityDate(activity, "1970-01-01") });
      const metadata = target.replace(/\.[^.]+$/, ".json");
      try {
        const content = await download(activity);
        await atomicWrite(target, content);
        await atomicWrite(metadata, JSON.stringify(activity, null, 2));
        this.manifest[id] = {
          format: this.format,
          path: path.relative(this.root, target),
          metadata: path.relative(this.root, metadata),
        };
        await this.saveManifest();
        result.downloaded++;
        await logger?.write("Archived activity", {
          activityId: id,
          path: path.relative(this.root, target),
        });
      } catch (error) {
        await fs.rm(target, { force: true });
        await fs.rm(metadata, { force: true });
        throw error;
      }
    }
    return result;
  }
}

module.exports = {
  Archive,
  FORMAT_EXTENSIONS,
  extractFit,
  parseMonth,
  last30Days,
  previousMonth,
  atomicWrite,
};

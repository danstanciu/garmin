const fs = require("node:fs/promises");

async function readCredentials(file) {
  let content;
  try {
    content = await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw new Error(`cannot read credentials file ${file}: ${error.message}`);
  }

  const values = {};
  for (const [index, line] of content.split(/\r?\n/).entries()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) {
      throw new Error(`invalid credentials entry on line ${index + 1} in ${file}`);
    }
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (key === "GARMIN_EMAIL" || key === "GARMIN_PASSWORD") {
      values[key] = value;
    }
  }
  return {
    username: values.GARMIN_EMAIL,
    password: values.GARMIN_PASSWORD,
  };
}

module.exports = { readCredentials };

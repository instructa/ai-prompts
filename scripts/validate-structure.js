const fs = require("fs").promises;
const path = require("path");

const PROMPTS_DIR = path.join(__dirname, "..", "prompts");

const TYPES = ["agent", "feature", "rule", "setup", "starter"];

// Add this at the top level of the file, after the TYPES constant
const slugs = new Set();

async function validateDirectory(dirPath) {
  const items = await fs.readdir(dirPath, { withFileTypes: true });

  for (const item of items) {
    const fullPath = path.join(dirPath, item.name);

    // Check for hidden files/directories (starting with .)
    if (item.name.startsWith(".")) {
      console.log(`Removing hidden item: ${fullPath}`);
      if (item.isDirectory()) {
        await fs.rm(fullPath, { recursive: true });
      } else {
        await fs.unlink(fullPath);
      }
      continue;
    }

    // For starters and projects directories
    if (item.isDirectory()) {
      // Check contents of each subdirectory
      const subItems = await fs.readdir(fullPath, { withFileTypes: true });

      // Check for metadata.json
      if (!subItems.some((f) => f.name === "aiprompt.json")) {
        throw new Error(`Missing aiprompt.json in ${fullPath}`);
      }

      // Validate aiprompt.json contents
      const metadataPath = path.join(fullPath, "aiprompt.json");
      try {
        const content = await fs.readFile(metadataPath, "utf8");
        const metadata = JSON.parse(content);
        validateMetadata(metadata);
      } catch (err) {
        if (err instanceof SyntaxError) {
          throw new Error(`Invalid JSON in ${metadataPath}: ${err.message}`);
        }
        throw new Error(`Error reading ${metadataPath}: ${err.message}`);
      }

      // Validate all files in subdirectory
      for (const subItem of subItems) {
        if (subItem.isDirectory()) {
          throw new Error(
            `Nested directories not allowed in ${fullPath}: ${subItem.name}`
          );
        }

        if (
          !subItem.name.endsWith(".mdc") &&
          !subItem.name.endsWith(".md") &&
          subItem.name !== "aiprompt.json"
        ) {
          throw new Error(
            `Invalid file type in ${fullPath}: ${subItem.name}. Only .mdc, .md and aiprompt.json files are allowed.`
          );
        }
      }
    } else {
      throw new Error(`Only directories allowed in ${dirPath}`);
    }
  }
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value) {
  return typeof value === "string" && value.trim() !== "";
}

function isTextList(value) {
  return Array.isArray(value) && value.every(isText);
}

function isTextOrTextList(value) {
  return isText(value) || isTextList(value);
}

function isUrl(value) {
  return typeof value === "string" && URL.canParse(value.trim());
}

// Optional fields may be absent, but not null
function optional(check) {
  return (value) => value === undefined || check(value);
}

const ENTRY_FIELDS = {
  name: isText,
  description: isText,
  type: (value) => TYPES.includes(value),
  slug: isText,
  files: (value) =>
    Array.isArray(value) && value.every((file) => typeof file === "string"),
  published: (value) => typeof value === "boolean",
  author: isObject,
  "author.name": isText,
  "author.url": optional(isUrl),
  "author.avatar": optional(isUrl),
  development_process: optional(isTextList),
  dev_categories: optional(isTextList),
  tags: optional(isTextList),
  tech_stack: isObject,
  "tech_stack.framework": isText,
  "tech_stack.service": optional(isTextOrTextList),
  "tech_stack.library": optional(isTextOrTextList),
  model: optional(isTextList),
  ai_editor: optional(isTextList),
  version: optional(isText),
};

function validateMetadata(metadata) {
  if (!Array.isArray(metadata)) {
    throw new Error("Expected an array of prompts");
  }

  metadata.forEach((entry, index) => {
    if (!isObject(entry)) {
      throw new Error(`Entry ${index} must be an object`);
    }
    for (const [field, check] of Object.entries(ENTRY_FIELDS)) {
      const value = field.split(".").reduce((obj, key) => obj?.[key], entry);
      if (!check(value)) {
        throw new Error(`Entry ${index}: missing or invalid "${field}"`);
      }
    }
  });

  // Check for duplicate slugs
  for (let i = 0; i < metadata.length; i++) {
    const d = metadata[i];
    if (slugs.has(d.slug)) {
      throw new Error(
        `Duplicate slug found: ${metadata.slug}. Slugs must be unique across all prompts.`
      );
    }
    slugs.add(metadata.slug);
  }
}

// Modify the main function to clear the slugs Set before validation
async function main() {
  try {
    // Clear the slugs Set before validation
    slugs.clear();

    await validateDirectory(PROMPTS_DIR);

    console.log("Repository structure validation passed!");
    process.exit(0);
  } catch (error) {
    console.error("Validation failed:", error.message);
    process.exit(1);
  }
}

main();

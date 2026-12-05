const { join } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withCase } = require("@motus-kit/case-react-native/metro");

// Expo finds the workspace root and watches packages/ui on its own.
const config = getDefaultConfig(__dirname);
// Only because this example links case from the repo around it.
const repo = join(__dirname, "../../../..");
config.watchFolders = [
  ...config.watchFolders,
  join(repo, "packages/core"),
  join(repo, "clients/react-native"),
];
module.exports = withCase(config);

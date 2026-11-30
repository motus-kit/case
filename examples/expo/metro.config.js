const { join } = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { withCase } = require("@motus-kit/case-react-native/metro");

const config = getDefaultConfig(__dirname);
// Only because this example links case from the repo around it.
config.watchFolders = [join(__dirname, "../../packages/core"), join(__dirname, "../../clients/react-native")];
module.exports = withCase(config);

// Runs before the app's entry in dev. Launched with `-case 1` (casekit start --platform ios), the app is CaseHost alone.
import { createElement, useEffect } from "react";
import { AppRegistry, Platform, Settings } from "react-native";

/** The app's routes may hold the splash screen up; the host has none to wait for. */
function Host() {
  useEffect(() => {
    const splash = require("expo-splash-screen");
    Promise.resolve(splash.hideAsync?.()).catch(() => {});
  }, []);
  return createElement(require("./CaseHost").CaseHost);
}

if (Platform.OS === "ios" && Settings.get("case")) {
  const register = AppRegistry.registerComponent;
  AppRegistry.registerComponent = (key, _app, section) => register(key, () => Host, section);
}

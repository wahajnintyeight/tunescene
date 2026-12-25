module.exports = {
  projects: ["android", "ios"].map((platform) => ({
    displayName: platform,
    preset: "jest-expo/" + platform,
    testMatch: ["**/tests/*.ui.test.js"],
  })),
  testTimeout: 45000,
};

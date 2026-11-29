const config = require("./app.json");

module.exports = {
  ...config,
  expo: {
    ...config.expo,
    extra: {
      ...config.expo.extra,
      posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
      posthogHost: process.env.POSTHOG_HOST,
    },
  },
};

import globals from "globals";
import rootConfig from "../eslint.config.mjs";

export default [
  ...rootConfig,
  {
    languageOptions: { globals: globals.node },
    rules: { "no-console": "off" },
  },
];

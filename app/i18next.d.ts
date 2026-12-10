import type { ro } from "./messages";

declare module "i18next" {
  interface CustomTypeOptions {
    keySeparator: false;
    resources: { translation: typeof ro };
  }
}

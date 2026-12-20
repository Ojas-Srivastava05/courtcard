/** Feature switches for parts of the site built in parallel.
 *  guide: the plain-language guide chatbot (web/components/Guide*). Off until that work lands;
 *  the guide's own change should switch it on together with the real GuideLauncher. */
export const FEATURES = {
  guide: false,
} as const;

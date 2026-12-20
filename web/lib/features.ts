/** Feature switches for parts of the site built in parallel.
 *  guide: the plain-language guide chatbot (web/components/Guide*, backend in infra/guide). */
export const FEATURES = {
  /** On only when the build knows the guide's endpoint (repository variable GUIDE_URL -> NEXT_PUBLIC_GUIDE_URL). */
  guide: Boolean(process.env.NEXT_PUBLIC_GUIDE_URL),
} as const;

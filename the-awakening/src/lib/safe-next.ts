/** Only pages of this app, in a known language, may follow a sign-in link. */
export const safeNext = (v: string | null) => (v && /^\/(ar|en)(\/[\w/-]*)?(\?mode=new)?$/.test(v) ? v : "/en/journal");

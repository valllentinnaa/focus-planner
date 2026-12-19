// Privacy policy, terms and the public About page. The text lives in legal-content.json so the
// build can also write them as plain HTML pages (scripts/static-pages.mjs) — Google's review and
// search crawlers read those without running the app.
// Keep these true to what the app does: if a feature starts collecting or sharing something new,
// update the matching section in the same change.
import content from "./legal-content.json";

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDoc = { title: string; updated: string; intro: string; sections: LegalSection[] };

export const CONTACT_EMAIL: string = content.CONTACT_EMAIL;
export const COMPANY: string = content.COMPANY;
export const PRIVACY: LegalDoc = content.PRIVACY;
export const TERMS: LegalDoc = content.TERMS;
export const ABOUT: LegalDoc = content.ABOUT;

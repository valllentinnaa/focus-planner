// Privacy policy and terms, shown at /privacy and /terms (public, signed in or not).
// Keep these true to what the app does: if a feature starts collecting or sharing something new,
// update the matching section here in the same change.

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalDoc = { title: string; updated: string; intro: string; sections: LegalSection[] };

export const CONTACT_EMAIL = "val@coddess.online";
export const COMPANY = "Coddess (coddess.online)";

export const PRIVACY: LegalDoc = {
  title: "Privacy policy",
  updated: "19 December 2026",
  intro:
    `Focus Planner is made by ${COMPANY}, based in Bulgaria (EU). We are the controller of your personal data. This policy says what we keep, why, and what you can do about it. Questions: ${CONTACT_EMAIL}.`,
  sections: [
    {
      heading: "What we keep",
      paragraphs: [
        "Your account: your email address and a password (stored only as a secure hash by our sign-in provider).",
        "What you put in the planner: your name, optional gender and birthday, plans, tasks, goals, journal entries, habits, meals and shopping lists, presents, gift ideas, wishlists, the people you add and their birthdays, voice notes, images, and — only if you turn them on — water and bowel tracking. Some of this can be sensitive (for example journal entries or tracking); it's used only to show it back to you.",
        "Settings and your answers to the first-run questions, so the app is set up the way you chose.",
      ],
    },
    {
      heading: "Google data",
      paragraphs: [
        "Only if you connect a Google account. With Google Calendar connected, the app reads your calendar events to show them in your planner. Events are fetched when you open the planner and kept on your device to load quickly; on our servers we keep only the list of your calendars, which ones are on, and the events you hide or give a life area to (by their id, not their contents).",
        "Only if you allow it for an account, the app also adds events you create and deletes events you choose to delete — always after you confirm.",
        "Only if you import contacts, the app reads your contacts' names and birthdays, and keeps just the people you choose to import.",
        "Your Google sign-in tokens are stored encrypted on our server and are never sent to your device or anyone else. You can disconnect an account in Settings at any time; we then revoke our access with Google and delete the tokens.",
        "Focus Planner's use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements. We don't use Google data for advertising, don't sell it, don't use it to train AI models, and no person reads it unless you ask us to for support, it's needed for security, or the law requires it.",
      ],
    },
    {
      heading: "Why we use it",
      paragraphs: [
        "To run the planner for you (performing our contract with you), to keep it secure and working (our legitimate interest), and to answer you when you write to us. We don't show ads, don't track you across other sites, don't use analytics tools, and don't sell or rent your data.",
      ],
    },
    {
      heading: "Who else handles it",
      paragraphs: [
        "Supabase — our database, sign-in and file storage, hosted in the European Union.",
        "Cloudflare — hosts the web app.",
        "Google — only for the accounts you connect, as described above.",
        "Your friends — only what you choose to share with them (for example your wishlist, a shared shopping list, or your birthday). A wishlist link you turn on can be opened by anyone who has it; turn it off in Presents at any time.",
        "We may disclose data if the law requires it.",
      ],
    },
    {
      heading: "On your device",
      paragraphs: [
        "The app stores your sign-in session, settings such as the theme, and a copy of recent data on your device so it opens quickly. Signing out clears it. We don't use advertising or tracking cookies.",
      ],
    },
    {
      heading: "How long we keep it",
      paragraphs: [
        "As long as you have an account. When you delete your account (Settings → Account → Delete account), your data and files are deleted straight away and our Google access is revoked. Copies in our provider's backups are gone within 30 days.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        "You can see, correct and delete your data in the app, and delete your account. You can also ask us for a copy of your data, to correct, limit or delete it, or object to how we use it — write to us and we'll answer within a month. You can also complain to the Bulgarian Commission for Personal Data Protection (cpdp.bg) or your local data protection authority.",
      ],
    },
    {
      heading: "Security",
      paragraphs: [
        "Data is encrypted in transit; each account can only reach its own data (enforced by the database itself), files are private, and Google tokens are encrypted. No system is perfect — if something goes wrong that affects you, we'll tell you.",
      ],
    },
    {
      heading: "Children",
      paragraphs: ["Focus Planner is not meant for anyone under 16."],
    },
    {
      heading: "Changes",
      paragraphs: ["If we change this policy we'll update the date above, and tell you in the app if the change is important."],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: "Terms of service",
  updated: "19 December 2026",
  intro: `These terms are between you and ${COMPANY}, the maker of Focus Planner. By using the app you agree to them. Questions: ${CONTACT_EMAIL}.`,
  sections: [
    {
      heading: "Your account",
      paragraphs: [
        "You need to be 16 or older. Keep your password safe; you're responsible for what happens in your account. You can delete your account any time in Settings.",
      ],
    },
    {
      heading: "Your content",
      paragraphs: [
        "What you put in Focus Planner stays yours. You give us permission only to store it, show it to you and to the people you choose to share it with, and back it up — nothing else. Our privacy policy explains how we handle it.",
      ],
    },
    {
      heading: "Using it fairly",
      paragraphs: [
        "Don't use the app to break the law, to harass anyone, to share things you have no right to share, or to try to get into other people's data or disrupt the service.",
      ],
    },
    {
      heading: "Google accounts",
      paragraphs: [
        "If you connect Google Calendar or contacts, Google's own terms also apply to your Google account. Adding or deleting events from the planner changes your Google Calendar — the app always asks you first.",
      ],
    },
    {
      heading: "Price",
      paragraphs: [
        "Focus Planner is free for now. If we introduce paid plans, we'll tell you in advance and you'll choose whether to pay; anything you've already made stays yours.",
      ],
    },
    {
      heading: "Changes and availability",
      paragraphs: [
        "We keep improving the app, so features can change. We aim to keep it running smoothly but can't promise it will never be down or lose something — keep your own copy of anything you can't afford to lose. We may suspend accounts that break these terms.",
      ],
    },
    {
      heading: "Liability",
      paragraphs: [
        "The app is provided as it is. As far as the law allows, we aren't liable for indirect losses, or for losses from your use of the app beyond what you've paid us in the last 12 months. Nothing here limits rights you have as a consumer under the law.",
      ],
    },
    {
      heading: "Law",
      paragraphs: ["Bulgarian law applies, without taking away the consumer protections of the country you live in."],
    },
    {
      heading: "Changes to these terms",
      paragraphs: ["If we change these terms we'll update the date above and tell you in the app if the change is important."],
    },
  ],
};

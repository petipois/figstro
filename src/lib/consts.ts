export const siteUrl = "https://figstro.petipois.com";
export const logo = "/images/logo.png";

/** Credits every new account starts with. */
export const defaultCredits = 1;
/** Credits added by one purchase of the credit pack. */
export const packCredits = 20;
/** Shown if the live Stripe price can't be fetched. */
export const fallbackPackPrice = "$9.99";

export const navLinks = [
  { label: "How it works", link: "/#how-it-works" },
  { label: "Pricing", link: "/#pricing" },
];

export const loggedInLinks = [
  { label: "Convert", link: "/converter" },
  { label: "Credits", link: "/checkout" },
  { label: "Account", link: "/profile" },
];

export const howItWorksSteps = [
  {
    number: 1,
    title: "Connect Figma, paste a link",
    content:
      "Add your Figma personal access token once, then paste any file link your account can open. No plugin, no export.",
  },
  {
    number: 2,
    title: "We read your frames",
    content:
      "Figstro walks your top-level frames, pulls out text, colours and spacing, and works out what each one is: hero, navbar, footer, cards…",
  },
  {
    number: 3,
    title: "Drop in the components",
    content:
      "Copy each .astro file or download a zip with an index page that already imports everything.",
  },
];

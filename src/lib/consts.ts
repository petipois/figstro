export const siteUrl = "https://figstro.petipois.com";
export const logo = "/images/logo.png";

/** Public GitHub repository, used for the "Star on GitHub" button. */
export const githubRepo = "petipois/figstro";

export const navLinks = [
  { label: "How it works", link: "/#how-it-works" },
  { label: "FAQ", link: "/#faq" },
];

export const loggedInLinks = [
  { label: "Convert", link: "/converter" },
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

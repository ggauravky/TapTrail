/** "If something doesn’t work" as "if-something-doesnt-work". */
export const sectionId = (title: string) =>
  title
    .toLowerCase()
    .replaceAll(/['’]/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");

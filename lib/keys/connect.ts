/** What someone types to connect an app. Used by the landing page, the guide and the Assistants page. */
export const PLACEHOLDER = "YOUR_KEY";

export const commandFor = (endpoint: string, key: string = PLACEHOLDER) =>
  `claude mcp add --transport http --scope user taptrail ${endpoint} --header "Authorization: Bearer ${key}"`;

/**
 * Public pages name only apps that were really tried. Set this to true once the
 * Claude app has been connected and has made a link, and its tab appears.
 */
export const CLAUDE_APP_TESTED: boolean = false;

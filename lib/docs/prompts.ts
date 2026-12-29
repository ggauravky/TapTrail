export type Prompt = { ask: string; get: string };
export type PromptGroup = { name: string; about?: string; prompts: Prompt[] };

/** What people can write. Each one fits a tool of the MCP server. */
export const promptGroups: PromptGroup[] = [
  {
    name: "Shorten a link",
    prompts: [
      { ask: "Shorten https://example.com/spring-menu", get: "A short link, with a name taken from the address if it has a readable one." },
      { ask: "Shorten https://example.com/a1b2c3 with random text", get: "A short link with a random code." },
      { ask: "Make a new short link for https://example.com/spring-menu, even if I have one", get: "A second link to the same address, so you can count both apart." },
    ],
  },
  {
    name: "Choose the name",
    about: "Everyone can see a short link, so keep private details out of its name.",
    prompts: [
      { ask: "Shorten https://example.com/open-day and name it open-day", get: "Exactly this name. If it is taken, you get free ones to choose from." },
      { ask: "Shorten https://example.com, it’s my portfolio", get: "A name that fits, such as “portfolio”." },
    ],
  },
  {
    name: "Find a link",
    prompts: [
      { ask: "Where is my menu link?", get: "Links whose name, address or tag fits." },
      { ask: "Show my 10 newest links", get: "A list with the name and the address of each." },
      { ask: "Do I already have a short link for https://example.com/spring-menu?", get: "The link, if you have one." },
    ],
  },
  {
    name: "Check clicks",
    prompts: [
      { ask: "How many clicks did my menu link get this week?", get: "Clicks for 7 days, and for the 7 days before." },
      { ask: "Compare the clicks of my poster links in the last 30 days", get: "The numbers for each link, which the assistant compares." },
      { ask: "Did my portfolio link get more clicks than in the 90 days before?", get: "Both numbers." },
    ],
  },
  {
    name: "Make a QR code",
    about: "Colours, logos and posters are on the website.",
    prompts: [
      { ask: "Make a QR code for my menu link", get: "A black and white picture, 1024 pixels wide." },
      { ask: "Shorten https://example.com/open-day, name it open-day, and make a QR code", get: "The link and its code." },
    ],
  },
  {
    name: "Turn a link off or on",
    about: "This works for every visitor at once. An assistant can never delete a link.",
    prompts: [
      { ask: "Turn off my old event link", get: "The link stops. If several fit, the assistant asks which one." },
      { ask: "Turn my event link on again", get: "The link opens again." },
    ],
  },
  {
    name: "Several links at once",
    prompts: [
      {
        ask: "Shorten these and name them red-flyer, blue-flyer and window: https://example.com/a https://example.com/b https://example.com/c",
        get: "Three links. Up to 10 addresses fit into one message.",
      },
      { ask: "Shorten https://example.com/open-day three times, for a poster, a flyer and an email, so I can compare them", get: "Three links to the same page, each with clicks of its own." },
    ],
  },
  {
    name: "In Hinglish",
    about: "Write in the language you use every day. How well it works depends on your assistant.",
    prompts: [
      { ask: "Is link ko chhota kar do: https://example.com/spring-menu", get: "A short link." },
      { ask: "https://example.com ka short link banao, naam portfolio rakhna", get: "A short link named “portfolio”." },
      { ask: "Mera menu wala link kahan hai?", get: "Links that fit “menu”." },
      { ask: "Is hafte mere portfolio link par kitne clicks aaye?", get: "Clicks for 7 days." },
      { ask: "Mere menu link ka QR code bana do", get: "A QR code." },
      { ask: "Purana event link band kar do", get: "The link stops for every visitor." },
    ],
  },
];

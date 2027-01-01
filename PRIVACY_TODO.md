# Privacy page: what to change

This list says what it has to say so that it matches what TapTrail does. It is updated with every phase. It is not legal advice.

**Change the page in the same release as the feature.** Until then the page is wrong about the points in the first table.

## Phase 1: deleting links

### Sentences that are no longer true

| On the page now | Why it is wrong | It has to say |
| --- | --- | --- |
| Your choices: "To have your account and links **deleted** … open an issue on GitHub" | Nothing is erased. Deleting hides and closes. | What really happens on such a request, see [the open decision](#you-have-to-decide) |
| Your choices: "You can … turn a link off at any time" | Not complete. | You can also delete a link. It stops working and disappears from your pages, but TapTrail keeps it and its clicks |
| What admins can see: "Admins can disable a link, block an account and block destinations" | Not complete. | Admins can also delete a link, and bring back a link that you or an admin deleted |
| What admins can see: "Every such change is logged with the admin's email address, what they changed, and when" | Not complete. | For a deletion, the log also has the reason the admin wrote. When a link is brought back, it has who deleted it (its owner or an admin) and when |

### What has to be added

- Deleted links are kept without an end date: short name, address, settings, tags, password hash, clicks and visitor codes.
- TapTrail stores when a link was deleted and the account ID of who deleted it.
- Admins still see deleted links, with their address, owner and clicks. The page says "all short links", which readers will not take to include deleted ones.
- The name of a deleted link is never given out again, so that nobody can take over a printed link.
- Reports about a link stay when its owner deletes it.

### Already missing before this phase

- When you delete your account, your links stop working, but the links, their clicks and your account ID are kept.
- There is no end date for click data. Only the network code is erased, within 7 days.

## QR studio, phase 1: styles and brand kit

No sentence on the page becomes untrue. What has to be added:

- TapTrail stores the QR styles you save (name, colours, shapes), your brand colours, and your logos. A logo is stored only when you save it with a style or the brand kit. Until then it stays on your device.
- Logos are made smaller in the browser, and text, dates and places inside the file are taken out. The original file is never sent.
- Only you can open your saved logos in TapTrail. They sit in the same database as your links, so whoever runs it can technically see them.
- A deleted style is hidden but kept. A logo you no longer use is kept too. Neither has an end date.

## QR templates

True once this version is live. What has to be added:

- TapTrail stores the designs you save: their name, texts, colours, logo, link and tracking tag. Do not put private details in a design that you would not print.
- Scans of a design are counted with its tag. They are the same clicks as before, with the same details, and no new information about visitors is collected.
- A deleted design is hidden but kept, with its tag, and has no end date.
- Codes, PDFs and ZIP files are made on your device. TapTrail does not get a copy.

## Image links

True once this version is live and the Cloudinary keys are set. What has to be added:

- When you make an image link, TapTrail stores the picture, its title, size and date. The file sits at Cloudinary, a company in the USA, which handles it for TapTrail.
- Place, camera and owner details inside the file are removed on your device before the upload. Cloudinary then keeps only a new copy without them.
- Anyone with the link can see the picture, unless the link has a password or a click limit. Search engines are told not to list it.
- A picture is shown by TapTrail itself, so Cloudinary does not learn who looks at it.
- When you turn off or delete the link, the picture is no longer shown, but the file is kept, with no end date.
- One exception: an admin can erase an illegal or harmful picture for good. The log keeps who did it, when and why.
- Admins can look at the picture of any link, to check reports.

## Security page for admins

Add with this release:

- When an account reaches a limit, such as links per day, TapTrail saves which limit, the hour and how often, with the account ID. Admins see it. There is no end date.
- Refused requests of visitors are saved as totals for each hour, without anything about the person.
- To stop floods, the network address is held in the server's memory for a short time and never saved.
- Admins can sign a person out on all devices and turn off their API keys and apps.

## Bio pages

Already written into the page: what is stored, what visitors see, that earlier names, photos and removed links are kept, and what admins can see and do. Still open:

- There is no end date for earlier photos and names, see [the open decision](#you-have-to-decide).
- When someone deletes their account, the page goes offline at once. Its texts, photo and name are kept.

## API, CSV uploads and teams

Already written into the page: what is stored for API keys, uploads, teams and invites, who sees names and addresses, and what admins see. Still open:

- The address of an invited person is stored without their agreement, and has no end date. Decide how long to keep invites that nobody accepted.
- Stored answers for an "Idempotency-Key" and the rows of uploaded files have no end date.
- When someone deletes their account, invites that were sent to their address keep it. The page says so.

## A link pasted on the landing page

True once the new landing page is live. Change the page in the same release:

- Under “Cookies and browser storage”, the sentence "If you only read the public pages, you get no cookie" stays true. Pasting a link is more than reading.
- The table there needs one more row. What for: "The link you pasted, until you sign in". When: "When you press Shorten on the home page". How long: "Up to 30 minutes".
- That cookie holds the long address, the short name and a random number. TapTrail stores the address only once you are signed in and the link is made. Closing the popup deletes the cookie.
- To stop abuse, TapTrail counts pasted links per network for ten minutes, with the same coded network as for sign-ins.

## Coming in later phases

Not built yet. Add each point when its phase goes live, not before.

- **Phase 2:** the time of each sign-in. Browser and device are not stored any more. From which date they are collected. Admins see them together with your links, clicks and reports on one page, and can download a list of users.
- **Phase 3:** messages sent with the feedback button, and who sent them. Logs with a request number.

Google Safe Browsing is already on the page.

## You have to decide

1. **What happens when someone asks you to erase their data?** The rule "never erase" can conflict with privacy law. The EU's GDPR and India's DPDP Act both give people a right to erasure, with exceptions. Until you decide, the page must not promise a deletion that does not happen.
2. **How long is data kept, and why?** "Forever" needs a reason that you can explain.
3. **A private way to contact you.** The page sends people to public GitHub issues, where a request shows who they are.

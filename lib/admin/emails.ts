type Address = { emailAddress: string; verification: { status: string } | null };

/** Clerk's development sign-in accepts a public code for these addresses. */
const isTestAddress = (email: string) => email.includes("+clerk_test");

/**
 * The first verified address that is on the list, or null. An empty list means
 * nobody. Addresses are compared whole, only upper and lower case are ignored.
 */
export function listedEmail(
  list: string,
  addresses: Address[],
  { allowTestAddresses = false } = {},
): string | null {
  const admins = new Set(list.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
  for (const { emailAddress, verification } of addresses) {
    const email = emailAddress.trim().toLowerCase();
    if (verification?.status !== "verified" || !admins.has(email)) continue;
    if (allowTestAddresses || !isTestAddress(email)) return email;
  }
  return null;
}

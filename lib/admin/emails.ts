type Account = { email: string; emailVerified: boolean };

/**
 * The account's address if it is verified and on the list, or null. An empty list
 * means nobody. Addresses are compared whole, only upper and lower case are ignored.
 */
export function listedEmail(list: string, account: Account): string | null {
  const email = account.email.trim().toLowerCase();
  const admins = list.split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return account.emailVerified && admins.includes(email) ? email : null;
}

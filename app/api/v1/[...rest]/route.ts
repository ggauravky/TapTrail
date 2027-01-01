/** Programs expect JSON, also for an address that does not exist. */
const missing = () =>
  Response.json(
    { error: { code: "not_found", message: "There is no such address in the API. See /docs/api." } },
    { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );

export { missing as DELETE, missing as GET, missing as PATCH, missing as POST, missing as PUT };

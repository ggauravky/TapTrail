/** Every kind of problem, with its status. The OpenAPI file and the documentation list the same. */
export const problems = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  name_taken: 409,
  request_running: 409,
  too_large: 413,
  invalid: 422,
  confirm_on_website: 422,
  key_reused: 422,
  too_many_requests: 429,
  server_error: 500,
  unavailable: 503,
} as const;
export type Problem = keyof typeof problems;

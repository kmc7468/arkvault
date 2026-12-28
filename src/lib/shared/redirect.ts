const DEFAULT_REDIRECT_PATH = "/home";

// Only same-origin paths are allowed to prevent open redirects
export const getRedirectPath = (url: URL) => {
  const path = url.searchParams.get("redirect");
  return path && /^\/(?![/\\])/.test(path) ? path : DEFAULT_REDIRECT_PATH;
};

export const withRedirectPath = (path: string, redirectPath: string) => {
  return `${path}?redirect=${encodeURIComponent(redirectPath)}`;
};

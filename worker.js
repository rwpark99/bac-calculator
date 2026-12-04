const DEST = 'https://sulkkae.pages.dev';
export default {
  async fetch(req) {
    const u = new URL(req.url);
    return Response.redirect(DEST + u.pathname + u.search, 301);
  },
};

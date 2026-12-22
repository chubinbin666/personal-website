import { serveGuide } from './guide.mjs';
export default {
  fetch(request, env) {
    if (new URL(request.url).pathname === '/api/yonghegong') return serveGuide(request, env);
    return env.ASSETS.fetch(request);
  }
};

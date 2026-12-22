import { serveGuide } from '../../server/guide.mjs';
export const onRequest = ({request, env}) => serveGuide(request, env);

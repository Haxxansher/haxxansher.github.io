import { getDatabase } from '@netlify/database';
import { createApp } from '../../src/app.mjs';
import { blobFiles } from '../../src/files.mjs';

const env = k => Netlify.env.get(k);
let app;
export default (req, context) => {
  app ??= createApp({ db: getDatabase().pool, files: blobFiles(context.deploy?.context), env });
  return app(req, { ip: context.ip });
};
export const config = { path: '/api/*' };

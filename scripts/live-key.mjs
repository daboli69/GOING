// The key that lets GOING write to its live Worker, made from the Cloudflare token so there is one secret to set up. The token cannot be
// worked out from it. Printed only into the deploy step (scripts/live-key.mjs | wrangler secret put).
import {createHmac} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const liveKey=token=>token?.trim()?createHmac('sha256',token.trim()).update('going-live-prices write key').digest('hex'):null;
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){const k=liveKey(process.env.CLOUDFLARE_API_TOKEN);if(!k)process.exit(1);process.stdout.write(k);}

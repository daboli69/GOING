import {DurableObject} from 'cloudflare:workers';
// Keeps the latest file only. A separate module, so the tests can load index.mjs without Cloudflare.
export class Board extends DurableObject{
  constructor(ctx,env){super(ctx,env);ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS file(id INTEGER PRIMARY KEY, body TEXT)');}
  async read(){return this.ctx.storage.sql.exec('SELECT body FROM file WHERE id=1').toArray()[0]?.body??null;}
  async write(body){this.ctx.storage.sql.exec('INSERT OR REPLACE INTO file(id,body) VALUES(1,?)',body);}
}

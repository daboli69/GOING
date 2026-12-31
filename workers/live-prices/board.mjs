import {DurableObject} from 'cloudflare:workers';
import {find,save} from './slips.mjs';
// Keeps the latest NBA live file (the object named "nba") and the bet slip numbers (the object named "slips"), and the +EV lists ("ev"). A separate module, so the
// tests can load index.mjs without Cloudflare.
const files={nba:1,targets:2,'ev-nba':3,'ev-nfl':4,'ev-nba-prices':5,'ev-nfl-prices':6,'ev-fbs':7,'ev-fbs-prices':8};
const slot=what=>{const id=files[what];if(!id)throw new Error('no slot for '+what);return id;};
export class Board extends DurableObject{
  constructor(ctx,env){
    super(ctx,env);
    for(const q of ['file(id INTEGER PRIMARY KEY, body TEXT)','slips(id TEXT PRIMARY KEY, sport TEXT, start INTEGER, body TEXT) WITHOUT ROWID','seen(sport TEXT PRIMARY KEY, body TEXT)'])
      ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS '+q);
    // The first version kept games in a table that cost two written rows a game. This one costs one.
    if(this.all("SELECT name FROM sqlite_master WHERE type='table' AND name='games'").length){this.all('INSERT OR IGNORE INTO slips SELECT id,sport,start,body FROM games');this.all('DROP TABLE games');}
    this.tidy();
  }
  // A name without a slot was once written under the next free number.
  tidy(){this.all('DELETE FROM file WHERE id>?',Math.max(...Object.values(files)));}
  all(q,...x){return this.ctx.storage.sql.exec(q,...x).toArray();}
  async read(what='nba'){return this.all('SELECT body FROM file WHERE id=?',slot(what))[0]?.body??null;}
  async write(body,what='nba',news=''){
    this.all('INSERT OR REPLACE INTO file(id,body) VALUES(?,?)',slot(what),body);
    if(news)for(const s of this.ctx.getWebSockets())try{s.send(news);}catch{}
  }
  // An open NBA Live page. The object can sleep while the sockets stay open, and a message out costs nothing on the free plan.
  async fetch(){
    if(this.ctx.getWebSockets().length>=2000)return new Response(null,{status:503});
    const [page,here]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(here);
    return new Response(null,{status:101,webSocket:page});
  }
  webSocketMessage(){}   // a page has nothing to say
  webSocketClose(s){try{s.close();}catch{}}
  // Unpacked games stay in memory while the object is awake.
  get store(){
    const memory=this.memory??=new Map();
    return {
      games:sport=>[...(memory.get(sport)??memory.set(sport,new Map(this.all('SELECT id,body FROM slips WHERE sport=?',sport).map(r=>[r.id,JSON.parse(r.body)]))).get(sport)).values()],
      putGame:(id,sport,start,x)=>{this.all('INSERT OR REPLACE INTO slips(id,sport,start,body) VALUES(?,?,?,?)',id,sport,start,JSON.stringify(x));memory.get(sport)?.set(id,x);},
      dropGame:id=>{this.all('DELETE FROM slips WHERE id=?',id);for(const m of memory.values())m.delete(id);},
      seen:sport=>JSON.parse(this.all('SELECT body FROM seen WHERE sport=?',sport)[0]?.body??'null'),
      putSeen:(sport,x)=>{this.all('INSERT OR REPLACE INTO seen(sport,body) VALUES(?,?)',sport,JSON.stringify(x));}
    };
  }
  // Text in and out, so the public side of the Worker spends no time on it.
  async saveSlips(body){try{return {ok:save(this.store,JSON.parse(body))};}catch(e){return {error:e.message};}}
  async findSlips(body){try{return JSON.stringify(find(this.store,JSON.parse(body)));}catch{return null;}}
}

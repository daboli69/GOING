import {DurableObject} from 'cloudflare:workers';
import {find,save} from './slips.mjs';
// Keeps the latest NBA live file (the object named "nba") and the bet slip numbers (the object named "slips"). A separate module, so the
// tests can load index.mjs without Cloudflare.
export class Board extends DurableObject{
  constructor(ctx,env){
    super(ctx,env);
    for(const q of ['file(id INTEGER PRIMARY KEY, body TEXT)','games(id TEXT PRIMARY KEY, sport TEXT, start INTEGER, body TEXT)','seen(sport TEXT PRIMARY KEY, body TEXT)'])
      ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS '+q);
  }
  all(q,...x){return this.ctx.storage.sql.exec(q,...x).toArray();}
  async read(){return this.all('SELECT body FROM file WHERE id=1')[0]?.body??null;}
  async write(body){this.all('INSERT OR REPLACE INTO file(id,body) VALUES(1,?)',body);}
  // Unpacked games stay in memory while the object is awake.
  get store(){
    const memory=this.memory??=new Map();
    return {
      games:sport=>[...(memory.get(sport)??memory.set(sport,new Map(this.all('SELECT id,body FROM games WHERE sport=?',sport).map(r=>[r.id,JSON.parse(r.body)]))).get(sport)).values()],
      putGame:(id,sport,start,x)=>{this.all('INSERT OR REPLACE INTO games(id,sport,start,body) VALUES(?,?,?,?)',id,sport,start,JSON.stringify(x));memory.get(sport)?.set(id,x);},
      dropGame:id=>{this.all('DELETE FROM games WHERE id=?',id);for(const m of memory.values())m.delete(id);},
      seen:sport=>JSON.parse(this.all('SELECT body FROM seen WHERE sport=?',sport)[0]?.body??'null'),
      putSeen:(sport,x)=>{this.all('INSERT OR REPLACE INTO seen(sport,body) VALUES(?,?)',sport,JSON.stringify(x));}
    };
  }
  // Text in and out, so the public side of the Worker spends no time on it.
  async saveSlips(body){try{return {ok:save(this.store,JSON.parse(body))};}catch(e){return {error:e.message};}}
  async findSlips(body){try{return JSON.stringify(find(this.store,JSON.parse(body)));}catch{return null;}}
}

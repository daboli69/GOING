// Code that only one page uses. app.mjs loads it with that page's data, so the other NBA and NFL pages do not download it.
// scripts/build.mjs reads this list to preload the right files.
const code={
  'court':()=>import('./nba-king-trends.mjs'),
  'nba-prop-leans':()=>import('./nba-prop-leans-page.mjs'),
  'nba-parlays':()=>import('./nba-parlays.mjs'),
  'nba-jackpot':()=>import('./nba-jackpot-page.mjs'),
  'nba-spots':()=>import('./nba-spots-page.mjs'),
  'nba-fair':()=>import('./nba-fair-page.mjs'),
  'nba-sgp':()=>import('./nba-sgp.mjs'),
  'nba-lab':()=>import('./nba-lab.mjs'),
  'nba-roles':()=>import('./nba-role-view.mjs'),
  'nfl-tdboard':()=>import('./nfl-td-board.mjs'),
  'nfl-td-jackpot':()=>import('./nfl-td-jackpot-page.mjs'),
  'nfl-parlays':()=>import('./nfl-parlays.mjs'),
  'nfl-target-odds':()=>import('./nfl-target-odds-page.mjs'),
  'nfl-sgp':()=>import('./nfl-sgp.mjs'),
  'nfl-preview':()=>import('./nfl-preview-code.mjs')
};
// Loaded modules, by page.
export const pageCode={};
export async function loadPageCode(id){if(code[id])pageCode[id]??=await code[id]();}

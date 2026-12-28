// NBA players that one feed lists by a nickname and another by the full name. Every NBA name comparison goes through here.
// Keys and values are lower case with single spaces and no suffix.
const nicknames={'alexandre sarr':'alex sarr','airious bailey':'ace bailey','nicolas claxton':'nic claxton','nahshon hyland':'bones hyland'};
const joined=Object.fromEntries(Object.entries(nicknames).map(pair=>pair.map(name=>name.replaceAll(' ',''))));
export const commonName=name=>nicknames[name]??joined[name]??name;
// Letters and digits only, without a Jr. or III, for matching a name across feeds.
export const nbaName=name=>commonName(String(name||'').normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu,'').toLowerCase()
  .replace(/\s+(jr|sr|ii|iii|iv|v)\s*$/,'').replace(/\s/g,''));

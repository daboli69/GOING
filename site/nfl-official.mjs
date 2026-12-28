// The league's own stat rules on a play-by-play row (columns in scripts/normalize.py), so GOING's player lines match what a book
// settles on: a kneel is a carry, a spike is a pass attempt, a sack is neither, and two-point tries (no down) do not count.
const try2=p=>p[24]===null&&p[3]!=null;
export const isRush=p=>!!p[12]&&(p[1]==='run'&&!try2(p)||p[1]==='qb_kneel');
export const isPass=p=>!!p[10]&&!p[28]&&(p[1]==='pass'&&!try2(p)||p[1]==='qb_spike');
export const isTarget=p=>!!p[11]&&p[1]==='pass'&&!try2(p);

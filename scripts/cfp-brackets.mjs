// 2026 selection and fixed bowl paths, verified against the CFP bracket and ESPN event IDs.
const game=(key,id,sources,bowl=null)=>({key,id,sources,bowl});
export const cfpBrackets={
  2026:{
    source:'https://collegefootballplayoff.com/news/2026/12/6/inside-rankings',
    schedule:'https://collegefootballplayoff.com/sports/2024/5/15/2026-27-schedule',
    teams:[
      ['61','Georgia'],['254','Utah'],['87','Notre Dame'],['154','Wake Forest'],
      ['251','Texas'],['2633','Tennessee'],['2390','Miami'],['252','BYU'],
      ['84','Indiana'],['2641','Texas Tech'],['2294','Iowa'],['68','Boise State'],
    ].map(([id,name],i)=>({id,name,seed:i+1})),
    rounds:[
      {name:'First round',games:[
        game('r8','401874295',[9,8]),game('r5','401874297',[12,5]),
        game('r6','401874296',[11,6]),game('r7','401874298',[10,7]),
      ]},
      {name:'Quarterfinals',games:[
        game('q1','401874342',['r8',1],'Peach Bowl'),game('q4','401874321',['r5',4],'Rose Bowl'),
        game('q3','401874320',['r6',3],'Cotton Bowl'),game('q2','401874299',['r7',2],'Fiesta Bowl'),
      ]},
      {name:'Semifinals',games:[
        game('s1','401874300',['q4','q1'],'Orange Bowl'),game('s2','401874301',['q3','q2'],'Sugar Bowl'),
      ]},
      {name:'National championship',games:[
        game('final','401874322',['s1','s2'],'Allegiant Stadium'),
      ]},
    ],
  },
};

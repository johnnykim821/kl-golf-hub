export function summarize(pars:readonly number[],strokes:readonly (number|null)[]) {
  if (pars.length !== 18 || strokes.length !== 18) throw new Error('需要18洞记分卡');
  const score = {front:0,back:0,total:0,played:0,relative:0,pars:0,birdies:0,eagles:0,holeInOnes:0};
  for (const [i,par] of pars.entries()) {
    const n=strokes[i];
    if (![3,4,5].includes(par)) throw new Error('标准杆无效');
    if (n===null) continue;
    if (!Number.isInteger(n) || n<par-2 || n>2*par) throw new Error('杆数超出范围');
    score[i<9?'front':'back']+=n;
    score.total+=n;
    score.played++;
    score.relative+=n-par;
    if (n===1) score.holeInOnes++;
    else if (n===par-2) score.eagles++;
    else if (n===par-1) score.birdies++;
    else if (n===par) score.pars++;
  }
  return score;
}

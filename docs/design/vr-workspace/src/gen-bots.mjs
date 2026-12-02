import fs from 'fs';
const R='/home/b/Work/.dork-bot-worktrees/vr-workspace';
const S = await import(R+'/lib/sprites.ts');
const colors={assistant:'#4CC38A',chief:'#F25F5C',design:'#5AB0F2',mobile:'#F2A65A',schedules:'#D9DCE3',homelab:'#3FC1C9',scout:'#F06A9A',coder:'#8B7CF6'};
const out={};
for (const [n,c] of Object.entries(colors)){
  const ch=({assistant:'robot',chief:'robot',design:'robot',mobile:'owl',schedules:'robot',homelab:'ghost',coder:'frog',scout:'cat'})[n]; out[n]={color:c,character:ch,svg:{}};
  for(const m of S.MOODS){ const frames=[]; for(let t=0;t<(m==='talking'?2:1);t++){
    const f=S.framePaths(S.renderFrame(ch,c,S.frameSpec(m,t+ (m==='done'?2:0),3)));
    frames.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S.CANVAS} ${S.CANVAS}" shape-rendering="crispEdges">`+f.map(p=>`<path d="${p.d}" fill="${p.color}"/>`).join('')+'</svg>');}
    out[n].svg[m]=frames; }
  console.log(n,ch);
}
fs.writeFileSync('bots.js','window.VRBOTS='+JSON.stringify(out)+';');

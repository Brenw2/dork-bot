import fs from 'fs';
const T = await import('/home/b/Work/.dork-bot-worktrees/vr-workspace/lib/themes.ts');
fs.writeFileSync('themes.js','window.VRTHEMES='+JSON.stringify(T.THEMES)+';');
for (const [k,v] of Object.entries(T.THEMES)) console.log(k, v.colors.user, v.colors.userText, v.colors.needsYou, v.colors.depth, v.colors.badgeText, v.colors.send, JSON.stringify(v.pixel?.radii), v.pixel?.caps, v.shape.square);

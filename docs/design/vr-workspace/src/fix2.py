p='shots2.js'; s=open(p).read()
# talk
s=s.replace("const cam = { W, H, persp: 800, yaw: 24 };","const cam = { W, H, persp: 800, yaw: 16 };")
s=s.replace("const [bx, by] = P(cam, 36, -4, C.R_BOT);","const [bx, by] = P(cam, 32, -4, C.R_BOT);")
a=s.index("  const anns = extra.noAnn ? [] : [\n    [1, W - 330")
b=s.index("  return shot(id, th, { W, H, persp: 800, yaw: 24")
s=s[:a]+"""  const q = (az, el, R) => P(cam, az, el, R);
  const anns = extra.noAnn ? [] : [
    [1, W - 150, H - 70], [2, ...q(0, 6, C.R_BOARD)], [3, ...q(32, 15, C.R_BOT - 40)], [4, ...q(6, -4, C.R_BOARD)],
  ];
"""+s[b:]
s=s.replace("persp: 800, yaw: 24, content, hud, anns","persp: 800, yaw: 16, content, hud, anns")
# group
a=s.index("  const anns = extra.noAnn ? [] : [\n    [1, 40, 60")
b=s.index("  return shot(id, th, { W, H, persp: 760")
s=s[:a]+"""  const cam = { W, H, persp: 760, yaw: 0 }, q = (az, el, R) => P(cam, az, el, R);
  const anns = extra.noAnn ? [] : [
    [1, ...q(0, 6, C.R_BOARD)], [2, ...q(32, 4, C.R_BOT)], [3, ...q(-32, 15, C.R_BOT - 40)], [4, ...q(-6, -19, C.R_BOARD)],
  ];
"""+s[b:]
# busy
a=s.index("  const anns = extra.noAnn ? [] : [\n    [1, 30, 70")
b=s.index("  return shot(id, th, { W, H, persp: 800, yaw: 36")
s=s[:a]+"""  const cam = { W, H, persp: 800, yaw: 30 }, q = (az, el, R) => P(cam, az, el, R);
  const anns = extra.noAnn ? [] : [
    [1, ...q(47 - 14, 13, C.R_INSPECT)], [2, ...q(47 - 15, 0, C.R_INSPECT)], [3, ...q(47 - 14, -14, C.R_INSPECT)],
  ];
"""+s[b:]
s=s.replace("yaw: 36, content, anns","yaw: 30, content, anns")
s=s.replace("board({ bot: 'mobile', msgs: '', sub: 'gemma4:31b · Dork', placeholder: 'Message mobile' })","board({ bot: 'mobile', dim: .45, msgs: msgBot('mobile', '9:06 AM', 'PR is up, tests pass. Waiting on Design’s PASS.', fsB), sub: 'gemma4:31b · Dork', placeholder: 'Message mobile' })")
open(p,'w').write(s)

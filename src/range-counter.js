/* =====================================================================
   DIGI 235 any-range up counter (2x 74112 + 74LS20 + 7447), restyled
   for KSAN. window.KSANRangeCounter(host) mounts it.
   ===================================================================== */
(function () {
  'use strict';
  var BODY = "<div class=\"rc-wrap\">\n<div class=\"rc-head\"><span class=\"rc-k\">DIGI 235 \u00b7 any-range up counter</span><p>Two 74112 JK flip-flops (ripple) + one 74LS20 + a 7447 driving a common-anode display. Pick a start and an end, then clock it through.</p></div>\n\n<div style=\"display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:0 0 14px;font-size:14px;color:var(--text-secondary)\">\n<label>Start <select data-rc=\"st\"></select></label>\n<label>End <select data-rc=\"en\"></select></label>\n<button data-rc=\"clk\">Clock pulse</button>\n<button data-rc=\"run\">Auto run</button>\n<span data-rc=\"err\" style=\"font-size:13px;color:var(--text-danger)\"></span>\n</div>\n\n<div class=\"top\">\n<div class=\"panel\">\n<svg data-rc=\"seg\" width=\"150\" height=\"210\" viewBox=\"0 0 150 210\"></svg>\n<svg data-rc=\"leds\" width=\"210\" height=\"150\" viewBox=\"0 0 210 150\"></svg>\n<div style=\"font-size:13px;line-height:1.8;color:var(--text-secondary)\">\n<div style=\"font-weight:600;color:var(--text-primary)\">7447 \u2192 display</div>\n<div>a \u2190 pin 13</div><div>b \u2190 pin 12</div><div>c \u2190 pin 11</div><div>d \u2190 pin 10</div><div>e \u2190 pin 9</div><div>f \u2190 pin 15</div><div>g \u2190 pin 14</div>\n</div>\n</div>\n<div class=\"info\">\n<div class=\"ln\">Count: <span data-rc=\"num\" class=\"mono\">3</span></div>\n<div class=\"ln\">Counter outputs D C B A: <span data-rc=\"bits\" class=\"mono\">0011</span></div>\n<div class=\"ln\">Segments lit: <span data-rc=\"lit\" class=\"mono\" style=\"min-width:7ch\"></span></div>\n<div class=\"ln\" data-rc=\"seq\"></div>\n<div data-rc=\"msg\"></div>\n</div>\n</div>\n\n<div class=\"grid\">\n<div class=\"schem\"><svg data-rc=\"sch\" width=\"100%\" viewBox=\"0 0 680 535\"></svg></div>\n<div class=\"steps\">\n<div style=\"font-size:13px;color:var(--text-secondary);line-height:1.4\">Hover a step to preview its wires. Click to keep them on.</div>\n<div class=\"ctl\"><button data-rc=\"all\">Show all</button><button data-rc=\"none\">Clear</button></div>\n<div class=\"step\" data-g=\"pwr\"><span class=\"bx\"></span><div class=\"t\">1. Power</div><div class=\"d\">Pin 16 \u2192 +5V, pin 8 \u2192 GND</div></div>\n<div class=\"step\" data-g=\"jk\"><span class=\"bx\"></span><div class=\"t\">2. J and K high</div><div class=\"d\">Pins 3, 2, 11, 12 \u2192 +5V</div></div>\n<div class=\"step\" data-g=\"clk\"><span class=\"bx\"></span><div class=\"t\">3. Clock in</div><div class=\"d\">Clock source \u2192 U1 pin 1</div></div>\n<div class=\"step\" data-g=\"rip\"><span class=\"bx\"></span><div class=\"t\">4. Ripple chain</div><div class=\"d\">Each Q \u2192 next clock input</div></div>\n<div class=\"step\" data-g=\"out\"><span class=\"bx\"></span><div class=\"t\">5. Outputs A to D</div><div class=\"d\">Q pins \u2192 7447 and LEDs</div></div>\n<div class=\"step\" data-g=\"nand\"><span class=\"bx\"></span><div class=\"t\">6. End: NAND inputs</div><div class=\"d\">Tap 1 bits of END + 1, rest \u2192 +5V</div></div>\n<div class=\"step\" data-g=\"sset\"><span class=\"bx\"></span><div class=\"t\">7. Start: S pins (set)</div><div class=\"d\">1 bits \u2192 PRESET, 0 bits \u2192 +5V</div></div>\n<div class=\"step\" data-g=\"rset\"><span class=\"bx\"></span><div class=\"t\">8. Start: R pins (reset)</div><div class=\"d\">0 bits \u2192 PRESET, 1 bits \u2192 +5V</div></div>\n</div>\n</div>\n\n<div style=\"display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin:8px 0 14px;font-size:13px;color:var(--text-secondary)\">\n<span><span style=\"display:inline-block;width:18px;height:3px;background:var(--text-primary);vertical-align:middle\"></span> hardwired, never moves</span>\n<span><span style=\"display:inline-block;width:18px;height:3px;background:#D32F2F;vertical-align:middle\"></span> tied to the +5V rail</span>\n<span><span style=\"display:inline-block;width:18px;height:3px;background:#D85A30;vertical-align:middle\"></span> PRESET net (flashes purple when it fires)</span>\n<span><span style=\"display:inline-block;width:18px;height:3px;background:#1D9E75;vertical-align:middle\"></span> output taps to the NAND, change with end</span>\n<span>Dot = connected. Hop = crossing, not connected.</span>\n</div>\n\n<div class=\"card\"><h2>What changed</h2><div data-rc=\"chg\"></div></div>\n<div class=\"card\"><h2>Set by this range</h2><div data-rc=\"var\"></div></div>\n<div class=\"card\"><h2>Hardwire once (same for every range)</h2>\n<div><b>Power:</b> U1, U2 pin 16 \u2192 +5V, pin 8 \u2192 GND. U3 (74LS20) pin 14 \u2192 +5V, pin 7 \u2192 GND. 7447 pin 16 \u2192 +5V, pin 8 \u2192 GND.</div>\n<div><b>J and K high:</b> U1 pins 3, 2, 11, 12 and U2 pins 3, 2, 11, 12 \u2192 +5V.</div>\n<div><b>Clock:</b> clock source \u2192 U1 pin 1.</div>\n<div><b>Ripple chain:</b> U1 pin 5 (A) \u2192 U1 pin 13. U1 pin 9 (B) \u2192 U2 pin 1. U2 pin 5 (C) \u2192 U2 pin 13.</div>\n<div><b>To 7447:</b> A (U1-5) \u2192 pin 7. B (U1-9) \u2192 pin 1. C (U2-5) \u2192 pin 2. D (U2-9) \u2192 pin 6. <span class=\"ol\">LT</span> pin 3, <span class=\"ol\">BI</span> pin 4, <span class=\"ol\">RBI</span> pin 5 \u2192 +5V.</div>\n<div><b>7447 to display:</b> pins 13, 12, 11, 10, 9, 15, 14 \u2192 segments a to g through current-limiting resistors. Common-anode display, common pin \u2192 +5V (7447 outputs are active low).</div>\n<div><b>Output LEDs (D on the left, A on the right):</b> +5V \u2192 330 \u03a9 \u2192 LED anode, LED cathode \u2192 <span class=\"ol\">Q</span> of each flip-flop: D \u2192 U2 pin 7, C \u2192 U2 pin 6, B \u2192 U1 pin 7, A \u2192 U1 pin 6. TTL sinks current far better than it sources, so the LED lights when <span class=\"ol\">Q</span> is low, which means that bit is 1. This leaves the Q wires free for the 7447 and the NAND.</div>\n<div><b>Flexible jumpers:</b> leave these for last: U3 pins 1, 2, 4, 5, 6 and the S/R pins U1 4, 15, 10, 14 and U2 4, 15, 10, 14. Park each S/R and NAND input on +5V until you know the range.</div>\n</div>\n<div class=\"card\"><h2>The two rules</h2>\n<div><b>A, B, C, D are outputs</b> (the Q of each flip-flop). They always go to the 7447. For the NAND you just tap off the same output wires.</div>\n<div><b>End:</b> NAND decodes END + 1. Tap the output of every bit that is 1 in END + 1 into the 74LS20; tie its unused pins to +5V.</div>\n<div><b>Start:</b> for each bit of the start number, 1 \u2192 that flip-flop's S goes to PRESET (U3 pin 6), 0 \u2192 its R goes to PRESET. The other pin stays on +5V.</div>\n<div style=\"color:var(--text-secondary)\">7447 note: 6 shows without the top bar and 9 without the bottom bar. That's normal.</div>\n</div>\n</div>";
  window.KSANRangeCounter = function (host) {
    host.classList.add('rc');
    host.innerHTML = BODY;
    var Q = function (id) { return host.querySelector('[data-rc="' + id + '"]'); };

const st=Q('st'),en=Q('en'),svg=Q('sch'),segsvg=Q('seg');
for(let i=0;i<=9;i++){st.add(new Option(i,i));en.add(new Option(i,i));}
st.value=3;en.value=7;
let count=3,timer=null,flash=false,prev={s:0,e:9},last={s:3,e:7};
const SEGS={0:'abcdef',1:'bc',2:'abdeg',3:'abcdg',4:'bcfg',5:'acdfg',6:'cdefg',7:'abc',8:'abcdefg',9:'abcfg',10:'deg',11:'cdg',12:'bfg',13:'adfg',14:'defg',15:''};
const GEO={a:[38,14,74,14],g:[38,98,74,14],d:[38,182,74,14],f:[22,28,14,70],b:[114,28,14,70],e:[22,112,14,70],c:[114,112,14,70]};
const LBL={a:[75,8],b:[140,63],c:[140,147],d:[75,204],e:[10,147],f:[10,63],g:[75,92]};
function drawSeg(n){let o='';const on=SEGS[n]||'';
for(const k in GEO){const [x,y,w,h]=GEO[k];const lit=on.includes(k);o+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${lit?'#ff3b2f':'#2a1513'}" opacity="1"/>`;}
for(const k in LBL){const [x,y]=LBL[k];o+=`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" class="ts">${k}</text>`;}
segsvg.innerHTML=o;Q('lit').textContent=on||'none';drawLeds(n);}
function drawLeds(n){
// MSB (D) on the far left, LSB (A) on the far right
const L=[{n:'D',w:8,b:3,p:'U2-7'},{n:'C',w:4,b:2,p:'U2-6'},{n:'B',w:2,b:1,p:'U1-7'},{n:'A',w:1,b:0,p:'U1-6'}];
let o='';
L.forEach((l,k)=>{const x=30+k*50,on=(n>>l.b)&1;
o+=`<text class="th" x="${x}" y="14" text-anchor="middle" dominant-baseline="central">${l.n}</text>`;
if(on)o+=`<circle cx="${x}" cy="52" r="20" fill="#E24B4A" opacity="0.25"/>`;
o+=`<circle cx="${x}" cy="52" r="14" fill="${on?'#ff3b2f':'#3a1210'}" stroke="${on?'#ff8a80':'#5a1d18'}" stroke-width="1.5"/>`;
o+=`<text x="${x}" y="52" text-anchor="middle" dominant-baseline="central" style="font:600 13px Consolas,Menlo,monospace;fill:${on?'#fff':'#7a5a58'}">${on}</text>`;
o+=`<text class="ts" x="${x}" y="86" text-anchor="middle" dominant-baseline="central">${l.w}</text>`;
o+=`<text class="ts" x="${x}" y="104" text-anchor="middle" dominant-baseline="central" style="font-size:10px">${l.p}</text>`;});
o+=`<text class="ts" x="30" y="128" text-anchor="middle" dominant-baseline="central" style="font-size:11px;font-weight:600">MSB</text>`;
o+=`<text class="ts" x="180" y="128" text-anchor="middle" dominant-baseline="central" style="font-size:11px;font-weight:600">LSB</text>`;
o+=`<path d="M48 128 H162" stroke="#5a5d63" stroke-width="1" fill="none"/>`;
Q('leds').innerHTML=o;}
const FF=[{n:'A',c:'U1',J:3,C:1,K:2,S:4,R:15,Q:5,Qb:6},{n:'B',c:'U1',J:11,C:13,K:12,S:10,R:14,Q:9,Qb:7},{n:'C',c:'U2',J:3,C:1,K:2,S:4,R:15,Q:5,Qb:6},{n:'D',c:'U2',J:11,C:13,K:12,S:10,R:14,Q:9,Qb:7}];
const XS=[60,205,350,495],W=100,BT=115,BB=235,RAIL=50,TBUS=85,BBUS=275,BRAIL=300,QY=135,CY=175,KY=215,PX=660;
const ROW=[386,408,430,452],PIN=[1,2,4,5];
const WC='currentColor',PC='#D85A30',NC='#1D9E75',RC='#D32F2F';
function V(x,y1,y2,hops,col,w){let d=`M${x} ${y1}`;hops.filter(h=>h>y1+5&&h<y2-5).sort((a,b)=>a-b).forEach(h=>{d+=` V${h-5} a5 5 0 0 1 0 10`;});d+=` V${y2}`;return `<path d="${d}" fill="none" stroke="${col||WC}" stroke-width="${w||1.2}"/>`;}
function Hl(y,x1,x2,hops,col,w){let d=`M${x1} ${y}`;hops.filter(h=>h>x1+5&&h<x2-5).sort((a,b)=>a-b).forEach(h=>{d+=` H${h-5} a5 5 0 0 1 10 0`;});d+=` H${x2}`;return `<path d="${d}" fill="none" stroke="${col||WC}" stroke-width="${w||1.2}"/>`;}
function dot(x,y,col){return `<circle cx="${x}" cy="${y}" r="3" fill="${col||WC}"/>`;}
function TC(x,y,t,a,col,cls){return `<text class="${cls||'tg'}" x="${x}" y="${y}" text-anchor="${a||'start'}" dominant-baseline="central" style="fill:${col}">${t}</text>`;}
function T(x,y,t,a,cls){return `<text class="${cls||'ts'}" x="${x}" y="${y}" text-anchor="${a||'start'}" dominant-baseline="central">${t}</text>`;}
function gnd(x,y){return `<path d="M${x-8} ${y} H${x+8} M${x-5} ${y+4} H${x+5} M${x-2} ${y+8} H${x+2}" stroke="${WC}" stroke-width="1.2" fill="none"/>`;}
function bin(n){return n.toString(2).padStart(4,'0');}
function cfg(s,e){const t=e+1,c={};FF.forEach((f,i)=>{const sb=(s>>i)&1;c[`${f.c} pin ${f.S} (${f.n} S)`]=sb?'PRESET':'+5V';c[`${f.c} pin ${f.R} (${f.n} R)`]=sb?'+5V':'PRESET';c[`U3 pin ${PIN[i]} (NAND in)`]=(t>>i)&1?`${f.n} (${f.c}-${f.Q})`:'+5V';});return c;}
function lists(){
const s=+st.value,e=+en.value,t=e+1;
if(s>=e){Q('var').innerHTML='Pick an end number bigger than the start.';Q('chg').innerHTML='';return;}
const used=FF.filter((f,i)=>(t>>i)&1).map(f=>f.n);
const sets=FF.filter((f,i)=>(s>>i)&1).map(f=>f.n),clrs=FF.filter((f,i)=>!((s>>i)&1)).map(f=>f.n);
let v=`<div><b>End ${e}</b> → decode ${t} = ${bin(t)} (D C B A) → tap output${used.length>1?'s':''} <b>${used.join(', ')}</b> into the NAND, other NAND pins to +5V.</div>`;
FF.forEach((f,i)=>{if((t>>i)&1)v+=`<div style="padding-left:12px">U3 pin ${PIN[i]} ← ${f.n} (${f.c} pin ${f.Q})</div>`;});
v+=`<div><b>Start ${s}</b> = ${bin(s)} → S to PRESET on <b>${sets.length?sets.join(', '):'none'}</b>; R to PRESET on <b>${clrs.length?clrs.join(', '):'none'}</b>.</div>`;
FF.forEach((f,i)=>{const sb=(s>>i)&1;v+=`<div style="padding-left:12px">${f.n}: ${f.c} pin ${sb?f.S:f.R} (${sb?'S':'R'}) ← U3 pin 6, ${f.c} pin ${sb?f.R:f.S} (${sb?'R':'S'}) → +5V</div>`;});
Q('var').innerHTML=v;
const a=cfg(prev.s,prev.e),b=cfg(s,e);let moves=[];
Object.keys(b).forEach(k=>{if(a[k]!==b[k])moves.push(`${k}: ${a[k]} → <b>${b[k]}</b>`);});
let h=`<div style="color:var(--text-secondary)">From ${prev.s}–${prev.e} to ${s}–${e}:</div>`;
h+=moves.length?moves.map(m=>`<div>Move ${m}</div>`).join(''):'<div>Nothing to move. Pick a different range to see which jumpers change.</div>';
if(moves.length)h+=`<div style="color:var(--text-secondary)">Everything else stays where it is.</div>`;
Q('chg').innerHTML=h;
}
let locked=new Set(),hover=null;
function draw(){
const s=+st.value,e=+en.value;
Q('err').textContent=s>=e?'End must be bigger than start':'';
const on=g=>locked.has(g)||hover===g;
const P=on('pwr'),J=on('jk'),CK=on('clk'),RP=on('rip'),OU=on('out'),NA=on('nand'),SS=on('sset'),RS=on('rset'),SR=SS||RS;
const B={rail:'',pwr:'',jk:'',clk:'',rip:'',out:'',nand:'',pre:'',sset:'',rset:''};
const add=(g,str)=>{B[g]+=str;};
const trig=e+1,pc=flash?'#7B3FC4':PC,pw=flash?2.4:1.4;
const sUse=[],rUse=[];FF.forEach((f,i)=>{((s>>i)&1?sUse:rUse).push(XS[i]+50);});
const rRail=FF.map((f,i)=>(s>>i)&1?XS[i]+50:null).filter(v=>v!==null);
const tbs=(SS&&sUse.length)?Math.min(...sUse):null,bbs=(RS&&rUse.length)?Math.min(...rUse):null;
const botRail=RS&&rRail.length>0,topRail=P||J||(SS&&rUse.length>0)||botRail;
const tRailEnd=XS[3]+82,bRailEnd=botRail?Math.max(...rRail):null;
const hTop=x=>(tbs!==null&&x>tbs)?[TBUS]:[];
let o='';
if(topRail){add('rail',V(22,22,RAIL,[],RC,1.6)+`<circle cx="22" cy="18" r="4" fill="none" stroke="${RC}" stroke-width="1.6"/>`+TC(32,14,'+5V','start',RC,'th'));add('rail',Hl(RAIL,22,tRailEnd,[],RC,1.6));}
if(botRail){add('rset',V(22,RAIL,BRAIL,CK?[CY]:[],RC,1.6)+Hl(BRAIL,22,bRailEnd,[],RC,1.6)+dot(22,RAIL,RC));}
if(CK){add('clk',T(2,CY-14,'CLK')+Hl(CY,2,XS[0]-8,[].concat(botRail?[22]:[],J?[XS[0]-12]:[])));}
const used=FF.map((f,i)=>(trig>>i)&1);
FF.forEach((f,i)=>{
const x=XS[i],sb=(s>>i)&1,tx=x+W+15,bit=(count>>i)&1;
o+=`<rect class="box" x="${x}" y="${BT}" width="${W}" height="${BB-BT}" rx="4" stroke-width="1"/>`;
o+=T(x+50,168,f.n,'middle','th')+T(x+50,188,f.c+' 74112','middle');
o+=T(x+5,QY,'J')+T(x+5,CY,'&gt;')+T(x+5,KY,'K');
o+=T(x+W-5,QY,'Q','end')+`<text class="ts" x="${x+W-5}" y="${KY}" text-anchor="end" dominant-baseline="central"><tspan text-decoration="overline">Q</tspan></text>`;
o+=T(x+50,BT+10,'S','middle')+T(x+50,BB-10,'R','middle');
o+=T(x-10,QY-9,f.J,'end')+T(x-10,CY-12,f.C,'end')+T(x-10,KY-9,f.K,'end');
o+=T(x+W+4,QY-9,f.Q)+T(x+W+4,KY-9,f.Qb);
o+=`<circle cx="${x-4}" cy="${CY}" r="4" fill="none" stroke="${WC}" stroke-width="1.2"/>`;
const jx=x-12;if(J)add('jk',V(jx,RAIL,KY,hTop(jx),RC,1.4)+dot(jx,RAIL,RC)+Hl(QY,jx,x,[],RC,1.4)+dot(jx,QY,RC)+Hl(KY,jx,x,[],RC,1.4));
const vx=x+82;o+=T(vx+4,BT-10,'16')+T(vx+4,BB+8,'8');
if(P)add('pwr',V(vx,RAIL,BT,hTop(vx),RC,1.4)+dot(vx,RAIL,RC)+V(vx,BB,BB+13,[])+gnd(vx,BB+13));
const sx=x+50;o+=T(sx+8,BT-12,f.S)+T(sx+8,BB+12,f.R);
o+=`<circle cx="${sx}" cy="${BT-4}" r="4" class="bub" stroke="${WC}" stroke-width="1.2"/><circle cx="${sx}" cy="${BB+4}" r="4" class="bub" stroke="${WC}" stroke-width="1.2"/>`;
if(sb){if(SS)add('sset',V(sx,TBUS,BT-8,[],pc,pw)+dot(sx,TBUS,pc));if(RS)add('rset',V(sx,BB+8,BRAIL,bbs!==null&&sx>bbs?[BBUS]:[],RC,1.4)+dot(sx,BRAIL,RC));}
else{if(SS)add('sset',V(sx,RAIL,BT-8,hTop(sx),RC,1.4)+dot(sx,RAIL,RC));if(RS)add('rset',V(sx,BB+8,BBUS,[],pc,pw)+dot(sx,BBUS,pc));}
// Q stub and its branches
const down=(i<3&&RP)||(NA&&used[i]);
const stubG=OU?'out':(RP&&i<3)?'rip':'nand';
if(OU||down)add(stubG,Hl(QY,x+W,tx,[]));
if(OU&&down)add('out',dot(tx,QY));
const upH=[];if(topRail&&tx<tRailEnd)upH.push(RAIL);if(tbs!==null&&tx>tbs)upH.push(TBUS);
if(OU)add('out',V(tx,28,QY,upH)+`<circle cx="${tx}" cy="24" r="4" fill="none" stroke="${WC}" stroke-width="1.2"/>`+T(tx+8,16,`${f.n} = ${bit}`,'start','th'));
const dnH=[];if(bbs!==null&&tx>bbs)dnH.push(BBUS);if(bRailEnd!==null&&tx<bRailEnd)dnH.push(BRAIL);
if(i<3&&RP)add('rip',V(tx,QY,CY,[])+Hl(CY,tx,XS[i+1]-8,J?[XS[i+1]-12]:[]));
if(NA){
if(used[i]){
const tag=`Q of ${f.n} (${f.c}-${f.Q}) → U3-${PIN[i]}`;
if(i<3){const y0=RP?CY:QY;add('nand',(RP?dot(tx,CY,NC):'')+V(tx,y0,ROW[i],dnH.concat(ROW.filter((r,j)=>j<i&&used[j])),NC,1.4)+Hl(ROW[i],tx,520,[],NC,1.4)+TC(tx-6,ROW[i]-9,tag,'end',NC));}
else add('nand',(OU?dot(tx,QY,NC):'')+V(tx,QY,490,dnH.concat(SR?[419]:[]),NC,1.4)+Hl(490,505,tx,[],NC,1.4)+V(505,ROW[3],490,[],NC,1.4)+Hl(ROW[3],505,520,[],NC,1.4)+TC(604,340,tag,'end',NC));
}else add('nand',Hl(ROW[i],508,520,[],RC,1.4)+TC(504,ROW[i],'+5V','end',RC));}
o+=T(524,ROW[i],PIN[i],'start').replace('class="ts"','class="ts" style="font-size:10px"');o+=T(538,ROW[i],'ABCD'[i],'start','th');
});
o+=`<path d="M520 372 H550 A47 47 0 0 1 550 466 H520 Z" fill="none" stroke="${WC}" stroke-width="1.2"/><circle cx="601" cy="419" r="4" fill="none" stroke="${WC}" stroke-width="1.2"/>`;
o+=T(558,506,'U3 74LS20','middle')+T(612,409,'6');
if(SR){
add('pre',Hl(419,605,PX,[],pc,pw));
const topY=tbs!==null?TBUS:bbs!==null?BBUS:null;
if(topY!==null){add('pre',V(PX,topY,419,[],pc,pw)+T(PX-4,topY-10,'PRESET','end'));}
else add('pre',T(PX-4,432,'PRESET','end'));
if(tbs!==null)add('sset',Hl(TBUS,tbs,PX,[],pc,pw));
if(bbs!==null){add('rset',Hl(BBUS,bbs,PX,[],pc,pw));if(tbs!==null)add('pre',dot(PX,BBUS,pc));}}
o+=T(40,500,`NAND decodes ${trig} = ${bin(trig)}  (D C B A)`);
o+=T(40,520,`Start ${s} = ${bin(s)}: 1 bits use S, 0 bits use R`);
o+=T(660,520,`out = ${flash?0:1}`,'end');
const hv=hover&&!locked.has(hover)?hover:null;
for(const g in B){if(!B[g])continue;o+=(g===hv||(g==='rail'&&hv&&['pwr','jk','sset','rset'].includes(hv)&&!['pwr','jk','sset','rset'].some(k=>locked.has(k)))||(g==='pre'&&hv&&['sset','rset'].includes(hv)&&!['sset','rset'].some(k=>locked.has(k))))?`<g class="hl">${B[g]}</g>`:`<g>${B[g]}</g>`;}
svg.innerHTML=o;
drawSeg(count);
Q('num').textContent=count;
Q('bits').textContent=bin(count);
let q=[];for(let k=s;k<=e;k++)q.push(k);q.push(s);
Q('seq').textContent=s<e?'Sequence: '+q.join(' → '):'';
}
function pulse(){if(!host.isConnected){clearInterval(timer);timer=null;return;}const s=+st.value,e=+en.value;if(s>=e)return;const n=(count+1)&15,m=Q('msg');
if(n===e+1){count=n;flash=true;draw();m.textContent=`Hit ${e+1}: NAND output goes low, loads ${s} (real circuit: only nanoseconds)`;setTimeout(()=>{flash=false;count=s;draw();},400);}
else{count=n;m.textContent='';draw();}}
Q('clk').onclick=pulse;
Q('run').onclick=function(){if(timer){clearInterval(timer);timer=null;this.textContent='Auto run';}else{timer=setInterval(pulse,800);this.textContent='Stop';}};
st.onchange=en.onchange=()=>{const s=+st.value,e=+en.value;if(s<e){prev={...last};last={s,e};}count=s;Q('msg').textContent='';draw();lists();};
const stepEls=[...host.querySelectorAll('.step')];
function syncSteps(){stepEls.forEach(el=>el.classList.toggle('on',locked.has(el.dataset.g)));}
stepEls.forEach(el=>{const g=el.dataset.g;
el.addEventListener('mouseenter',()=>{hover=g;draw();});
el.addEventListener('mouseleave',()=>{if(hover===g){hover=null;draw();}});
el.addEventListener('click',()=>{locked.has(g)?locked.delete(g):locked.add(g);syncSteps();draw();});});
Q('all').onclick=()=>{stepEls.forEach(el=>locked.add(el.dataset.g));syncSteps();draw();};
Q('none').onclick=()=>{locked.clear();syncSteps();draw();};
draw();lists();

    return { pulse: pulse };
  };
})();

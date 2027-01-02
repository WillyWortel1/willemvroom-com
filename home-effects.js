(function(){
"use strict";
var work=document.getElementById("werk");
if(!document.body.classList.contains("wv-home")||!work||!work.querySelector(".proj-card"))return;
if(!window.matchMedia||!window.Element||!Element.prototype.animate)return;

var motion=window.matchMedia("(prefers-reduced-motion: no-preference)");
var fine=window.matchMedia("(hover: hover) and (pointer: fine)");
var animations=new Set();
var cleanups=[];
var beamPlayed=false;

function layer(parent,className){
 var el=document.createElement("span");
 el.className=className;
 el.setAttribute("aria-hidden","true");
 parent.appendChild(el);
 return el;
}
function play(el,frames,options,done){
 var a=el.animate(frames,options);
 animations.add(a);
 a.finished.catch(function(){}).then(function(){
  animations.delete(a);
  if(done)done();
 });
 return a;
}
function each(list,fn){Array.prototype.forEach.call(list,fn);}

/* Click ripple on the homepage's main buttons and category buttons. */
each(document.querySelectorAll(".wv-hero .btn-primary,.wv-hero .btn-secondary,#werk .cat-pill"),function(el){
 el.classList.add("wv-fx-ripple-target");
 el.addEventListener("pointerdown",function(e){
  if(!e.isPrimary||e.button!==0||!motion.matches)return;
  var r=el.getBoundingClientRect();
  var x=e.clientX-r.left-el.clientLeft,y=e.clientY-r.top-el.clientTop;
  var radius=Math.hypot(Math.max(x,r.width-x),Math.max(y,r.height-y));
  var clip=layer(el,"wv-fx-ripple-clip");
  var dot=layer(clip,"wv-fx-ripple");
  dot.style.width=dot.style.height=(radius*2)+"px";
  dot.style.left=x+"px";
  dot.style.top=y+"px";
  play(dot,[
   {transform:"scale(.1)",opacity:1},
   {transform:"scale(1)",opacity:0}
  ],{duration:450,easing:"cubic-bezier(.23,1,.32,1)"},function(){clip.remove();});
 },{passive:true});
});

/* Soft spotlight on the Work project cards. Layers are created on first use. */
each(work.querySelectorAll(".proj-card"),function(card){
 card.classList.add("wv-fx-card");
 var layers=null,frame=0,point=null,timer=0;
 function hide(){
  cancelAnimationFrame(frame);frame=0;
  clearTimeout(timer);
  if(layers)layers.forEach(function(l){l.style.opacity="0";});
 }
 function show(e){
  if(!motion.matches)return;
  point={x:e.clientX,y:e.clientY};
  if(frame)return;
  frame=requestAnimationFrame(function(){
   frame=0;
   if(!motion.matches)return;
   if(!layers)layers=[layer(card,"wv-fx-spot"),layer(card,"wv-fx-spot-border")];
   var r=card.getBoundingClientRect();
   layers.forEach(function(l){
    l.style.setProperty("--wv-fx-x",(point.x-r.left)+"px");
    l.style.setProperty("--wv-fx-y",(point.y-r.top)+"px");
    l.style.opacity="1";
   });
  });
 }
 card.addEventListener("pointermove",function(e){if(e.pointerType==="mouse"&&fine.matches)show(e);},{passive:true});
 card.addEventListener("pointerenter",function(e){if(e.pointerType==="mouse"&&fine.matches)show(e);},{passive:true});
 card.addEventListener("pointerleave",function(e){if(e.pointerType==="mouse")hide();},{passive:true});
 card.addEventListener("pointerdown",function(e){
  if(e.pointerType==="mouse"||!e.isPrimary)return;
  show(e);
  clearTimeout(timer);
  timer=setTimeout(hide,650);
 },{passive:true});
 card.addEventListener("pointercancel",hide,{passive:true});
 cleanups.push(hide);
});

/* One red sweep around the featured Duinpark GP card, once per visit. */
var featured=work.querySelector(".proj-card[data-border-beam]");
if(featured&&"IntersectionObserver" in window){
 var io=new IntersectionObserver(function(entries){
  entries.forEach(function(entry){
   if(!entry.isIntersecting||beamPlayed)return;
   beamPlayed=true;
   io.disconnect();
   if(!motion.matches)return;
   var beam=layer(featured,"wv-fx-beam");
   play(beam,[
    {"--wv-fx-beam-angle":"0deg",opacity:0,offset:0},
    {"--wv-fx-beam-angle":"45deg",opacity:1,offset:.125},
    {"--wv-fx-beam-angle":"300deg",opacity:1,offset:.8},
    {"--wv-fx-beam-angle":"360deg",opacity:0,offset:1}
   ],{duration:1600,delay:350,easing:"linear"},function(){beam.remove();});
  });
 },{threshold:.35});
 io.observe(featured);
}

function stopMotion(e){
 if(e.matches)return;
 animations.forEach(function(a){a.cancel();});
 animations.clear();
 cleanups.forEach(function(fn){fn();});
 each(document.querySelectorAll(".wv-fx-ripple-clip,.wv-fx-beam"),function(el){el.remove();});
}
if(motion.addEventListener)motion.addEventListener("change",stopMotion);
else if(motion.addListener)motion.addListener(stopMotion);
})();

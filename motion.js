(function(){
function load(src,cb){var s=document.createElement("script");s.src=src;s.onload=cb;document.head.appendChild(s);}
function init(){
 if(!window.gsap||!window.ScrollTrigger)return;
 gsap.registerPlugin(ScrollTrigger);
 gsap.matchMedia().add("(prefers-reduced-motion: no-preference)",function(){
  var sel=[
   ".featured-card",
   ".cat-group > .cat-heading",
   ".proj-card",
   ".st-tile-card",
   ".st-privacy-card",
   "main .pv-card",
   "#contact > *"
  ].join(",");
  var vh=window.innerHeight*0.9;
  var items=gsap.utils.toArray(sel).filter(function(el){return el.getBoundingClientRect().top>vh;});
  if(!items.length)return;
  gsap.set(items,{autoAlpha:0,y:18});
  ScrollTrigger.batch(items,{start:"clamp(top 90%)",once:true,onEnter:function(b){
   gsap.to(b,{autoAlpha:1,y:0,duration:0.45,ease:"power2.out",stagger:0.05,overwrite:true,clearProps:"opacity,visibility,transform"});
  }});
  var catchUp=function(){
   var atEnd=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-80;
   var lim=window.innerHeight*0.95;
   var left=items.filter(function(i){return gsap.getProperty(i,"autoAlpha")<1&&(atEnd||i.getBoundingClientRect().top<lim);});
   if(left.length)gsap.to(left,{autoAlpha:1,y:0,duration:0.35,ease:"power2.out",stagger:0.04,overwrite:true,clearProps:"opacity,visibility,transform"});
  };
  ScrollTrigger.addEventListener("scrollEnd",catchUp);
  var reveal=function(e){var t=items.find(function(i){return i.contains(e.target);});if(t)gsap.set(t,{clearProps:"opacity,visibility,transform"});};
  document.addEventListener("focusin",reveal);
  return function(){document.removeEventListener("focusin",reveal);ScrollTrigger.removeEventListener("scrollEnd",catchUp);};
 });
}
function start(){
 if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 if(window.gsap&&window.ScrollTrigger){init();return;}
 load("/vendor/gsap/gsap.min.js?v=3.15.1",function(){load("/vendor/gsap/ScrollTrigger.min.js?v=3.15.1",init);});
}
if(document.readyState==="complete")start();else window.addEventListener("load",start,{once:true});
})();

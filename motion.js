/* Calm scroll reveals for the homepage and content pages. Progressive enhancement: without JS or with reduced motion nothing is hidden.
   GSAP is loaded only after the page has finished loading (if not already present), so it never competes with the hero or LCP. */
(function(){
function load(src,cb){var s=document.createElement("script");s.src=src;s.onload=cb;document.head.appendChild(s);}
function init(){
if(!window.gsap||!window.ScrollTrigger)return;
gsap.registerPlugin(ScrollTrigger);
var mm=gsap.matchMedia();
mm.add({motion:"(prefers-reduced-motion: no-preference)",reduceMotion:"(prefers-reduced-motion: reduce)"},function(ctx){
 if(ctx.conditions.reduceMotion)return;
 var sel=[
  "main section .section-title",
  "main .werk-head",
  ".xpost-card",
  "main .werk-list > article",
  "main > section > h2",
  "main > section article",
  "main .pv-card",
  "main .st-section > h2",
  "main .st-section > .st-lead",
  "main .st-tiles > li",
  "main .st-card",
  "#contact > *",
  "footer > div > *"
 ].join(",");
 var vh=window.innerHeight*.88;
 var items=gsap.utils.toArray(sel).filter(function(el){return !el.closest("details")&&el.getBoundingClientRect().top>vh;});
 items=items.filter(function(el,idx,arr){return arr.indexOf(el)===idx&&!arr.some(function(other){return other!==el&&other.contains(el);});});
 if(!items.length)return;
 gsap.set(items,{autoAlpha:0,y:22});
 ScrollTrigger.batch(items,{start:"clamp(top 88%)",once:true,onEnter:function(b){
  gsap.to(b,{autoAlpha:1,y:0,duration:.55,ease:"power2.out",stagger:.07,overwrite:true,clearProps:"opacity,visibility,transform"});
 }});
 var catchUp=function(){
  var atEnd=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-80;
  var lim=window.innerHeight*.95;
  var left=items.filter(function(i){return gsap.getProperty(i,"autoAlpha")<1&&(atEnd||i.getBoundingClientRect().top<lim);});
  if(left.length)gsap.to(left,{autoAlpha:1,y:0,duration:.45,ease:"power2.out",stagger:.05,overwrite:true,clearProps:"opacity,visibility,transform"});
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

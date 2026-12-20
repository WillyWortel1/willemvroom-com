/* Calm scroll reveals for the homepage. Progressive enhancement: without JS or with reduced motion nothing is hidden. */
(function(){
if(!window.gsap||!window.ScrollTrigger)return;
gsap.registerPlugin(ScrollTrigger);
var mm=gsap.matchMedia();
mm.add({motion:"(prefers-reduced-motion: no-preference)",reduceMotion:"(prefers-reduced-motion: reduce)"},function(ctx){
 if(ctx.conditions.reduceMotion)return;
 // Below-the-fold content only: anything already in view at load is left alone, so the LCP and the hero stay untouched.
 var sel=["main section .section-title","main .werk-head",".xpost-card","main .werk-list > article","#contact > *","footer > div > *"].join(",");
 var vh=window.innerHeight*.88;
 var items=gsap.utils.toArray(sel).filter(function(el){return !el.closest("details")&&el.getBoundingClientRect().top>vh;});
 if(!items.length)return;
 gsap.set(items,{autoAlpha:0,y:22});
 ScrollTrigger.batch(items,{start:"clamp(top 88%)",once:true,onEnter:function(b){
  gsap.to(b,{autoAlpha:1,y:0,duration:.55,ease:"power2.out",stagger:.07,overwrite:true,clearProps:"opacity,visibility,transform"});
 }});
 // Content reached by keyboard must never stay hidden.
 var reveal=function(e){var t=items.find(function(i){return i.contains(e.target);});if(t)gsap.set(t,{clearProps:"opacity,visibility,transform"});};
 document.addEventListener("focusin",reveal);
 return function(){document.removeEventListener("focusin",reveal);};
});
})();

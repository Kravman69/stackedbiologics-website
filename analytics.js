/* Stacked Biologics — analytics (privacy-first, on unless opted out).
   GA4 and Clarity load by default. They stay off only when
   localStorage sb-analytics-consent is "denied". */
(function(){
  var GA4_ID = 'G-G857VWGW80';
  var CLARITY_ID = 'xrj4vtx0eo';
  var CONSENT_KEY = 'sb-analytics-consent';
  var configured = (GA4_ID && GA4_ID.indexOf('G-')===0) || (CLARITY_ID && CLARITY_ID.length>3);
  if(!configured) return;
  var stored=null; try{stored=localStorage.getItem(CONSENT_KEY);}catch(e){}
  function loadGA(){ if(!GA4_ID) return; var s=document.createElement('script'); s.async=true; s.src='https://www.googletagmanager.com/gtag/js?id='+GA4_ID; document.head.appendChild(s); window.dataLayer=window.dataLayer||[]; window.gtag=function(){dataLayer.push(arguments);}; gtag('js',new Date()); gtag('config',GA4_ID,{anonymize_ip:true}); }
  function loadClarity(){ if(!CLARITY_ID) return; (function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,'clarity','script',CLARITY_ID); }
  function wire(){ document.addEventListener('click',function(e){ if(!window.gtag) return; var o=e.target.closest&&e.target.closest('.order-btn'); if(o){gtag('event','add_to_cart',{item_name:o.getAttribute('data-product')||''});} var p=e.target.closest&&e.target.closest('.venmo-link,.pay-cta'); if(p){gtag('event','select_payment',{method:'venmo'});} var c=e.target.closest&&e.target.closest('.cart-checkout'); if(c){gtag('event','begin_checkout');} }); }
  function stopClarity(){ try{ if(typeof window.clarity==='function'){ window.clarity('consent', false); window.clarity('stop'); } }catch(e){} }
  function disable(){ window['ga-disable-'+GA4_ID]=true; stopClarity(); }
  function enable(){ loadGA(); loadClarity(); wire(); }
  if(stored==='denied'){ disable(); return; }
  enable();
  if(stored==='granted') return;
  document.addEventListener('DOMContentLoaded',function(){
    if(document.querySelector('.consent-banner')) return;
    var css=document.createElement('style');
    css.textContent='.consent-banner.consent-notice{left:12px;right:auto;bottom:12px;max-width:min(320px,calc(100vw - 24px));padding:10px 12px;gap:8px;box-shadow:0 8px 22px rgba(0,0,0,.35)}.consent-banner.consent-notice p{font-size:.78rem;line-height:1.4;flex:1 1 100%}.consent-banner.consent-notice .consent-actions{width:100%;justify-content:flex-end}.consent-banner.consent-notice .btn{height:32px;padding-inline:12px;font-size:.78rem}';
    document.head.appendChild(css);
    var b=document.createElement('div'); b.className='consent-banner consent-notice'; b.setAttribute('role','region'); b.setAttribute('aria-label','Analytics notice');
    b.innerHTML='<p>We use privacy-first analytics to improve the site. We never sell your data. See our <a href="cookie-policy.html">Cookie Policy</a>.</p><div class="consent-actions"><button type="button" class="btn btn-ghost btn-sm consent-optout">Opt out</button><button type="button" class="btn btn-primary btn-sm consent-ok">OK</button></div>';
    document.body.appendChild(b); requestAnimationFrame(function(){b.classList.add('show');});
    b.querySelector('.consent-ok').addEventListener('click',function(){try{localStorage.setItem(CONSENT_KEY,'granted');}catch(e){} b.remove();});
    b.querySelector('.consent-optout').addEventListener('click',function(){try{localStorage.setItem(CONSENT_KEY,'denied');}catch(e){} disable(); b.remove();});
  });
})();

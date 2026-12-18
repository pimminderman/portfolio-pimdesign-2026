(() => {
  'use strict';
  const ID = 'G-124BEVFQ4M', KEY = 'pim-ga4-consent';
  const allowed = new Set(['transparency','ai-insights','domain-assets','certifications','painter-carpentry']);
  let enabled = false, loaded = false, current = '', elapsed = 0, last = 0, depth = 0;
  let entrySource = '', pendingEntry = null;
  let preference; try { preference = localStorage.getItem(KEY); } catch {}
  const campaign = new URL(location.href).searchParams.get('utm_campaign') || '';
  const application = /^app_[a-z0-9]{4,64}$/i.test(campaign) ? campaign : '';
  const caseId = () => {
    const value = new URL(location.href).searchParams.get('case') || '';
    return allowed.has(value) ? value : location.pathname.endsWith('/painter-carpentry.html') ? 'painter-carpentry' : '';
  };
  const cleanUrl = () => {
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    if (caseId()) u.searchParams.set('case', caseId());
    if (application) {
      u.searchParams.set('utm_source','job_application');
      u.searchParams.set('utm_medium','portfolio');
      u.searchParams.set('utm_campaign',application);
    }
    return u.href;
  };
  function event(name, fields = {}) {
    if (!enabled) return;
    window.gtag('event', name, { ...fields, ...(application ? { application_id: application } : {}), page_location: cleanUrl() });
  }
  function tick() {
    const now = performance.now();
    if (enabled && current && document.visibilityState === 'visible' && document.hasFocus() && last) elapsed += Math.min(now-last, 1250);
    last = now;
  }
  function flush() {
    if (!current) return;
    tick();
    if (elapsed >= 1000) event('case_study_engagement', {case_id:current, active_seconds:Math.round(elapsed/1000),entry_source:entrySource});
    elapsed = 0;
  }
  function route(source = 'unknown') {
    if (!enabled) return;
    const next = caseId();
    if (next === current) return;
    if (current) { flush(); event('case_study_close',{case_id:current,entry_source:entrySource}); }
    current = next; depth = 0; elapsed = 0; last = performance.now();
    entrySource = current ? source : '';
    if (current) event('case_study_open',{case_id:current,entry_source:entrySource});
  }
  function start() {
    if (enabled) return;
    enabled = true;
    window['ga-disable-' + ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
    window.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    if (!loaded) {
      window.gtag('js',new Date());
      window.gtag('config',ID,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:cleanUrl(),page_referrer:''});
      const script = document.createElement('script');
      script.async = true; script.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
      document.head.append(script); loaded = true;
    }
    event('page_view'); event('portfolio_open'); current = ''; route('direct');
  }
  function choose(value) {
    preference = value;
    try { localStorage.setItem(KEY,value); } catch {}
    if (value === 'yes') start();
    else {
      enabled = false; current = ''; elapsed = 0;
      window['ga-disable-' + ID] = true;
      if (window.gtag) window.gtag('consent','update',{analytics_storage:'denied'});
      document.cookie.split(';').map(c=>c.split('=')[0].trim()).filter(n=>/^_ga(?:_|$)/.test(n)).forEach(n=>{
        document.cookie = n+'=; Max-Age=0; path=/';
        document.cookie = n+'=; Max-Age=0; path=/; domain='+location.hostname;
      });
    }
    panel.hidden = true;
    updateSettings();
  }
  const style = document.createElement('style');
  style.textContent = `
    #pim-privacy-panel[hidden]{display:none!important}
    #pim-privacy-panel{margin-top:12px;max-width:420px;box-sizing:border-box;color:inherit;padding:16px;border:1px solid currentColor;border-radius:12px;font:14px/1.5 system-ui}
    #pim-privacy-panel p{margin:8px 0 12px}
    #pim-privacy-panel button{font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;padding:6px 10px;cursor:pointer}
    .pim-privacy-footer{margin-top:6px;font-size:var(--minimum-readable-text, 13px);line-height:1.5;color:var(--muted, inherit)}
    .pim-privacy-footer button{font:inherit;color:inherit;background:none;border:0;padding:0;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
    .pim-privacy-footer button:focus-visible,#pim-privacy-panel button:focus-visible{outline:2px solid currentColor;outline-offset:3px}
  `;
  document.head.append(style);
  const panel = document.createElement('section');
  panel.id='pim-privacy-panel'; panel.setAttribute('aria-label','Analytics preferences');
  panel.innerHTML='<strong>Optional analytics</strong><p>Google Analytics helps me understand which portfolio projects are viewed and how application links perform. It uses cookies if you allow it. Advertising tracking is disabled. You can change your choice anytime. <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google privacy policy</a>.</p><button type="button" data-choice="yes">Allow analytics</button> <button type="button" data-choice="no">Decline</button>';
  panel.hidden = true;
  panel.addEventListener('click',e=>{const choice=e.target.closest('button')?.dataset.choice;if(choice)choose(choice);});
  const controls = [];
  function updateSettings() {
    const status = preference === 'yes' ? 'Analytics preferences: allowed.' :
      preference === 'no' ? 'Analytics preferences: declined.' : 'Analytics preferences: not set.';
    controls.forEach(({text, button}) => {
      text.textContent = status + ' ';
      button.textContent = preference === 'yes' || preference === 'no' ? 'Change preferences' : 'Set preferences';
      button.setAttribute('aria-expanded', String(!panel.hidden && panel.parentElement === button.parentElement));
    });
  }
  document.querySelectorAll('.story-copyright, .footer-copyright').forEach(copyright => {
    const footer = document.createElement('div');
    footer.className = 'pim-privacy-footer';
    const text = document.createElement('span');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-controls', panel.id);
    button.onclick = () => {
      const wasOpen = !panel.hidden && panel.parentElement === footer;
      footer.append(panel);
      panel.hidden = wasOpen;
      updateSettings();
    };
    footer.append(text, button);
    copyright.after(footer);
    controls.push({text, button});
  });
  if (!controls.length) {
    const footer = document.createElement('div');
    footer.className = 'pim-privacy-footer';
    const text = document.createElement('span');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-controls', panel.id);
    button.onclick = () => { panel.hidden = !panel.hidden; updateSettings(); };
    footer.append(text, button, panel);
    document.body.append(footer);
    controls.push({text, button});
  } else controls[0].button.parentElement.append(panel);
  updateSettings();
  if(preference==='yes')start();
  setInterval(()=>{route();tick();if(elapsed>=15000)flush();},1000);
  document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)flush();});
  window.addEventListener('pagehide',flush);
  window.addEventListener('popstate',()=>{pendingEntry=null;route('history');});
  for (const method of ['pushState','replaceState']) {
    const original = history[method];
    history[method] = function(...args) {
      const result = original.apply(this,args);
      const next = caseId();
      const source = pendingEntry && pendingEntry.id === next && performance.now()-pendingEntry.time < 2000 ? pendingEntry.source : 'navigation';
      pendingEntry = null;
      route(source);
      return result;
    };
  }
  document.addEventListener('scroll',e=>{
    if(!enabled||!current)return;
    const t=e.target===document?document.scrollingElement:e.target;
    if(!t||!t.closest?.('.is-expanded-case, #snapshot-drawer') && t!==document.scrollingElement)return;
    const max=t.scrollHeight-t.clientHeight;if(max<=0)return;
    const pct=Math.floor(100*t.scrollTop/max);
    for(const threshold of [25,50,75,90])if(pct>=threshold&&depth<threshold){depth=threshold;event('case_study_scroll',{case_id:current,scroll_percent:threshold,entry_source:entrySource});}
  },true);
  document.addEventListener('click',e=>{
    const story=e.target.closest?.('.case-link[data-case-target]');
    const card=e.target.closest?.('#case-index [data-case], .row[data-case]');
    if(story && allowed.has(story.dataset.caseTarget)) {
      pendingEntry={id:story.dataset.caseTarget,source:'story',time:performance.now()};
    } else if(card && allowed.has(card.dataset.case) && !card.classList.contains('is-expanded-case') &&
      (e.target.closest('.trigger') || !e.target.closest('a,button,input,textarea,select,video,[contenteditable="true"]'))) {
      pendingEntry={id:card.dataset.case,source:'cards',time:performance.now()};
    }
    const a=e.target.closest?.('a[href]');
    if(a){
      const href=a.getAttribute('href')||'';
      if(href.startsWith('mailto:'))event('contact_click',{contact_method:'email'});
      if(a.hasAttribute('download')||/\.pdf(?:$|[?#])/i.test(href))event('cv_download');
    }
    if(e.target.closest?.('.share-case'))event('case_study_share',{case_id:current||caseId(),entry_source:entrySource||'unknown'});
  },true);
})();

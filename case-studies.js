(function workAtlas(global){
  'use strict';

  const needValues=['all','growth-sales','operations','creator-social','privacy-trust','decision-intelligence','ecommerce'];
  const systemValues=['all','ai-agents','workflow-automation','voice-messaging','data-research','interactive-commerce','websites-conversion'];

  function tokenize(value=''){
    return String(value).trim().split(/\s+/).filter(Boolean);
  }

  function normalizeFilter(value,allowedValues){
    return allowedValues.includes(value)?value:'all';
  }

  function matchesProject({categories=[],systems=[]},{need='all',system='all'}){
    const needMatch=need==='all'||categories.includes(need);
    const systemMatch=system==='all'||systems.includes(system);
    return needMatch&&systemMatch;
  }

  function readFilterState(search=''){
    const params=new URLSearchParams(String(search).replace(/^\?/,''));
    return {
      need:normalizeFilter(params.get('need')||'all',needValues),
      system:normalizeFilter(params.get('system')||'all',systemValues)
    };
  }

  function writeFilterSearch({need='all',system='all'}){
    const params=new URLSearchParams();
    if(need!=='all')params.set('need',normalizeFilter(need,needValues));
    if(system!=='all')params.set('system',normalizeFilter(system,systemValues));
    const query=params.toString();
    return query?`?${query}`:'';
  }

  function initFilters(root=global.document){
    if(!root?.querySelectorAll)return null;
    const cards=[...root.querySelectorAll('.work-card[data-project]')];
    const buttons=[...root.querySelectorAll('[data-filter-group][data-filter-value]')];
    const resets=[...root.querySelectorAll('[data-reset-filters]')];
    const count=root.querySelector('#work-results-count');
    const empty=root.querySelector('#work-empty');
    if(!cards.length||!buttons.length||!count||!empty)return null;

    let state=readFilterState(global.location?.search||'');

    function render({syncUrl=false}={}){
      let visible=0;
      for(const card of cards){
        const show=matchesProject({
          categories:tokenize(card.dataset.category),
          systems:tokenize(card.dataset.system)
        },state);
        card.hidden=!show;
        if(show)visible+=1;
      }
      for(const button of buttons){
        const selected=state[button.dataset.filterGroup]===button.dataset.filterValue;
        button.setAttribute('aria-pressed',String(selected));
      }
      count.textContent=`${visible} ${visible===1?'system':'systems'}`;
      empty.hidden=visible!==0;
      const filtered=state.need!=='all'||state.system!=='all';
      for(const reset of resets)reset.hidden=!filtered;
      if(syncUrl&&global.history?.replaceState&&global.location){
        const next=`${global.location.pathname}${writeFilterSearch(state)}${global.location.hash||''}`;
        global.history.replaceState(null,'',next);
      }
      return visible;
    }

    for(const button of buttons){
      button.addEventListener('click',()=>{
        const group=button.dataset.filterGroup;
        const allowed=group==='need'?needValues:systemValues;
        state={...state,[group]:normalizeFilter(button.dataset.filterValue,allowed)};
        render({syncUrl:true});
      });
    }
    for(const reset of resets){
      reset.addEventListener('click',()=>{
        state={need:'all',system:'all'};
        render({syncUrl:true});
      });
    }
    render();
    return {render,getState:()=>({...state})};
  }

  const api={tokenize,normalizeFilter,matchesProject,readFilterState,writeFilterSearch,initFilters,needValues,systemValues};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(global.document){
    if(global.document.readyState==='loading')global.document.addEventListener('DOMContentLoaded',()=>initFilters(global.document),{once:true});
    else initFilters(global.document);
  }
})(typeof window!=='undefined'?window:globalThis);

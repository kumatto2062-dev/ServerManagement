(()=>{const $=id=>document.getElementById(id);
 function view(v){if(!['input','invites','history'].includes(v))return;document.querySelectorAll('[data-page]').forEach(x=>x.hidden=x.dataset.page!==v);document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.view===v)));}
 function scope(v){document.dispatchEvent(new CustomEvent('member-scope',{detail:v}));}
 function badge(v){$('filter').value=v;$('filter').dispatchEvent(new Event('change'));}
 document.addEventListener('click',e=>{const tab=e.target.closest('[data-view],[data-go]'),filter=e.target.closest('[data-filter]'),status=e.target.closest('[data-scope]');if(tab){view(tab.dataset.view||tab.dataset.go);return;}if(status){view('input');if(status.classList.contains('metric')){$('search').value='';badge('all');}scope(status.dataset.scope);return;}if(filter){view('input');if(filter.classList.contains('metric')){$('search').value='';scope('present');}badge(filter.dataset.filter);}});
 $('backToSync').addEventListener('click',()=>{$('preview').scrollIntoView({block:'center'});$('preview').focus({preventScroll:true});});
 $('filter').addEventListener('change',()=>document.querySelectorAll('.quick [data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.filter===$('filter').value))));
})();

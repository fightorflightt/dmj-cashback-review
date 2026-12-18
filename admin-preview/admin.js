'use strict';

const adminPage=$('#admin-page');
const adminTitles={prd:'产品方案（PRD）',tech:'技术方案',activities:'返现活动',applications:'返现申请',payments:'打款审核',risks:'风险预警'};
const riskTabs={settings:'风险设置',personal:'个人风险',team:'团队风险',violations:'违规记录'};
const applicationTabs={all:'全部',pending:'待审核',approved:'已通过',rejected:'未通过'};
const paymentTabs={all:'全部',pending:'待审核',approved:'已通过',rejected:'未通过'};
const paymentDateBases={applied:'申请时间',queued:'进入待打款日期',issue:'异常发生日期'};
const paymentDateValue={applied:'applied',queued:'queuedAt',issue:'issueAt'};
const violationOptions={yes:'仅违规',no:'未违规'};
const applicationColumns=['用户信息','返现活动','订单信息','申请信息'];
const expiredApplicationReason='申请时间已过期，请咨询群主';
const isLateApplication=order=>Boolean(order.receivedAt&&order.appliedAt>=order.receivedAt);
const reviewState=new Map();
const activityOffsets=[0,74,148,222,296,370,444,518,592,666];
const platformForActivity=['淘宝','淘宝','拼多多','拼多多','拼多多','拼多多','京东','拼多多','淘宝','京东'];
const activityNames=[
 '贝德美儿童唇膏女保湿滋润防干裂','如山婴儿理发器轻音自动吸发宝宝剃头',
 '【戴可思】花朵泡泡洗手液婴幼儿宝宝','【戴可思】婴儿金盏花面霜滋润补水',
 '【RED EARTH】红地球贴贴霜保湿妆前','氨糖益盖氨糖软骨素钙片',
 '暖宝宝贴大号暖贴持久发热','男士棉拖鞋包跟鞋冬季大码',
 '【曼秀雷敦】护手霜套装防干裂','家用日常清洁用品组合装',
];
const activityPrices=[1990,4990,1590,2690,3990,5900,1290,3900,2990,3590];
const activityAmounts=[500,1000,300,500,800,400,600,300,400,400];
const activityTeams=[teams[0],teams[1],teams[2],teams[0],teams[1],teams[2],teams[0],teams[1],teams[2],teams[0]];
const activityProducts=[products[0],products[1],products[2],null,products[3],null,products[4],products[5],products[6],products[7]];
let activities=activityNames.map((title,i)=>({
 id:i+1,title,platform:platformForActivity[i],team:activityTeams[i],price:activityPrices[i],amount:activityAmounts[i],photo:i,
 orderStart:i<3?'2026-11-28':'2026-11-15',orderEnd:i<3?'2026-12-07':'2026-11-25',created:'2026-11-26',shelf:i<3,visible:i<2,
 ranges:[{min:'20.00',max:'50.00',value:'1.00'},{min:'50.01',max:'100.00',value:'3.00'}],
}));
const adminMeta=new Map(orders.map((o,i)=>[o.id,{
 nick:['小满','花间','小鱼','小七','阿橙','豆豆','小米','云朵','安安','木木'][Number(o.user.slice(2))%10],
 phone:'138****'+String(6010+Number(o.user.slice(2))),account:'demo'+String(i%91+1).padStart(2,'0')+'@example.com',
 invite:String(600000+Number(o.user.slice(2))),
 agentInvite:String(666888+agents.indexOf(o.agent)),
 agentRejected:o.state==='confirm'&&i%3===0,
 index:i,
}]));
const riskRules={
 personal:{daily:true,dailyLimit:7,streak:true,streakDays:3,streakLimit:5},
 team:{daily:true,dailyLimit:25,streak:true,streakDays:3,streakLimit:12},
};
const adminStore=new Map();
let currentAdmin='',currentTab='',modalSubmit=null;
const isInRange=(date,filters)=>Boolean(date&&(!filters.start||date>=filters.start)&&(!filters.end||date<=filters.end));
const shortApp=o=>o.app==='芝麻知妈'?'芝麻':'呆萌';
const riskEntity=(order,scope)=>scope==='team'?order.team:order.app+' / '+order.user;

function adminRiskEvents(filters={}){
 const results=[];
 for(const [scope,rule] of Object.entries(riskRules)){
  const groups=new Map();
  for(const order of orders){
   if(!order.paidAt||order.paidAt>today)continue;
   const entity=riskEntity(order,scope);
   if(!groups.has(entity))groups.set(entity,new Map());
   const daily=groups.get(entity);
   if(!daily.has(order.paidAt))daily.set(order.paidAt,[]);
   daily.get(order.paidAt).push(order);
  }
  for(const [entity,daily] of groups){
   for(const [date,paidOrders] of daily){
    if(!isInRange(date,filters))continue;
    const amount=sum(paidOrders,o=>o.amount);
    const matched=paidOrders.filter(o=>matchesDimensions(o,filters));
    if(!matched.length)continue;
    const base={type:scope==='team'?'team':'user',entity,date,amount,list:matched,order:matched[0]};
    if(rule.daily&&amount>Math.round(rule.dailyLimit*100)){
     results.push({...base,rule:'daily',threshold:rule.dailyLimit,start:date});
    }
    if(!rule.streak)continue;
    let days=0,covered=[];
    for(let cursor=date;daily.has(cursor);cursor=add(cursor,-1)){
     const bucket=daily.get(cursor);
     if(sum(bucket,o=>o.amount)<Math.round(rule.streakLimit*100))break;
     days++;covered.push(...bucket);
    }
    if(days>=rule.streakDays){
     results.push({...base,rule:'streak',threshold:rule.streakLimit,start:add(date,1-days),days,list:covered.filter(o=>matchesDimensions(o,filters))});
    }
   }
  }
 }
 return results.sort((a,b)=>b.date.localeCompare(a.date)||b.amount-a.amount);
}
function matchesDimensions(o,f){
 return ['team','platform','mode','app'].every(key=>!f[key]||o[key]===f[key]);
}
function filtersForOverview(){
 return Object.fromEntries(['team','platform','mode','app','start','end'].map(key=>[key,state[key]]).filter(([,value])=>value));
}
function adminState(){
 const key=currentAdmin+'/'+currentTab;
 if(!adminStore.has(key))adminStore.set(key,{filters:{},page:1,size:10});
 return adminStore.get(key);
}
function goAdmin(page,tab='',filters){
 const suffix=tab?'/'+tab:'';
 const query=filters?new URLSearchParams(filters).toString():'';
 const hash=page==='overview'?'#overview':'#'+page+suffix+(query?'?'+query:'');
 if(location.hash===hash){routeAdmin();return;}
 location.hash=hash;
}
function routeAdmin(){
 listResize.disconnect();
 const [path,query='']=location.hash.slice(1).split('?');
 const [page,tab]=path.split('/');
 const showAdmin=Object.hasOwn(adminTitles,page);
 const wasAdmin=!adminPage.hidden;
 const isList=['applications','payments','activities'].includes(page)||
  (page==='risks'&&Object.hasOwn(riskTabs,tab)&&tab!=='settings');
 if(isList)document.body.dataset.list=page;
 else delete document.body.dataset.list;
 $('#main').hidden=showAdmin;
 adminPage.hidden=!showAdmin;
 $('#pageCrumb').textContent=showAdmin?adminTitles[page]:'数据概览';
 document.querySelectorAll('[data-nav]').forEach(button=>{
  const active=button.dataset.nav===(showAdmin?page:'overview');
  button.classList.toggle('active',active);
  if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 });
 if(!showAdmin){if(wasAdmin)render();return;}
 currentAdmin=page;
 if(page==='prd'||page==='tech'){
  renderDocument(page,tab);
  window.scrollTo(0,0);
  return;
 }
 const options=page==='risks'?riskTabs:page==='applications'?applicationTabs:page==='payments'?paymentTabs:{};
 currentTab=Object.hasOwn(options,tab)?tab:page==='risks'?'settings':page==='applications'?'all':page==='payments'?'pending':'';
 if(query){
  const st=adminState();
  st.filters=Object.fromEntries([...new URLSearchParams(query)].filter(([key])=>[
   'team','platform','mode','app','start','end','q','order','dateBasis','paymentResult','recovery','violation','level','orderStatus','phone','account','product',
  ].includes(key)));
  st.page=1;
 }
 renderAdmin();
 window.scrollTo(0,0);
}
const chip=(label,kind='')=>'<span class="admin-chip '+kind+'">'+esc(label)+'</span>';
const platformChip=platform=>chip(platform,{'淘宝':'taobao','京东':'jd','拼多多':'pdd'}[platform]||'');
const action=(name,key,id,style='')=>'<button type="button" class="admin-link '+style+'" data-admin-action="'+key+'" data-id="'+esc(id)+'">'+name+'</button>';
const adminMoney=cents=>money(cents/100);
const orDash=value=>value?esc(value):'—';
function photo(index){
 return '<span class="admin-photo '+(Number.isInteger(index)&&index<9?'':'empty-photo')+'" style="--photo:'+(activityOffsets[index]||0)+'px" aria-hidden="true"></span>';
}
function selectField(label,key,choices,value){
 return '<label class="admin-field">'+label+'<select class="admin-control" name="'+key+'" aria-label="'+label+'"><option value="">请选择</option>'+
  Object.entries(choices).map(([id,name])=>'<option value="'+esc(id)+'" '+(value===id?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>';
}
const choice=values=>Object.fromEntries(values.map(v=>[v,v]));
function searchField(label,key,placeholder,value){
 return '<label class="admin-field">'+label+'<input class="admin-control" type="search" name="'+key+'" value="'+esc(value||'')+'" placeholder="'+placeholder+'"></label>';
}
function dateField(label,f){
 return '<div class="admin-field"><span>'+label+'</span><div class="admin-date"><input class="admin-control" aria-label="'+label+'开始" type="date" name="start" value="'+esc(f.start||'')+'"><span>至</span><input class="admin-control" aria-label="'+label+'结束" type="date" name="end" value="'+esc(f.end||'')+'"></div></div>';
}
const platforms=['淘宝','拼多多','京东'];
const teamField=f=>selectField('所属团队','team',choice(teams),f.team);
const platformField=f=>selectField('平台','platform',choice(platforms),f.platform);
function filterBar(fields){
 return '<form class="admin-filters" id="admin-filter">'+fields.join('')+'<div class="admin-actions"><button type="button" class="btn" data-admin-action="reset">重置</button><button class="btn primary" type="submit">查询</button></div></form>';
}
function filterToggle(){
 const active=Object.entries(adminState().filters).filter(([k,v])=>k!=='violation'&&!(k==='dateBasis'&&v==='applied')).length;
 return '<button type="button" class="filter-toggle" data-admin-action="filters" aria-controls="admin-filter" aria-expanded="true">'+
  '<span class="expand-label">展开筛选</span><span class="collapse-label">收起筛选</span>'+(active?' ('+active+')':'')+'</button>';
}
const adminTabs=items=>'<div class="admin-tabs" role="group" aria-label="列表分类">'+Object.entries(items).map(([key,label])=>
 '<button type="button" data-admin-tab="'+key+'" aria-pressed="'+(key===currentTab)+'">'+label+'</button>').join('')+'</div>';
const adminTable=(head,body,css='')=>'<div class="table-wrap"><table class="admin-table '+css+'"><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
function paginate(list,st,render,columns){
 const pages=Math.max(1,Math.ceil(list.length/st.size));
 st.page=Math.min(st.page,pages);
 const start=(st.page-1)*st.size;
 const body=list.slice(start,start+st.size).map(render).join('')||'<tr><td class="admin-empty" colspan="'+columns+'">暂无符合条件的记录</td></tr>';
 const first=Math.max(1,Math.min(st.page-2,pages-4));
 const numbers=Array.from({length:Math.min(5,pages)},(_,i)=>{
  const n=first+i;
  return '<button data-admin-action="page" data-id="'+n+'" '+(n===st.page?'class="current" aria-current="page"':'')+'>'+n+'</button>';
 }).join('');
 const footer='<div class="admin-pager"><span>共 '+list.length+' 条</span><span class="page-total">第 '+st.page+' / '+pages+' 页</span><button data-admin-action="previous" aria-label="上一页" '+(st.page===1?'disabled':'')+'>‹</button>'+numbers+'<button data-admin-action="next" aria-label="下一页" '+(st.page===pages?'disabled':'')+'>›</button><label><select class="admin-control" id="admin-size" aria-label="每页条数">'+[10,20,50].map(n=>'<option '+(st.size===n?'selected':'')+'>'+n+'</option>').join('')+'</select> 条/页</label></div>';
 return {body,footer};
}
function panelHead(title,count,right=''){
 return '<div class="admin-panel-head"><div class="admin-panel-title"><h2>'+title+'</h2>'+(count===null?'':'<small>共 '+count+' 条</small>')+'</div>'+right+'</div>';
}
function renderDocument(page,tab){
 const doc=adminDocs[page],chapters=doc.chapters;
 const product=page==='prd';
 const number=Number(tab);
 const index=Number.isInteger(number)&&number>=1&&number<=chapters.length?number-1:0;
 const current=chapters[index];
 const nav=chapters.map((chapter,i)=>
  '<a href="#'+page+'/'+(i+1)+'"'+(i===index?' aria-current="location"':'')+'>'+esc(chapter.title)+'</a>').join('');
 const related=product&&{1:['activities','返现活动'],2:['applications','返现申请'],3:['payments','打款审核'],5:['risks','风险预警'],6:['overview','数据概览']}[index];
 const relatedLink=related?'<a class="prd-source" href="#'+related[0]+'">打开'+related[1]+' ↗</a>':'';
 const moveFocus=adminPage.contains(document.activeElement);
 adminPage.innerHTML='<section class="prd-page" aria-labelledby="prd-title">'+
  '<header class="prd-header"><div><h1 id="prd-title">'+esc(doc.title)+'</h1><p>'+(product?'产品需求与验收':'技术评审稿')+' · 2026 年 12 月 4 日</p></div>'+
  '<a class="btn prd-download" download href="'+doc.file+'">'+icon('download')+(product?'下载完整 PRD':'下载技术方案')+'</a></header>'+
  '<div class="prd-layout"><nav class="prd-nav" aria-label="'+(product?'PRD':'技术方案')+' 章节"><h2>文档目录</h2>'+nav+'</nav>'+
  '<article class="prd-chapter"><header><h2 tabindex="-1" id="prd-chapter-title">'+esc(current.title)+'</h2>'+relatedLink+'</header>'+
  current.body+'</article></div></section>';
 if(moveFocus)$('#prd-chapter-title').focus({preventScroll:true});
}
const navToggle=$('#nav-toggle');
function setCompactNav(collapsed){
 document.body.classList.toggle('compact-nav',collapsed);
 navToggle.setAttribute('aria-expanded',String(!collapsed));
 navToggle.setAttribute('aria-label',collapsed?'展开侧栏':'收起侧栏');
}
navToggle.addEventListener('click',()=>setCompactNav(!document.body.classList.contains('compact-nav')));
if(matchMedia('(min-width: 1101px) and (max-width: 1340px)').matches)setCompactNav(true);
const collapsedFilters=new Map();
function setFilterVisibility(collapsed){
 const form=adminPage.querySelector('#admin-filter');
 form.hidden=collapsed;
 adminPage.querySelector('.filter-toggle').setAttribute('aria-expanded',String(!collapsed));
}
// Keep horizontal navigation visible even on systems that hide native scrollbars.
const listResize=new ResizeObserver(entries=>{
 for(const {target:wrap} of entries){
  const slider=wrap.nextElementSibling;
  if(!slider)continue;
  const overflow=wrap.scrollWidth-wrap.clientWidth;
  slider.hidden=overflow<=1;
  if(!slider.hidden){
   slider.max=overflow;
   slider.value=wrap.scrollLeft;
   slider.style.setProperty('--thumb',100*wrap.clientWidth/wrap.scrollWidth+'%');
  }
 }
});
function enableHorizontalScroll(wrap){
 const slider=document.createElement('input');
 slider.type='range';
 slider.className='table-scroll';
 slider.setAttribute('aria-label','横向滚动表格');
 slider.hidden=true;
 wrap.after(slider);
 slider.addEventListener('input',()=>{wrap.scrollLeft=slider.valueAsNumber;});
 wrap.addEventListener('scroll',()=>{if(!slider.hidden)slider.value=wrap.scrollLeft;},{passive:true});
 listResize.observe(wrap);
}
function renderAdmin(keepPosition=false){
 listResize.disconnect();
 const old=keepPosition&&adminPage.querySelector('.table-wrap');
 const previous=old&&{left:old.scrollLeft,top:old.scrollTop};
 const tabs=currentAdmin==='risks'?'<div class="admin-risk-nav">'+adminTabs(riskTabs)+'</div>':'';
 const body=currentAdmin==='activities'?activityPage():currentAdmin==='risks'?riskPage():reviewPage(currentAdmin==='payments');
 adminPage.innerHTML=tabs+body;
 const panel=adminPage.querySelector('section.admin-panel');
 if(!panel)return;
 const bar=panel.querySelector('.admin-panel-head,.admin-tabline');
 bar.insertAdjacentHTML('beforeend',filterToggle());
 setFilterVisibility(collapsedFilters.get(currentAdmin)??matchMedia('(max-width: 830px), (max-height: 600px)').matches);
 const wrap=panel.querySelector('.table-wrap');
 wrap.tabIndex=0;
 wrap.setAttribute('aria-label',adminTitles[currentAdmin]+'列表');
 const table=wrap.querySelector('table');
 table.querySelectorAll('tbody td:not(.admin-empty)').forEach(cell=>{
  cell.dataset.label=table.rows[0].cells[cell.cellIndex].textContent;
 });
 enableHorizontalScroll(wrap);
 if(previous)wrap.scrollTo(previous);
}
const activitySnapshotTime=today+'T14:30:00';
const localSeconds=value=>value.length===16?value+':00':value;
const activityStartAt=a=>localSeconds(a.orderStartTime||a.orderStart+'T00:00:00');
function activityEndAt(a){
 const configured=localSeconds(a.orderEndTime||a.orderEnd+'T23:59:59');
 return a.offShelfAt&&a.offShelfAt<configured?a.offShelfAt:configured;
}
function activityStatus(a){
 if(activityEndAt(a)<=activitySnapshotTime)return '已结束';
 return activityStartAt(a)>activitySnapshotTime?'未开始':'活动中';
}
const activityRules=a=>a.ranges.map(r=>[r.min,r.max,r.value].map(Number).join(':')).sort().join('/');
function conflictingActivity(draft){
 const earliest=activityStartAt(draft),latest=activityEndAt(draft),rules=activityRules(draft);
 return activities.find(a=>{
  if(a.id===draft.id||a.platform!==draft.platform||a.photo!==draft.photo||a.team!==draft.team||activityRules(a)!==rules)return false;
  return [earliest,activityStartAt(a)].sort().at(-1)<=[latest,activityEndAt(a)].sort()[0];
 });
}
function activityOrders(a){
 const title=!a.newActivity&&activityProducts[a.photo];
 return title?orders.filter(o=>o.product===title&&o.platform===a.platform&&o.team===a.team):[];
}
function activityPage(){
 const st=adminState(),f=st.filters;
 const list=activities.filter(a=>(!f.status||activityStatus(a)===f.status)&&(!f.platform||a.platform===f.platform)&&(!f.team||a.team===f.team)&&(!f.title||a.title.includes(f.title))&&isInRange(a.created,f));
 const fields=[selectField('状态','status',choice(['活动中','未开始','已结束']),f.status),platformField(f),searchField('标题','title','请输入商品标题',f.title),teamField(f),dateField('创建时间',f)];
 const head=['状态','商品信息','返现信息','时间信息','数据','活动上架','显示','操作'];
 const {body,footer}=paginate(list,st,a=>{
  const found=activityOrders(a),status=activityStatus(a);
  const listedEnd=a.offShelfAt?activityEndAt(a).replace('T',' '):a.orderEnd;
  const approved=found.filter(o=>!['rejected','invalid'].includes(o.state));
  const effective=approved.filter(o=>effectiveDate(o)<=today);
  const shelf='<button class="admin-switch" role="switch" aria-label="活动上架" aria-checked="'+a.shelf+'" data-admin-action="shelf" data-id="'+a.id+'"></button>';
  const visible='<button class="admin-switch" role="switch" aria-label="显示活动" aria-checked="'+a.visible+'" data-admin-action="visible" data-id="'+a.id+'"></button>';
  return '<tr><td>'+chip(status,status==='活动中'?'green':'')+'</td><td><div class="admin-product">'+photo(a.photo)+'<div>'+platformChip(a.platform)+'<span class="admin-name" title="'+esc(a.title)+'">'+esc(a.title)+'</span><br><span class="admin-muted">券后价 </span><b>'+yuan(a.price/100)+'</b></div></div></td><td><span class="admin-muted">返现金额 </span><b class="admin-amount">'+esc(a.displayAmount||yuan(a.amount/100))+'</b><br><span class="admin-muted">所属团队 </span>'+esc(a.team)+'</td><td><span class="admin-muted">下单时间 </span>'+a.orderStart+' 至 '+listedEnd+'<br><span class="admin-muted">创建时间 </span>'+a.created+'</td><td><div class="admin-row-data"><span>申请量 '+found.length+'</span><span>审核通过 '+approved.length+'</span><span>已生效 '+effective.length+'</span><span>已打款（元） '+adminMoney(sum(found.filter(paidBySnapshot),o=>o.amount))+'</span><span>违规量 '+found.filter(violationOf).length+'</span><span>已扣回（元） '+adminMoney(sum(found,o=>deductedBy(o,today)))+'</span></div></td><td>'+shelf+'</td><td>'+visible+'</td><td>'+action('编辑','edit-activity',a.id)+action('记录','activity-orders',a.id)+action('删除','delete-activity',a.id,'danger')+'</td></tr>';
 },head.length);
 return filterBar(fields)+'<section class="admin-panel">'+panelHead('活动列表',list.length,'<button class="btn primary" data-admin-action="create-activity">＋ 创建活动</button>')+adminTable(head,body)+footer+'</section>';
}
const reviewStatus=(order,payment)=>{
 const override=reviewState.get((payment?'payment:':'application:')+order.id);
 if(override)return override;
 if(payment){
  if(order.payoutRejection)return {value:'rejected',note:order.payoutRejection};
  return {value:order.state==='review'?'pending':'approved',note:''};
 }
 if(isLateApplication(order))return {value:'rejected',note:expiredApplicationReason};
 if(['rejected','invalid'].includes(order.state))return {value:'rejected',note:'订单异常'};
 return {value:order.state==='waiting'&&adminMeta.get(order.id).index%7===0?'pending':'approved',note:''};
};
function canSubmitPayment(order){
 const effective=effectiveDate(order);
 return order.state==='review'&&!order.invalidAt&&!hasOpenAftersale(order)&&Boolean(effective&&effective<=today)&&reviewStatus(order,false).value==='approved';
}
function invalidTime(order){
 return order.invalidAt||'';
}
function orderStatus(order){
 if(invalidTime(order))return ['已失效','red'];
 if(order.paidAt&&order.settled<=today)return ['已结算','blue'];
 return order.receivedAt?['已收货','green']:['已付款','orange'];
}
function applicationApprovalLocked(order){
 return reviewStatus(order,false).value==='rejected'&&Boolean(order.receivedAt||invalidTime(order));
}
const reviewTones={pending:'orange',approved:'green',rejected:'red'};
function agentReview(order){
 if(order.mode==='全托管')return {label:'无需审核',at:'—',tone:''};
 if(order.state==='confirm'){
  return adminMeta.get(order.id).agentRejected
   ? {label:'未通过',at:order.effective+' 16:25:00',tone:'red'}
   : {label:'审核中',at:'—',tone:'orange'};
 }
 if(['review','paid','failed','processing'].includes(order.state)){
  return {label:'已通过',at:order.effective+' 16:25:00',tone:'green'};
 }
 return {label:'—',at:'—',tone:''};
}
const previewRiskLevels=['无风险','低风险','中风险','高风险'];
const riskAssessmentDate=order=>order.riskDate||order.paidAt||today;
function payoutRisk(order,events){
 const anchor=riskAssessmentDate(order);
 return events.filter(e=>e.date===anchor&&e.entity===riskEntity(order,e.type));
}
function payoutRiskLevel(events){
 if(events.some(event=>event.type==='user'&&event.rule==='daily'))return '高风险';
 if(events.some(event=>event.type==='user'&&event.rule==='streak'))return '中风险';
 return events.length?'低风险':'无风险';
}
function pendingRiskExamples(){
 const events=adminRiskEvents();
 const archive=orders.filter(o=>o.paidAt).sort((a,b)=>b.paidAt.localeCompare(a.paidAt));
 return ['中风险','高风险'].flatMap((level,i)=>{
  const reference=archive.find(o=>payoutRiskLevel(payoutRisk(o,events))===level);
  if(!reference)return [];
  // Use the historical risk assessment for a separate unpaid order in the preview.
  const id='202611990000000'+i;
  adminMeta.set(id,{...adminMeta.get(reference.id)});
  return [{...reference,id,state:'review',paidAt:null,clearedAt:null,invalidAt:null,refundCents:null,riskDate:reference.paidAt}];
 });
}
const rejectedPaymentExamples=orders.filter(o=>o.state==='review').slice(0,2).map((reference,i)=>{
 const id='202611990000010'+i;
 adminMeta.set(id,{...adminMeta.get(reference.id)});
 return {...reference,id,queuedAt:null,payoutRejection:['支付宝收款信息与申请资料不一致','返现金额与活动规则不符'][i]};
});
const adminReviewOrders=[...orders,...pendingRiskExamples(),...rejectedPaymentExamples];
const levelTone={'高风险':'red','中风险':'orange','低风险':'green','无风险':''};
function formatUser(o,showInvite=false){
 const meta=adminMeta.get(o.id),suffix=String(meta.index+78231);
 const nick=esc(meta.nick)+(showInvite?' / '+meta.invite:'');
 return chip('芝麻','orange')+nick+' <span class="admin-muted">ZM'+suffix+'</span><br>'+
  chip('呆萌','blue')+nick+' <span class="admin-muted">DM'+suffix+'</span>'+
  '<br><span class="admin-muted">手机号 '+meta.phone+'</span>';
}
function activityInfo(o){
 return '<span class="admin-name" title="'+esc(o.product)+'">'+esc(o.product)+'</span><br>'+
  '返现 <b class="admin-amount">'+yuan(o.amount/100)+'</b>　<span class="admin-muted">'+esc(o.team)+'</span><br>'+
  chip(o.mode,'blue')+chip(shortApp(o)+'小程序');
}
function orderAmounts(order){
 const commission=Math.round(order.price*.26), subsidy=100, gift=Math.round(order.price*.12), cashback=order.amount;
 const profit=commission+subsidy-gift-cashback;
 const show=cents=>yuan(cents/100);
 return {commission:show(commission),subsidy:show(subsidy),gift:show(gift),cashback:show(cashback),profit:(profit<0?'−':'')+show(Math.abs(profit))};
}
function profitBreakdown(amounts){
 return '<span class="admin-profit-breakdown">（佣金'+amounts.commission+' + 补贴'+amounts.subsidy+' − 礼金'+amounts.gift+' − 返现'+amounts.cashback+'）</span>';
}
function orderTimeline(order,payment){
 const invalid=invalidTime(order);
 const effective=effectiveDate(order);
 const events=[
  ['下单',order.orderedAt],
  ['收货',order.receivedAt||'—'],
  ['生效',effective&&effective<=today?effective+' 10:42:15':'—'],
 ];
 if(payment)events.push(['申请',order.appliedAt]);
 if(invalid)events.push(['失效',invalid]);
 return events;
}
const confirmedPayoutAt=order=>payoutTime(order)||reviewStatus(order,true).paidAt||'';
const matchesViolation=(order,value)=>!value||Boolean(violationOf(order))===(value==='yes');
function paymentTimes(order,onlyExisting=false){
 const timestamps=[['打款时间',confirmedPayoutAt(order)],['扣回时间',recoveredAt(order)]];
 return timestamps.filter(([,at])=>at||!onlyExisting).map(([label,at])=>
  '<span class="admin-payment-time"><span class="admin-muted">'+label+'</span> '+(at||'—')+'</span>').join('');
}
function orderInfo(o,payment){
 const [status,tone]=orderStatus(o);
 const amounts=orderAmounts(o);
 const profit='<span class="admin-muted">预估利润 </span><b>'+amounts.profit+'</b>';
 const owner='<span class="admin-muted">订单直属 </span>'+esc(o.agent)+' / '+adminMeta.get(o.id).agentInvite;
 const events=orderTimeline(o,payment);
 const timeline=events.map(([label,at])=>'<span class="admin-order-event"><span class="admin-muted">'+label+' </span>'+at+'</span>').join('');
 return '<div class="order-head">'+platformChip(o.platform)+'<b>'+o.id+'</b> '+chip(status,tone)+'</div>'+
  '<div class="order-summary"><span><span class="admin-muted">实付款 </span>'+yuan(o.price/100)+'</span><span>'+owner+'</span><span>'+profit+'</span></div>'+
  profitBreakdown(amounts)+'<div class="order-events">'+timeline+'</div>';
}
function contains(value,query){return String(value||'').toLowerCase().includes(String(query||'').trim().toLowerCase());}
function showReviewExamples(list,examples){
 const featured=new Set(examples.map(match=>list.find(match)).filter(Boolean));
 return [...featured,...list.filter(order=>!featured.has(order))];
}
function accountLabel(order){
 const meta=adminMeta.get(order.id);
 return chip('支付宝','blue')+esc(meta.nick[0])+'* / '+esc(meta.account);
}
function applicationInfo(order){
 const review=reviewStatus(order,false),agent=agentReview(order);
 const effective=effectiveDate(order);
 const label=review.value==='approved'?'已通过 · '+(effective&&effective<=today?'已生效':'待生效'):applicationTabs[review.value];
 return '<span class="inline-account">'+accountLabel(order)+'<br></span><span class="admin-muted">申请时间 </span>'+order.appliedAt+
  '<br><span class="admin-muted">申请状态 </span>'+chip(label,reviewTones[review.value])+
  (review.value==='rejected'&&review.note?' <span class="admin-muted">'+esc(review.note)+'</span>':'')+
  (violationOf(order)?chip('违规','red'):'')+'<br><span class="admin-muted">代理审核 </span>'+chip(agent.label,agent.tone)+
  '<br><span class="admin-muted" title="代理审核完成时间">审核时间 </span>'+agent.at;
}
function applicationRow(order,includeAction){
 const pinned=includeAction?'<span class="pinned-account">'+accountLabel(order)+'</span>':'';
 return '<tr><td>'+formatUser(order,true)+pinned+'</td><td>'+activityInfo(order)+'</td><td>'+orderInfo(order,false)+'</td><td>'+applicationInfo(order)+
  (includeAction?'</td><td>'+action('修改','audit-application',order.id):paymentTimes(order,true))+'</td></tr>';
}
function applicationDetailsTable(list){
 const rows=list.map(order=>applicationRow(order,false)).join('')||
  '<tr><td colspan="4" class="admin-empty">暂无符合条件的申请记录</td></tr>';
 return adminTable(applicationColumns,rows,'overview-application-table');
}
function activityApplicationRecords(activity,violation=''){
 const records=activityOrders(activity).filter(order=>matchesViolation(order,violation)).sort((a,b)=>b.applied.localeCompare(a.applied));
 const heads=['用户信息','订单信息','申请信息','返现时间'];
 const rows=records.map(order=>'<tr><td>'+formatUser(order,true)+'</td><td>'+orderInfo(order,false)+'</td><td>'+applicationInfo(order)+
  '</td><td>'+paymentTimes(order)+'</td></tr>').join('')||'<tr><td colspan="4" class="admin-empty">暂无符合条件的申请记录</td></tr>';
 return '<p class="admin-muted admin-record-count" role="status">共 '+records.length+' 条申请</p>'+adminTable(heads,rows);
}
function showActivityRecords(activity){
 openAdminDialog('活动申请记录',
  auditBlock('商品',activityPreview(activity)+'<div class="admin-record-amount">返现金额 <b class="admin-amount">'+
   esc(activity.displayAmount||yuan(activity.amount/100))+'</b></div>')+
  '<div class="admin-record-filter">'+selectField('违规状态','violation',violationOptions,'')+'</div>'+
  '<div id="activity-record-list">'+activityApplicationRecords(activity)+'</div>');
 adminDialog.querySelector('[name="violation"]').addEventListener('change',event=>{
  $('#activity-record-list').innerHTML=activityApplicationRecords(activity,event.target.value);
 });
}
function reviewPage(payment){
 const st=adminState(),f=st.filters;
 const events=payment?adminRiskEvents():[];
 const riskLevel=o=>payoutRiskLevel(payoutRisk(o,events));
 const dateKey=payment&&Object.hasOwn(paymentDateValue,f.dateBasis)?paymentDateValue[f.dateBasis]:'applied';
 const fields=payment?[
  selectField('风险等级','level',choice([...previewRiskLevels].reverse()),f.level),selectField('订单状态','orderStatus',choice(['已付款','已收货','已结算','已失效']),f.orderStatus),
  selectField('扣回状态','recovery',{yes:'已扣回',no:'待扣回'},f.recovery),
  selectField('打款结果','paymentResult',{issues:'打款异常',failed:'明确失败',processing:'结果待核实'},f.paymentResult),
  ...dimensionFields(f),searchField('订单号','order','请输入订单号',f.order),
 ]:[searchField('手机号','phone','请输入手机号',f.phone),teamField(f),searchField('支付宝账号','account','请输入支付宝账号',f.account)];
 if(payment)fields.push(selectField('日期口径','dateBasis',paymentDateBases,f.dateBasis||'applied'));
 fields.push(dateField(payment?'日期范围':'申请时间',f));
 if(!payment)fields.push(searchField('商品名','product','请输入商品名',f.product));
 let list=(payment?adminReviewOrders:orders).filter(o=>{
  const meta=adminMeta.get(o.id);
  const eligibleForPayment=['paid','failed','processing'].includes(o.state)||canSubmitPayment(o);
  const matchesDate=(!(f.start||f.end)&&dateKey==='applied')||isInRange(o[dateKey],f);
  const matchesResult=!f.paymentResult||(f.paymentResult==='issues'?Boolean(o.issueAt):o.state===f.paymentResult);
  const matchesRecovery=!f.recovery||(f.recovery==='yes'?Boolean(recoveredAt(o)):Boolean(confirmedPayoutAt(o))&&!recoveredAt(o));
  return (!payment||eligibleForPayment)&&(currentTab==='all'||reviewStatus(o,payment).value===currentTab)&&matchesDimensions(o,f)&&matchesDate&&
   matchesResult&&matchesRecovery&&matchesViolation(o,f.violation)&&
   (!f.level||riskLevel(o)===f.level)&&(!f.orderStatus||orderStatus(o)[0]===f.orderStatus)&&contains(o.id,f.order)&&contains(meta.phone,f.phone)&&contains(meta.account,f.account)&&contains(o.product,f.product);
 }).sort((a,b)=>(b[dateKey]||'').localeCompare(a[dateKey]||'')||b.applied.localeCompare(a.applied));
 if(!Object.keys(f).length){
  if(payment&&currentTab!=='rejected'){
   const riskSamples=previewRiskLevels.map(level=>o=>riskLevel(o)===level);
   const approvedSamples=[violationOf,recoveredAt,o=>confirmedPayoutAt(o)&&!recoveredAt(o),o=>o.state==='failed',o=>o.state==='processing'];
   const queueSamples=[o=>reviewStatus(o,true).value==='pending',o=>reviewStatus(o,true).value==='rejected'];
   const examples=currentTab==='all'?[...queueSamples,...approvedSamples,...riskSamples]:
    currentTab==='approved'?[...approvedSamples,...riskSamples]:riskSamples;
   list=showReviewExamples(list,examples);
  }else if(!payment&&currentTab==='all'){
   const orderSamples=['已付款','已收货','已结算','已失效'].map(status=>o=>orderStatus(o)[0]===status&&
    (status==='已失效'||reviewStatus(o,false).value!=='rejected'));
   const agentSamples=['审核中','未通过','已通过'].map(label=>o=>agentReview(o).label===label);
   list=showReviewExamples(list,[...orderSamples,...agentSamples,violationOf,isLateApplication]);
  }else if(!payment&&currentTab==='rejected'){
   list=showReviewExamples(list,[isLateApplication]);
  }
 }
 const head=payment?['风险等级','用户信息','支付宝','返现活动','申请信息','打款扣回','备注','操作']:[...applicationColumns,'操作'];
 const {body,footer}=paginate(list,st,o=>{
  const meta=adminMeta.get(o.id),review=reviewStatus(o,payment),level=payment?riskLevel(o):'';
  if(payment){
   const violation=violationOf(o);
   const issue=o.issueAt?chip(o.state==='failed'?'明确失败':'结果待核实',o.state==='failed'?'red':'orange')+'<br><span class="admin-muted">'+o.issueAt+'</span>':'';
   const note=violation?chip('违规','red')+'<span class="admin-muted">打款后维权退款</span>':issue||(review.note?'<b class="review-note" title="'+esc(review.note)+'">'+esc(review.note)+'</b>':'—');
   return '<tr><td>'+chip(level,levelTone[level])+'</td><td>'+formatUser(o,true)+'</td><td>'+meta.nick[0]+'*<br><span class="admin-muted">'+meta.account+'</span></td><td>'+activityInfo(o)+'</td><td>'+orderInfo(o,true)+'</td><td>'+paymentTimes(o)+'</td><td>'+note+'</td><td>'+action(review.value==='pending'?'审核':'记录','audit-payment',o.id)+'</td></tr>';
  }
  return applicationRow(o,true);
 },head.length);
 const violationsButton='<button type="button" class="admin-violation-toggle" data-admin-action="toggle-violations" aria-pressed="'+(f.violation==='yes')+'">违规记录</button>';
 if(f.violation==='yes')fields.push('<input type="hidden" name="violation" value="yes">');
 return filterBar(fields)+'<section class="admin-panel"><div class="admin-tabline"><div class="admin-review-tabs">'+
  adminTabs(payment?paymentTabs:applicationTabs)+violationsButton+'</div><small>共 '+list.length+' 条</small></div>'+adminTable(head,body)+footer+'</section>';
}

function dimensionFields(f){
 return [teamField(f),platformField(f),selectField('管理模式','mode',choice(['全托管','代理管']),f.mode),selectField('小程序','app',choice(['芝麻知妈','呆萌价']),f.app)];
}
function riskPage(){
 if(currentTab==='settings')return riskSettingsPage();
 const st=adminState(),f=st.filters;
 if(currentTab==='violations')return violationPage(st);
 const rules=selectField('异常类型','rule',{daily:'单日超额',streak:'连续多日达标'},f.rule);
 const commonFields=dimensionFields(f);
 const fields=[...(currentTab==='personal'?[searchField('用户','q','输入昵称或手机号',f.q)]:[]),...commonFields,rules,dateField('统计时间',f)];
 const scope=currentTab==='team'?'team':'user';
 const records=adminRiskEvents(f).filter(event=>event.type===scope&&(!f.rule||event.rule===f.rule)&&(!f.q||contains(adminMeta.get(event.order.id).nick,f.q)||contains(adminMeta.get(event.order.id).phone,f.q)));
 const head=[...(scope==='user'?['用户','所属团队']:['团队']),'预警原因','统计期间','当日返现（元）','预警金额（元）','连续天数','订单'];
 const {body,footer}=paginate(records,st,e=>{
  const lookup=encodeURIComponent([e.type,e.entity,e.date,e.rule].join('|'));
  return '<tr>'+(e.type==='user'?'<td>'+formatUser(e.order)+'</td><td>'+esc(e.order.team)+'</td>':'<td>'+esc(e.entity)+'</td>')+'<td>'+chip(e.rule==='daily'?'单日超额':'连续多日达标',e.rule==='daily'?'orange':'red')+'</td><td>'+e.start+(e.start===e.date?'':' 至 '+e.date)+'</td><td class="admin-amount">'+adminMoney(e.amount)+'</td><td>'+money(e.threshold)+'</td><td>'+(e.days??'—')+'</td><td>'+action('查看明细','risk-detail',lookup)+'</td></tr>';
 },head.length);
 return filterBar(fields)+'<section class="admin-panel">'+panelHead(riskTabs[currentTab],records.length)+adminTable(head,body)+footer+'</section>';
}
function riskSettingsPage(){
 const rows=Object.entries(riskRules).map(([key,rule])=>'<tr><td><b>统一'+(key==='team'?'团队':'个人')+'规则</b><br><span class="admin-muted">适用于全部'+(key==='team'?'团队':'用户')+'</span></td>'+
  '<td><div class="admin-rule-line"><label><input type="checkbox" name="'+key+'-daily" '+(rule.daily?'checked':'')+'> 启用</label><span>每日返现超过</span><input class="admin-control" aria-label="'+key+'每日返现限额" type="number" min="0.01" step="0.01" name="'+key+'-dailyLimit" value="'+rule.dailyLimit+'"> 元</div></td>'+
  '<td><div class="admin-rule-line"><label><input type="checkbox" name="'+key+'-streak" '+(rule.streak?'checked':'')+'> 启用</label><span>连续</span><input class="admin-control" aria-label="'+key+'连续天数" type="number" min="1" max="365" name="'+key+'-streakDays" value="'+rule.streakDays+'"> 天，每天返现 ≥ <input class="admin-control" aria-label="'+key+'连续返现金额" type="number" min="0.01" step="0.01" name="'+key+'-streakLimit" value="'+rule.streakLimit+'"> 元</div></td></tr>').join('');
 return '<form class="admin-panel" id="risk-settings">'+panelHead('风险预警设置',null,'<button type="submit" class="btn primary">保存设置</button>')+adminTable(['适用范围','每日返现限额','连续多日返现预警'],rows,'admin-rule-table')+'<p class="admin-note">按北京时间自然日统计成功打款金额。规则仅用于预警。金额为示例阈值。</p></form>';
}
function violationPage(st){
 const f=st.filters;
 const fields=[searchField('订单号','order','请输入订单号',f.order),searchField('用户','q','输入昵称或手机号',f.q),...dimensionFields(f),dateField('失效日期',f)];
 const list=orders.map(violationOf).filter(Boolean).filter(({o,date})=>{
  const meta=adminMeta.get(o.id);
  return matchesDimensions(o,f)&&isInRange(date,f)&&contains(o.id,f.order)&&(!f.q||contains(meta.nick,f.q)||contains(meta.phone,f.q));
 }).sort((a,b)=>b.o.invalidAt.localeCompare(a.o.invalidAt));
 const head=['订单信息','用户信息','所属团队','已付返现','打款时间','扣回时间','商品退款金额','失效时间'];
 const {body,footer}=paginate(list,st,({o})=>
  '<tr><td>'+platformChip(o.platform)+'<b>'+o.id+'</b><br><span class="admin-muted">'+esc(o.product)+'</span></td>'+
  '<td>'+formatUser(o)+'</td><td>'+esc(o.team)+'</td><td class="admin-amount">'+yuan(o.amount/100)+'</td>'+
  '<td>'+orDash(confirmedPayoutAt(o))+'</td><td>'+orDash(recoveredAt(o))+'</td>'+
  '<td>'+(o.refundCents==null?'—':yuan(o.refundCents/100))+'</td><td>'+esc(o.invalidAt)+'</td></tr>',head.length);
 const totals='<div class="admin-violation-totals" aria-label="筛选结果资金汇总">'+
  '<span>总打款 <strong id="violations-total-paid">'+yuan(sum(list,({o})=>o.amount)/100)+'</strong></span>'+
  '<span>总扣回 <strong id="violations-total-recovered">'+yuan(sum(list,({o})=>deductedBy(o,today))/100)+'</strong></span></div>';
 const info='<div class="admin-info"><span>已打款且有失效时间的订单，按失效日期统计。</span></div>';
 return filterBar(fields)+info+'<section class="admin-panel admin-violations">'+panelHead('打款后维权退款订单',list.length,totals)+adminTable(head,body)+footer+'</section>';
}

const adminDialog=document.createElement('dialog');
adminDialog.className='admin-modal';
adminDialog.setAttribute('aria-labelledby','admin-dialog-title');
document.body.append(adminDialog);

function openAdminDialog(title,html,submit=null,label='确定'){
 modalSubmit=submit;
 adminDialog.innerHTML='<form id="admin-modal-form"><header class="admin-modal-header"><h2 id="admin-dialog-title">'+esc(title)+'</h2>'+
  '<button type="button" class="close" data-admin-action="close-dialog" aria-label="关闭">×</button></header>'+
  '<div class="admin-modal-content">'+html+'<p class="admin-msg" role="alert"></p></div>'+
  '<footer class="admin-modal-footer">'+(submit?'<button type="submit" class="btn primary">'+label+'</button>':'')+
  '<button type="button" class="btn" data-admin-action="close-dialog">'+(submit?'取消':'关闭')+'</button></footer></form>';
 if(!adminDialog.open)adminDialog.showModal();
}
function adminMessage(message){adminDialog.querySelector('.admin-msg').textContent=message;return false;}
function formRow(label,body){return '<div class="admin-form-row"><div class="admin-form-label">'+label+'</div><div>'+body+'</div></div>';}
function auditBlock(label,body){return '<div class="admin-audit-block"><h3>'+label+'</h3><div>'+body+'</div></div>';}

function rangeRow(range={}){
 const input=(name,label,step,min,value)=>'<input required class="admin-control" type="number" name="'+name+'" aria-label="'+label+'" step="'+step+'" min="'+min+'" value="'+esc(value||'')+'">';
 return '<tr><td><div class="admin-inline">'+input('min','实付区间起始金额','0.01','0',range.min)+'<span>–</span>'+
  input('max','实付区间结束金额','0.01','0',range.max)+'</div></td><td>'+input('value','返现金额','0.01','0.01',range.value)+'</td>'+
  '<td>'+action('删除','remove-range','','danger')+'</td></tr>';
}
function activityPreview(a){
 return '<div class="admin-product">'+photo(a.photo)+'<div>'+platformChip(a.platform)+esc(a.title)+'<br>'+
  '<span class="admin-muted">券后价 </span><b>'+yuan(a.price/100)+'</b></div></div>';
}
function activityDialog(existing){
 let selected=existing||null;
 const draft=existing||{orderStart:today,orderEnd:add(today,7),ranges:[{min:'20.00',max:'50.00',value:'1.00'},{min:'50.01',max:'100.00',value:'3.00'}]};
 const orderStart=draft.orderStartTime||draft.orderStart+'T00:00';
 const orderEnd=draft.offShelfAt?activityEndAt(draft):draft.orderEndTime||draft.orderEnd+'T23:59';
 const orderDates=formRow('下单时间','<div class="admin-inline">'+
  '<input required type="datetime-local" class="admin-control" name="order-start" aria-label="下单时间开始" value="'+esc(orderStart)+'"><span>至</span>'+
  '<input required type="datetime-local" step="1" class="admin-control" name="order-end" aria-label="下单时间结束" value="'+esc(orderEnd)+'"></div>'+
  '<small class="admin-muted">相同活动的下单时段不能重叠。活动提前下架时，以实际下架时间为结束时间。收货后提交申请，系统会自动拒绝。</small>');
 const verified=selected?activityPreview(selected):'<span class="admin-muted">确认商品后显示商品信息</span>';
 openAdminDialog(existing?'编辑返现活动':'创建返现活动',
  formRow('商品口令／链接','<div class="admin-inline"><input class="admin-control" name="productLink" aria-label="商品口令或链接" placeholder="粘贴电商平台商品口令或链接" value="'+esc(existing?.productLink||'')+'">'+
   '<button type="button" class="btn primary" id="confirm-admin-product">确认</button></div><div id="admin-product-preview">'+verified+'</div>')+
  formRow('返现规则','<p class="admin-muted admin-rule-description">按实付成交额设置返现，包含区间下限。</p><div class="table-wrap"><table class="admin-form-table"><thead><tr><th>实付成交额（元）</th><th>返现金额（元）</th><th>操作</th></tr></thead>'+
   '<tbody id="admin-ranges">'+draft.ranges.map(rangeRow).join('')+'</tbody></table></div>'+
   '<button type="button" class="btn admin-add-range" data-admin-action="add-range">＋ 新增区间</button>')+
  formRow('显示返现','<input class="admin-control" aria-label="显示返现" name="displayAmount" placeholder="选填，仅用于展示，如 ¥5.00" value="'+esc(draft.displayAmount||'')+'">')+
  orderDates+
  formRow('显示开关','<label class="admin-toggle"><input type="checkbox" name="visible" role="switch" aria-label="显示开关" '+(draft.visible?'checked':'')+'><span></span></label>')+
  formRow('活动上架','<label class="admin-toggle"><input type="checkbox" name="shelf" role="switch" aria-label="活动上架" '+(draft.shelf?'checked':'')+'><span></span></label>'),
  form=>{
   if(!selected||form.get('productLink').trim()!==(selected.productLink||''))return adminMessage('请先确认商品口令或链接。');
   const mins=form.getAll('min'),maxes=form.getAll('max'),values=form.getAll('value');
   const ranges=mins.map((min,i)=>({min:Number(min).toFixed(2),max:Number(maxes[i]).toFixed(2),value:Number(values[i]).toFixed(2)}));
   if(!ranges.length||ranges.some(r=>Number(r.min)>=Number(r.max)))return adminMessage('金额区间的结束值必须大于开始值。');
   const sorted=[...ranges].sort((a,b)=>Number(a.min)-Number(b.min));
   if(sorted.some((r,i)=>i>0&&Number(r.min)<Number(sorted[i-1].max)))return adminMessage('实付成交额区间不可重叠。');
   const orderStartTime=form.get('order-start'),orderEndTime=form.get('order-end');
   if(localSeconds(orderStartTime)>localSeconds(orderEndTime))return adminMessage('下单结束时间需晚于或等于开始时间。');
   const displayAmount=form.get('displayAmount').trim();
   const data={...selected,id:existing?.id||Math.max(0,...activities.map(a=>a.id))+1,
    amount:Math.round(Number(ranges[0].value)*100),displayAmount,ranges,
    orderStartTime,orderEndTime,
    orderStart:orderStartTime.slice(0,10),orderEnd:orderEndTime.slice(0,10),created:existing?.created||today,
    visible:form.has('visible'),shelf:form.has('shelf'),newActivity:!existing||existing.newActivity,
    offShelfAt:existing?.offShelfAt||(existing?.shelf&&!form.has('shelf')?activitySnapshotTime:null),
   };
   const conflict=conflictingActivity(data);
   if(conflict)return adminMessage('与「'+conflict.title+'」的下单时段重叠，无法保存相同活动。');
   if(existing)Object.assign(existing,data);else activities.unshift(data);
   toast(existing?'已保存示例活动':'已创建示例活动');
  },'提交');
 adminDialog.querySelector('#confirm-admin-product').addEventListener('click',()=>{
  const link=adminDialog.querySelector('[name=productLink]').value.trim();
  if(!link){adminMessage('请输入商品口令或链接。');return;}
  const index=/pinduoduo|yangkeduo|拼多多/i.test(link)?2:/jd\.com|京东/i.test(link)?6:0;
  selected={...activities.find(a=>a.photo===index),title:activityNames[index],photo:index,
   platform:platformForActivity[index],price:activityPrices[index],team:existing?.team||activityTeams[index],productLink:link};
  adminDialog.querySelector('#admin-product-preview').innerHTML=activityPreview(selected)+'<small class="admin-muted">已载入示例商品</small>';
  adminMessage('');
 });
}

function auditRisk(order){
 const anchor=riskAssessmentDate(order);
 const summaries=[['personal','daily','个人单日返现'],['personal','streak','个人连续多日返现'],['team','daily','团队单日返现'],['team','streak','团队连续多日返现']];
 const events=payoutRisk(order,adminRiskEvents({start:anchor,end:anchor}));
 const level=payoutRiskLevel(events);
 return '<div class="admin-audit-rules"><div class="admin-audit-risk-heading"><strong>风险等级</strong>'+chip(level,levelTone[level])+
  (order.riskDate?'<span class="admin-muted">评估日期 '+anchor+'</span>':'')+'</div>'+summaries.map(([scope,key,label])=>{
  const rule=riskRules[scope],entity=riskEntity(order,scope);
  const event=events.find(e=>e.entity===entity&&e.rule===key);
  const daily=key==='daily';
  const amount=sum(orders.filter(o=>o.paidAt===anchor&&riskEntity(o,scope)===entity),o=>o.amount);
  const description=daily?'单日返现超过 '+yuan(rule.dailyLimit):'连续 '+rule.streakDays+' 天，每日返现 ≥ '+yuan(rule.streakLimit);
  return '<p><strong>'+label+'</strong>'+chip(rule[key]?(event?'触发':'正常'):'未启用',rule[key]?(event?'red':'green'):'')+
   '<span>实际 '+(daily?yuan(amount/100):event?event.days+' 天':'未达到预警条件')+'</span><span class="admin-muted">阈值 '+description+'</span></p>';
 }).join('')+'</div>';
}
function auditDialog(order,payment){
 const current=reviewStatus(order,payment);
 const readOnly=payment&&current.value==='approved';
 const approvalLocked=!payment&&applicationApprovalLocked(order);
 const meta=adminMeta.get(order.id);
 const [status,tone]=orderStatus(order);
 const amounts=orderAmounts(order);
 const violation=violationOf(order);
 const imageIndex=activityProducts.indexOf(order.product);
 const block=(name,value)=>'<span><span class="admin-muted">'+name+'</span> <b>'+value+'</b></span>';
 const cashSentAt=payment?confirmedPayoutAt(order):'';
 const approvedRecord='<div class="admin-inline"><strong>审核结果</strong>'+chip('已通过','green')+
  (cashSentAt?chip('支付宝已打款','green')+block('打款时间',cashSentAt)+block('扣回时间',recoveredAt(order)||'—'):
   chip(order.state==='failed'?'打款失败':'打款结果待确认',order.state==='failed'?'red':'orange'))+'</div>'+
  (order.state==='failed'?'<p class="admin-note">该订单不能再次申请。请用户联系所属代理，由代理用自己的支付宝直接转账。</p>':'');
 const reviewControl=readOnly?approvedRecord:'<div class="admin-inline"><strong>审核状态</strong>'+
  '<label><input type="radio" name="decision" value="approved" '+(approvalLocked?'disabled':current.value!=='rejected'?'checked':'')+'> 同意</label>'+
  '<label><input type="radio" name="decision" value="rejected" '+(current.value==='rejected'?'checked':'')+'> 拒绝</label></div>'+
  (approvalLocked?'<p class="admin-note">订单'+status+'，拒绝后无法改为通过。</p>':'')+
  '<label class="admin-reason" '+(current.value==='rejected'?'':'hidden')+'><span>拒绝原因</span><input class="admin-control" name="reason" maxlength="100" value="'+esc(current.note)+'" placeholder="请输入拒绝原因"></label>';
 const user=esc(meta.nick)+' / '+meta.invite;
 const note=violation?auditBlock('违规记录',chip('违规','red')+'打款后维权退款　'+block('失效时间',order.invalidAt)):'';
 const profitDetails=block('预估利润',amounts.profit)+profitBreakdown(amounts);
 const timeline=orderTimeline(order,payment).map(([label,at])=>block(label,at)).join('');
 openAdminDialog(payment?(readOnly?'返现打款记录':'返现打款审核'):'审核返现申请',
  reviewControl+auditRisk(order)+note+
  auditBlock('用户信息','<div class="admin-audit-values"><span>'+chip('芝麻','blue')+user+'</span><span>'+chip('呆萌','orange')+user+'</span>'+
   block('手机号',meta.phone)+block('支付宝',esc(meta.account))+'</div>')+
  auditBlock('返现活动','<div class="admin-product">'+photo(imageIndex)+'<div>'+esc(order.product)+'<br>'+
   '<div class="admin-audit-values">'+block('返现金额',yuan(order.amount/100))+block('所属团队',esc(order.team))+block('小程序',chip(shortApp(order),'blue'))+'</div></div></div>')+
  auditBlock('订单信息','<div class="admin-audit-values">'+block('平台',platformChip(order.platform))+block('订单号',order.id)+block('平台订单状态',chip(status,tone))+'</div>'+
   '<div class="admin-audit-values">'+block('实付款',yuan(order.price/100))+profitDetails+
   block('订单直属',esc(order.agent)+' / '+meta.agentInvite)+'</div><div class="admin-audit-values">'+timeline+'</div>'),
  readOnly?null:form=>{
   if(payment&&reviewStatus(order,true).value==='approved')return adminMessage('这笔订单已通过打款审核。');
   const value=String(form.get('decision')),note=String(form.get('reason')||'').trim();
   if(value!=='approved'&&value!=='rejected')return adminMessage('请选择审核结果。');
   if(!payment&&value==='approved'&&applicationApprovalLocked(order))return adminMessage('订单'+status+'，拒绝后无法改为通过。');
   if(payment&&value==='approved'&&!canSubmitPayment(order))return adminMessage('订单恢复正常并符合打款条件后可继续审核。');
   if(value==='rejected'&&!note)return adminMessage('请输入拒绝原因。');
   const record={value,note:value==='rejected'?note:''};
   if(payment&&value==='approved')record.paidAt=today+' 16:25:00';
   reviewState.set((payment?'payment:':'application:')+order.id,record);
   toast(payment&&value==='approved'?'示例支付宝打款已完成':'已保存示例审核结果');
  });
 adminDialog.querySelectorAll('[name=decision]').forEach(input=>input.addEventListener('change',()=>{
  const isRejected=adminDialog.querySelector('[name=decision]:checked').value==='rejected';
  adminDialog.querySelector('.admin-reason').hidden=!isRejected;
  adminMessage('');
 }));
}

function riskDetail(lookup){
 const [scope,entity,date,rule]=decodeURIComponent(lookup).split('|');
 const event=adminRiskEvents(adminState().filters).find(e=>e.type===scope&&e.entity===entity&&e.date===date&&e.rule===rule);
 if(!event)return;
 const reasons=event.rule==='daily'?'单日超额':'连续多日达标';
 const subject=event.type==='user'?adminMeta.get(event.order.id).nick:event.entity;
 const summary='<tr><td>'+esc(subject)+'</td><td>'+chip(reasons,'orange')+'</td><td>'+event.start+(event.start===event.date?'':' 至 '+event.date)+'</td><td>'+
  yuan(event.amount/100)+'</td><td>'+yuan(event.threshold)+'</td><td>'+(event.days??'—')+'</td></tr>';
 const settings=riskRules[scope==='user'?'personal':'team'];
 const daily=[];
 for(let day=event.start;day<=event.date;day=add(day,1)){
  const count=sum(orders.filter(o=>o.paidAt===day&&riskEntity(o,scope)===entity),o=>o.amount);
  const excess=settings.daily?Math.max(0,count-Math.round(settings.dailyLimit*100)):0;
  daily.push('<tr><td>'+day+'</td><td>'+yuan(count/100)+'</td><td>'+(settings.daily?yuan(settings.dailyLimit):'未启用')+'</td><td>'+
   (excess?yuan(excess/100):'—')+'</td><td>'+(settings.streak?yuan(settings.streakLimit):'未启用')+'</td><td>'+
   (settings.streak?chip(count>=Math.round(settings.streakLimit*100)?'已达标':'未达标'):'—')+'</td></tr>');
 }
 openAdminDialog(event.type==='user'?'个人风险明细':'团队风险明细',
  adminTable(['预警对象','触发规则','统计期间','当日返现','预警金额','连续天数'],summary)+
  '<h3 class="admin-detail-heading">每日返现明细</h3>'+
  adminTable(['统计日期','成功打款金额','单日限额','超出金额','连续预警金额','单日金额达标'],daily.join(''))+
  '<h3 class="admin-detail-heading">关联打款订单</h3>'+recordTable(event.list,today,true));
}
function resetAdminFilters(){
 const st=adminState();
 st.filters={};st.page=1;
 if(location.hash.includes('?'))history.replaceState(null,'',location.hash.split('?')[0]);
 renderAdmin();
}
function toggleReviewViolations(){
 const st=adminState(),filters={...st.filters};
 const active=filters.violation==='yes';
 if(active)delete filters.violation;
 else filters.violation='yes';
 const tab=!active&&(currentTab==='pending'||currentTab==='rejected')?'all':currentTab;
 if(!active&&currentAdmin==='payments'&&(filters.dateBasis==='queued'||filters.dateBasis==='issue')){
  delete filters.dateBasis;
  delete filters.paymentResult;
 }
 if(tab===currentTab){st.filters=filters;st.page=1;}
 goAdmin(currentAdmin,tab,filters);
}
function saveAdminSettings(form){
 const draft={};
 for(const scope of Object.keys(riskRules)){
  const pref=key=>scope+'-'+key;
  const daily=form.has(pref('daily')),streak=form.has(pref('streak'));
  const dailyLimit=Number(form.get(pref('dailyLimit'))),streakLimit=Number(form.get(pref('streakLimit'))),streakDays=Number(form.get(pref('streakDays')));
  if((daily&&!(dailyLimit>0))||(streak&&(!(streakLimit>0)||!Number.isInteger(streakDays)||streakDays<1||streakDays>365))){
   toast('请填写已启用规则的金额和天数');
   return;
  }
  draft[scope]={daily,streak,dailyLimit:dailyLimit||riskRules[scope].dailyLimit,streakLimit:streakLimit||riskRules[scope].streakLimit,
   streakDays:streakDays||riskRules[scope].streakDays};
 }
 Object.assign(riskRules,draft);
 renderAdmin();
 renderRisk(dimension());
 toast('风险设置已保存到当前预览');
}
function adminActions(button){
 const id=button.dataset.id;
 const st=adminState();
 const selected=activities.find(a=>String(a.id)===id);
 const order=adminReviewOrders.find(o=>o.id===id);
 switch(button.dataset.adminAction){
  case 'filters':{
   const collapsed=button.getAttribute('aria-expanded')==='true';
   collapsedFilters.set(currentAdmin,collapsed);
   setFilterVisibility(collapsed);
   break;
  }
  case 'page':if(st.page!==Number(id)){st.page=Number(id);renderAdmin();}break;
  case 'reset':resetAdminFilters();break;
  case 'toggle-violations':toggleReviewViolations();break;
  case 'next':st.page++;renderAdmin();break;
  case 'previous':st.page=Math.max(1,st.page-1);renderAdmin();break;
  case 'create-activity':activityDialog();break;
  case 'edit-activity':if(selected)activityDialog(selected);break;
  case 'delete-activity':
   if(selected)openAdminDialog('删除示例活动','<p>确认从当前预览移除「'+esc(selected.title)+'」？</p>',()=>{
    activities=activities.filter(a=>a.id!==selected.id);
    toast('已移除示例活动');
   },'确认删除');
   break;
  case 'activity-orders':
   if(selected)showActivityRecords(selected);
   break;
  case 'shelf':if(selected){
   if(selected.shelf&&!selected.offShelfAt)selected.offShelfAt=activitySnapshotTime;
   selected.shelf=!selected.shelf;
   renderAdmin(true);
  }break;
  case 'visible':if(selected){selected.visible=!selected.visible;renderAdmin(true);}break;
  case 'close-dialog':adminDialog.close();break;
  case 'add-range':adminDialog.querySelector('#admin-ranges').insertAdjacentHTML('beforeend',rangeRow());break;
  case 'remove-range':
   if(adminDialog.querySelector('#admin-ranges').children.length>1){button.closest('tr').remove();adminMessage('');}
   else adminMessage('请至少保留一个返现区间。');
   break;
  case 'audit-application':if(order)auditDialog(order,false);break;
  case 'audit-payment':if(order)auditDialog(order,true);break;
  case 'risk-detail':riskDetail(id);break;
 }
}

document.addEventListener('click',event=>{
 const adminButton=event.target.closest('[data-admin-action]');
 if(adminButton){adminActions(adminButton);return;}
 const link=event.target.closest('[data-nav]');
 if(link){goAdmin(link.dataset.nav);return;}
 const todo=event.target.closest('[data-overview-todo]');
 if(todo){
  const filters=filtersForOverview();
  if(todo.dataset.overviewTodo==='review')goAdmin('payments','pending',{...filters,dateBasis:'queued'});
  else goAdmin('payments','all',{...filters,dateBasis:'issue',paymentResult:'issues'});
  return;
 }
 const tab=event.target.closest('[data-admin-tab]');
 if(tab){
  const filters=adminState().filters;
  goAdmin(currentAdmin,tab.dataset.adminTab,currentAdmin==='payments'||filters.violation?filters:undefined);
  return;
 }
 const risk=event.target.closest('[data-admin-risk]');
 if(risk){goAdmin('risks',risk.dataset.adminRisk,filtersForOverview());return;}
 if(event.target.closest('#riskRules'))goAdmin('risks','settings');
});
document.addEventListener('submit',event=>{
 const id=event.target.id;
 if(!['admin-filter','risk-settings','admin-modal-form'].includes(id))return;
 event.preventDefault();
 const form=new FormData(event.target);
 if(id==='admin-modal-form'){
  if(modalSubmit&&modalSubmit(form)!==false){adminDialog.close();renderAdmin(true);}
 }else if(id==='risk-settings'){
  saveAdminSettings(form);
 }else{
  const filters=Object.fromEntries([...form].map(([key,value])=>[key,value.trim()]).filter(([,value])=>value));
  if(filters.start&&filters.end&&filters.start>filters.end){toast('结束日期需晚于或等于开始日期');return;}
  if(location.hash.includes('?'))history.replaceState(null,'',location.hash.split('?')[0]);
  const st=adminState();
  st.filters=filters;st.page=1;
  renderAdmin();
 }
});
document.addEventListener('change',event=>{
 if(event.target.id!=='admin-size')return;
 const st=adminState();
 st.size=Number(event.target.value);
 st.page=1;
 renderAdmin();
});
window.addEventListener('hashchange',routeAdmin);
routeAdmin();
render();

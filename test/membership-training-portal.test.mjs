import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const js=fs.readFileSync(new URL('../site/portal-stable.js',import.meta.url),'utf8')
const html=fs.readFileSync(new URL('../site/portal.html',import.meta.url),'utf8')
const source=js.slice(js.indexOf('  function renderMembershipSubscription()'),js.indexOf('  function renderBillingHistory()'))
const settle=()=>new Promise(r=>setImmediate(r))
function setup(state, result, checkout={url:'https://checkout.stripe.com/c/pay/example'}) {
  const elements={}
  function node(){return {hidden:true,children:[],style:{},textContent:'',appendChild(n){this.children.push(n)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(_,cb){this.click=cb}}}
  const doc={getElementById(id){return elements[id]??=node()},createElement:node}
  const calls=[],redirects=[]
  const context={document:doc,member:{id:'test'},accessToken:'test',URL,Date,Number,window:{confirm:()=>true,location:{assign:x=>redirects.push(x)}},apexSupabase:{functions:{invoke(name,options){calls.push([name,options.body.action]);return Promise.resolve(options.body.action==='overview'?(result??{data:{membership:{state},standalone:{checkridePrep:false}}}):options.body.action==='cancel'?{data:{membership:{state:'canceling'}}}:{data:checkout})}}}}
  vm.runInNewContext(source+'\nrenderMembershipSubscription()',context)
  return {elements,calls,redirects}
}
test('branded portal uses server overview and dedicated checkout with one price',async()=>{const e=setup('none');await settle();assert.equal(e.elements.membershipCard.hidden,false);const btn=e.elements.membershipStatusBlock.children.find(n=>n.click);assert.match(btn.textContent,/19\.99\/month/);btn.click();await settle();assert.deepEqual(e.calls,[['membership','overview'],['membership','checkout']]);assert.deepEqual(e.redirects,['https://checkout.stripe.com/c/pay/example'])})
test('disabled backend hides the card, never grants access',async()=>{const e=setup('none',{error:{context:{status:404}}});await settle();assert.equal(e.elements.membershipCard.hidden,true);assert.equal(e.calls.length,1)})
test('unsafe checkout URL is rejected',async()=>{const e=setup('none',null,{url:'https://checkout.stripe.com.evil.example/'});await settle();e.elements.membershipStatusBlock.children.find(n=>n.click).click();await settle();assert.equal(e.redirects.length,0)})
test('active member can manage or cancel, and canceled renewal renders server state',async()=>{const e=setup('active');await settle();let b=e.elements.membershipStatusBlock.children.filter(n=>n.click);assert.deepEqual(b.map(x=>x.textContent),['Manage billing','Cancel renewal']);b[1].click();await settle();assert.deepEqual(e.elements.membershipStatusBlock.children.filter(n=>n.click).map(x=>x.textContent),['Manage billing']);assert.match(e.elements.membershipPlan.textContent,/not a separate purchase/)})
test('old pricing and admin-only card removed, SDK stays same-origin, account return route exists',()=>{assert.doesNotMatch(source,/join-membership|Join Annual|\$19\/mo|create-checkout-session/);assert.match(html,/\/vendor\/supabase-js-2\.108\.2\.js/);assert.match(html,/Apex Advantage All-Access/);assert.doesNotMatch(js,/getElementById\('membershipCard'\)\.hidden = false/);assert.match(fs.readFileSync(new URL('../site/_redirects',import.meta.url),'utf8'),/\/membership\/account\s+\/portal#account\s+302/)})

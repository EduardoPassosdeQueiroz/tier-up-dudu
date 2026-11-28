const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

(async()=>{
 const baselineHTML=execFileSync('git',['show','c39995c:static/index.html']);
 const server=http.createServer((request,response)=>{if(request.url==='/static/board.png'){response.writeHead(404);response.end();return;}response.setHeader('Content-Type','text/html; charset=utf-8');response.end(request.url==='/baseline'?baselineHTML:fs.readFileSync('static/index.html'));});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:1000}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://fonts.googleapis.com/**',route=>route.abort());
  await page.addInitScript(()=>{window.sent=[];window.alerts=[];window.alert=message=>window.alerts.push(message);window.WebSocket=class{static OPEN=1;static CONNECTING=0;constructor(){this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen?.();},0);}send(raw){const message=JSON.parse(raw);window.sent.push(message);if(message.type==='join')this.onmessage?.({data:JSON.stringify({type:'joined',name:'Host',code:'TEST',host:true,token:'test-private-token'})});}close(){this.readyState=3;}};});
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.locator('#inputName').fill('Host');await page.locator('#btnCreate').click();
  await page.waitForFunction(()=>session?.token==='test-private-token');
  const base={code:'TEST',host:true,myID:'h',round:1,revision:1,players:[{id:'h',name:'Host',connected:true,genius:0},{id:'a',name:'Ana',connected:true,genius:2},{id:'b',name:'Bia',connected:true,genius:-2}],board:[],currentTheme:'Bebidas'};
  const answers=[{playerId:'a',playerName:'Ana',leaderName:'Host',text:'Café com leite e um pão quentinho',original:'S',placed:'A',likes:{}},{playerId:'h',playerName:'Host',leaderName:'Bia',text:'Água de coco',original:'B',placed:'B',likes:{}},{playerId:'b',playerName:'Bia',leaderName:'Ana',text:'Resposta com um nome muito longo para verificar a quebra de linhas no celular sem deixar a pontuação perdida',original:'F',placed:'B',likes:{a:true}}];
  const review={...base,phase:'review',nextRound:true,review:{theme:'Bebidas',score:3,answers}};
  await page.evaluate(state=>{awaitingState=false;renderState(state);},review);
  const geometry=await page.locator('.review-row').evaluateAll(rows=>rows.map(row=>[row,...row.children].map(element=>{const box=element.getBoundingClientRect();return{x:box.x,y:box.y,width:box.width,height:box.height,fontSize:getComputedStyle(element).fontSize};})));
  const baselinePage=await browser.newPage({viewport:{width:1100,height:1000}});
  await baselinePage.route('https://fonts.googleapis.com/**',route=>route.abort());
  await baselinePage.goto(`http://127.0.0.1:${server.address().port}/baseline`);
  await baselinePage.evaluate(state=>renderState(state),review);
  const originalGeometry=await baselinePage.locator('.review-row').evaluateAll(rows=>rows.map(row=>[row,...row.children].map(element=>{const box=element.getBoundingClientRect();return{x:box.x,y:box.y,width:box.width,height:box.height,fontSize:getComputedStyle(element).fontSize};})));
  await baselinePage.setViewportSize({width:390,height:844});
  const originalMobileGeometry=await baselinePage.locator('.review-row').evaluateAll(rows=>rows.map(row=>[row,...row.children].map(element=>{const box=element.getBoundingClientRect();return{x:box.x,y:box.y,width:box.width,height:box.height,fontSize:getComputedStyle(element).fontSize};})));
  await baselinePage.close();
  for(let index=0;index<geometry.length;index++){
   assert.equal(geometry[index][0].width,originalGeometry[index][0].width);
   assert.equal(geometry[index][5].fontSize,originalGeometry[index][5].fontSize);
   assert.ok(geometry[index][2].x<originalGeometry[index][2].x,'Desktop grades should move left');
   assert.ok(geometry[index][3].x<originalGeometry[index][3].x);
   assert.ok(geometry[index][2].x<geometry[index][3].x&&geometry[index][3].x<geometry[index][4].x&&geometry[index][4].x<geometry[index][5].x,'Desktop element order changed');
  }
  assert.equal(await page.locator('.answer-points').first().evaluate(element=>getComputedStyle(element).color),'rgb(251, 140, 0)');
  assert.equal(await page.locator('.answer-like').first().evaluate(element=>getComputedStyle(element).borderColor),'rgb(251, 140, 0)');
  assert.equal(await page.locator('.score-box .num').evaluate(element=>getComputedStyle(element).color),'rgb(67, 160, 71)');
  await page.screenshot({path:path.join(os.tmpdir(),'tier-du-review-after-desktop.png'),fullPage:true});
  for(const width of [320,390,540,600]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   for(const row of await page.locator('.answer-result').all()){
    const details=await row.locator('.answer-details').boundingBox(),points=await row.locator('.answer-points').boundingBox();
    assert.ok(points.x>=details.x+details.width-1);
    assert.ok(Math.abs(points.y-details.y)<2,'Mobile points should align with the answer header');
    assert.ok(points.height>20);
   }
  }
  await page.setViewportSize({width:390,height:844});
  const mobileGeometry=await page.locator('.review-row').evaluateAll(rows=>rows.map(row=>[row,...row.children].map(element=>{const box=element.getBoundingClientRect();return{x:box.x,y:box.y,width:box.width,height:box.height,fontSize:getComputedStyle(element).fontSize};})));
  assert.deepEqual(mobileGeometry,originalMobileGeometry,'Mobile cards changed');
  await page.screenshot({path:path.join(os.tmpdir(),'tier-du-review-after-mobile.png'),fullPage:true});
  await page.setViewportSize({width:1100,height:1000});
  await page.evaluate(state=>renderState({...state,phase:'instructions',readyCount:0,connectedCount:3,ready:false}),base);
  assert.equal(await page.locator('.rules-card').count(),4);
  const intro=await page.locator('.rules-intro').boundingBox(),grid=await page.locator('.rules-grid').boundingBox();
  assert.equal(intro.width,grid.width);assert.equal(intro.x,grid.x);
  const cards=await page.locator('.rules-card').evaluateAll(cards=>cards.map(card=>{const box=card.getBoundingClientRect(),note=card.querySelector('.rule-note').getBoundingClientRect();return{x:box.x,y:box.y,height:box.height,bottom:box.bottom,noteBottom:note.bottom};}));
  assert.equal(cards[0].y,cards[1].y);assert.equal(cards[2].y,cards[3].y);
  assert.equal(cards[0].bottom,cards[1].bottom);assert.equal(cards[2].bottom,cards[3].bottom);
  assert.equal(cards[0].noteBottom,cards[1].noteBottom);assert.equal(cards[2].noteBottom,cards[3].noteBottom);
  await page.screenshot({path:path.join(os.tmpdir(),'tier-du-instructions-blocks-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  const mobileCards=await page.locator('.rules-card').evaluateAll(cards=>cards.map(card=>{const box=card.getBoundingClientRect();return{x:box.x,y:box.y,width:box.width,bottom:box.bottom};}));
  for(let index=1;index<mobileCards.length;index++){assert.equal(mobileCards[index].x,mobileCards[0].x);assert.ok(mobileCards[index].y>mobileCards[index-1].bottom);}
  await page.screenshot({path:path.join(os.tmpdir(),'tier-du-instructions-blocks-mobile.png'),fullPage:true});
  await page.getByRole('button',{name:'Prosseguir com o jogo',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.sent.at(-1).type),'ready');
  await page.evaluate(state=>renderState(state),review);
  await page.evaluate(state=>renderState({...state,review:{...state.review,score:0}}),review);
  assert.equal(await page.locator('.score-box .num').evaluate(element=>getComputedStyle(element).color),'rgb(253, 216, 53)');
  const voting={...base,phase:'themeVote',themeOptions:['Frutas','Bebidas','Insetos','Vilões','Melhores emojis'],myThemeVote:'',myThemeVoteDraft:''};
  for(const confirmed of ['', 'Frutas']){
   await page.evaluate(({state,confirmed})=>renderState({...state,myThemeVote:confirmed}),{state:voting,confirmed});
   assert.equal(await page.locator('#gameContent .discussing-notice').count(),0);
  }
  const answering={...base,phase:'answering',myTier:'B',myLeaderName:'Ana',myAnswer:'',iAnswered:false,timerEnd:Date.now()+120000};
  await page.evaluate(state=>renderState(state),answering);
  assert.doesNotMatch(await page.locator('#gameContent').innerText(),/Autor:|Líder da sua resposta:/);
  await page.locator('#answerText').fill('Texto ainda incom');
  assert.deepEqual(await page.evaluate(()=>window.sent.filter(message=>message.type==='answerDraft').at(-1)),{type:'answerDraft',data:{text:'Texto ainda incom',round:1,revision:1}});
  await page.evaluate(state=>renderState({...state,revision:2}),answering);
  assert.deepEqual(await page.evaluate(()=>window.alerts),[]);
  await page.evaluate(state=>renderState({...state,iAnswered:true,myAnswer:'Uma resposta confirmada bastante longa para testar o lápis à direita'}),answering);
  assert.doesNotMatch(await page.locator('#gameContent').innerText(),/Resposta confirmada:/);
  const submitted=await page.locator('.submitted-answer').boundingBox(),pencil=await page.getByRole('button',{name:'Editar resposta'}).boundingBox();
  assert.ok(submitted.x+submitted.width-pencil.x-pencil.width<=24);
  assert.equal(await page.locator('.submitted-answer-text').evaluate(element=>getComputedStyle(element).color),'rgb(184, 185, 204)');
  await page.getByRole('button',{name:'Editar resposta'}).click();
  assert.equal(await page.evaluate(()=>window.sent.at(-1).type),'editAnswer');
  const power={...base,phase:'power',discussingPlayerName:'Host',judgeName:'Ana',discussingText:'Minha resposta',placed:'B',myUsedPower:true,myPowerChosen:true,iAmTarget:true,timerEnd:Date.now()+15000};
  await page.evaluate(state=>renderState(state),power);
  assert.match(await page.locator('.power-waiting').innerText(),/Sua resposta/);
  await page.evaluate(state=>renderState({...state,iAmTarget:false}),power);
  assert.match(await page.locator('.power-waiting').innerText(),/já utilizou/);
  assert.match(await page.locator('#gameContent').innerText(),/Resposta de Host|Líder: Ana/);
  await page.evaluate(({base,answers})=>renderState({...base,phase:'final',results:[{theme:'Bebidas',score:3,answers}]}),{base,answers});
  assert.equal(await page.locator('.answer-result button').count(),0);
  assert.equal(await page.locator('.answer-points').count(),3);
  assert.equal(await page.locator('.final-total').evaluate(element=>getComputedStyle(element).fontSize),'88px');
  assert.match(await page.locator('.final-total').evaluate(element=>getComputedStyle(element).backgroundImage),/gradient/);
  assert.equal(await page.locator('.final-total-frame').evaluate(element=>getComputedStyle(element).borderTopWidth),'1px');
  assert.notEqual(await page.locator('.final-total-frame').evaluate(element=>getComputedStyle(element).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.setViewportSize({width:1100,height:1000});
  assert.equal(await page.locator('.final-total').evaluate(element=>getComputedStyle(element).fontSize),'128px');
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(os.tmpdir(),'tier-du-final-polished-mobile.png'),fullPage:true});
  await page.evaluate(({base,answers})=>renderState({...base,phase:'final',results:[{theme:'Bebidas',score:0,answers}]}),{base,answers});
  assert.equal(await page.locator('.final-total').evaluate(element=>getComputedStyle(element).color),'rgb(253, 216, 53)');
  await page.evaluate(()=>showScreen('entry'));
  assert.equal(await page.locator('.swatch').count(),7);
  assert.equal(await page.getByRole('button',{name:'Laranja',exact:true}).count(),0);
  const backgrounds=new Set();
  for(const palette of ['Vermelho','Amarelo','Azul','Roxo','Rosa','Verde','Preto']){
   await page.getByRole('button',{name:palette,exact:true}).click();
   assert.equal(await page.getByRole('button',{name:palette,exact:true}).getAttribute('aria-pressed'),'true');
   backgrounds.add(await page.evaluate(()=>getComputedStyle(document.body).backgroundImage));
  }
  assert.equal(backgrounds.size,7);
  await page.getByRole('button',{name:'Azul',exact:true}).click();
  await page.screenshot({path:path.join(os.tmpdir(),'tier-du-blue-theme-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('PASS: desktop grade positions move left without changing element order or score font size; mobile card geometry unchanged; matching orange point frames; aligned instruction cards and footnotes; mobile stacking; framed final total with unchanged size; previous interface and draft checks.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exit(1);});

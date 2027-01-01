import {sampleTile,createWindyTileReader} from '../src/windyTileReader.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTileContourProvider,viewportGrid,scalarValue,wrapLongitude,windyPathTime} from '../src/windyContourData.mjs';
import {contourSegments} from '../src/contours.mjs';
const map={getBounds:()=>({getWest:()=>170,getEast:()=>190,getSouth:()=>-10,getNorth:()=>10}),getSize:()=>({x:60,y:60}),getZoom:()=>4};
function fixture(){
 const calls=[],freed=[],catalog={};
 for(const name of ['ecmwf','gfs','icon'])catalog[name]={modelName:name,isolines:['gh'],overlays:['temp'],levels:['500h','850h'],getCalendar:async()=>({timestamps:[1000,2000]}),pointIsInBounds:()=>true};
 const provider=createTileContourProvider({products:catalog,createParams:async(field,params,time)=>{calls.push({field,...params,time});return {...params,path:'2026101912',refTime:params.product==='ecmwf'?'2026/10/19/00':params.product==='gfs'?Date.parse('2026-10-19T06:00:00Z')/1000:'2026-10-19T12:00:00Z',fullPath:params.product+'/'+field+'/<z>/<x>/<y>'}},getDataZoom:()=>1,Interpolator:class{createFun(cb){cb(async(p,a,params)=>[params.overlay==='gh'?5600:273.15,0,0])}destroy(){}},tiles:{get:async url=>({value:{valid:true},url}),free:t=>freed.push(t)},applyUrlTemplate:(s,p)=>s.replace(/<([zxy])>/g,(_,k)=>p[k])});
 return {provider,calls,freed,catalog};
}
test('Windy scalar units and missing values are explicit',()=>{
 assert.equal(scalarValue([5600,0,0],'gh'),560);
 assert.equal(scalarValue([273.15,0,0],'temp'),0);
 for(const raw of [null,undefined,-1,[NaN,0,0],[0,0,0]])assert.ok(Number.isNaN(scalarValue(raw,'temp')));
});
test('viewport has bounded samples and no periodic seam across regional edges',()=>{
 const g=viewportGrid(map);assert.equal(g.periodic,false);assert.ok(g.width*g.height<=97*73);
 assert.equal(wrapLongitude(190),-170);
 const segments=contourSegments(new Float32Array([0,1,0,1]),{width:2,height:2,longitudeStart:170,latitudeStart:0,step:10,latitudeStep:2,periodic:false},.5).filter(s=>s[4]===.5);
 assert.equal(segments.length,1);assert.equal(segments[0][0],175);assert.equal(Math.abs(segments[0][1]-segments[0][3]),2);
});
test('native requests preserve selected model, field, level and time; tiles are released',async()=>{
 const {provider,calls,freed}=fixture();
 for(const product of ['ecmwf','gfs','icon']){
 const result=await provider.load({map,product,timestamp:1500,field:'gh',level:500,abort:new AbortController()});
 assert.ok(result.values.every(v=>v===560));
 assert.equal(result.runTime, Date.parse({ecmwf:'2026-10-19T00:00:00Z',gfs:'2026-10-19T06:00:00Z',icon:'2026-10-19T12:00:00Z'}[product]));
 assert.deepEqual(calls.at(-1),{field:'gh',product,overlay:'gh',level:'500h',time:1500});
 }
 await Promise.resolve();assert.ok(freed.length>0);provider.destroy();
});
test('unsupported models, levels, hours and regional cells never fall back',async()=>{
 const {provider,calls,catalog}=fixture(),args={map,product:'ecmwf',timestamp:1500,field:'gh',level:500,abort:new AbortController()};
 await assert.rejects(provider.load({...args,product:'unknown'}),/unavailable/);
 await assert.rejects(provider.load({...args,level:300}),/not available/);
 await assert.rejects(provider.load({...args,timestamp:2001}),/forecast range/);
 assert.equal(calls.length,0);
 catalog.ecmwf.pointIsInBounds=()=>false;
 await assert.rejects(provider.load(args),/No data/);
 provider.destroy();
});
test('a cancelled request settles even when host calendar never resolves',async()=>{
 const {provider,catalog}=fixture();catalog.ecmwf.getCalendar=()=>new Promise(()=>{});
 const abort=new AbortController(),pending=provider.load({map,product:'ecmwf',timestamp:1500,field:'gh',level:500,abort});
 abort.abort();await assert.rejects(pending,{name:'AbortError'});provider.destroy();
});

test('Windy compact and legacy forecast paths decode to the actual valid time',()=>{
 for(const path of ['2026101912','2026/10/19/12','202610191200'])assert.equal(windyPathTime(path),Date.parse('2026-10-19T12:00:00Z'));
 assert.ok(Number.isNaN(windyPathTime('not-a-time')));
});

test('tile decoder matches native bilinear scalar interpolation and transparency',()=>{
 const tile={valid:true,width:2,height:2,header:{decoderRmin:200,decoderRstep:.5},pixels:new Uint8ClampedArray([0,0,0,255,20,0,0,255,40,0,0,255,60,0,0,255])};
 assert.equal(sampleTile(tile,{}, {x:.5,y:.5})[0],215);
 assert.equal(sampleTile(tile,{transformR:x=>x*2},{x:.5,y:.5})[0],430);
 tile.pixels[3]=0;assert.equal(sampleTile(tile,{PNGtransparency:true},{x:.5,y:.5}),null);
 tile.pixels[3]=255;tile.pixels[6]=200;
 assert.equal(sampleTile(tile,{JPGtransparency:true},{x:.5,y:.5}),null);
 assert.equal(sampleTile({valid:false},{},{x:0,y:0}),null);
});

test('tile reader accepts current and legacy fetch results, reuses images and closes bitmaps',async()=>{
 for(const modern of [true,false]){
  let fetched=0,closed=0;
  const image=()=>({width:2,height:2,close:()=>closed++});
  const reader=createWindyTileReader({
   fetchImageBlob:async()=>{fetched++;const blob=new Blob(['fixture']);return modern?{valid:true,blob}:blob;},
   decodeImage:async()=>image(),extractTileHeader:async()=>({image:image(),header:{decoderRmin:200,decoderRstep:1}}),
   readPixels:async()=>new Uint8ClampedArray(16)
  });
  const a=await reader.get('ecmwf/gh-500h'),b=await reader.get('ecmwf/gh-500h');
  assert.equal(a.value,b.value);assert.equal(fetched,1);assert.equal(closed,2);
  await reader.get('ecmwf/gh-700h');assert.equal(fetched,2);
  reader.destroy();
 }
});

test('ICON-EU samples masked grid 62 beyond the legacy bounds only',async()=>{
 const old=({lat,lon})=>lat>=29.5&&lat<=70.5&&lon>=-23.5&&lon<=62.5;
 const model={pointIsInBounds:old,levels:['500h','850h'],isolines:['gh'],overlays:['temp'],getCalendar:async()=>({timestamps:[1000,2000]})};
 const data=new Uint8Array(256*256*4);
 const tile={valid:true,width:256,height:256,pixels:data,header:{decoderRmin:5650,decoderRstep:1}};
 let masked=true, failWest=false;
 const provider=createTileContourProvider({products:{iconEu:model,iconD2:model},sampleTile,
   createParams:async(field,p)=>({...p,path:'2027010100',fullPath:field,JPGtransparency:masked}),
   getDataZoom:()=>4,applyUrlTemplate:(_,p)=>String(p.x),
   tiles:{get:async url=>{if(failWest&&Number(url)<10)throw Error('tile missing');return {value:tile}},free(){}}
 });
 const run=(lat,lon,product='iconEu',span=.1)=>provider.load({map:{getZoom:()=>7,getSize:()=>({x:36,y:36}),
   getBounds:()=>({getWest:()=>lon-span,getEast:()=>lon+span,getSouth:()=>lat-.1,getNorth:()=>lat+.1})},
   timestamp:1500,field:'gh',level:500,product,abort:new AbortController()});
 for(const [lat,lon] of [[26,36],[65,-24],[71,25],[32,63]]){
   assert.ok((await run(lat,lon)).values.every(x=>x===565));
 }
 await assert.rejects(run(23,36),/No data/);
 await assert.rejects(run(27,36,'iconD2'),/No data/);
 masked=false;
 await assert.rejects(run(27,36),/No data/);
 masked=true;
 data.fill(255);
 await assert.rejects(run(27,36),/No data/);
 data.fill(0);
 failWest=true;
 const {values}=await run(27,45,'iconEu',1);
 assert.ok(Number.isNaN(values[0]) && values[2]===565);
 provider.destroy();
});

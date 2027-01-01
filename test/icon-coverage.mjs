import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const url=async file=>'data:text/javascript;base64,'+(await readFile('src/'+file+'.mjs')).toString('base64');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
 const page=await browser.newPage();
 await page.goto('https://www.windy.com/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.W?.products?.ecmwf && W.renderUtils?.createFullRenderingParams);
 const results=await page.evaluate(async ([reader,data])=>{
 const {createWindyTileReader,sampleTile}=await import(reader);
 const {createTileContourProvider}=await import(data);
 const {fetchImageBlob,extractTileHeader}=W.tileLayerSource;
 const {rawDataToCanvasImageSource:decodeImage,getImageData:readPixels}=W.imageFetch;
 const tiles=createWindyTileReader({fetchImageBlob,extractTileHeader,decodeImage,readPixels});
 const {createFullRenderingParams:createParams,getDataZoom}=W.renderUtils;
 const {applyUrlTemplate}=W.tileHelpers;
 const products=W.products;
 const provider=createTileContourProvider({products,createParams,getDataZoom,applyUrlTemplate,tiles,sampleTile});
 const product='iconEu', model=products[product];
 const timestamp=(await model.getCalendar()).timestamps.find(t=>t>=Date.now());
 const out=[];
 try {
   for(const [field,level] of [['gh',500],['temp',850]]){
     for(const [west,east,south,north] of [[35,37,23,32],[-24.4,-23.6,64.5,65.5],[24,26,70.8,71.2]]){
       const map={getZoom:()=>7,getSize:()=>({x:36,y:162}),getBounds:()=>({
         getWest:()=>west,getEast:()=>east,getSouth:()=>south,getNorth:()=>north
       })};
       const result=await provider.load({map,product,timestamp,field,level,abort:new AbortController()});
       const mid=Array.from(result.values).filter((v,i)=>i%3===1);
       out.push({field,level,west,south,mid});
     }
   }
   return out;
 } finally { provider.destroy(); }
 },[await url('windyTileReader'),await url('windyContourData')]);
 console.log(JSON.stringify(results));
 for(const {south,mid} of results){
   if(south===23){
     assert.ok(!Number.isFinite(mid[0]),'23N masked');
     assert.ok(!Number.isFinite(mid[1]),'24N masked');
     assert.ok(mid.slice(3).every(Number.isFinite),'26N through 32N available');
   }else assert.ok(mid.some(Number.isFinite),'Northern and western extension available');
 }
}finally{await browser.close()}

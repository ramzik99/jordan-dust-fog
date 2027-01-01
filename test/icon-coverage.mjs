import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const url=async file=>'data:text/javascript;base64,'+(await readFile('src/'+file+'.mjs')).toString('base64');
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
 const page=await browser.newPage();
 await page.goto('https://www.windy.com/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.W?.products?.ecmwf && W.renderUtils?.createFullRenderingParams);
 console.log(JSON.stringify(await page.evaluate(async ([reader,data])=>{
 const {createWindyTileReader,sampleTile}=await import(reader);
 const {createTileContourProvider}=await import(data);
 const {fetchImageBlob,extractTileHeader}=W.tileLayerSource;
 const {rawDataToCanvasImageSource:decodeImage,getImageData:readPixels}=W.imageFetch;
 const tiles=createWindyTileReader({fetchImageBlob,extractTileHeader,decodeImage,readPixels});
 const {createFullRenderingParams:createParams,getDataZoom}=W.renderUtils;
 const {applyUrlTemplate}=W.tileHelpers;
 const products=W.products;
 const out=[];
 for(const [product,m] of Object.entries(products)){
 if(!/icon/i.test(product+' '+m.modelName))continue;
 const inside=(lat,lon)=>m.pointIsInBounds?.({lat,lon});
 out.push([product,m.modelName,m.bounds,m.levels,m.isolines,inside(31,36),inside(27,36)]);
 if(!/eu/i.test(product+' '+m.modelName)) continue;
 const t=(await m.getCalendar()).timestamps.find(t=>t>=Date.now());
 for(const [field,level] of [['gh','500h'],['temp','850h']]){
 const p=await createParams(field,{product,level,overlay:field},t);
 const z=getDataZoom(p,7),s=2**z;
 out.push([p.product,p.level,z,p.JPGtransparency,p.PNGtransparency]);
 for(const [lat,lon] of [[32,36],[30,36],[29,36],[28,36],[27,36],[26,36],[25,36],[24,36],[22,36],[20,36],[16,36],[10,36],[65,-24],[71,25],[32,65]]){
 const x=(lon+180)/360*s,y=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*s;
 try{
 const tile=(await tiles.get(applyUrlTemplate(p.fullPath,{z,x:Math.floor(x),y:Math.floor(y)}),new AbortController().signal)).value;
 const pt={x:(x%1)*256,y:(y%1)*256};
 out.push([lat,lon,inside(lat,lon),sampleTile(tile,p,pt)?.[0],Array.from(tile.pixels.slice(4*(Math.floor(pt.y)*tile.width+Math.floor(pt.x)),4*(Math.floor(pt.y)*tile.width+Math.floor(pt.x))+4))]);
 }catch(e){out.push([lat,lon,inside(lat,lon),String(e).slice(0,70)])}
 }
 }
 }
 return out;
 },[await url('windyTileReader'),await url('windyContourData')])));
}finally{await browser.close()}

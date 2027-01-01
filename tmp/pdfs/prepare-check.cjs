const fs=require('fs');
let script=fs.readFileSync('tmp/pdfs/check-invoices.cjs','utf8');
script=script.replace("storedata:{name:", "storedata:{signatureUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 180 50\"><path d=\"M10 40 Q40 0 30 35 T90 20 T160 25\" stroke=\"#888\" fill=\"none\" stroke-width=\"2\"/></svg>'),name:");
script=script.replace("console.log(name,await page.locator", "console.log(name,await page.locator");
script=script.replace('await browser.close();', `await browser.close();
const pdfjs=await import('file:///C:/Program%20Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
for(const name of ['a5-sales-2','a5-sales-9','a5-sales-25','a5-purchase-2']) {
const pdf=await pdfjs.getDocument({data:new Uint8Array(fs.readFileSync('tmp/pdfs/'+name+'.pdf'))}).promise;
for(let i=1;i<=pdf.numPages;i++){ const text=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '); for(const required of ['COMPANY DETAILS','Authorized Signatory','Amdaani Billing App']) if(!text.includes(required)) throw new Error(name+' page '+i+' missing '+required); }
console.log(name, pdf.numPages, 'PDF pages: headers and footers verified');
}`);
fs.writeFileSync('tmp/pdfs/check-signatures.cjs',script);

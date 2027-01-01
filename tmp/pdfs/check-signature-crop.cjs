const fs = require('fs'), path = require('path'), babel = require('@babel/core');
const original = require.extensions['.js'];
require.extensions['.js'] = (m, f) => f.startsWith(path.resolve('src') + path.sep) ? m._compile(babel.transformFileSync(f).code, f) : original(m, f);
const { generateReferenceInvoiceHTML } = require('../../src/utils/referenceInvoiceTemplate');
const { chromium } = require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
function fixture(count, purchase = false) {
 const items = Array.from({length:count}, (_, i) => ({name:i ? 'Sample item '+(i+1) : 'Kissan jam',hsn:'13019012',qty:1,unit:'Piece',baseRate:i ? i*100 : 285.71,taxableValue:i ? i*100 : 285.71,gstRate:5,gstAmount:i ? i*5 : 14.29,total:i ? i*105 : 300}));
 const total=items.reduce((s,i)=>s+i.total,0),tax=items.reduce((s,i)=>s+i.gstAmount,0),taxable=items.reduce((s,i)=>s+i.taxableValue,0);
 return {createdInvoice:true,documentType:purchase?'purchase':'sale',invoiceNumber:'DEMO-141',invoiceDate:'2026-11-26T17:30:00',isGstInvoice:true,isNetRateEnabled:true,appBrand:{name:'AMP Technology'},cartItems:items,storedata:{signatureUrl:'data:image/png;base64,'+fs.readFileSync('C:/Users/Sonali/AppData/Local/Temp/codex-clipboard-d5ad0813-14a1-4c03-8c53-c5331ebed529.png').toString('base64'),name:'Example Company',tagline:'One stop destination for footwear',logoUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><path d="M40 2L78 40 40 78 2 40Z M40 2V78 M2 40H78" fill="none" stroke="#2e5282" stroke-width="3"/></svg>'),address:{street:'Example Street',city:'Kolkata',postalCode:'700003',state:'West Bengal'},contactNo:'9000000000',gstNumber:'TEST-GSTIN',bankDetails:{bankName:'Example Bank',accountNo:'123456789',ifsc:'TEST0000001',upiId:'example@upi'},settings:{invoiceTerms:'1. Goods once sold cannot be taken back\n2. 7 days exchange policy\n3. No Return\n4. Exchange within 7 days'}},formValues:{customerName:purchase?'Example Supplier':'Example Customer',contactNumber:'9000000001'},payment:{paid:total,due:0,status:'paid'},invoiceData:{grandTotal:total,subTotal:total,gstTotal:tax,roundOff:0,paymentMethod:'CASH',remarks:'Created from order ORD-6'},invoiceCalculations:{grandTotal:total,subtotal:total,totalTax:tax,gstBreakdown:{5:{taxableAmount:taxable,cgstAmount:tax/2,sgstAmount:tax/2,igstAmount:0}}}};
}
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
for(const [count,purchase,paper] of [[2,false,'a5'],[9,false,'a5'],[25,false,'a5'],[15,false,'a5'],[2,true,'a5'],[2,false,'a4'],[44,false,'a4'],[55,false,'a4'],[2,true,'a4']]) {
 const name=paper+'-'+(purchase?'purchase-':'sales-')+count;
 const html=generateReferenceInvoiceHTML({...fixture(count,purchase),pageFormat:paper});fs.writeFileSync('tmp/pdfs/'+name+'.html',html);console.log(name,'rows per page:',html.split('<article').slice(1).map(p=>(p.match(/<tr><td class="/g)||[]).length));
 await page.setContent(html,{waitUntil:'load'});
 console.log('signature crop',await page.locator('.signature img').first().evaluate(img=>({width:img.naturalWidth,height:img.naturalHeight,prepared:img.dataset.prepared})));
 await page.pdf({path:'tmp/pdfs/'+name+'.pdf',preferCSSPageSize:true,printBackground:true});
 console.log(name,await page.locator('.page').evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,width:n.getBoundingClientRect().width}))));
}
await browser.close();
const pdfjs=await import('file:///C:/Program%20Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1201-1055-0_26.1201.1055.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
for(const name of ['a5-sales-2','a5-sales-9','a5-sales-25','a5-sales-15','a5-purchase-2']) {
const pdf=await pdfjs.getDocument({data:new Uint8Array(fs.readFileSync('tmp/pdfs/'+name+'.pdf'))}).promise;
for(let i=1;i<=pdf.numPages;i++){ const text=(await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '); for(const required of ['COMPANY DETAILS','Authorized Signatory','Amdaani Billing App']) if(!text.includes(required)) throw new Error(name+' page '+i+' missing '+required); }
console.log(name, pdf.numPages, 'PDF pages: headers and footers verified');
}
})().catch(e=>{console.error(e);process.exit(1)});



const fs = require('fs'), path = require('path'), babel = require('@babel/core');
const original = require.extensions['.js'];
require.extensions['.js'] = (m, f) => f.startsWith(path.resolve('src') + path.sep) ? m._compile(babel.transformFileSync(f).code, f) : original(m, f);
const { generateReferenceInvoiceHTML } = require('../../src/utils/referenceInvoiceTemplate');
const { chromium } = require('C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright');
function fixture(count, purchase = false) {
 const items = Array.from({length:count}, (_, i) => ({name:i ? 'Sample item '+(i+1) : 'Kissan jam',hsn:'13019012',qty:1,unit:'Piece',baseRate:i ? i*100 : 285.71,taxableValue:i ? i*100 : 285.71,gstRate:5,gstAmount:i ? i*5 : 14.29,total:i ? i*105 : 300}));
 const total=items.reduce((s,i)=>s+i.total,0),tax=items.reduce((s,i)=>s+i.gstAmount,0),taxable=items.reduce((s,i)=>s+i.taxableValue,0);
 return {createdInvoice:true,documentType:purchase?'purchase':'sale',invoiceNumber:'DEMO-141',invoiceDate:'2026-11-26T17:30:00',isGstInvoice:true,isNetRateEnabled:true,appBrand:{name:'AMP Technology'},cartItems:items,storedata:{name:'Example Company',tagline:'One stop destination for footwear',logoUrl:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><path d="M40 2L78 40 40 78 2 40Z M40 2V78 M2 40H78" fill="none" stroke="#2e5282" stroke-width="3"/></svg>'),address:{street:'Example Street',city:'Kolkata',postalCode:'700003',state:'West Bengal'},contactNo:'9000000000',gstNumber:'TEST-GSTIN',bankDetails:{bankName:'Example Bank',accountNo:'123456789',ifsc:'TEST0000001',upiId:'example@upi'},settings:{invoiceTerms:'1. Goods once sold cannot be taken back\n2. 7 days exchange policy\n3. No Return\n4. Exchange within 7 days'}},formValues:{customerName:purchase?'Example Supplier':'Example Customer',contactNumber:'9000000001'},payment:{paid:total,due:0,status:'paid'},invoiceData:{grandTotal:total,subTotal:total,gstTotal:tax,roundOff:0,paymentMethod:'CASH',remarks:'Created from order ORD-6'},invoiceCalculations:{grandTotal:total,subtotal:total,totalTax:tax,gstBreakdown:{5:{taxableAmount:taxable,cgstAmount:tax/2,sgstAmount:tax/2,igstAmount:0}}}};
}
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage();
for(const [count,purchase,paper] of [[27,false,'a5'],[27,false,'a4'],[27,true,'a5'],[27,true,'a4']]) {
 const name='footer-'+paper+'-'+(purchase?'purchase-':'sales-')+count;
 const args=fixture(count,purchase);
args.storedata.signatureUrl='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><path d="M10 60 Q40 0 70 40 T180 20" fill="none" stroke="black" stroke-width="2"/></svg>');
args.formValues.customerAddress='Ishwar Chandra Vidyasagar Government Polytechnic';
args.invoiceCalculations.gstBreakdown={0:{taxableAmount:780},5:{taxableAmount:11887.03,cgstAmount:297.18,sgstAmount:297.18},12:{taxableAmount:6000,cgstAmount:360,sgstAmount:360}};
args.invoiceData.roundOff=-0.38;
args.cartItems.forEach((item,i)=>{item.unit=i%5===0?'Kilogram':'Piece';});
const html=generateReferenceInvoiceHTML({...args,pageFormat:paper});fs.writeFileSync('tmp/pdfs/'+name+'.html',html);
 await page.setContent(html,{waitUntil:'load'});
 await page.pdf({path:'tmp/pdfs/'+name+'.pdf',preferCSSPageSize:true,printBackground:true});
 console.log(name,await page.locator('.page').evaluateAll(nodes=>nodes.map(n=>({height:n.getBoundingClientRect().height,width:n.getBoundingClientRect().width}))));
}
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
